namespace TamaPoke.Web.Game;

// 대전의 컴퓨터 트레이너. 등록한 사람이 없는 주에도 겨룰 상대가 있게 둡니다. 순위표에는 올리지 않습니다.
// 포켓몬은 배틀마다 새로 뽑고 미리 보여 주지 않습니다. (보여 주면 상성이 좋은 트레이너만 골라 점수를 쉽게 올릴 수 있음)
// 기술은 야생처럼 그 레벨까지 배우는 것 중에서 배틀을 시작할 때 고릅니다.
public static class ArenaTrainers
{
    // Points: 순위 점수처럼 쓰는 세기, Level: 내 레벨에 곱하는 수, Training·Gene: 훈련치(셋 다)와 유전자(넷 다)
    // Rank: 그 레벨에서 나올 수 있는 포켓몬을 종족값 합계로 줄 세웠을 때의 자리 (0: 가장 약함, 1: 가장 강함)
    private sealed record Trainer(int Points, double Level, int Training, int Gene, double Rank);

    private static readonly Trainer[] List =
    [
        new(900, 0.90, 0, 5, 0.15),
        new(1000, 0.95, 10, 10, 0.30),
        new(1100, 0.98, 25, 14, 0.45),
        new(1200, 1.00, 40, 18, 0.55),
        new(1300, 1.02, 55, 22, 0.65),
        new(1400, 1.05, 70, 26, 0.75),
        new(1500, 1.08, 85, 29, 0.85),
        new(1600, 1.12, 100, 31, 0.95),
    ];

    private const double RANK_WINDOW = 0.12; // Rank 자리에서 앞뒤로 이만큼까지 무작위

    // 내 레벨에 맞춘 트레이너들 (약한 순서). 포켓몬은 Draw로 뽑을 때까지 비어 있습니다.
    public static List<ArenaEntry> Build(int myLevel) => [.. List.Select((trainer, i) => new ArenaEntry
    {
        Uid = $"bot{i}",
        Tag = i.ToString(),
        IsBot = true,
        Level = ArenaRules.ArenaLevel((int)Math.Round(myLevel * trainer.Level)),
        Genes = [trainer.Gene, trainer.Gene, trainer.Gene, trainer.Gene],
        Training = [trainer.Training, trainer.Training, trainer.Training],
        Points = trainer.Points,
    })];

    // 이 트레이너가 이번 배틀에 낼 포켓몬: 그 레벨이면 진화했을 모습들 가운데 세기가 맞는 것
    public static ArenaEntry Draw(ArenaEntry bot, PokemonDex dex, Random random)
    {
        var forms = dex.FormsAtLevel(bot.Level).OrderBy(p => p.BaseTotal).ThenBy(p => p.Id).ToList();
        double rank = List[int.Parse(bot.Tag)].Rank;
        int low = (int)(forms.Count * Math.Max(0, rank - RANK_WINDOW)), high = (int)(forms.Count * Math.Min(1, rank + RANK_WINDOW));
        return bot with { SpeciesId = forms[random.Next(low, high)].Id };
    }
}
