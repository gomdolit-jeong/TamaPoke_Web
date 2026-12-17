using System.Text.Json.Serialization;
using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Game;

// 디펜스: 잡은 포켓몬(모자라면 스타팅 포켓몬)을 경로 옆에 배치해 20웨이브를 막습니다. (DefenseRules, wwwroot/js/defense.js, Components/DefenseLayer.razor)
// 게임 중에는 서바이벌처럼 다른 시간이 멈춥니다.
public sealed partial class PokemonState
{
    [JsonIgnore] public bool IsDefending { get; private set; }
    [JsonIgnore] public bool CanStartDefense => CanStartActivity && Energy >= DefenseRules.MIN_ENERGY;

    // 지금까지 가장 멀리 간 웨이브 (이 세이브에만 남습니다)
    public int DefenseBestWave { get; set; }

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
    // 1단계: 아이템 보상은 아직 없습니다. (설계 문서 10장의 포획 보상 등은 정한 뒤에)
    public (List<string> Rewards, bool IsBest) FinishDefense(DefenseResult result)
    {
        result = DefenseRules.Clamp(result);
        bool isBest = result.Wave > DefenseBestWave;
        if (isBest) DefenseBestWave = result.Wave;

        int bond = Math.Min(10, 2 + result.Wave / 3);
        Joy = Clamp100(Joy + 10);
        Energy = Math.Max(5, Energy - (6 + result.Wave / 2));
        Bond = Clamp100(Bond + bond);

        NeedsSave = true;
        return ([L.F("web.survival.reward.bond", bond)], isBest);
    }
}
