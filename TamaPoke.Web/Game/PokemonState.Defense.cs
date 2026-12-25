using System.Text.Json.Serialization;
using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Game;

// 디펜스: 잡은 포켓몬(모자라면 스타팅 포켓몬)을 경로 옆에 배치해 25웨이브를 막습니다. (DefenseRules, wwwroot/js/defense.js, Components/DefenseLayer.razor)
// 게임 중에는 서바이벌처럼 다른 시간이 멈춥니다.
public sealed partial class PokemonState
{
    [JsonIgnore] public bool IsDefending { get; private set; }
    [JsonIgnore] public bool CanStartDefense => CanStartActivity && Energy >= DefenseRules.MIN_ENERGY;

    // 마지막으로 고른 난이도 (DefenseRules.Levels의 번호)
    public int DefenseDifficulty { get; set; } = DefenseRules.NORMAL;

    // 난이도마다 가장 멀리 간 웨이브 (이 세이브에만 남습니다). DefenseBestWave는 난이도가 생기기 전 기록이고, 보통의 기록으로 칩니다.
    public int[] DefenseBestWaves { get; set; } = [];
    public int DefenseBestWave { get; set; }

    public int DefenseBestOf(int level) =>
        Math.Max(level < DefenseBestWaves.Length ? DefenseBestWaves[level] : 0, level == DefenseRules.NORMAL ? DefenseBestWave : 0);

    // 기록을 남깁니다. 새 최고 기록이면 true. (25웨이브를 막고 계속할 때도 먼저 남겨, 도중에 창을 닫아도 클리어 기록은 남습니다)
    public bool RecordDefense(int level, int wave)
    {
        if (level < 0 || level >= DefenseRules.Levels.Length || wave <= DefenseBestOf(level)) return false;
        var best = new int[DefenseRules.Levels.Length];
        for (int i = 0; i < best.Length; i++) best[i] = DefenseBestOf(i);
        best[level] = wave;
        DefenseBestWaves = best;
        NeedsSave = true;
        return true;
    }

    public bool BeginDefense()
    {
        if (!CanStartDefense) return false;
        IsFeedMenuOpen = false;
        IsPlayMenuOpen = false;
        IsProfileOpen = false;
        IsDefending = true;
        return true;
    }

    public void EndDefense()
    {
        IsDefending = false;
        ResetPosition();
        NeedsSave = true;
    }

    // 결과에 따라 상태를 바꾸고, 받은 내용을 줄마다 돌려줍니다. 새 최고 기록이면 isBest가 true입니다.
    public (List<string> Rewards, bool IsBest) FinishDefense(DefenseResult result, int level)
    {
        result = DefenseRules.Clamp(result);
        bool isBest = RecordDefense(level, result.Wave);

        // 훈련치와 유대감, 피로는 25웨이브까지만 셉니다. (끝없는 웨이브로 오래 버텨도 포켓몬이 바닥나지 않도록)
        int waves = Math.Min(result.Wave, DefenseRules.WAVES);
        int def = waves * 2 / 5; // 25웨이브면 10
        int bond = Math.Min(10, 2 + waves / 3);
        Joy = Clamp100(Joy + 10);
        Energy = Math.Max(5, Energy - (6 + waves / 2));
        TrDef = Math.Min(100, TrDef + def);
        Bond = Clamp100(Bond + bond);

        var rewards = new List<string>();
        if (def > 0) rewards.Add(L.F("web.defense.reward.training", def));
        rewards.Add(L.F("web.survival.reward.bond", bond));

        // 5웨이브마다 볼 상자 하나, 끝없는 웨이브는 10웨이브마다 하나 더. 다 막으면 고급상처약과, 어려운 난이도는 상자를 더 줍니다.
        var rules = DefenseRules.Levels[Math.Clamp(level, 0, DefenseRules.Levels.Length - 1)];
        int boxes = waves / 5 + (result.Wave - waves) / 10 + (result.Cleared ? rules.ClearBoxes : 0);
        if (boxes > 0) rewards.Add(L.F("web.reward.boxes", OpenBoxes(boxes, BallBox)));
        if (result.Cleared) rewards.Add(L.F("web.reward.clear", GiveItems((ItemDex.HyperPotion, 1))));

        // 그날 처음 10웨이브를 막으면 메가스톤 조각 하나, 다 막으면 확률로 하나 더
        if (result.Wave >= DefenseRules.FIRST_BONUS_WAVE && TakeDailyFirst(RankTiers.DEFENSE))
            rewards.Add(L.F("web.defense.reward.first", GiveSureShard(RankTiers.DEFENSE)));
        if (result.Cleared && Random.Shared.Next(100) < rules.ClearShard && GiveDailyShard(RankTiers.DEFENSE) is { } shard) rewards.Add("💎 " + shard);

        rewards.AddRange(ClaimTiers(RankTiers.DEFENSE, DefenseRules.TierValue(result.Wave, level)));
        NeedsSave = true;
        return (rewards, isBest);
    }
}
