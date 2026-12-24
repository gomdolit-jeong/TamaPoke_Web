using System.Text.Json.Serialization;

namespace TamaPoke.Web.Game;

// 디펜스: 고정 경로 옆에 포켓몬을 배치해 웨이브를 막습니다. (설계: docs/defense-design.md)
// 게임은 wwwroot/js/defense.js가 캔버스에 그리고, 화면은 Components/DefenseLayer.razor입니다.
// 웨이브를 넘길 때마다 판의 후보(POOL_LINES종) 중 포켓몬 카드 3장에서 1장을 고르고, 같은 포켓몬이 같은 단계로 MERGE_COUNT마리 모이면 하나로 합쳐 진화합니다.

// --- 게임(wwwroot/js/defense.js)에 넘기는 값 ---

// 진화 단계 하나의 모습과 능력. Power: 공격 배수 (공격 능력치), Rate: 공격 속도 배수 (스피드 능력치)
public sealed record DefenseStage(int SpeciesId, string Name, SurvivalSprite? Idle, double Power, double Rate);

// 후보 포켓몬 하나(진화 계열). Stages[0]이 처음 모습이고, 합쳐서 진화하면 다음 단계가 됩니다. (갈래가 여럿이면 판마다 하나를 고름)
// 기술은 계열마다 하나이고 진화해도 그대로입니다. Weapon은 서바이벌의 기술→무기 변환을 그대로 씁니다. (공격 모양 7가지)
// Owned: 내 도감(잡은 종)에서 나온 포켓몬인지 (아니면 스타팅 포켓몬에서 빌려 옴)
// Range: 이 기술의 사거리(칸). 공격 모양의 기본 사거리에 기술 위력 등을 반영한 값입니다. (DefenseRules.RangeFor)
// Ailment: 공격하면서 거는 상태이상(burn·poison·paralysis·freeze·sleep, 없으면 ""), AilmentChance: 디펜스에서 걸리는 확률(%) (DefenseRules.AilmentFor)
// Megas: 마지막 단계 포켓몬의 메가진화 폼 (보스 보상 메가스톤으로 진화, 없으면 빈 목록)
public sealed record DefenseLine(List<DefenseStage> Stages, SurvivalWeapon Weapon, bool Owned, double Range, string Ailment = "", int AilmentChance = 0,
    List<DefenseMega>? Megas = null);

// 메가진화 폼 하나. Power·Rate는 DefenseStage와 같은 기준으로 메가폼 종족값에서 계산합니다. Types: 메가폼 타입 (표시용)
public sealed record DefenseMega(string Form, string Name, SurvivalSprite? Idle, double Power, double Rate, List<string> Types, string Stone);

// 적 한 종류. Eff는 후보 포켓몬(DefenseSetup.Lines 순서)의 기술이 이 포켓몬에게 주는 타입 상성 배율입니다.
public sealed record DefenseEnemy(int SpeciesId, string Name, SurvivalSprite? Sprite, double Hp, double Speed, double[] Eff);

// Lines: 이번 판의 후보 포켓몬 (서로 다른 START_TOWERS종 처음 모습으로 시작, 그 뒤로는 보상 카드로 얻음)
// MergeCount: 이만큼 모이면 진화, MaxRank: 합쳐서 오를 수 있는 단계 수, StarPower: 마지막 진화 뒤에 합치면 ★마다 데미지 배수
// Level: 난이도, BaseHp: 그 난이도의 기지 체력
public sealed record DefenseSetup(List<DefenseLine> Lines, List<DefenseEnemy> Enemies, List<DefenseEnemy> Bosses,
    int StartTowers, int MergeCount, int MaxRank, double StarPower, int[] BossWaves, int Waves, int BaseHp, bool Muted,
    Dictionary<string, string> Texts)
{
    public DefenseLevel Level { get; init; } = DefenseRules.Levels[DefenseRules.NORMAL];

    // 보스 보상에서 나올 수 있는 지닌 물건 (아이콘 칸 순서)
    public string[] Items { get; init; } = HeldItems.Ids;
}

// 난이도 하나. Hp·Count·Speed: 적 체력·적 수·적 속도 배수, BaseHp: 기지 체력
// Adapt: 타입 적응 (6웨이브부터, 가장 많이 놓은 기술 타입 하나의 데미지가 이만큼 줄어듦. 0이면 없음)
public sealed record DefenseLevel(double Hp, double Count, double Speed, int BaseHp, double Adapt = 0);

// 게임 중 상태 (일시정지 화면): 지닌 물건과 켜져 있는 거래(남은 웨이브)
public sealed record DefenseState
{
    public string[] Items { get; init; } = [];
    public DefenseDeal[] Deals { get; init; } = [];
}

public sealed record DefenseDeal(string Id, int Left);

// 보상 카드 하나 (defense.js → C#). Line: 후보 번호, Have: 같은 포켓몬 처음 모습을 이미 몇 마리 가졌는지
// TypeCount·KindCount: 고르면 가진 포켓몬 중 같은 기술 타입·공격 모양 계열이 몇 종이 되는지 (시너지 미리보기)
// Mega가 0 이상이면 메가스톤 카드: Tower 번 포켓몬(배치·대기석의 그 포켓몬)을 Lines[Line].Megas[Mega]로 메가진화합니다. (보스 웨이브 보상)
public sealed record DefenseOption(int Line, int Have, int TypeCount = 0, int KindCount = 0, int Mega = -1, int Tower = 0, int Stars = 0);

// 게임이 끝나면 돌려받는 값
public sealed record DefenseResult
{
    public int Wave { get; init; }      // 다 막아 낸 웨이브 수
    public int Kills { get; init; }
    public bool Cleared { get; init; }
    public int BaseHp { get; init; }    // 남은 기지 체력
    public int BaseMax { get; init; }   // 기지 최대 체력 (지닌 물건·거래로 늘어남)
    public string[] Items { get; init; } = []; // 지닌 물건 (고른 순서, HeldItems.Ids)
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(DefenseSetup))]
[JsonSerializable(typeof(DefenseResult))]
[JsonSerializable(typeof(DefenseState))]
[JsonSerializable(typeof(List<DefenseOption>))]
[JsonSerializable(typeof(string[]))]
internal sealed partial class DefenseJsonContext : JsonSerializerContext;

public static class DefenseRules
{
    public const int WAVES = 25; // 20에서 늘림: 보스(메가스톤 보상) 기회를 한 번 더 (2026-12-17)
    public const int MAX_WAVE = 100; // 끝없는 웨이브의 끝 (defense.js ENDLESS.last)
    public const int MIN_ENERGY = 20;

    // 난이도: 쉬움·보통·어려움·매우 어려움 (이름은 lang의 web.defense.level.{번호}). 봇 클리어율 76·50·23·9%로 맞춤 (2026-12-24, docs/research.md)
    public const int NORMAL = 1;
    public static readonly DefenseLevel[] Levels =
    [
        new(0.9, 1, 1, 25),
        new(1, 1, 1, 20),
        new(1.05, 1.05, 1.05, 16, 0.25),
        new(1.15, 1.1, 1.1, 12, 0.25),
    ];

    // 판마다 후보 포켓몬 수. 적을수록 같은 포켓몬이 자주 나와 합치기 쉽습니다. (설계 문서 3장, 봇으로 다시 정할 값)
    public const int POOL_LINES = 6;
    public const int START_TOWERS = 3;

    // 같은 포켓몬이 같은 단계로 이만큼 모이면 하나로 합쳐 다음 단계로 진화합니다. 처음 모습 → 1진화 → 2진화(MAX_RANK)
    // 진화가 그보다 짧은 포켓몬은 남은 단계를 ★로 받습니다. (★마다 데미지 × STAR_POWER)
    public const int MERGE_COUNT = 3;
    public const int MAX_RANK = 2;
    public const double STAR_POWER = 1.5;

    // 보스 웨이브 (전설 포켓몬)
    public static readonly int[] BossWaves = [5, 10, 15, 20, 25];

    // 위험한 거래 (보상과 위험의 수치는 defense.js의 DEALS, 문구는 lang의 web.defense.deal.*)
    public static readonly string[] Deals = ["rush", "horde", "shell", "giant", "brink"];

    // 후보 풀: 잡은 종이 이보다 적으면 스타팅 포켓몬으로 채웁니다. 잡은 종은 기본 풀보다 이 배수만큼 잘 뽑힙니다.
    public const int MIN_POOL = 12;
    public const double OWNED_WEIGHT = 2;

    // 세대별 스타팅 포켓몬 (풀·불꽃·물, 1~9세대)
    public static readonly int[] StartingPokemon =
    [
        1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501,
        650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912,
    ];

    // 타입 상성: 타워는 자리를 못 옮기는 동안 불리한 적을 계속 상대하므로 서바이벌(0.25~4배)보다 좁게 자릅니다. (설계 문서 4장, 봇으로 다시 정할 값)
    public const double EFF_MIN = 0.5;
    public const double EFF_MAX = 2;
    public const double EFF_IMMUNE = 0.5;

    // 공격 모양별 기본 사거리(칸). defense.js의 KIND.range와 같은 값입니다.
    public static readonly Dictionary<string, double> KindRange = new()
    {
        ["bolt"] = 3.2, ["chain"] = 2.8, ["aura"] = 2.4, ["spray"] = 2.2, ["nova"] = 1.7, ["slash"] = 1.5, ["orbit"] = 1.4,
    };

    // 기술별 사거리: 약한 기술은 멀리, 센 기술은 가까이 닿습니다. (위력 40 → ×1.2, 95 → ×1.03, 150 → ×0.85)
    // 변화 기술(위력 없음)은 ×1.15, 모으거나 쉬어야 하는 기술(파괴광선·솔라빔 등)은 멀리 쏘는 대신 +0.15.
    // 원작 기술의 대상(PokéAPI target, SkillDex.GetTarget)도 반영합니다:
    //   spread(상대 전체: 열풍·눈보라) ×1.1, field(자신 말고 모두: 지진·파도타기·방전) ×1.15 — 넓게 퍼지는 기술은 멀리
    //   rampage(무작위 상대: 역린·난동) ×0.9, counter(카운터·미러코트) ×0.85 — 몸으로 부딪치는 기술은 가까이
    // 물리 기술은 몸으로 부딪치니 ×0.9, 특수 기술은 멀리서 쏘니 ×1.1. (2026-12-17 조사, docs/research.md)
    public const double RANGE_MUL_MIN = 0.75, RANGE_MUL_MAX = 1.5;

    public static readonly Dictionary<string, double> TargetRange = new()
    {
        ["spread"] = 1.1, ["field"] = 1.15, ["rampage"] = 0.9, ["counter"] = 0.85,
    };

    public static double RangeFor(SurvivalWeapon weapon, string target = "single", SkillCategory category = SkillCategory.Status)
    {
        double baseRange = KindRange.GetValueOrDefault(weapon.Kind, KindRange["bolt"]);
        double mul = weapon.MovePower <= 0 ? 1.15 : 1.2 - (Math.Clamp(weapon.MovePower, 40, 150) - 40) / 110.0 * 0.35;
        if (weapon.Cooldown > 1) mul += 0.15;
        mul *= TargetRange.GetValueOrDefault(target, 1);
        mul *= category switch { SkillCategory.Physical => 0.9, SkillCategory.Special => 1.1, _ => 1 };
        mul = Math.Clamp(mul, RANGE_MUL_MIN, RANGE_MUL_MAX);
        return Math.Round(baseRange * mul, 1);
    }

    // 상태이상: 원작 확률(화염방사 10%, 10만볼트 10%, 오물폭탄 30% 등)은 디펜스에선 적이 많고 금방 지나가 체감이 없어서
    // 2배로 올리고 15~60%로 자릅니다. 확률이 적혀 있지 않은 기술(항상 거는 기술)은 40%.
    public const int AILMENT_CHANCE_MIN = 15, AILMENT_CHANCE_MAX = 60, AILMENT_CHANCE_ALWAYS = 40;

    public static (string Ailment, int Chance) AilmentFor(SkillInfo? skill)
    {
        if (skill is null || skill.Category == SkillCategory.Status) return ("", 0);
        string ailment = skill.Ailment switch
        {
            SkillAilment.Burn => "burn",
            SkillAilment.Poison or SkillAilment.BadPoison => "poison",
            SkillAilment.Paralysis => "paralysis",
            SkillAilment.Freeze => "freeze",
            SkillAilment.Sleep => "sleep",
            _ => "",
        };
        if (ailment == "") return ("", 0);
        int chance = skill.AilmentChance <= 0 ? AILMENT_CHANCE_ALWAYS : Math.Clamp(skill.AilmentChance * 2, AILMENT_CHANCE_MIN, AILMENT_CHANCE_MAX);
        return (ailment, chance);
    }

    public static double Effectiveness(double multiplier) =>
        multiplier == 0 ? EFF_IMMUNE : Math.Clamp(multiplier, EFF_MIN, EFF_MAX);

    public static DefenseResult Clamp(DefenseResult result) => result with
    {
        Wave = Math.Clamp(result.Wave, 0, MAX_WAVE),
        Kills = Math.Clamp(result.Kills, 0, 100000),
        Cleared = result.Cleared && result.Wave >= WAVES,
        BaseMax = Math.Clamp(result.BaseMax, 1, 200),
        BaseHp = Math.Clamp(result.BaseHp, 0, Math.Clamp(result.BaseMax, 1, 200)),
    };

    // 이번 판의 후보 풀: 잡은 종(첫 모습) + 모자라면 스타팅 포켓몬. (종, 내 도감인지)
    // 채울 때는 잡은 종과 첫 타입이 겹치지 않는 스타팅 포켓몬부터 고릅니다.
    public static List<(int SpeciesId, bool Owned)> BuildPool(IEnumerable<int> owned, PokemonDex dex, Random random)
    {
        var pool = owned.Distinct().Select(id => (SpeciesId: id, Owned: true)).ToList();
        if (pool.Count >= MIN_POOL) return pool;

        var ownedTypes = pool.Select(p => dex.Get(p.SpeciesId)?.Type1).ToHashSet();
        var fill = StartingPokemon
            .Where(id => dex.Get(id)?.HasSprite == true && pool.All(p => p.SpeciesId != id))
            .OrderBy(id => ownedTypes.Contains(dex.Get(id)?.Type1) ? 1 : 0)
            .ThenBy(_ => random.Next())
            .Take(MIN_POOL - pool.Count);
        pool.AddRange(fill.Select(id => (id, false)));
        return pool;
    }

    // 풀에서 겹치지 않게 count마리를 뽑습니다. 잡은 종은 OWNED_WEIGHT배 잘 뽑힙니다.
    public static List<(int SpeciesId, bool Owned)> PickTowers(List<(int SpeciesId, bool Owned)> pool, int count, Random random)
    {
        var left = new List<(int SpeciesId, bool Owned)>(pool);
        var picked = new List<(int SpeciesId, bool Owned)>();
        while (picked.Count < count && left.Count > 0)
        {
            double roll = random.NextDouble() * left.Sum(p => p.Owned ? OWNED_WEIGHT : 1);
            int index = 0;
            for (; index < left.Count - 1; index++)
            {
                roll -= left[index].Owned ? OWNED_WEIGHT : 1;
                if (roll <= 0) break;
            }
            picked.Add(left[index]);
            left.RemoveAt(index);
        }
        return picked;
    }
}
