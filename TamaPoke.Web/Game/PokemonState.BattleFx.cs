using System.Text.Json.Serialization;
using TamaPoke.Web.Sprites;

namespace TamaPoke.Web.Game;

// 배틀 기술 효과: 기술마다 정한 장면과 움직임(MoveFx)을 배틀 화면의 도트 효과(wwwroot/js/battle-dots.js)로 보여 줍니다.
// 도트 효과를 못 그리면 게임이 원래 쓰던 이펙트(PlayLegacySkillFxAsync)로 진행합니다.
public sealed partial class PokemonState
{
    // 공격 한 번을 준비합니다. (배틀 화면이 붙여 줌)
    // (상대가 쓰는지, 모습, 타입) → [모션을 시작할 때, 맞는 순간, 모션 길이] (지금부터 ms). 못 그리면 null
    [JsonIgnore] public Func<bool, MoveLook, string, Task<double[]?>>? BattleAttackFx { get; set; }

    // 장면 하나를 틉니다. (배틀 화면이 붙여 줌) (장면, 타입, 상대 쪽인지, 몇 ms 뒤에) → 끝날 때까지 ms. 못 그리면 -1
    [JsonIgnore] public Func<string, string, bool, int, Task<double>>? BattleSceneFx { get; set; }

    private const double MOTION_MS = 500, MAX_MOTION_MS = 1000;
    private const double STATUS_MOTION_MS = 30 * LOOP_TICK_MS; // 변화 기술

    private static string FxType(SkillInfo skill) => skill.Type.ToString().ToLowerInvariant();

    // 공격 한 번: 모션과 효과를 함께 틀고, 맞는 순간에 돌아옵니다. (이어서 체력이 깎이고 맞은 쪽이 움찔합니다)
    private async Task PlayAttackFxAsync(SkillInfo skill, int hits, bool targetIsEnemy)
    {
        var look = MoveFx.For(skill, hits);
        if (BattleAttackFx is not null && await BattleAttackFx(!targetIsEnemy, look, FxType(skill)) is [var motionAt, var hitAt, var length])
        {
            await Task.Delay((int)motionAt);
            // 연속 공격은 다음 타격 전에 모션이 끝나야 처음부터 다시 재생됩니다.
            PlayUserMotion(look.Motion, Math.Min(length, hits > 1 ? MOTION_MS : MAX_MOTION_MS), userIsPlayer: targetIsEnemy);
            await Task.Delay((int)(hitAt - motionAt));
            return;
        }
        PlayUserMotion(look.Dash == "" ? look.Motion : PokemonAnim.ATTACK, MOTION_MS, userIsPlayer: targetIsEnemy);
        await PlayLegacySkillFxAsync(skill, targetIsEnemy);
    }

    private void PlayUserMotion(int action, double ms, bool userIsPlayer)
    {
        if (userIsPlayer) { PlayTempAction(action, ms); return; }
        _enemyTempActionTimer = (int)Math.Ceiling(ms / LOOP_TICK_MS);
        UpdateEnemyAnimation(action);
    }

    // 장면을 틀고 끝날 때까지 기다립니다. 못 그리면 false. onStart: 장면이 시작될 때 할 일 (끝날 때까지 ms를 받음)
    private async Task<bool> PlaySceneAsync(string scene, string type, bool atEnemy, int delayMs = 0, Action<double>? onStart = null)
    {
        double endMs = BattleSceneFx is null ? -1 : await BattleSceneFx(scene, type, atEnemy, delayMs);
        if (endMs < 0) return false;
        onStart?.Invoke(endMs);
        await Task.Delay((int)endMs);
        return true;
    }

    // 변화 기술: 자기를 지키거나 회복하거나 능력을 올리는 기술은 쓴 쪽에, 나머지는 상대 쪽에 보입니다. 보여 줬으면 true
    private async Task<bool> PlayStatusMoveFxAsync(SkillInfo skill, bool userIsPlayer)
    {
        var look = MoveFx.For(skill);
        void Move(double ms) => PlayUserMotion(look.Motion, ms, userIsPlayer);
        // 능력을 올리는 장면은 가만히 서 있는 몸에 맞춰 그리므로, 자리를 잰 뒤 장면과 함께 움직입니다.
        if (!look.WithScene) Move(STATUS_MOTION_MS);
        // 노말 타입은 회색이라 회복은 초록, 방어는 하늘색으로 보여 줍니다.
        string color = (look.Scene, skill.Type) switch
        {
            ("heal", PokemonType.Normal) => "grass",
            ("guard", PokemonType.Normal) => "ice",
            _ => FxType(skill),
        };
        return look.Scene != "" && await PlaySceneAsync(look.Scene, color, atEnemy: look.OnUser != userIsPlayer, onStart: look.WithScene ? Move : null);
    }

    // 맞는 순간: 맞은 쪽이 밀려나고, 세게 맞으면 화면이 흔들리고, 급소면 큰 별이 하나 더 터집니다.
    private const double PUSH_PX = 9, SPECIAL_PUSH_PX = 5;
    private const int HEAVY_POWER = 100;

    private void PlayHitFx(SkillInfo skill, bool targetIsEnemy, bool crit, double typeMultiplier)
    {
        Push(targetIsEnemy, skill.Category == SkillCategory.Special ? SPECIAL_PUSH_PX : PUSH_PX);
        if (crit || typeMultiplier > 1 || skill.Power >= HEAVY_POWER) Shake(crit ? 320 : 220);
        if (crit) _ = PlaySceneAsync("crit", FxType(skill), targetIsEnemy);
    }

    private async Task PlayStatFxAsync(bool rose, bool targetIsEnemy)
    {
        if (await PlaySceneAsync(rose ? "up" : "down", rose ? "statup" : "statdown", targetIsEnemy)) return;
        await PlayBurstAsync(rose ? "fx_stat_up.png" : "fx_stat_down.png", targetIsEnemy);
    }

    // 기 모으기(솔라빔처럼 한 턴 모으는 기술)
    private async Task PlayChargeFxAsync(SkillInfo skill, bool userIsPlayer)
    {
        if (await PlaySceneAsync("charge", FxType(skill), atEnemy: !userIsPlayer)) return;
        for (int i = 0; i < CHARGE_FX_LOOPS; i++) await PlayBurstAsync($"fx_charge_{FxType(skill)}.png", targetIsEnemy: !userIsPlayer);
    }
}
