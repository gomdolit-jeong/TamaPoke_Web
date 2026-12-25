using System.Text.Json.Serialization;
using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Game;

// 오늘 받은 보상의 횟수. 날짜가 바뀌면 비웁니다.
public sealed class DailyRewards
{
    public DateOnly Date { get; set; }
    public Dictionary<string, int> Counts { get; set; } = [];
}

// 이번 주(ArenaRules.SeasonKey)에 받은 등급 보상: 놀이마다 받은 가장 높은 등급 (RankTier의 번호)
public sealed class WeeklyTiers
{
    public string Season { get; set; } = "";
    public Dictionary<string, int> Claimed { get; set; } = [];
}

// 놀이 보상의 하루 상한과 주간 등급 보상. 한 놀이만 되풀이하기보다 여러 놀이를 조금씩 하는 편이 낫게 정했습니다. (docs/research.md 2026-12-25)
// 알을 새로 받아도(PrepareNewEgg) 가방처럼 그대로 남습니다.
public sealed partial class PokemonState
{
    public const int DAILY_SHARDS = 3;        // 놀이마다 하루에 얻는 메가스톤 조각 (산책, 체육관 첫 승, 등급 보상은 따로)
    public const int DAILY_GYM_REMATCHES = 3; // 고급상처약과 조각을 주는 체육관 재도전
    public const int DAILY_ARENA_WINS = 5;    // 상자를 주는 대전 승리

    private const string GYM = "gym", WILD = "wild";

    // 상자 하나에서 나오는 물건과 무게 (대전·서바이벌·미니게임)
    private static readonly (string Item, int Weight)[] PotionBox =
        [(ItemDex.Potion, 55), (ItemDex.MonsterBall, 25), (ItemDex.SuperPotion, 15), (ItemDex.HyperPotion, 5)];

    // 볼이 많이 나오는 상자 (디펜스): 상처약이 잘 나오는 서바이벌과 서로 채워 줍니다.
    private static readonly (string Item, int Weight)[] BallBox =
        [(ItemDex.MonsterBall, 60), (ItemDex.Potion, 20), (ItemDex.SuperPotion, 14), (ItemDex.HyperPotion, 6)];

    // 저장되는 값
    public DailyRewards Daily { get; set; } = new();
    public WeeklyTiers Weekly { get; set; } = new();

    // 메가링이 있고 모을 스톤이 남았는지. 아니면 꼭 주기로 한 조각은 고급상처약으로 바꿔 줍니다.
    [JsonIgnore] public bool CanGetShards => HasMegaRing && Megas.CollectibleStones().Any(s => !HasMegaStone(s.StoneId));

    // 오늘 안내에 쓰는 이름 (조각을 받을 수 없으면 대신 받는 물건)
    [JsonIgnore] public string ShardRewardName => L.T(CanGetShards ? "item.mega_shard.name" : $"item.{ItemDex.HyperPotion}.name");

    // 오늘 횟수. 시계를 되돌려 다시 받지 못하게 날짜는 앞으로만 갑니다. (시계가 이틀 넘게 앞서 있던 세이브는 횟수를 둔 채 오늘로 맞춤)
    private Dictionary<string, int> TodayCounts()
    {
        var today = DateOnly.FromDateTime(DateTime.Now);
        if (today > Daily.Date) Daily = new DailyRewards { Date = today };
        else if (today < Daily.Date.AddDays(-1)) Daily.Date = today;
        return Daily.Counts;
    }

    // 하루 limit번 가운데 오늘 남은 횟수
    public int DailyLeft(string key, int limit) => Math.Max(0, limit - TodayCounts().GetValueOrDefault(key));

    // 남은 횟수가 있으면 하나 쓰고 true
    private bool TakeDaily(string key, int limit)
    {
        if (DailyLeft(key, limit) == 0) return false;
        Daily.Counts[key] = Daily.Counts.GetValueOrDefault(key) + 1;
        NeedsSave = true;
        return true;
    }

    // 체육관 재도전과 대전 승리의 보상이 오늘 몇 번 남았는지 (화면 안내용)
    [JsonIgnore] public int GymRewardsLeft => DailyLeft(GYM, DAILY_GYM_REMATCHES);
    [JsonIgnore] public int ArenaBoxesLeft => DailyLeft(RankTiers.ARENA, DAILY_ARENA_WINS);

    // 놀이마다 하루 첫 고비에 주는 조각을 오늘 아직 받을 수 있는지 (대전 첫 승, 서바이벌 5분, 디펜스 10웨이브)
    public bool HasDailyFirst(string game) => DailyLeft($"first.{game}", 1) > 0;
    private bool TakeDailyFirst(string game) => TakeDaily($"first.{game}", 1);

    // 그 안내 한 줄 (도전하는 화면)
    public string DailyFirstText(string game) => HasDailyFirst(game) ? "💎 " + L.F($"web.today.{game}", ShardRewardName) : "✓ " + L.T("web.today.done");

    // 미니게임의 오늘 첫 판 상자가 남았는지
    public bool HasGameGift(MiniGame game) => DailyLeft($"game.{game}", 1) > 0;

    // 놀이에서 얻는 메가스톤 조각 하나. 하루 상한을 다 채웠거나 받을 수 없으면 null입니다.
    private string? GiveDailyShard(string game)
    {
        if (DailyLeft($"shard.{game}", DAILY_SHARDS) == 0 || GiveMegaShards(1) is not { } message) return null;
        TakeDaily($"shard.{game}", DAILY_SHARDS);
        return message;
    }

    // 꼭 주기로 한 조각. 받을 수 없으면 고급상처약을 줍니다.
    private string GiveSureShard(string game) => GiveDailyShard(game) ?? GiveItems((ItemDex.HyperPotion, 1));

    // 물건을 주고 "몬스터볼 3개, 상처약 2개"처럼 한 줄로 돌려줍니다.
    private string GiveItems(params (string Item, int Count)[] items)
    {
        foreach (var (item, count) in items) AddItem(item, count);
        return string.Join(", ", items.Select(i => L.F("web.reward.count", L.T($"item.{i.Item}.name"), i.Count)));
    }

    // 상자를 count개 열어 나온 물건을 종류마다 묶어 줍니다.
    private string OpenBoxes(int count, (string Item, int Weight)[] table)
    {
        var found = Enumerable.Range(0, count).Select(_ => PickItem(table)).ToList();
        return GiveItems([.. ItemDex.All.Select(i => (i.Id, Count: found.Count(id => id == i.Id))).Where(i => i.Count > 0)]);
    }

    private static string PickItem((string Item, int Weight)[] table)
    {
        int roll = Random.Shared.Next(table.Sum(x => x.Weight));
        foreach (var (item, weight) in table)
        {
            if (roll < weight) return item;
            roll -= weight;
        }
        return table[^1].Item;
    }

    // --- 주간 등급 ---

    // 이번 주에 이 놀이에서 닿은 등급
    public RankTier WeeklyTierOf(string game) =>
        Weekly.Season == ArenaRules.SeasonKey(DateTime.UtcNow) ? (RankTier)Weekly.Claimed.GetValueOrDefault(game) : RankTier.None;

    // 이번 주에 처음 닿은 등급의 보상을 줍니다. (한 번에 여러 등급을 넘었으면 모아서) 받은 내용을 줄마다 돌려줍니다.
    private List<string> ClaimTiers(string game, int value)
    {
        string season = ArenaRules.SeasonKey(DateTime.UtcNow);
        if (Weekly.Season != season) Weekly = new WeeklyTiers { Season = season };

        var claimed = (RankTier)Weekly.Claimed.GetValueOrDefault(game);
        var reached = RankTiers.Of(game, value);
        if (reached <= claimed) return [];
        Weekly.Claimed[game] = (int)reached;
        NeedsSave = true;

        var gained = RankTiers.All.Where(t => t > claimed && t <= reached).Select(RankTiers.RewardOf).ToList();
        var items = gained.GroupBy(r => r.Potion).Select(g => (g.Key, g.Sum(r => r.Potions))).Prepend((ItemDex.MonsterBall, gained.Sum(r => r.Balls)));
        var lines = new List<string> { L.F("web.tier.reached", RankTiers.Name(reached), GiveItems([.. items])) };

        int shards = gained.Sum(r => r.Shards);
        if (shards > 0) lines.Add(GiveMegaShards(shards) ?? GiveItems((ItemDex.HyperPotion, shards)));
        return lines;
    }
}
