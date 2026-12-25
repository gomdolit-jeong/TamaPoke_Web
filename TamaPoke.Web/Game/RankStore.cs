using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using Microsoft.JSInterop;
using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Game;

// 순위표의 한 줄 (대전·서바이벌·디펜스). Score가 큰 사람이 위입니다. (Firestore 규칙이 점수를 다시 확인합니다)
public interface IRankEntry
{
    string? Uid { get; }
    string Tag { get; }
    string? Nickname { get; }
    int SpeciesId { get; }
    string Form { get; }
    long Score { get; }
    int TierValue { get; }        // 등급을 정하는 점수 (RankTiers)
    bool HasPlayed => true;       // 등록만 하고 한 판도 하지 않았으면 false (1위 왕관을 주지 않음)
}

public sealed class RankBoardData<T>
{
    public T? Me { get; set; }
    public List<T> Top { get; set; } = [];
}

public sealed record RankBoard<T>(string Season, T? Me, int? MyRank, IReadOnlyList<T> Top) where T : class, IRankEntry
{
    public const int TOP_COUNT = 100;

    // 상위 TOP_COUNT명과 내 순위. 목록을 읽은 뒤에 내 기록을 저장했을 수도 있으므로, 내 줄은 늘 지금 기록으로 바꿔 넣습니다.
    public static RankBoard<T> Of(string season, string uid, T? me, IEnumerable<T> entries)
    {
        var top = entries.Where(e => e.Uid != uid).ToList();
        if (me is not null) top.Add(me);
        top = [.. top.OrderByDescending(e => e.Score).Take(TOP_COUNT)];
        int index = top.FindIndex(e => e.Uid == uid);
        return new(season, me, index >= 0 ? index + 1 : null, top);
    }
}

public enum SubmitOutcome { NotSignedIn, NotBetter, Saved, Failed }

// Firestore {name}/{시즌}/players/{uid}를 읽고 씁니다. 시즌은 주 번호(ArenaRules.SeasonKey) 또는 역대(ArenaRules.ALL_TIME)입니다.
// 서바이벌과 디펜스는 주마다, 그리고 역대에도 가장 좋은 기록 하나씩을 남깁니다. 대전은 ArenaService가 점수를 더하고 뺍니다.
public sealed class RankStore<T>(CloudSave cloud, string name, JsonTypeInfo<T> entryType, JsonTypeInfo<RankBoardData<T>> boardType, Func<T, T?> sanitize)
    where T : class, IRankEntry
{
    private const int PAST_WEEKS = 12;

    // 상위 100명과 내 기록. 로그인하지 않았거나 실패하면 null입니다.
    public async Task<RankBoard<T>?> LoadAsync(string season)
    {
        if (cloud.UserId is not { } uid) return null;
        var data = await ReadAsync(() => cloud.CallAsync<string>("rankLoad", name, season, RankBoard<T>.TOP_COUNT));
        return data is null ? null : RankBoard<T>.Of(season, uid, data.Me is { } me ? sanitize(me) : null, Clean(data.Top));
    }

    // 로그인하지 않아도 상위 count명을 읽습니다. 실패하면 null입니다.
    public async Task<List<T>?> LoadTopAsync(string season, int count) =>
        await ReadAsync(() => cloud.CallPublicAsync<string>("rankTop", name, season, count)) is { } data ? Clean(data.Top) : null;

    // 여러 시즌에 남긴 내 기록. 실패하면 null입니다.
    public async Task<List<T>?> LoadMineAsync(params string[] seasons)
    {
        var data = await ReadAsync(async () => $"{{\"top\":{await cloud.CallAsync<string>("rankMine", name, seasons)}}}");
        return data is null ? null : Clean(data.Top);
    }

    // onlyBetter: 저장된 점수보다 높을 때만 바꿉니다.
    public async Task<bool> SaveAsync(string season, T entry, bool onlyBetter)
    {
        try
        {
            string error = await cloud.CallAsync<string>("rankSave", name, season, JsonSerializer.Serialize(entry, entryType), onlyBetter);
            if (error.Length == 0) return true;
            Console.WriteLine($"순위 저장 실패 {name}/{season}: {error}");
        }
        catch (Exception ex) when (ex is JSException or InvalidOperationException)
        {
            Console.WriteLine($"순위 저장 실패 {name}/{season}: {ex.Message}");
        }
        return false;
    }

    // --- 가장 좋은 기록으로 겨루는 순위 (서바이벌·디펜스) ---

    // 이번 주 내 기록보다 좋으면 이번 주와 역대에 저장하고, 그 뒤의 순위표를 돌려줍니다.
    // make: 내 uid와 지금 기록(없으면 null)을 받아 새 기록을 만듭니다.
    public async Task<(SubmitOutcome Outcome, RankBoard<T>? Board)> SubmitAsync(long score, Func<string, T?, T> make)
    {
        if (cloud.UserId is not { } uid) return (SubmitOutcome.NotSignedIn, null);
        if (await LoadAsync(ArenaRules.ThisWeek) is not { } board) return (SubmitOutcome.Failed, null);
        if (board.Me is { } best && best.Score >= score) return (SubmitOutcome.NotBetter, board);

        var entry = make(uid, board.Me);
        if (!await SaveAsync(board.Season, entry, onlyBetter: true)) return (SubmitOutcome.Failed, board);
        await SaveAsync(ArenaRules.ALL_TIME, entry, onlyBetter: true); // 실패해도 다음에 역대 순위를 열 때 다시 올립니다.
        return (SubmitOutcome.Saved, RankBoard<T>.Of(board.Season, uid, entry, board.Top));
    }

    // 역대 순위표. 이번 주 기록이 더 좋으면 먼저 올립니다.
    // searchPast: 역대 기록이 아직 없으면 지난 몇 주의 내 기록에서도 찾습니다. (역대 순위가 생기기 전의 기록)
    public async Task<RankBoard<T>?> LoadAllTimeAsync(T? weekly, bool searchPast)
    {
        if (await LoadAsync(ArenaRules.ALL_TIME) is not { } board || cloud.UserId is not { } uid) return null;

        var mine = new List<T>();
        if (weekly is not null) mine.Add(weekly);
        if (board.Me is null && searchPast)
            mine.AddRange(await LoadMineAsync([.. Enumerable.Range(1, PAST_WEEKS).Select(week => ArenaRules.SeasonKey(DateTime.UtcNow.AddDays(-7 * week)))]) ?? []);
        var best = mine.MaxBy(e => e.Score);
        if (best is null || best.Score <= (board.Me?.Score ?? -1) || !await SaveAsync(ArenaRules.ALL_TIME, best, onlyBetter: true)) return board;
        return RankBoard<T>.Of(board.Season, uid, best, board.Top);
    }

    // 게임이 끝난 화면에 보일 저장 결과. record: 기록을 짧게 적은 글
    public static string OutcomeText(SubmitOutcome outcome, RankBoard<T>? board, Func<T, string> record) => outcome switch
    {
        SubmitOutcome.Saved => board?.MyRank is int rank ? L.F("web.survival.rank.saved", rank) : L.T("web.survival.rank.savedNoRank"),
        SubmitOutcome.NotBetter when board?.Me is { } best =>
            L.F("web.survival.rank.notBetter", record(best), board.MyRank is int rank ? L.F("web.arena.rank", rank) : "-"),
        SubmitOutcome.Failed => L.T("web.survival.rank.failed"),
        SubmitOutcome.NotSignedIn => L.T("web.survival.rank.signIn"),
        _ => "",
    };

    private List<T> Clean(IEnumerable<T> entries) => [.. entries.Select(sanitize).OfType<T>().OrderByDescending(e => e.Score)];

    private async Task<RankBoardData<T>?> ReadAsync(Func<Task<string>> call)
    {
        try
        {
            return JsonSerializer.Deserialize(await call(), boardType) ?? new RankBoardData<T>();
        }
        catch (Exception ex) when (ex is JSException or JsonException or InvalidOperationException)
        {
            Console.WriteLine($"순위 읽기 실패 {name}: {ex.Message}");
            return null;
        }
    }
}
