using System.Text.Json.Serialization;
using TamaPoke.Web.Sprites;
using TamaPoke.Web.Utils;

namespace TamaPoke.Web.Game;

public sealed class PokemonGene
{
    public int HpGene { get; set; }
    public int AtkGene { get; set; }
    public int DefGene { get; set; }
    public int SpeGene { get; set; }
}

public sealed record ItemDefinition(string Id, bool IsBall, int HealPercent, string Icon);

public static class ItemDex
{
    public const string MonsterBall = "monsterball";
    public const string Potion = "potion";
    public const string SuperPotion = "super_potion";
    public const string HyperPotion = "hyper_potion";

    public static readonly ItemDefinition[] All =
    [
        new(MonsterBall, true, 0, "item_monsterball.png"),
        new(Potion, false, 15, "item_potion.png"),
        new(SuperPotion, false, 30, "item_super_potion.png"),
        new(HyperPotion, false, 50, "item_hyper_potion.png"),
    ];
}

// 지금 화면에 그릴 기술 이펙트 한 장면 (시트 안의 프레임 번호와 게임판 좌표)
public sealed record BattleFxFrame(string Image, int FrameCount, int Frame, double X, double Y, double Size, bool Flipped);

// 배틀 화면 상태와 시작, 포획, 보상. 턴 진행은 PokemonState.BattleTurns.cs입니다. (PC판에서 옮김)
public sealed partial class PokemonState
{
    private const int BATTLE_PLAYER_ROW = 3; // 내 포켓몬: 뒷모습으로 상대(오른쪽 위)를 바라봄
    private const int BATTLE_ENEMY_ROW = 7;  // 상대 포켓몬: 앞모습으로 나(왼쪽 아래)를 바라봄
    private const int AUTO_ENCOUNTER_TIMEOUT_SECONDS = 60; // 대기 중 저절로 시작된 배틀은 1분 동안 조작이 없으면 자동 도망
    private const int WILD_ENCOUNTER_PER_10000 = 3;
    private const int WILD_SHINY_CHANCE_PERCENT = 1;

    // 게임판 좌표 (PC판 BattleView와 같음)
    private const double ENEMY_CENTER_X = 214, ENEMY_CENTER_Y = 90, PLAYER_CENTER_X = 80, PLAYER_CENTER_Y = 139;
    private const double BATTLE_AREA_HEIGHT = 173;
    private const int FX_FRAME_MS = 80, SHOT_STEP_MS = 35, SHOT_STEPS = 9, SHOT_FRAME_EVERY = 2, CHARGE_FX_LOOPS = 4;
    private const double ENEMY_FX_SCALE = 2, PLAYER_FX_SCALE = 3, SHOT_SCALE = 2;
    private const int BURST_SIZE = 32, SHOT_SIZE = 16, BURST_FRAMES = 4, SHOT_FRAMES = 2;

    // 저장되는 값
    public int TrAtk { get; set; }
    public int TrDef { get; set; }
    public PokemonGene Genes { get; set; } = new();
    public int[] Skills { get; set; } = new int[4];
    public int SkillAskedLevel { get; set; } // 기술 배우기 창에 마지막으로 답한 레벨. 같은 레벨에서는 다시 묻지 않습니다.
    public List<PartyMember> Party { get; set; } = [];
    public Dictionary<string, int> Items { get; set; } = new()
    {
        [ItemDex.MonsterBall] = 5, [ItemDex.Potion] = 1, [ItemDex.SuperPotion] = 1, [ItemDex.HyperPotion] = 1,
    };

    [JsonIgnore] public SkillDex SkillBook { get; set; } = null!;

    private int _goodTicks;
    private bool _isCounterReady;
    private int _playerAilmentTurns, _playerBadPoisonTurnCount, _enemyAilmentTurns, _enemyBadPoisonTurnCount;
    private int _battleSerial;
    private bool _battleAttended;
    private SkillInfo? _skillToLearn;
    private int _enemyTempActionId = PokemonAnim.IDLE;
    private int _enemyTempActionTimer;
    private double _enemyTickMs;

    [JsonIgnore] public bool IsBattleOpen { get; private set; }
    [JsonIgnore] public bool IsDefeatedFadeOut { get; private set; }
    [JsonIgnore] public bool IsPlayerTurn { get; private set; } = true;
    [JsonIgnore] public bool IsBattleResolved { get; private set; }
    [JsonIgnore] public bool IsCatchOffered { get; private set; }
    [JsonIgnore] public bool IsAttackMenuOpen { get; set; }
    [JsonIgnore] public bool IsBattleInventoryOpen { get; set; }
    [JsonIgnore] public bool IsEnemyVisible { get; private set; } = true;
    [JsonIgnore] public bool IsPlayerVisible { get; private set; } = true;
    [JsonIgnore] public int EnemySpeciesId { get; private set; } = 1;
    [JsonIgnore] public int EnemyLevel { get; private set; } = 1;
    [JsonIgnore] public int PlayerHp { get; private set; } = 100;
    [JsonIgnore] public int PlayerMaxHp { get; private set; } = 100;
    [JsonIgnore] public int EnemyHp { get; private set; } = 100;
    [JsonIgnore] public int EnemyMaxHp { get; private set; } = 100;
    [JsonIgnore] public bool IsPlayerTakingDamage { get; private set; }
    [JsonIgnore] public bool IsEnemyTakingDamage { get; private set; }
    [JsonIgnore] public string BattleMessage { get; set; } = "";
    [JsonIgnore] public int[] EnemySkills { get; } = new int[4];
    [JsonIgnore] public SkillAilment PlayerAilment { get; private set; }
    [JsonIgnore] public SkillAilment EnemyAilment { get; private set; }
    [JsonIgnore] public bool IsPlayerAilmentFlash { get; private set; }
    [JsonIgnore] public bool IsEnemyAilmentFlash { get; private set; }
    [JsonIgnore] public bool IsEnemyFemale { get; private set; }
    [JsonIgnore] public bool IsEnemyGenderless { get; private set; }
    [JsonIgnore] public bool IsSkillLearnMenuOpen { get; private set; }
    [JsonIgnore] public bool IsSkillReplaceMenuOpen { get; private set; }
    [JsonIgnore] public SkillInfo? RecommendedSkill1 { get; private set; }
    [JsonIgnore] public SkillInfo? RecommendedSkill2 { get; private set; }
    [JsonIgnore] public BattleFxFrame? BattleFx { get; private set; }

    // 화면 흔들림과 맞은 쪽 밀림에 쓰는 배틀 시계 (Update에서 진행)
    private double _battleMs;
    [JsonIgnore] public bool IsBattleShaking => _battleMs < _shakeUntilMs;
    private double _shakeUntilMs;
    private const double PUSH_OUT_MS = 60, PUSH_BACK_MS = 320;

    // 맞은 쪽이 밀려났다가 돌아오는 거리 (배틀 화면 px). 배틀 화면이 스프라이트를 이만큼 옮겨 그립니다.
    [JsonIgnore] public (double X, double Y) EnemyPush => PushAt(_enemyPush);
    [JsonIgnore] public (double X, double Y) PlayerPush => PushAt(_playerPush);
    private (double Dx, double Dy, double StartMs) _enemyPush, _playerPush;

    private (double X, double Y) PushAt((double Dx, double Dy, double StartMs) push)
    {
        double t = _battleMs - push.StartMs;
        if (push.StartMs <= 0 || t < 0 || t > PUSH_OUT_MS + PUSH_BACK_MS) return (0, 0);
        double k = t < PUSH_OUT_MS ? t / PUSH_OUT_MS : 1 - (t - PUSH_OUT_MS) / PUSH_BACK_MS;
        k = k * k * (3 - 2 * k);
        return (push.Dx * k, push.Dy * k);
    }

    private void Shake(double ms) => _shakeUntilMs = Math.Max(_shakeUntilMs, _battleMs + ms);

    // 맞은 쪽을 쓴 쪽 반대 방향으로 px만큼 밀어냅니다.
    private void Push(bool targetIsEnemy, double px)
    {
        var (fx, fy) = FxCenter(!targetIsEnemy);
        var (tx, ty) = FxCenter(targetIsEnemy);
        double dx = tx - fx, dy = ty - fy, dist = Math.Sqrt(dx * dx + dy * dy);
        var push = (dx / dist * px, dy / dist * px, _battleMs);
        if (targetIsEnemy) _enemyPush = push; else _playerPush = push;
    }
    [JsonIgnore] public bool IsBallVisible { get; private set; }
    [JsonIgnore] public bool IsBallWobbling { get; private set; }

    [JsonIgnore] public string Name => Dex.GetName(SpeciesId, L.Language);
    [JsonIgnore] public string EnemyName => Dex.GetName(EnemySpeciesId, L.Language);
    [JsonIgnore] public string EnemySpritePath => Dex.SpritePath(EnemySpeciesId, _enemyForm);
    [JsonIgnore] public string EnemyBasePath => $"{EnemySpeciesId:D4}";
    [JsonIgnore] public bool IsEnemyShiny { get; private set; }
    [JsonIgnore] private string EnemyBattleName => IsGymBattle || IsArenaBattle ? EnemyName : L.F("battle.wildName", EnemyName);
    [JsonIgnore] public int EnemyCurrentAction => _enemyTempActionId is PokemonAnim.FAINT or PokemonAnim.FAINTED || _enemyTempActionTimer > 0 ? _enemyTempActionId : PokemonAnim.IDLE;
    [JsonIgnore] public int EnemyRow => BATTLE_ENEMY_ROW;
    [JsonIgnore] public bool IsMainMenuVisible => !IsCatchOffered && !IsBattleResolved && !IsAttackMenuOpen && !IsBattleInventoryOpen && IsPlayerTurn;
    [JsonIgnore] public bool IsAttackMenuVisible => !IsCatchOffered && !IsBattleResolved && IsAttackMenuOpen && !IsBattleInventoryOpen && IsPlayerTurn;
    [JsonIgnore] public bool IsBagVisible => !IsCatchOffered && !IsBattleResolved && IsBattleInventoryOpen && IsPlayerTurn;
    [JsonIgnore] public IEnumerable<SkillInfo> CurrentSkills => Skills.Where(id => id != 0).Select(SkillBook.GetSkill).OfType<SkillInfo>();
    [JsonIgnore] public int SkillCount => Skills.Count(s => s != 0);

    public bool KnowsSkill(int skillId) => skillId != 0 && Array.Exists(Skills, s => s == skillId);

    private string _enemyForm = "";
    private PokemonInfo? MyBaseInfo => ActiveMegaForm?.ToPokemonInfo() ?? Dex.Get(SpeciesId); // 종족값은 폼이 달라도 그대로
    private PokemonInfo? MyBattleInfo
    {
        get
        {
            if (ActiveMegaForm?.ToPokemonInfo() is { } mega) return WithBattleTypes(mega, mega.Type1, mega.Type2, _playerLostTypes);
            var (type1, type2) = Dex.GetFormTypes(SpeciesId, SpriteForm);
            return WithBattleTypes(Dex.Get(SpeciesId), type1, type2, _playerLostTypes);
        }
    }
    // 야생은 유전자 15, 관장은 유전자 31 (체력과 같은 값. 관장 보정 ×1.1은 쓰는 쪽에서 곱합니다)
    private int WildStat(int? baseStat) =>
        BattleCalculator.Stat(baseStat ?? 50, IsGymBattle ? BattleCalculator.GYM_GENE : BattleCalculator.WILD_GENE, EnemyLevel);

    private int CombatMaxHp => BattleCalculator.MaxHp(MyBaseInfo?.BaseHp ?? 50, BattleGene(Genes.HpGene) + TrDef / 4, BattleLevel);
    private int CombatAtk => BattleCalculator.Stat(MyBaseInfo?.BaseAtk ?? 50, BattleGene(Genes.AtkGene) + TrAtk / 4, BattleLevel);
    private int CombatDef => BattleCalculator.Stat(MyBaseInfo?.BaseDef ?? 50, BattleGene(Genes.DefGene) + TrDef / 4, BattleLevel);
    private int CombatSpeed => BattleCalculator.Stat(MyBaseInfo?.BaseSpeed ?? 50, BattleGene(Genes.SpeGene) + TrSpeed / 4, BattleLevel);
    private int CombatSpAtk => BattleCalculator.Stat(MyBaseInfo?.BaseSpA ?? 50, BattleGene(Genes.AtkGene) - 80, BattleLevel) + TrAtk;
    private int CombatSpDef => BattleCalculator.Stat(MyBaseInfo?.BaseSpD ?? 50, BattleGene(Genes.DefGene) - 80, BattleLevel) + TrDef / 2;

    private void PlayBattleMotion(int action, int loopTicks) => PlayTempAction(action, loopTicks * LOOP_TICK_MS);

    private void UpdateEnemyAnimation(int action) => _enemyTempActionId = action;

    private const int HIT_MOTION_TICKS = 15;
    private const int FAINT_HOLD_TICKS = 9999; // 내 포켓몬: 패배 후 배틀이 닫힐 때까지

    // 맞은 쪽 모션: 쓰러졌으면 기절 모션을 재생하고 마지막 장면에서 멈춥니다.
    private void PlayHitMotion(bool targetIsEnemy)
    {
        bool fainted = (targetIsEnemy ? EnemyHp : PlayerHp) <= 0;
        int motion = fainted ? PokemonAnim.FAINT : PokemonAnim.HURT;
        if (targetIsEnemy)
        {
            if (_enemyTempActionId == PokemonAnim.FAINT) return; // 이미 쓰러진 모션 중이면 연기도 다시 내지 않음
            if (fainted) _ = PlaySceneAsync("poof", "normal", atEnemy: true, delayMs: 600); // 상대가 쓰러지면 연기
            _enemyTempActionTimer = fainted ? 0 : HIT_MOTION_TICKS;
            UpdateEnemyAnimation(motion);
        }
        else
        {
            if (_tempActionMs > 0 && _tempAction == PokemonAnim.FAINT) return;
            PlayBattleMotion(motion, fainted ? FAINT_HOLD_TICKS : HIT_MOTION_TICKS);
        }
    }

    private void UpdateEnemyMotion(double ms)
    {
        _enemyTickMs += ms;
        while (_enemyTickMs >= LOOP_TICK_MS)
        {
            _enemyTickMs -= LOOP_TICK_MS;
            if (_enemyTempActionTimer > 0) _enemyTempActionTimer--;
        }
    }

    private void BeginBattleSession()
    {
        _battleSerial++;
        _battleAttended = false;
        ResetStatStages();
    }

    private void MarkBattleAttended() => _battleAttended = true;

    private async void FleeIfUnattendedAsync(int serial)
    {
        await Task.Delay(AUTO_ENCOUNTER_TIMEOUT_SECONDS * 1000);
        if (serial != _battleSerial || !IsBattleOpen || _battleAttended || !IsPlayerTurn || IsBattleResolved) return;

        IsPlayerTurn = false;
        BattleMessage = L.T("battle.autoFled");
        await Task.Delay(2000);
        if (serial != _battleSerial) return;
        CloseBattle();
        IsPlayerTurn = true;
    }

    // autoEncounter: 대기 중 저절로 시작된 배틀 (1분 동안 조작이 없으면 자동 도망)
    public async void StartWildBattle(bool autoEncounter = false)
    {
        if (!CanStartActivity) return;
        BeginBattleSession();
        PrepareBattleScreen();
        if (autoEncounter) Notify(L.T("notify.wild.title"), "⚔️");

        EnemySpeciesId = Dex.PickWildSpecies(Settings.SelectedGenerations);
        EnemyLevel = Math.Max(1, Level + Random.Shared.Next(-2, 3));
        PlayerMaxHp = CombatMaxHp;
        PlayerHp = PlayerMaxHp;
        (IsEnemyGenderless, IsEnemyFemale) = Dex.RollGender(EnemySpeciesId);
        IsEnemyShiny = Random.Shared.Next(100) < WILD_SHINY_CHANCE_PERCENT;
        _enemyForm = Dex.ApplyVariants(EnemySpeciesId, Dex.PickBaseForm(EnemySpeciesId), IsEnemyShiny, IsEnemyFemale);

        EnemyMaxHp = BattleCalculator.MaxHp(Dex.Get(EnemySpeciesId)?.BaseHp ?? 50, BattleCalculator.WILD_GENE, EnemyLevel);
        EnemyHp = EnemyMaxHp;

        GenerateEnemySkills();
        _enemyTempActionTimer = 0;
        UpdateEnemyAnimation(PokemonAnim.IDLE);

        IsBattleOpen = true;
        IsPlayerTurn = false;
        BattleMessage = L.F(IsEnemyShiny ? "battle.appear.shiny" : "battle.appear", EnemyName);

        await Task.Delay(1500);
        BattleMessage = L.T("battle.choose");
        IsPlayerTurn = true;

        if (autoEncounter) FleeIfUnattendedAsync(_battleSerial);
    }

    private void PrepareBattleScreen()
    {
        IsFeedMenuOpen = false;
        IsPlayMenuOpen = false;
        IsProfileOpen = false;
        _isCounterReady = false;
        IsBattleResolved = false;
        IsCatchOffered = false;
        IsAttackMenuOpen = false;
        IsBattleInventoryOpen = false;
        IsEnemyVisible = true;
        IsSkillLearnMenuOpen = false;
        IsSkillReplaceMenuOpen = false;
        IsGymBattle = false;
        ArenaFoe = null;
        ResetMegaForBattle();
        ResetPosition();

        PlayerAilment = SkillAilment.None; _playerAilmentTurns = 0; _playerBadPoisonTurnCount = 0;
        EnemyAilment = SkillAilment.None; _enemyAilmentTurns = 0; _enemyBadPoisonTurnCount = 0;
    }

    public void CloseBattle()
    {
        if (_tempAction == PokemonAnim.FAINT) PlayTempAction(PokemonAnim.IDLE, 0);
        ResetMegaForBattle();
        IsGymBattle = false;
        ArenaFoe = null;
        IsBattleOpen = false;
        BattleMessage = "";
        BattleFx = null;
        _enemyPush = _playerPush = default;
        IsBallVisible = false;
        NeedsSave = true;
    }

    // 예전 이펙트 (도트 효과를 못 그릴 때): 특수 기술은 쓴 쪽에서 날아가서 터지고, 나머지는 맞는 쪽에서 바로 터집니다.
    private async Task PlayLegacySkillFxAsync(SkillInfo skill, bool targetIsEnemy)
    {
        string type = skill.Type.ToString().ToLowerInvariant();
        if (skill.Category == SkillCategory.Special)
        {
            var (fromX, fromY) = FxCenter(!targetIsEnemy);
            var (toX, toY) = FxCenter(targetIsEnemy);
            for (int i = 0; i <= SHOT_STEPS; i++)
            {
                double t = (double)i / SHOT_STEPS;
                ShowFx($"fx_shot_{type}.png", SHOT_FRAMES, i / SHOT_FRAME_EVERY % SHOT_FRAMES,
                    fromX + (toX - fromX) * t, fromY + (toY - fromY) * t, SHOT_SIZE * SHOT_SCALE, targetIsEnemy);
                await Task.Delay(SHOT_STEP_MS);
            }
        }
        await PlayBurstAsync($"fx_skill_{type}.png", targetIsEnemy);
    }

    private async Task PlayBurstAsync(string image, bool targetIsEnemy)
    {
        var (x, y) = FxCenter(targetIsEnemy);
        double size = BURST_SIZE * (targetIsEnemy ? ENEMY_FX_SCALE : PLAYER_FX_SCALE);
        for (int frame = 0; frame < BURST_FRAMES; frame++)
        {
            ShowFx(image, BURST_FRAMES, frame, x, y, size, targetIsEnemy);
            await Task.Delay(FX_FRAME_MS);
        }
        BattleFx = null;
    }

    private static (double X, double Y) FxCenter(bool enemy) =>
        enemy ? (ENEMY_CENTER_X, ENEMY_CENTER_Y) : (PLAYER_CENTER_X, PLAYER_CENTER_Y);

    // 그림이 오른쪽을 향해 그려져 있으니 내 포켓몬 쪽으로 갈 때는 뒤집습니다.
    private void ShowFx(string image, int frames, int frame, double centerX, double centerY, double size, bool targetIsEnemy)
    {
        double top = Math.Min(centerY - size / 2, BATTLE_AREA_HEIGHT - size);
        BattleFx = new BattleFxFrame(image, frames, frame, centerX - size / 2, top, size, !targetIsEnemy);
    }

    public int ItemCount(string itemId) => Items.GetValueOrDefault(itemId);

    public void AddItem(string itemId, int amount)
    {
        Items[itemId] = ItemCount(itemId) + amount;
        NeedsSave = true;
    }

    private void UseUpItem(string itemId)
    {
        int left = ItemCount(itemId) - 1;
        if (left > 0) Items[itemId] = left;
        else Items.Remove(itemId);
        NeedsSave = true;
    }

    // 가방에서 아이템 쓰기. 체력이 가득 차 있으면 턴도 아이템도 쓰지 않습니다.
    public async Task UseBattleItemAsync(ItemDefinition item)
    {
        IsBattleInventoryOpen = false; // 가방이 안내 글을 가리므로, 못 쓰는 때에도 닫고 이유를 보여 줍니다.
        if (IsArenaBattle)
        {
            BattleMessage = L.T("web.arena.noItems");
            return;
        }

        if (ItemCount(item.Id) <= 0)
        {
            BattleMessage = L.F("battle.notEnough", L.T($"item.{item.Id}.name"));
            return;
        }

        if (item.IsBall)
        {
            if (IsGymBattle)
            {
                BattleMessage = L.T("battle.noBallInGym");
                return;
            }
            await ThrowBallAsync();
            return;
        }

        if (PlayerHp >= PlayerMaxHp)
        {
            BattleMessage = L.T("battle.hpFull");
            return;
        }

        UseUpItem(item.Id);
        MarkBattleAttended();
        IsPlayerTurn = false;

        int heal = Math.Max(1, PlayerMaxHp * item.HealPercent / 100);
        PlayerHp = Math.Min(PlayerMaxHp, PlayerHp + heal);
        BattleMessage = L.F("battle.item.used", Name, L.T($"item.{item.Id}.name"), heal);
        PlayBattleMotion(PokemonAnim.HOP, 30);
        await Task.Delay(1500);
        await EnemyTurnAction(false);
    }

    // 몬스터볼 던지기 연출 뒤 포획 판정
    public async Task ThrowBallAsync()
    {
        if (ItemCount(ItemDex.MonsterBall) <= 0)
        {
            IsCatchOffered = false;
            BattleMessage = L.T("battle.noBalls");
            await Task.Delay(2000);
            BattleMessage = L.T("battle.askCatch");
            IsCatchOffered = EnemyHp <= 0;
            return;
        }

        UseUpItem(ItemDex.MonsterBall);
        IsPlayerTurn = false;
        IsCatchOffered = false;
        BattleMessage = L.T("battle.throw");
        IsBallVisible = true;
        IsBallWobbling = false;
        await Task.Delay(500);

        IsEnemyVisible = false;
        IsBallWobbling = true;
        int shakes = Random.Shared.Next(2, 4);
        for (int i = 1; i <= shakes; i++)
        {
            BattleMessage = L.F("battle.wobble", i);
            await Task.Delay(600);
        }
        IsBallVisible = false;
        IsBallWobbling = false;
        await ExecuteCatchResultAsync();
    }

    private async Task ExecuteCatchResultAsync()
    {
        MarkBattleAttended();
        double hpPercent = (double)EnemyHp / EnemyMaxHp;
        int catchRate = hpPercent <= 0.2 ? 70 : hpPercent <= 0.5 ? 35 : 10;

        if (Random.Shared.Next(100) < catchRate)
        {
            if (!UnlockedPokemon.Contains(EnemySpeciesId))
            {
                UnlockedPokemon.Add(EnemySpeciesId);
                UnlockedPokemon.Sort();
            }

            bool wasFull = Party.Count >= MAX_OTHER_PARTY_MEMBERS;
            AddCaughtMember(new PartyMember
            {
                SpeciesId = EnemySpeciesId,
                SpriteForm = _enemyForm,
                IsShiny = IsEnemyShiny,
                AgeMinutes = (EnemyLevel - 1) * MINUTES_PER_LEVEL,
                IsFemale = IsEnemyFemale,
                IsGenderless = IsEnemyGenderless,
                Weight = Random.Shared.Next(10, 31), // 야생에서 막 온 포켓몬: 바로 퍼펙트 바디를 받지 않도록
                Skills = (int[])EnemySkills.Clone(),
            });

            _ = PlaySceneAsync("stars", "electric", atEnemy: true); // 볼에서 별이 튀어나옴
            BattleMessage = L.F(wasFull ? "battle.caught.full" : "battle.caught", EnemyName);
            await Task.Delay(wasFull ? 2500 : 2000);
            await ProcessWildBattleRewardsAsync();
            return;
        }

        IsEnemyVisible = !_enemyLock.Hidden;
        BattleMessage = L.F("battle.brokeFree", EnemyName);
        await Task.Delay(2000);

        if (EnemyHp <= 0)
        {
            BattleMessage = L.T("battle.throwAgain");
            IsCatchOffered = true;
        }
        else
        {
            await EnemyTurnAction(false);
        }
    }

    private async Task CheckBattleEndAsync()
    {
        IsPlayerTurn = false;
        if (PlayerHp <= 0) PlayHitMotion(targetIsEnemy: false); // 지속 데미지나 반동으로 쓰러진 경우에도 기절 모션
        if (EnemyHp <= 0) PlayHitMotion(targetIsEnemy: true);

        if (PlayerHp <= 0)
        {
            IsBattleResolved = true;
            BattleMessage = L.T(IsArenaBattle ? "web.arena.lost" : IsGymBattle ? "battle.lost.gym" : "battle.lost.wild");
            Joy = Math.Max(0, Joy - 10);
            Energy = Math.Max(0, Energy - 20);

            IsDefeatedFadeOut = true;
            await Task.Delay(3000);
            IsDefeatedFadeOut = false;
            await ShowArenaResultAsync(won: false);
            CloseBattle();
            IsPlayerTurn = true;
        }
        else if (EnemyHp <= 0)
        {
            IsBattleResolved = true;
            TrAtk = Math.Min(100, TrAtk + 5);
            Bond = Math.Min(100, Bond + 5);
            NeedsSave = true;

            if (IsGymBattle)
            {
                await AnnounceGymWinAsync();
            }
            else if (IsArenaBattle)
            {
                BattleMessage = L.T("web.arena.won");
                await Task.Delay(2000);
                await ShowArenaResultAsync(won: true);
                await GiveArenaPrizeAsync();
            }
            else
            {
                BattleMessage = L.T("battle.won");
                await Task.Delay(2000);
            }
            CheckAndLearnSkillAfterVictory();
        }
    }

    private void ProceedToCatchOrEnd()
    {
        if (IsArenaBattle)
        {
            CloseBattle();
            IsPlayerTurn = true;
            return;
        }

        if (IsGymBattle)
        {
            _ = ProcessGymBattleRewardsAsync();
            return;
        }

        BattleMessage = L.T("battle.askCatch");
        UpdateEnemyAnimation(PokemonAnim.FAINTED); // 쓰러지며 땅 아래로 사라진 포켓몬도 볼을 던질 수 있게 다시 보입니다.
        IsCatchOffered = true;
    }

    private async Task ProcessWildBattleRewardsAsync()
    {
        string dropMessage = "";
        if (Random.Shared.Next(100) < 50)
        {
            string item = ItemDex.MonsterBall;
            string key = "battle.drop";
            if (Random.Shared.Next(100) >= 50)
            {
                int potionRoll = Random.Shared.Next(100);
                item = potionRoll < 60 ? ItemDex.Potion : potionRoll < 90 ? ItemDex.SuperPotion : ItemDex.HyperPotion;
                if (item == ItemDex.HyperPotion) key = "battle.drop.rare";
            }
            AddItem(item, 1);
            dropMessage = L.F(key, L.T($"item.{item}.name"));
        }

        if (dropMessage.Length > 0)
        {
            BattleMessage = dropMessage;
            await Task.Delay(2000);
        }

        if (Random.Shared.Next(100) < WILD_SHARD_CHANCE && GiveDailyShard(WILD) is { } shardMessage)
        {
            BattleMessage = shardMessage;
            await Task.Delay(2000);
        }

        CloseBattle();
        IsPlayerTurn = true;
    }

    public void ChooseAttackMenu(bool open)
    {
        if (open) MarkBattleAttended();
        IsAttackMenuOpen = open;
    }

    public void ChooseBag(bool open)
    {
        if (open) MarkBattleAttended();
        IsBattleInventoryOpen = open;
    }

    // 설정 값을 PC판과 같은 범위로 맞춥니다.
    public void NormalizeSettings()
    {
        Settings.FarewellAgeDays = Math.Clamp(Settings.FarewellAgeDays, 1, 365);
        Settings.RoamingPokemonCount = Math.Clamp(Settings.RoamingPokemonCount, 1, 6);
        Settings.RoamingPetScale = Math.Clamp(Settings.RoamingPetScale, GameSettings.MinPetScale, GameSettings.MaxPetScale);
    }
}
