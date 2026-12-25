namespace TamaPoke.Web.Game;

// 산책 들판의 소품 한 종류
//   Width, Height: 그림의 점 수이자 화면에 그리는 크기 (그림은 tools/make_walk_art.mjs가 같은 크기로 만듭니다)
//   Sways: 바람에 흔들리는지
//   IsTree: 키가 커서 뒤에 있는 것을 가리는지
public sealed record WalkPropKind(string Image, int Width, int Height, bool Sways = false, bool IsTree = false)
{
    // 밑동의 반지름(점). 나무는 줄기와 뿌리만 셉니다.
    public double Root => IsTree ? 10 : Width * 0.4;
}

// 놓인 소품 하나. 들판 가운데가 (0, 0)이고, 처음 화면에서는 +Y가 카메라 쪽입니다.
public sealed record WalkPropSpot(WalkPropKind Kind, double X, double Y);

// 산책 들판의 소품 배치. 산책을 시작할 때마다 새 씨앗으로 만들어서 매번 달라집니다. (그리는 일은 Components/WalkLayer.razor)
//   하나씩 흩뿌리지 않고 숲, 꽃밭, 바위터 같은 묶음으로 놓습니다.
//   나무는 들판의 뒤와 옆에만 두고, 앞과 가운데에는 낮은 것만 두어 포켓몬이 가려지지 않게 합니다.
//   들판 바깥은 고리 하나씩 더해 가므로, 창이 커져도 이미 놓인 소품은 그대로입니다.
public sealed class WalkScenery
{
    public const double FIELD_RADIUS = 500;

    private const double DOT = 2.34; // 그림 한 점이 들판에서 차지하는 길이
    private const double CLEAR_RADIUS = 130; // 포켓몬이 많이 지나는 가운데는 비웁니다.
    private const double TREE_MIN_RADIUS = 370;
    private const double TREE_OUTER_RADIUS = 690; // 들판 가장자리의 나무는 화면을 돌리면 아래쪽에 머리만 보여서 두지 않습니다.
    private const double RING_WIDTH = 200, GROUP_AREA = 66000, GROUP_AREA_STEP = 12000;
    private const int MAX_GROUPS = 160;
    private const int TRIES = 10, GROUP_TRIES = 5;

    private static readonly WalkPropKind TreeGreen = new("tree_green", 63, 72, true, true), TreeDeep = new("tree_deep", 69, 81, true, true),
        TreeBlossom = new("tree_blossom", 63, 69, true, true), TreeAutumn = new("tree_autumn", 57, 65, true, true), Pine = new("pine", 42, 75, true, true),
        Bush = new("bush", 40, 26), BushBerry = new("bush_berry", 40, 26),
        Rock = new("rock", 33, 25), RockBig = new("rock_big", 48, 35), RockSmall = new("rock_small", 24, 14),
        Mushroom = new("mushroom", 20, 20), FlowersWhite = new("flowers_white", 36, 21), FlowersYellow = new("flowers_yellow", 36, 21),
        FlowersPink = new("flowers_pink", 36, 21), FlowersBlue = new("flowers_blue", 36, 21),
        TulipRed = new("tulip_red", 24, 24, true), TulipYellow = new("tulip_yellow", 24, 24, true),
        Sunflower = new("sunflower", 30, 46, true), Fern = new("fern", 34, 28, true), GrassTuft = new("grass", 26, 22, true);

    private static readonly WalkPropKind[] Trees = [TreeGreen, TreeDeep, TreeBlossom, TreeAutumn, Pine], Evergreens = [TreeGreen, TreeDeep, Pine];

    private readonly Random _random;
    private readonly List<WalkPropSpot> _spots = [];
    private readonly List<(double X, double Y)> _groups = [];
    private readonly WalkPropKind _mainTree, _subTree; // 이번 산책에 많이 보이는 나무
    private readonly WalkPropKind[] _flowers = [FlowersWhite, FlowersYellow, FlowersPink, FlowersBlue]; // 앞에 있을수록 이번 산책에 많이 보이는 꽃
    private readonly Func<double, double, bool>[] _lowGroups; // 섞은 순서대로 돌아가며 써서 같은 묶음이 나란히 나오지 않게 합니다.
    private int _nextLowGroup;
    private double _filledRadius = FIELD_RADIUS;
    private double _minRadius = CLEAR_RADIUS, _maxRadius = FIELD_RADIUS - 15; // 지금 채우는 고리에서 소품을 놓을 수 있는 범위

    public WalkScenery(int seed)
    {
        _random = new Random(seed);
        _mainTree = Trees[_random.Next(Trees.Length)];
        do _subTree = Evergreens[_random.Next(Evergreens.Length)]; while (_subTree == _mainTree);
        _random.Shuffle(_flowers);
        _lowGroups = [FlowerBed, Rocks, Bushes, Ferns, Sunflowers, Tulips, Stones];
        _random.Shuffle(_lowGroups);
        FillField();
    }

    // 가운데에서 radius까지 바깥을 채우고, 지금까지 놓인 소품을 모두 돌려줍니다. 앞에 있던 소품의 순서와 자리는 바뀌지 않습니다.
    public IReadOnlyList<WalkPropSpot> FillTo(double radius)
    {
        while (_filledRadius < radius)
        {
            double outer = _filledRadius + RING_WIDTH;
            (_minRadius, _maxRadius) = (Math.Max(FIELD_RADIUS, _filledRadius - RING_WIDTH / 2), outer + RING_WIDTH / 2);
            FillRing(_filledRadius, outer);
            _filledRadius = outer;
        }
        return _spots;
    }

    // --- 들판 안 ---

    private void FillField()
    {
        // 뒤쪽 숲. 세 자리 가운데 하나는 비워 두고 낮은 묶음을 놓습니다.
        int gap = _random.Next(3);
        for (int i = 0; i < 3; i++)
        {
            if (i != gap) Grove((i - 1) * 240 + Spread(45), Between(-380, -325), _random.Next(2, 4));
        }
        foreach (int side in (int[])[-1, 1]) Grove(side * Between(385, 440), Between(-150, 40), _random.Next(1, 3));

        // 묶음을 섞어서 앞에서부터 쓰므로, 산책마다 나오는 묶음과 자리가 달라집니다.
        Func<double, double, bool>[] front = [FlowerBed, Tulips, Stones, Ferns, MushroomRing], sides = [FlowerBed, Rocks, Bushes, Sunflowers];
        _random.Shuffle(front);
        _random.Shuffle(sides);
        PlaceGroup(sides[0], () => ((gap - 1) * 220 + Spread(40), Between(-350, -270)));
        PlaceGroup(front[0], () => Toward(90 + Spread(14), Between(290, 390)));
        PlaceGroup(front[1], () => Toward(42 + Spread(12), Between(300, 410)));
        PlaceGroup(front[2], () => Toward(138 + Spread(12), Between(300, 410)));
        PlaceGroup(sides[1], () => Toward(200 + Spread(20), Between(230, 320)));
        PlaceGroup(sides[2], () => Toward(340 + Spread(20), Between(230, 320)));

        // 남은 빈 곳에 풀과 돌을 하나씩
        WalkPropKind[] singles = [GrassTuft, RockSmall, GrassTuft, Fern, _flowers[0], RockSmall, GrassTuft, Mushroom, _flowers[1], GrassTuft];
        foreach (var kind in singles)
        {
            var (x, y) = FarthestPoint(CLEAR_RADIUS + 20, 470, _spots.Select(spot => (spot.X, spot.Y)));
            TryPlace(kind, x, y);
        }
    }

    private static (double X, double Y) Toward(double degrees, double radius) =>
        (Math.Cos(degrees * Math.PI / 180) * radius, Math.Sin(degrees * Math.PI / 180) * radius);

    // --- 들판 바깥 ---

    private void FillRing(double inner, double outer)
    {
        int ring = (int)Math.Round((inner - FIELD_RADIUS) / RING_WIDTH);
        int count = (int)(Math.PI * (outer * outer - inner * inner) / (GROUP_AREA + GROUP_AREA_STEP * ring));
        for (int i = 0; i < count && _groups.Count < MAX_GROUPS; i++)
        {
            var (x, y) = FarthestPoint(inner, outer, _groups);
            _groups.Add((x, y));
            bool isForest = _random.NextDouble() < 0.75 && Grove(x, y, _random.Next(2, 5));
            if (!isForest) PlaceGroup(_lowGroups[_nextLowGroup++ % _lowGroups.Length], () => (x + Spread(30), y + Spread(30)));
        }
    }

    // --- 묶음 ---
    // 모두 제 모양대로 놓였는지를 돌려줍니다.

    // 다른 소품에 막혀 모양이 깨지면 거두고 다른 자리에 다시 놓아 봅니다.
    private void PlaceGroup(Func<double, double, bool> group, Func<(double X, double Y)> pick)
    {
        for (int i = 0; i < GROUP_TRIES; i++)
        {
            int start = _spots.Count;
            var (x, y) = pick();
            if (group(x, y)) return;
            _spots.RemoveRange(start, _spots.Count - start);
        }
    }

    // 숲: 같은 나무 몇 그루와, 그 앞에 붙은 덤불이나 버섯
    private bool Grove(double x, double y, int count)
    {
        var kind = PickTree();
        if (PlaceNear(kind, x, y, 0, 60) is not { } first) return false;

        List<WalkPropSpot> trees = [first];
        for (int i = 1; i < count; i++)
        {
            if (PlaceNear(_random.Next(5) == 0 ? PickTree() : kind, first.X, first.Y, 100, 190) is { } next) trees.Add(next);
        }

        foreach (var tree in trees)
        {
            if (_random.NextDouble() < 0.35) continue;
            var under = _random.Next(6) switch { 0 or 1 => Bush, 2 => BushBerry, 3 => Fern, 4 => _flowers[0], _ => Mushroom };
            double reach = (tree.Kind.Root + under.Root) * DOT;
            var spot = PlaceNear(under, tree.X, tree.Y, reach, reach + 25, 15, 165);
            if (under == Mushroom && spot is not null) PlaceNear(Mushroom, spot.X, spot.Y, 42, 52);
        }
        return true;
    }

    // 꽃밭: 두 가지 색이 섞이지 않고 한쪽씩 모여 핍니다.
    private bool FlowerBed(double x, double y)
    {
        var (main, accent) = _random.Next(3) == 0 ? (_flowers[2], _flowers[0]) : (_flowers[0], _flowers[1]);
        double turn = Spread(0.7), cos = Math.Cos(turn), sin = Math.Sin(turn);
        int count = _random.Next(5, 8), placed = 0;
        for (int tries = count * 6; placed < count && tries > 0; tries--)
        {
            double angle = _random.NextDouble() * Math.Tau, reach = Math.Sqrt(_random.NextDouble());
            double along = Math.Cos(angle) * reach, across = Math.Sin(angle) * reach;
            double px = x + (along * cos - across * sin) * 115, py = y + (along * sin + across * cos) * 75;
            if (TryPlace(along > 0.3 ? accent : main, px, py, 0.85)) placed++;
        }
        PlaceNear(GrassTuft, x, y, 90, 150);
        return placed >= 5;
    }

    // 튤립: 엇갈린 두 줄
    private bool Tulips(double x, double y)
    {
        var (front, back) = _random.Next(2) == 0 ? (TulipRed, TulipYellow) : (TulipYellow, TulipRed);
        if (_random.Next(3) == 0) back = front;
        double slope = Spread(0.35);
        int placed = 0;
        for (int row = 0; row < 2; row++)
        {
            int count = row == 0 ? 4 : 3;
            for (int i = 0; i < count; i++)
            {
                double along = (i - (count - 1) / 2.0) * 52;
                if (TryPlace(row == 0 ? front : back, x + along + Spread(4), y + along * slope - row * 46 + Spread(5), 0.9)) placed++;
            }
        }
        PlaceNear(_flowers[1], x, y, 110, 150);
        return placed == 7;
    }

    // 해바라기: 완만하게 휜 한 줄
    private bool Sunflowers(double x, double y)
    {
        int count = _random.Next(3, 5), placed = 0;
        double slope = Spread(0.4), bend = Spread(12);
        for (int i = 0; i < count; i++)
        {
            double step = i - (count - 1) / 2.0;
            if (TryPlace(Sunflower, x + step * 60 + Spread(5), y + step * 60 * slope + step * step * bend, 0.9)) placed++;
        }
        PlaceNear(GrassTuft, x, y, 60, 110, 20, 160);
        PlaceNear(_flowers[1], x, y, 60, 110, 20, 160);
        return placed == count;
    }

    // 바위터: 큰 바위에 기댄 바위와 그 앞의 작은 돌
    private bool Rocks(double x, double y)
    {
        if (PlaceNear(RockBig, x, y, 0, 30) is not { } big) return false;
        bool isLeft = _random.Next(2) == 0;
        bool isLeaning = PlaceNear(Rock, big.X, big.Y, 76, 86, isLeft ? 130 : 10, isLeft ? 170 : 50) is not null;
        PlaceNear(RockSmall, big.X, big.Y, 70, 100, 40, 140);
        PlaceNear(Fern, big.X, big.Y, 78, 96, isLeft ? 330 : 180, isLeft ? 390 : 210);
        PlaceNear(GrassTuft, big.X, big.Y, 72, 120);
        return isLeaning;
    }

    // 낮은 돌무더기 (앞쪽에 두어도 시야를 가리지 않습니다)
    private bool Stones(double x, double y)
    {
        if (PlaceNear(Rock, x, y, 0, 20) is not { } rock) return false;
        bool hasStone = PlaceNear(RockSmall, rock.X, rock.Y, 56, 72, 20, 80) is not null;
        PlaceNear(RockSmall, rock.X, rock.Y, 60, 100, 110, 200);
        PlaceNear(_flowers[1], rock.X, rock.Y, 68, 90);
        PlaceNear(GrassTuft, rock.X, rock.Y, 56, 90);
        return hasStone;
    }

    // 덤불: 두세 개가 붙어 있고 앞에 버섯이나 꽃
    private bool Bushes(double x, double y)
    {
        if (PlaceNear(Bush, x, y, 0, 20) is not { } bush) return false;
        bool isPair = PlaceNear(BushBerry, bush.X, bush.Y, 76, 92, -40, 40) is not null;
        if (_random.Next(2) == 0) PlaceNear(Bush, bush.X, bush.Y, 76, 92, 180, 270);
        PlaceNear(_random.Next(2) == 0 ? Mushroom : _flowers[0], bush.X, bush.Y, 60, 85, 50, 150);
        PlaceNear(Mushroom, bush.X, bush.Y, 60, 110, 20, 160);
        return isPair;
    }

    // 풀숲: 넓은 잎 풀과 가는 풀
    private bool Ferns(double x, double y)
    {
        bool isPair = PlaceNear(Fern, x, y, 0, 20) is not null && PlaceNear(Fern, x, y, 62, 84) is not null;
        for (int i = _random.Next(2, 4); i > 0; i--) PlaceNear(GrassTuft, x, y, 54, 110);
        return isPair;
    }

    // 버섯 고리: 동그랗게 난 버섯. 가끔 가운데에 꽃이 핍니다.
    private bool MushroomRing(double x, double y)
    {
        double start = _random.NextDouble() * Math.Tau;
        int placed = 0;
        for (int i = 0; i < 6; i++)
        {
            double angle = start + i * Math.Tau / 6;
            if (TryPlace(Mushroom, x + Math.Cos(angle) * 66, y + Math.Sin(angle) * 66)) placed++;
        }
        if (_random.Next(2) == 0) TryPlace(_flowers[2], x, y, 0.8);
        PlaceNear(GrassTuft, x, y, 95, 130);
        return placed == 6;
    }

    // --- 자리 찾기 ---

    private double Between(double min, double max) => min + _random.NextDouble() * (max - min);
    private double Spread(double range) => Between(-range, range);

    private WalkPropKind PickTree()
    {
        double roll = _random.NextDouble();
        return roll < 0.5 ? _mainTree : roll < 0.75 ? _subTree : Trees[_random.Next(Trees.Length)];
    }

    // 처음 화면에서 카메라 앞쪽인지. 여기에 나무가 있으면 들판이 가려집니다.
    private static bool IsFront(double x, double y) => y > 0 && y < 760 && (Math.Abs(x) < y * 1.3 || y > 450 && Math.Abs(x) < 950);

    // 처음 화면에서 지평선에 걸려 흐려지거나, 아래 모서리에 걸려 잘리는 자리인지
    private static bool IsAtEdge(double x, double y) => y is < -395 and > -FIELD_RADIUS || y is > 470 and < 620 && Math.Abs(x) < 800;

    // 여러 번 뽑아서 이미 있는 것들과 가장 먼 자리를 고릅니다. (한곳에 몰리지 않게)
    private (double X, double Y) FarthestPoint(double minRadius, double maxRadius, IEnumerable<(double X, double Y)> others)
    {
        var taken = others.ToArray();
        (double X, double Y) best = default;
        double bestDistance = -1;
        for (int i = 0; i < TRIES; i++)
        {
            // 넓이 기준으로 고르게 뽑아 가운데에 몰리지 않게 합니다.
            double radius = Math.Sqrt(Between(minRadius * minRadius, maxRadius * maxRadius)), angle = _random.NextDouble() * Math.Tau;
            var point = (X: Math.Cos(angle) * radius, Y: Math.Sin(angle) * radius);
            double distance = double.MaxValue;
            foreach (var (x, y) in taken) distance = Math.Min(distance, (x - point.X) * (x - point.X) + (y - point.Y) * (y - point.Y));
            if (distance > bestDistance) (best, bestDistance) = (point, distance);
        }
        return best;
    }

    // (x, y)에서 min~max만큼 떨어진 곳에 놓습니다. 각도는 0도가 오른쪽, 90도가 앞(카메라 쪽)입니다.
    private WalkPropSpot? PlaceNear(WalkPropKind kind, double x, double y, double min, double max, double fromDegrees = 0, double toDegrees = 360)
    {
        for (int i = 0; i < TRIES; i++)
        {
            double angle = Between(fromDegrees, toDegrees) * Math.PI / 180, distance = Between(min, max);
            if (TryPlace(kind, x + Math.Cos(angle) * distance, y + Math.Sin(angle) * distance)) return _spots[^1];
        }
        return null;
    }

    // 놓을 수 있는 자리면 놓습니다. closeness가 1보다 작으면 옆 소품과 그만큼 더 붙입니다.
    private bool TryPlace(WalkPropKind kind, double x, double y, double closeness = 1)
    {
        double radius = Math.Sqrt(x * x + y * y);
        if (radius < _minRadius || radius > _maxRadius || IsAtEdge(x, y)) return false;
        if (kind.IsTree && (IsFront(x, y) || radius < (radius < FIELD_RADIUS ? TREE_MIN_RADIUS : TREE_OUTER_RADIUS))) return false;
        if (!kind.IsTree && radius < FIELD_RADIUS && IsBehindTree(kind, x, y)) return false;

        foreach (var other in _spots)
        {
            double dx = x - other.X, dy = y - other.Y, gap = (kind.Root + other.Kind.Root) * closeness;
            if (kind.IsTree && other.Kind.IsTree)
            {
                // 나무끼리는 잎이 조금만 겹치게 하고, 앞뒤로는 더 띄워서 탑처럼 쌓여 보이지 않게 합니다.
                gap = (kind.Width + other.Kind.Width) * 0.36;
                dy *= 0.6;
            }
            if (dx * dx + dy * dy < gap * gap * DOT * DOT) return false;
        }
        _spots.Add(new WalkPropSpot(kind, x, y));
        return true;
    }

    // 처음 화면에서 앞에 있는 나무의 잎에 가려지는 자리인지 (WalkLayer의 원근과 비슷하게 어림합니다)
    private bool IsBehindTree(WalkPropKind kind, double x, double y)
    {
        double depth = Depth(y), middle = ScreenY(y) - kind.Height * DOT * depth / 2;
        foreach (var tree in _spots)
        {
            if (!tree.Kind.IsTree || tree.Y <= y) continue;
            double treeDepth = Depth(tree.Y), up = (ScreenY(tree.Y) - middle) / (DOT * treeDepth);
            if (up > 15 && up < tree.Kind.Height && Math.Abs(x * depth - tree.X * treeDepth) < tree.Kind.Width * 0.45 * DOT * treeDepth) return true;
        }
        return false;
    }

    private static double Depth(double y) => 1 / (1 - y * 0.0007);
    private static double ScreenY(double y) => (290 + y * 0.47) * Depth(y);
}
