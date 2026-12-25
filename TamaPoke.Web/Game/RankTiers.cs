using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Game;

// 순위표의 등급. 등수가 아니라 점수로 정하므로, 하는 사람이 적은 주에도 뜻이 같습니다. (이름은 lang의 web.tier.{번호})
public enum RankTier { None, Monster, Great, Ultra, Master }

// 등급에 닿으면 한 주에 한 번 주는 보상
public sealed record TierReward(int Balls, string Potion, int Potions, int Shards);

public static class RankTiers
{
    public const string ARENA = "arena", SURVIVAL = "survival", DEFENSE = "defense";

    public static readonly RankTier[] All = [RankTier.Monster, RankTier.Great, RankTier.Ultra, RankTier.Master];

    // 등급에 닿는 점수. 대전: 순위 점수, 서바이벌: 버틴 초 × (5 + 저주), 디펜스: 웨이브 × 난이도 배수(DefenseLevel.Rank)
    // 봇으로 잰 도달률(%): 서바이벌 한 판(저주 0) 100·88·81·33, 디펜스 한 판(보통) 100·93·51·25,
    // 대전 한 주 20판(Lv.50, 훈련 50, 비슷한 상대와만) 93·83·60·23 (2026-12-25, docs/research.md)
    private static readonly Dictionary<string, int[]> Cuts = new()
    {
        [ARENA] = [1030, 1080, 1150, 1230],
        [SURVIVAL] = [900, 1800, 3000, 6000],
        [DEFENSE] = [100, 300, 500, 700],
    };

    private static readonly TierReward[] Rewards =
    [
        new(3, ItemDex.Potion, 2, 0),
        new(5, ItemDex.SuperPotion, 2, 0),
        new(5, ItemDex.HyperPotion, 2, 1),
        new(10, ItemDex.HyperPotion, 3, 2),
    ];

    public static RankTier Of(string game, int value) => (RankTier)Cuts[game].Count(cut => value >= cut);

    public static int CutOf(string game, RankTier tier) => Cuts[game][(int)tier - 1];

    public static TierReward RewardOf(RankTier tier) => Rewards[(int)tier - 1];

    public static string Name(RankTier tier) => L.T($"web.tier.{(int)tier}");

    // 등급 테두리와 공 그림 (css의 .tier-1 ~ .tier-4)
    public static string Css(RankTier tier) => tier == RankTier.None ? "" : $"tier-{(int)tier}";

    // 순위표 한 줄의 테두리: 1위는 왕관과 금색(.tier-first), 나머지는 등급
    public static string RowCss(string game, IRankEntry entry, int? place) =>
        place == 1 && entry.HasPlayed ? "tier-first" : Css(Of(game, entry.TierValue));

    // 1~3위는 메달, 순위표 밖이면 "-"
    public static string PlaceText(int? place) => place switch { 1 => "🥇", 2 => "🥈", 3 => "🥉", int n => n.ToString(), null => "-" };
}
