namespace TamaPoke.Web.Game;

// 디펜스 준비: 후보 풀에서 이번 판의 포켓몬(진화 계열)을 뽑고, 적 포켓몬과 스프라이트, 타입 상성을 준비합니다.
// 능력치와 기술은 서바이벌과 같은 기준(Lv.50, 개체값 15, SurvivalService.PickFor)입니다. 육성 데이터는 쓰지 않습니다.
public sealed class DefenseService(CloudSave cloud, PokemonDex dex, SkillDex skills, SurvivalService survival)
{
    private const int ROSTER_SIZE = 12;
    private const int BASE_GENE = 15;

    public async Task<DefenseSetup> BuildSetupAsync(PokemonState pet)
    {
        var random = new Random();
        var pool = DefenseRules.BuildPool(pet.SurvivalCandidates, dex, random);
        var picks = DefenseRules.PickTowers(pool, DefenseRules.POOL_LINES, random);

        var lines = (await Task.WhenAll(picks.Select(p => BuildLineAsync(pet, p.SpeciesId, p.Owned, random)))).ToList();
        var weapons = lines.Select(l => l.Weapon).ToList();

        int[] roster = dex.PickSurvivalRoster(pet.Settings.SelectedGenerations, ROSTER_SIZE, random);
        var enemies = (await Task.WhenAll(roster.Select(id => BuildEnemyAsync(id, weapons, isBoss: false)))).ToList();
        var withSprite = enemies.Where(e => e.Sprite is not null).ToList();
        if (withSprite.Count > 0) enemies = withSprite;

        var bosses = (await Task.WhenAll(dex.PickSurvivalBosses(pet.Settings.SelectedGenerations, DefenseRules.BossWaves.Length, random)
            .Select(id => BuildEnemyAsync(id, weapons, isBoss: true)))).ToList();
        while (bosses.Count < DefenseRules.BossWaves.Length) bosses.Add(bosses[^1]);

        var level = DefenseRules.Levels[Math.Clamp(pet.DefenseDifficulty, 0, DefenseRules.Levels.Length - 1)];
        return new DefenseSetup(lines, enemies, bosses, DefenseRules.START_TOWERS, DefenseRules.MERGE_COUNT, DefenseRules.MAX_RANK,
            DefenseRules.MERGE_POWER, DefenseRules.BossWaves, DefenseRules.WAVES, level.BaseHp, pet.IsMuted,
            new Dictionary<string, string>
            {
                ["wave"] = Utils.L.T("web.defense.hud.wave"),
                ["level"] = Utils.L.T("web.defense.hud.level"),
                ["base"] = Utils.L.T("web.defense.hud.base"),
                ["bench"] = Utils.L.T("web.defense.bench"),
                ["place"] = Utils.L.T("web.defense.hint.place"),
                ["move"] = Utils.L.T("web.defense.hint.move"),
                ["gate"] = Utils.L.T("web.defense.hint.gate"),
                ["boss"] = Utils.L.T("web.defense.boss"),
                ["evolve"] = Utils.L.T("web.defense.evolve"),
                ["star"] = Utils.L.T("web.defense.star"),
                ["clear"] = Utils.L.T("web.defense.waveClear"),
                ["next"] = Utils.L.T("web.defense.next"),
                ["mega"] = Utils.L.T("web.defense.mega.banner"),
                ["sash"] = Utils.L.T("web.held.sashUsed"),
                ["adapt"] = Utils.L.T("web.defense.adapt"),
                ["aim.first"] = Utils.L.T("web.defense.aim.first"),
                ["aim.strong"] = Utils.L.T("web.defense.aim.strong"),
                ["aim.near"] = Utils.L.T("web.defense.aim.near"),
                // 포켓몬 설명 상자 (defense.js drawInfo)
                ["range"] = Utils.L.T("web.defense.range"),
                ["ail.burn"] = Utils.L.T("ailment.name.burn"),
                ["ail.poison"] = Utils.L.T("ailment.name.poison"),
                ["ail.paralysis"] = Utils.L.T("ailment.name.paralysis"),
                ["ail.freeze"] = Utils.L.T("ailment.name.freeze"),
                ["ail.sleep"] = Utils.L.T("ailment.name.sleep"),
            }
            // 시너지 표시: 기술 타입 이름, 공격 모양 이름과 효과
            .Concat(lines.Select(l => l.Weapon.Type).Distinct().Select(t => KeyValuePair.Create($"type.{t}", Utils.L.T($"web.type.{t}"))))
            .Concat(DefenseRules.Deals.Select(d => KeyValuePair.Create($"deal.{d}", Utils.L.T($"web.defense.deal.{d}"))))
            .Concat(DefenseRules.KindRange.Keys.SelectMany(k => new[]
            {
                KeyValuePair.Create($"kind.{k}", $"{SurvivalRules.KindIcon(k)} {Utils.L.T($"web.survival.kind.{k}")}"),
                KeyValuePair.Create($"syn.{k}", Utils.L.T($"web.defense.syn.{k}")),
                KeyValuePair.Create($"desc.{k}", Utils.L.T($"web.defense.kind.{k}")),
            }))
            .ToDictionary(p => p.Key, p => p.Value))
        {
            Level = level,
        };
    }

    // 진화 계열 하나: 처음 모습부터 MAX_RANK번 진화한 모습까지. 갈래가 여럿이면 무작위로 하나를 고릅니다.
    private async Task<DefenseLine> BuildLineAsync(PokemonState pet, int speciesId, bool owned, Random random)
    {
        var pick = survival.PickFor(pet, speciesId);
        survival.ForgetMoves(speciesId);
        // 첫 기술은 내 타입 공격 기술입니다. (변화 기술·오라가 아닌 것, SurvivalService.RollMoves) 없으면 몸통박치기
        var weapon = pick.Weapons.FirstOrDefault()
            ?? SurvivalRules.WeaponFor(skills.GetSkill(SurvivalRules.DEFAULT_SKILL_ID)!, false);

        var ids = new List<int> { speciesId };
        while (ids.Count <= DefenseRules.MAX_RANK && dex.GetEvolution(ids[^1]) is { NextSpeciesIds.Length: > 0 } evolution)
        {
            var next = evolution.NextSpeciesIds.Where(id => dex.Get(id)?.HasSprite == true).ToArray();
            if (next.Length == 0) break;
            ids.Add(next[random.Next(next.Length)]);
        }

        // 처음 모습이 지금 키우는 포켓몬이면 그 모습(폼·이로치) 그대로 보여 줍니다.
        var stages = await Task.WhenAll(ids.Select(async (id, i) =>
        {
            string path = i == 0 ? pick.SpritePath : $"{id:D4}";
            var idle = await survival.LoadSpriteAsync(path, $"{id:D4}", Sprites.PokemonAnim.IDLE);
            var (power, rate) = StatsOf(id);
            return new DefenseStage(id, dex.GetName(id, Utils.L.Language), idle, power, rate);
        }));
        var skill = skills.GetSkill(weapon.SkillId);
        var (ailment, chance) = DefenseRules.AilmentFor(skill);
        return new DefenseLine([.. stages], weapon, owned, DefenseRules.RangeFor(weapon, skills.GetTarget(weapon.SkillId),
            skill?.Category ?? SkillCategory.Status), ailment, chance, await BuildMegasAsync(pet, ids[^1]));
    }

    // 마지막 단계 포켓몬의 메가진화 폼 (이미지가 있는 것만). 메가링·메가스톤 보유와는 상관없이, 디펜스 안에서 보스 보상으로 얻습니다.
    private async Task<List<DefenseMega>> BuildMegasAsync(PokemonState pet, int speciesId)
    {
        var forms = pet.Megas.GetAvailableForms(speciesId);
        return [.. await Task.WhenAll(forms.Select(async form =>
        {
            var idle = await survival.LoadSpriteAsync(dex.SpritePath(speciesId, form.Form), $"{speciesId:D4}", Sprites.PokemonAnim.IDLE);
            var (power, rate) = StatsOf(Math.Max(form.BaseAtk, form.BaseSpA), form.BaseSpeed);
            var types = new[] { form.Type1, form.Type2 }.Where(t => t != PokemonType.None).Distinct().Select(t => t.ToString().ToLowerInvariant()).ToList();
            return new DefenseMega(form.Form, pet.Megas.DisplayName(form), idle, power, rate, types, form.StoneName);
        }))];
    }

    private (double Power, double Rate) StatsOf(int speciesId)
    {
        var info = dex.Get(speciesId);
        return StatsOf(Math.Max(info?.BaseAtk ?? 50, info?.BaseSpA ?? 50), info?.BaseSpeed ?? 50);
    }

    private static (double Power, double Rate) StatsOf(int baseAttack, int baseSpeed)
    {
        int attack = BattleCalculator.Stat(baseAttack, BASE_GENE, SurvivalService.BASE_LEVEL);
        int speed = BattleCalculator.Stat(baseSpeed, BASE_GENE, SurvivalService.BASE_LEVEL);
        return (0.8 + attack / 200.0, 0.85 + speed / 400.0);
    }

    private async Task<DefenseEnemy> BuildEnemyAsync(int speciesId, List<SurvivalWeapon> weapons, bool isBoss)
    {
        var info = dex.Get(speciesId);
        string path = $"{speciesId:D4}";
        var sprite = await survival.LoadSpriteAsync(path, path, Sprites.PokemonAnim.WALK);

        double[] eff = weapons.Select(w =>
        {
            var type = Enum.TryParse<PokemonType>(w.Type, ignoreCase: true, out var t) ? t : PokemonType.Normal;
            return DefenseRules.Effectiveness(TypeMatchupHelper.GetMultiplier(type, info?.Type1 ?? PokemonType.None)
                * TypeMatchupHelper.GetMultiplier(type, info?.Type2 ?? PokemonType.None));
        }).ToArray();

        // 체력은 종족값만 반영하고, 웨이브·보스 배수는 게임(defense.js)이 곱합니다. 속도는 1초에 지나가는 칸 수입니다.
        double hp = 40 + (info?.BaseHp ?? 50) * 0.6;
        double speed = Math.Clamp(0.9 + (info?.BaseSpeed ?? 50) * 0.006, 1.0, isBoss ? 1.1 : 1.6);
        return new DefenseEnemy(speciesId, dex.GetName(speciesId, Utils.L.Language), sprite, hp, speed, eff);
    }

    // --- 랭킹 ---

    private RankStore<DefenseEntry>? _ranks;
    public RankStore<DefenseEntry> Ranks => _ranks ??= new(cloud, RankTiers.DEFENSE,
        DefenseJsonContext.Default.DefenseEntry, DefenseJsonContext.Default.RankBoardDataDefenseEntry, entry => DefenseRules.Sanitize(entry, dex));

    // 이번 주 내 기록보다 좋으면 저장합니다. 저장한 뒤의 순위표도 돌려줍니다. (한 웨이브도 못 막은 판은 부르는 쪽에서 거름)
    public Task<(SubmitOutcome Outcome, RankBoard<DefenseEntry>? Board)> SubmitAsync(PokemonState pet, DefenseResult raw, int level)
    {
        var result = DefenseRules.Clamp(raw);
        long score = DefenseRules.RankScore(result.Wave, result.Kills, level);
        int species = result.Team.FirstOrDefault(pet.SpeciesId);
        return Ranks.SubmitAsync(score, (uid, old) => new DefenseEntry
        {
            Uid = uid,
            Tag = ArenaRules.TagFor(uid),
            Nickname = ArenaNames.Of(pet, old?.Nickname),
            SpeciesId = species,
            Form = dex.HasForm(species, result.Form) ? result.Form : "",
            Partners = [.. result.Team.Skip(1).Where(id => dex.Get(id) is not null).Take(DefenseRules.TEAM_SIZE - 1)],
            Score = score,
            Difficulty = level,
            Wave = result.Wave,
            Kills = result.Kills,
        });
    }

#if DEBUG
    // 로컬 테스트: 로그인 없이 가짜 트레이너 30명으로 랭킹 화면을 미리 봅니다.
    public RankBoard<DefenseEntry>? SampleBoard()
    {
        var random = new Random(23);
        int Species() => dex.PickWildSpecies([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        string[] names = ["AshKetchum", "MistyWater", "Speedy", "TankMode", "Lucky7", "NightOwl", "Volt", "LeafStorm"];
        var top = Enumerable.Range(0, 30).Select(i =>
        {
            int level = random.Next(DefenseRules.Levels.Length), wave = random.Next(3, 60 - level * 11), kills = wave * random.Next(8, 20);
            return new DefenseEntry
            {
                Uid = $"sample{i}",
                Tag = $"#S{i:D3}",
                Nickname = random.Next(4) == 0 ? null : names[random.Next(names.Length)],
                SpeciesId = i == 0 ? 6 : Species(),
                Form = i == 0 ? "Mega_X" : "",
                Partners = [.. Enumerable.Range(0, random.Next(1, DefenseRules.TEAM_SIZE)).Select(_ => Species())],
                Difficulty = level,
                Wave = wave,
                Kills = kills,
                Score = DefenseRules.RankScore(wave, kills, level),
            };
        }).OrderByDescending(e => e.Score).ToList();
        return new RankBoard<DefenseEntry>("sample", null, null, top);
    }
#else
    public RankBoard<DefenseEntry>? SampleBoard() => null;
#endif
}
