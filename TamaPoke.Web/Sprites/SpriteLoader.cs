using System.Buffers.Binary;
using System.Xml.Linq;
using Microsoft.JSInterop;
using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Sprites;

// 포켓몬이 서 있는 자리(칸 가운데)를 기준으로 잰 네모
public readonly record struct SpriteArea(double Left, double Top, double Right, double Bottom)
{
    public double Width => Right - Left;
    public double Height => Bottom - Top;
}

// 모션 하나의 스프라이트 시트. 가로는 프레임, 세로는 방향입니다.
public sealed class SpriteStrip
{
    // 실제로 고른 모션 번호 (요청한 모션의 그림이 없으면 대체 모션)
    public required int Action { get; init; }

    public required byte[] Png { get; init; }
    public required int FrameWidth { get; init; }
    public required int FrameHeight { get; init; }
    public required int SheetWidth { get; init; }
    public required int SheetHeight { get; init; }

    // 프레임별 재생 시간 (단위: 1/60초, AnimData.xml의 Durations)
    public required int[] Durations { get; init; }

    // 때리는 순간의 프레임 (AnimData.xml의 HitFrame). 공격 모션이 아니면 -1
    public int HitFrame { get; init; } = -1;

    // 프레임마다 머리·몸 가운데·양손 위치를 점으로 찍어 둔 그림 (SpriteCollab의 *-Offsets.png, 검은 점이 머리)
    public string? OffsetsUrl { get; init; }

    public int Columns => SheetWidth / FrameWidth;
    public int Rows => SheetHeight / FrameHeight;
}

// PMDCollab/SpriteCollab에서 필요한 모션만 받아 옵니다.
// 커밋을 고정해서 원본이 바뀌어도 게임이 영향을 받지 않습니다. 다른 곳으로 옮길 때는 BaseUrl만 바꾸면 됩니다.
// jsDelivr는 저장소가 50 MB를 넘어서 일부 파일을 403으로 거부하므로 쓰지 않습니다.
public sealed class SpriteLoader(HttpClient http, IJSRuntime js)
{
    public const string RepoUrl = "https://raw.githubusercontent.com/PMDCollab/SpriteCollab/939768a8b2b7576c22434c8fdccc88749e1e5b5e";
    private const string BaseUrl = RepoUrl + "/sprite";

    // 처음 보여주기 전에 미리 받아 두는 자주 쓰는 모션
    private static readonly int[] CommonActions = [PokemonAnim.IDLE, PokemonAnim.WALK, PokemonAnim.EAT, PokemonAnim.HOP, PokemonAnim.SLEEP];

    // 배틀이 열리면 미리 받아 두는 모션 (첫 공격이 그림을 기다리느라 늦지 않게)
    private static readonly int[] BattleActions = [PokemonAnim.ATTACK, PokemonAnim.HURT, PokemonAnim.SHOOT, PokemonAnim.DOUBLE, PokemonAnim.SWING, PokemonAnim.ROTATE, PokemonAnim.FAINT];

    private readonly record struct AnimInfo(string FileName, int FrameWidth, int FrameHeight, int[] Durations, int HitFrame);

    private readonly Dictionary<string, Task<Dictionary<int, AnimInfo>>> _animData = [];
    private readonly Dictionary<(string Path, string FileName), Task<byte[]>> _pngs = [];
    private readonly Dictionary<(string Path, int Action, int Row), Task<double[]?>> _bodies = [];

    // 요청한 모션이 없는 스프라이트는 대체 모션 → IDLE → 첫 번째 유효 모션 순으로 대체합니다.
    public async Task<SpriteStrip> GetStripAsync(string path, int action, bool continuous = false)
    {
        var anims = await GetAnimDataAsync(path);
        int resolved = PokemonAnim.Resolve(anims.ContainsKey, action, continuous);
        if (!anims.TryGetValue(resolved, out var anim)) (resolved, anim) = anims.OrderBy(a => a.Key).First();

        byte[] png = await GetPngAsync(path, anim.FileName);
        var (sheetWidth, sheetHeight) = ReadPngSize(png);
        return new SpriteStrip
        {
            Action = resolved,
            Png = png,
            FrameWidth = anim.FrameWidth,
            FrameHeight = anim.FrameHeight,
            SheetWidth = sheetWidth,
            SheetHeight = sheetHeight,
            Durations = anim.Durations,
            HitFrame = anim.HitFrame,
            OffsetsUrl = $"{BaseUrl}/{path}/{anim.FileName.Replace("-Anim.png", "-Offsets.png")}",
        };
    }

    // 대기 모션 한 칸의 크기 (진화 장면은 이 크기를 기준으로 배율을 정합니다)
    public async Task<(int Width, int Height)> GetIdleFrameSizeAsync(string path)
    {
        var anims = await GetAnimDataAsync(path);
        if (!anims.TryGetValue(PokemonAnim.IDLE, out var idle)) idle = anims.OrderBy(a => a.Key).First().Value;
        return (idle.FrameWidth, idle.FrameHeight);
    }

    // 모션의 한 방향 줄에서 실제로 그려진 몸의 자리 (모든 장면을 합친 것, 원본 점 단위)
    // 칸에 빈 자리가 많은 포켓몬도 몸 크기를 알 수 있습니다. 못 재면 칸 전체를 몸으로 봅니다.
    public async Task<SpriteArea> GetBodyAsync(string path, int action, int row)
    {
        var strip = await GetStripAsync(path, action);
        row = Math.Min(row, strip.Rows - 1);
        try
        {
            if (await GetOrAdd(_bodies, (path, strip.Action, row), () => MeasureBodyAsync(strip, row)) is [var left, var top, var right, var bottom])
                return new SpriteArea(left, top, right, bottom);
        }
        catch (JSException ex)
        {
            Console.WriteLine($"스프라이트 몸 크기 재기 실패 {path}: {ex.Message}");
        }
        double halfWidth = strip.FrameWidth / 2.0, halfHeight = strip.FrameHeight / 2.0;
        return new SpriteArea(-halfWidth, -halfHeight, halfWidth, halfHeight);
    }

    // 그림은 브라우저가 읽습니다. (배틀 효과가 포켓몬 위치를 찾을 때 쓰는 것과 같은 코드)
    private async Task<double[]?> MeasureBodyAsync(SpriteStrip strip, int row)
    {
        await using var dots = await js.InvokeAsync<IJSObjectReference>("import", BuildInfo.Versioned("./js/battle-dots.js"));
        return await dots.InvokeAsync<double[]?>("measureBody", strip.OffsetsUrl,
            $"data:image/png;base64,{Convert.ToBase64String(strip.Png)}", row, strip.FrameWidth, strip.FrameHeight);
    }

    public Task PreloadAsync(string path) => PreloadAsync(path, CommonActions);
    public Task PreloadBattleAsync(string path) => PreloadAsync(path, BattleActions);

    private async Task PreloadAsync(string path, int[] actions)
    {
        try
        {
            await Task.WhenAll(actions.Select(action => GetStripAsync(path, action)));
        }
        catch (Exception ex) when (ex is HttpRequestException or InvalidOperationException)
        {
            // 미리 받기는 실패해도 괜찮습니다. 실제로 필요할 때 다시 받습니다.
            Console.WriteLine($"스프라이트 미리 받기 실패 {path}: {ex.Message}");
        }
    }

    private Task<Dictionary<int, AnimInfo>> GetAnimDataAsync(string path) =>
        GetOrAdd(_animData, path, () => LoadAnimDataAsync(path));

    private Task<byte[]> GetPngAsync(string path, string fileName) =>
        GetOrAdd(_pngs, (path, fileName), () => http.GetByteArrayAsync($"{BaseUrl}/{path}/{fileName}"));

    private async Task<Dictionary<int, AnimInfo>> LoadAnimDataAsync(string path)
    {
        var doc = XDocument.Parse(await http.GetStringAsync($"{BaseUrl}/{path}/AnimData.xml"));
        var anims = doc.Descendants("Anim").ToList();
        var result = new Dictionary<int, AnimInfo>();

        foreach (var anim in anims)
        {
            if (!int.TryParse(anim.Element("Index")?.Value, out int index)) continue;

            // CopyOf는 다른 모션의 그림과 재생 시간을 그대로 씁니다.
            string name = anim.Element("CopyOf")?.Value ?? anim.Element("Name")?.Value ?? "";
            var source = anims.FirstOrDefault(a => a.Element("Name")?.Value == name);
            if (source is null) continue;

            int frameWidth = (int?)source.Element("FrameWidth") ?? 0;
            int frameHeight = (int?)source.Element("FrameHeight") ?? 0;
            if (frameWidth <= 0 || frameHeight <= 0) continue;

            int[] durations = source.Element("Durations")?.Elements("Duration")
                .Select(d => (int)d).Where(ticks => ticks > 0).ToArray() ?? [];
            result[index] = new AnimInfo($"{name}-Anim.png", frameWidth, frameHeight, durations, (int?)source.Element("HitFrame") ?? -1);
        }

        if (result.Count == 0) throw new InvalidOperationException($"AnimData.xml에 모션이 없습니다: {path}");
        return result;
    }

    // 같은 파일을 두 번 받지 않습니다. 실패한 요청은 다음에 다시 시도하도록 지웁니다.
    private static Task<T> GetOrAdd<TKey, T>(Dictionary<TKey, Task<T>> cache, TKey key, Func<Task<T>> load) where TKey : notnull
    {
        if (cache.TryGetValue(key, out var existing)) return existing;

        var task = load();
        cache[key] = task;
        _ = task.ContinueWith(_ => cache.Remove(key), CancellationToken.None, TaskContinuationOptions.OnlyOnFaulted, TaskScheduler.Default);
        return task;
    }

    // PNG의 IHDR에서 크기만 읽습니다. (브라우저가 그릴 이미지를 C#에서 디코딩하지 않기 위해)
    private static (int Width, int Height) ReadPngSize(byte[] png) =>
        (BinaryPrimitives.ReadInt32BigEndian(png.AsSpan(16, 4)), BinaryPrimitives.ReadInt32BigEndian(png.AsSpan(20, 4)));
}
