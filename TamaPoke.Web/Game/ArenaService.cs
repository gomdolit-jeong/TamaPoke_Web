namespace TamaPoke.Web.Game;

public sealed record ArenaBoard(string Season, ArenaEntry Me, int? MyRank, IReadOnlyList<ArenaEntry> Top);

// 대전 기록을 Firestore에서 읽고 씁니다. 내 문서만 쓸 수 있고, 점수 변화 폭은 Firestore 규칙이 다시 확인합니다.
// 역대 순위의 점수는 주가 바뀌어도 이어집니다: 처음에 1000점으로 등록하고, 이번 주 점수가 바뀔 때마다 같은 만큼 더하고 뺍니다.
public sealed class ArenaService(CloudSave cloud, PokemonDex dex, SkillDex skills)
{
    private RankStore<ArenaEntry>? _ranks;
    public RankStore<ArenaEntry> Ranks => _ranks ??= new(cloud, RankTiers.ARENA,
        ArenaJsonContext.Default.ArenaEntry, ArenaJsonContext.Default.RankBoardDataArenaEntry, entry => ArenaRules.Sanitize(entry, dex, skills));

    // 마지막으로 읽거나 저장한 내 기록 (대전이 끝나면 여기서 달라진 만큼을 역대에 더함)
    private ArenaEntry? _weekly, _allTime;

    // 순위표를 읽고, 내 대표 포켓몬을 지금 포켓몬으로 맞춰 둡니다. 실패하면 null입니다.
    public async Task<ArenaBoard?> LoadAsync(PokemonState pet, bool allTime = false)
    {
        string season = allTime ? ArenaRules.ALL_TIME : ArenaRules.ThisWeek;
        if (await Ranks.LoadAsync(season) is not { } board || cloud.UserId is not { } uid) return null;

        var me = ArenaRules.Snapshot(pet, ArenaRules.TagFor(uid), board.Me) with { Uid = uid };
        if ((board.Me is null || !ArenaRules.SameSnapshot(board.Me, me)) && !await Ranks.SaveAsync(season, me, onlyBetter: false)) return null;
        if (allTime) _allTime = me;
        else _weekly = me;

        // 순위표는 내 기록을 저장하기 전에 읽었으므로, 처음 등록했을 때도 내 자리가 보이도록 다시 넣습니다.
        var ranked = RankBoard<ArenaEntry>.Of(season, uid, me, board.Top);
        return new ArenaBoard(season, me, ranked.MyRank, ranked.Top);
    }

    // 역대 순위의 내 기록만 읽어 두고, 없으면 등록합니다. (대전 창을 열 때. 실패하면 역대 점수만 그대로입니다)
    public async Task PrepareAllTimeAsync(PokemonState pet)
    {
        if (cloud.UserId is not { } uid || _allTime?.Uid == uid || await Ranks.LoadMineAsync(ArenaRules.ALL_TIME) is not { } mine) return;
        var me = mine.FirstOrDefault() ?? ArenaRules.Snapshot(pet, ArenaRules.TagFor(uid), null) with { Uid = uid };
        if (mine.Count > 0 || await Ranks.SaveAsync(ArenaRules.ALL_TIME, me, onlyBetter: false)) _allTime = me;
    }

    // 이번 주와 역대 대전 기록에 남은 닉네임. 없거나 읽지 못하면 null입니다.
    public async Task<string?> FindNicknameAsync() =>
        (await Ranks.LoadMineAsync(ArenaRules.ThisWeek, ArenaRules.ALL_TIME))?.Select(e => e.Nickname).FirstOrDefault(name => !string.IsNullOrEmpty(name));

    // 이미 올린 이번 주와 역대 대전 기록의 닉네임을 바꿉니다. 기록이 없으면 새로 등록하지 않습니다. (확인은 부르는 쪽에서)
    // 서바이벌과 디펜스는 더 좋은 기록만 저장할 수 있어서, 다음에 새 기록을 올릴 때 바뀝니다.
    public async Task<bool> ChangeNicknameAsync(string nickname)
    {
        foreach (string season in new[] { ArenaRules.ThisWeek, ArenaRules.ALL_TIME })
        {
            if (await Ranks.LoadMineAsync(season) is not { } mine) return false;
            if (mine.FirstOrDefault() is not { } me || me.Nickname == nickname) continue;
            if (!await Ranks.SaveAsync(season, me with { Nickname = nickname }, onlyBetter: false)) return false;
        }
        return true;
    }

    // 대전 한 판의 결과를 저장합니다.
    public async Task<bool> SaveResultAsync(ArenaEntry result)
    {
        var before = _weekly;
        if (!await Ranks.SaveAsync(ArenaRules.ThisWeek, result, onlyBetter: false)) return false;
        _weekly = result;

        if (before?.Uid == result.Uid && _allTime is { } total && total.Uid == result.Uid)
        {
            var next = result with
            {
                Points = Math.Max(0, total.Points + result.Points - before!.Points),
                Wins = total.Wins + result.Wins - before.Wins,
                Losses = total.Losses + result.Losses - before.Losses,
            };
            // 다른 기기에서 먼저 바꿨으면 규칙이 막습니다. 그러면 다음에 대전 창을 열 때 다시 읽습니다.
            _allTime = await Ranks.SaveAsync(ArenaRules.ALL_TIME, next, onlyBetter: false) ? next : null;
        }
        return true;
    }
}
