// 디펜스: 고정 경로를 따라 오는 야생 포켓몬을, 경로 옆 칸에 배치한 포켓몬(타워)으로 막는 게임. 캔버스 한 장에 모두 그립니다.
// C#(Components/DefenseLayer.razor)이 타워·적 포켓몬을 넘겨 주고, 웨이브 시작·배속·일시정지·결과 화면은 C#이 그 위에 보여 줍니다.
// 설계: docs/defense-design.md
// 웨이브를 넘기면 포켓몬 카드 3장 중 1장을 고르고(C#이 카드를 보여 줌), 같은 포켓몬이 같은 단계로 3마리 모이면 하나로 합쳐 진화합니다.
// 좌표: 게임 안에서는 칸 단위(1 = 한 칸)로 계산하고, 그릴 때만 화면 픽셀로 바꿉니다.

const FONT = '"TamaPoke Icons", system-ui, sans-serif'; // 캔버스 글자. 맨 앞은 이모지를 도트 그림으로 (js/app.js)
const REDRAW_AFTER = 300; // 게임이 멈추면 이만큼(ms) 뒤에 마지막 모습을 한 번만 그리고 쉽니다. (까닭은 survival.js의 begin)

// --- 맵 (가로 16칸 × 세로 9칸 기준. 세로 화면에서는 x와 y를 바꿔 9 × 16으로 씁니다) ---
const MAP_COLS = 16, MAP_ROWS = 9;
// 길 모양: 꺾이는 칸 목록 (칸 번호, 그릴 때는 칸 가운데). 첫 칸은 맵 밖(들어오는 곳), 마지막 칸이 기지입니다.
// 판마다 하나를 무작위로 고릅니다. 길이는 모두 34~38칸 안팎으로 맞추고, 나란한 길 사이에는 빈 칸을 2칸 이상 둡니다.
// 맵 하나 = 갈래(lane) 목록. 갈래 하나는 입구부터 출구까지의 꺾은선이고, 적은 갈래를 번갈아 걷습니다.
// 적 체력은 모든 맵이 같습니다. 맵은 무작위라, 길 모양만으로 난이도(보통의 봇 클리어율)가 비슷한 맵만 넣습니다. (2026-12-25, docs/research.md)
const PATHS = [
    [[[-1, 1], [11, 1], [11, 4], [4, 4], [4, 7], [15, 7]]],                    // S자 (36칸)
    [[[2, -1], [2, 7], [13, 7], [13, 1], [6, 1], [6, 4], [9, 4]]],              // 위에서 내려와 한 바퀴, 가운데 기지 (38칸, 34칸일 때 다른 길보다 많이 어려워 늘림)
    [[[-1, 1], [12, 1], [12, 7], [3, 7], [3, 4], [8, 4]]],                      // 소용돌이 (36칸)
    [[[1, -1], [1, 7], [5, 7], [5, 1], [9, 1], [9, 7], [13, 7], [13, 1]]],      // 세로 지그재그 (38칸)
    [[[16, 7], [10, 7], [10, 4], [14, 4], [14, 1], [2, 1], [2, 6], [6, 6]]],    // 오른쪽에서 들어와 왼쪽 기지 (37칸)
    // ↓ 여러 갈래 맵 (2026-12-18, 타워 디펜스 맵 유형 조사: docs/research.md). order: 적이 갈래를 고르는 차례 (없으면 번갈아). 첫 번째는 먼 길이고, 보스는 늘 먼 길로 갑니다.
    [[[-1, 1], [13, 1], [13, 4], [9, 4], [9, 7], [2, 7], [2, 4], [5, 4]],        // 갈림길: 오른쪽에서 두 갈래로 갈라졌다 다시 합쳐짐 (37칸)
     [[-1, 1], [13, 1], [13, 7], [9, 7], [2, 7], [2, 4], [5, 4]]],
    [[[-1, 1], [6, 1], [6, 4], [10, 4], [10, 1], [13, 1], [13, 7], [15, 7]],     // 두 입구 협곡: 입구 2개가 가운데서 합쳐짐 (27칸)
     [[-1, 7], [6, 7], [6, 4], [10, 4], [10, 1], [13, 1], [13, 7], [15, 7]]],
    [[[-1, 1], [13, 1], [13, 4], [8, 4], [2, 4], [2, 7], [5, 7]],                // 두 출구: 가운데서 갈라져 서로 다른 포탈로 (34칸 / 31칸)
     [[-1, 1], [13, 1], [13, 4], [8, 4], [8, 7], [14, 7]]],
    // ↓ 자동 생성 맵 38개 (tools/make_defense_maps.mjs 150 7 로 만든 후보 중, 봇 40판 클리어율 40~75%에서 55%에 가까운 것을 종류별로 고름. 2026-12-18)
    [[[-1, 0], [5, 0], [5, 7], [9, 7], [9, 4], [15, 4], [15, 0], [9, 0]]], // 한 길 35칸, 봇 55%
    [[[8, 9], [8, 7], [5, 7], [5, 4], [2, 4], [2, 0], [8, 0], [8, 4], [11, 4], [11, 7], [14, 7]]], // 한 길 33칸, 봇 55%
    [[[12, -1], [12, 1], [5, 1], [5, 4], [12, 4], [12, 7], [1, 7], [1, 4]]], // 한 길 35칸, 봇 55%
    [[[16, 4], [12, 4], [12, 7], [5, 7], [5, 4], [8, 4], [8, 1], [1, 1], [1, 7]]], // 한 길 35칸, 봇 55%
    [[[16, 4], [15, 4], [15, 7], [8, 7], [8, 4], [12, 4], [12, 1], [1, 1], [1, 4]]], // 한 길 34칸, 봇 55%
    [[[16, 1], [12, 1], [12, 8], [8, 8], [8, 1], [5, 1], [5, 4], [1, 4], [1, 1]]], // 한 길 34칸, 봇 55%
    [[[15, -1], [15, 4], [12, 4], [12, 1], [9, 1], [9, 8], [0, 8], [0, 4]]], // 한 길 33칸, 봇 55%
    [[[8, -1], [8, 0], [2, 0], [2, 4], [8, 4], [8, 8], [11, 8], [11, 0], [14, 0]]], // 한 길 34칸, 봇 55%
    [[[8, 9], [8, 7], [4, 7], [4, 0], [14, 0], [14, 4], [11, 4], [11, 7], [14, 7]]], // 한 길 35칸, 봇 57%
    [[[-1, 1], [2, 1], [2, 8], [5, 8], [5, 4], [8, 4], [8, 8], [14, 8], [14, 4]]], // 한 길 33칸, 봇 57%
    [[[8, 9], [8, 7], [1, 7], [1, 1], [5, 1], [5, 4], [8, 4], [8, 1], [12, 1], [12, 4]]], // 한 길 34칸, 봇 57%
    [[[5, -1], [5, 0], [15, 0], [15, 8], [12, 8], [12, 4], [8, 4], [8, 8]]], // 한 길 33칸, 봇 57%
    [[[-1, 8], [3, 8], [3, 0], [10, 0], [10, 4], [13, 4], [13, 8], [7, 8]]], // 한 길 35칸, 봇 57%
    [[[16, 0], [7, 0], [7, 4], [13, 4], [13, 8], [1, 8]]], // 한 길 34칸, 봇 57%
    [[[-1, 4], [4, 4], [4, 0], [10, 0], [10, 4], [7, 4], [7, 8], [13, 8], [13, 4]], [[-1, 4], [1, 4], [1, 0], [10, 0], [10, 4], [7, 4], [7, 8], [13, 8], [13, 4]]], // 갈림길 35/35칸, 봇 55%
    [[[16, 8], [15, 8], [15, 4], [12, 4], [12, 8], [9, 8], [9, 4], [6, 4], [6, 8], [0, 8], [0, 4]], [[16, 8], [15, 8], [15, 4], [12, 4], [12, 8], [9, 8], [9, 1], [0, 1], [0, 4]]], // 갈림길 35/33칸, 봇 57%
    [[[5, 9], [5, 7], [2, 7], [2, 0], [5, 0], [5, 4], [8, 4], [8, 7], [14, 7], [14, 4]], [[5, 9], [5, 7], [2, 7], [2, 0], [5, 0], [5, 4], [8, 4], [8, 7], [11, 7], [11, 4], [14, 4]]], // 갈림길 33/33칸, 봇 57%
    [[[-1, 0], [2, 0], [2, 8], [5, 8], [5, 0], [9, 0], [9, 4], [15, 4]], [[-1, 0], [2, 0], [2, 8], [5, 8], [5, 0], [12, 0], [12, 4], [15, 4]]], // 갈림길 35/35칸, 봇 53%
    [[[16, 1], [10, 1], [10, 4], [13, 4], [13, 8], [7, 8], [7, 4], [4, 4], [4, 1], [1, 1]], [[16, 1], [10, 1], [10, 4], [13, 4], [13, 8], [7, 8], [7, 4], [1, 4], [1, 1]]], // 갈림길 34/34칸, 봇 53%
    [[[-1, 0], [5, 0], [5, 4], [2, 4], [2, 8], [11, 8], [11, 4], [8, 4], [8, 0]], [[-1, 0], [5, 0], [5, 4], [2, 4], [2, 8], [11, 8], [11, 0], [8, 0]]], // 갈림길 36/36칸, 봇 53%
    [[[-1, 4], [2, 4], [2, 8], [5, 8], [5, 4], [11, 4], [11, 0], [14, 0], [14, 8]], [[-1, 4], [2, 4], [2, 8], [11, 8], [11, 0], [14, 0], [14, 8]]], // 갈림길 34/34칸, 봇 60%
    [[[16, 7], [12, 7], [12, 4], [15, 4], [15, 0], [2, 0], [2, 7]], [[16, 7], [12, 7], [12, 4], [15, 4], [15, 0], [9, 0], [9, 7], [2, 7]]], // 갈림길 33/33칸, 봇 60%
    [[[12, -1], [12, 4], [15, 4], [15, 8], [9, 8], [9, 4], [6, 4], [6, 0], [0, 0]], [[12, -1], [12, 4], [15, 4], [15, 8], [9, 8], [9, 4], [3, 4], [3, 0], [0, 0]]], // 갈림길 34/34칸, 봇 60%
    [[[15, -1], [15, 7], [12, 7], [12, 4], [2, 4], [2, 0], [9, 0]], [[15, -1], [15, 7], [9, 7], [9, 4], [2, 4], [2, 0], [9, 0]]], // 갈림길 34/34칸, 봇 50%
    [[[-1, 7], [12, 7], [12, 1], [5, 1], [5, 4], [2, 4], [2, 1]], [[16, 1], [15, 1], [15, 7], [12, 7], [12, 1], [5, 1], [5, 4], [2, 4], [2, 1]]], // 입구 2개 34/31칸, 봇 55%
    [[[2, -1], [2, 0], [5, 0], [5, 4], [8, 4], [8, 7], [14, 7], [14, 0], [11, 0], [11, 4]], [[2, 9], [2, 7], [5, 7], [5, 4], [8, 4], [8, 7], [14, 7], [14, 0], [11, 0], [11, 4]]], // 입구 2개 33/33칸, 봇 57%
    [[[15, -1], [15, 7], [3, 7], [3, 4], [0, 4], [0, 0], [6, 0]], [[12, -1], [12, 7], [3, 7], [3, 4], [0, 4], [0, 0], [6, 0]]], // 입구 2개 35/32칸, 봇 57%
    [[[7, -1], [7, 4], [13, 4], [13, 7], [4, 7], [4, 0], [1, 0], [1, 4]], [[10, -1], [10, 0], [13, 0], [13, 7], [4, 7], [4, 0], [1, 0], [1, 4]]], // 입구 2개 36/33칸, 봇 53%
    [[[1, -1], [1, 1], [7, 1], [7, 4], [13, 4], [13, 7], [1, 7], [1, 4]], [[13, -1], [13, 1], [7, 1], [7, 4], [13, 4], [13, 7], [1, 7], [1, 4]]], // 입구 2개 34/34칸, 봇 53%
    [[[14, -1], [14, 0], [8, 0], [8, 4], [5, 4], [5, 0], [2, 0], [2, 7], [8, 7]], [[16, 7], [14, 7], [14, 4], [5, 4], [5, 0], [2, 0], [2, 7], [8, 7]]], // 입구 2개 33/33칸, 봇 60%
    [[[16, 0], [8, 0], [8, 4], [12, 4], [12, 8], [1, 8], [1, 4]], [[-1, 0], [8, 0], [8, 4], [12, 4], [12, 8], [1, 8], [1, 4]]], // 입구 2개 34/35칸, 봇 60%
    [[[14, 9], [14, 4], [11, 4], [11, 8], [8, 8], [8, 4], [2, 4], [2, 0], [8, 0]], [[14, 9], [14, 4], [11, 4], [11, 8], [8, 8], [8, 4], [2, 4], [2, 8], [5, 8]]], // 출구 2개 34/31칸, 봇 55%
    [[[9, -1], [9, 0], [15, 0], [15, 8], [12, 8], [12, 4], [9, 4], [9, 8], [2, 8]], [[9, -1], [9, 0], [15, 0], [15, 8], [12, 8], [12, 4], [9, 4], [9, 8], [5, 8], [5, 4]]], // 출구 2개 35/36칸, 봇 55%
    [[[9, 9], [9, 8], [15, 8], [15, 1], [12, 1], [12, 4], [9, 4], [9, 1], [2, 1], [2, 4]], [[9, 9], [9, 8], [15, 8], [15, 1], [12, 1], [12, 4], [5, 4], [5, 8], [2, 8]]], // 출구 2개 35/33칸, 봇 57%
    [[[16, 0], [11, 0], [11, 4], [14, 4], [14, 7], [4, 7], [4, 4], [8, 4], [8, 0]], [[16, 0], [11, 0], [11, 4], [14, 4], [14, 7], [4, 7], [4, 0]]], // 출구 2개 35/31칸, 봇 57%
    [[[16, 1], [15, 1], [15, 4], [12, 4], [12, 8], [1, 8], [1, 4], [8, 4], [8, 1]], [[16, 1], [15, 1], [15, 4], [12, 4], [12, 8], [1, 8], [1, 4], [5, 4], [5, 1]]], // 출구 2개 35/32칸, 봇 53%
    [[[8, 9], [8, 7], [2, 7], [2, 0], [5, 0], [5, 4], [11, 4], [11, 7], [14, 7]], [[8, 9], [8, 7], [2, 7], [2, 0], [5, 0], [5, 4], [8, 4], [8, 0], [11, 0]]], // 출구 2개 33/31칸, 봇 53%
    [[[-1, 4], [0, 4], [0, 0], [3, 0], [3, 8], [6, 8], [6, 4], [12, 4], [12, 8], [15, 8]], [[-1, 4], [0, 4], [0, 0], [3, 0], [3, 8], [6, 8], [6, 4], [12, 4], [12, 8], [9, 8]]], // 출구 2개 35/35칸, 봇 53%
    // ↓ 갈래가 더 많은 맵 16개 (2026-12-25, 같은 도구로 종류마다 따로(80 11 detour, 80 11 triple, 80 11 both, 80 11 gates) 만든 후보 중, 봇 400판 클리어율이 다른 맵과 같은 범위(47~60%)인 것을 고름)
    //   gates: 입구가 웨이브마다 하나씩 번갈아 열림
    { lanes: [[[-1, 7], [5, 7], [5, 4], [2, 4], [2, 1], [8, 1], [8, 7], [11, 7], [11, 4], [14, 4]], [[-1, 7], [5, 7], [5, 4], [2, 4], [2, 1], [14, 1], [14, 4]]], order: [0, 0, 0, 0, 1] }, // 지름길 35/29칸, 봇 56%
    { lanes: [[[12, -1], [12, 4], [15, 4], [15, 7], [6, 7], [6, 4], [9, 4], [9, 0], [3, 0]], [[12, -1], [12, 4], [15, 4], [15, 7], [6, 7], [6, 4], [3, 4], [3, 0]]], order: [0, 0, 0, 0, 1] }, // 지름길 35/29칸, 봇 57%
    { lanes: [[[4, 9], [4, 7], [1, 7], [1, 4], [4, 4], [4, 1], [14, 1], [14, 4], [11, 4], [11, 7], [14, 7]], [[4, 9], [4, 7], [8, 7], [8, 1], [14, 1], [14, 4], [11, 4], [11, 7], [14, 7]]], order: [0, 0, 0, 0, 1] }, // 지름길 35/29칸, 봇 56%
    { lanes: [[[14, 9], [14, 0], [11, 0], [11, 4], [8, 4], [8, 0], [4, 0], [4, 4], [1, 4], [1, 8]], [[14, 9], [14, 8], [11, 8], [11, 4], [8, 4], [8, 0], [4, 0], [4, 4], [1, 4], [1, 8]]], order: [0, 0, 0, 0, 1] }, // 지름길 37/29칸, 봇 56%
    [[[-1, 4], [8, 4], [8, 1], [11, 1], [11, 4], [14, 4], [14, 7], [8, 7]], [[1, -1], [1, 1], [11, 1], [11, 4], [14, 4], [14, 7], [8, 7]], [[1, 9], [1, 7], [4, 7], [4, 4], [8, 4], [8, 1], [11, 1], [11, 4], [14, 4], [14, 7], [8, 7]]], // 입구 3개 29/26/32칸, 봇 56%
    [[[14, -1], [14, 0], [8, 0], [8, 4], [4, 4], [4, 7], [1, 7], [1, 0], [4, 0]], [[14, 9], [14, 4], [4, 4], [4, 7], [1, 7], [1, 0], [4, 0]], [[11, 9], [11, 7], [8, 7], [8, 4], [4, 4], [4, 7], [1, 7], [1, 0], [4, 0]]], // 입구 3개 30/30/27칸, 봇 50%
    [[[-1, 0], [3, 0], [3, 4], [7, 4], [7, 7], [10, 7], [10, 0], [13, 0], [13, 4]], [[0, 9], [0, 4], [7, 4], [7, 7], [10, 7], [10, 0], [13, 0], [13, 4]], [[3, 9], [3, 4], [7, 4], [7, 7], [10, 7], [10, 0], [13, 0], [13, 4]]], // 입구 3개 31/31/28칸, 봇 56%
    [[[16, 4], [14, 4], [14, 1], [8, 1], [8, 7], [1, 7], [1, 4], [4, 4]], [[16, 7], [11, 7], [11, 1], [8, 1], [8, 7], [1, 7], [1, 4], [4, 4]], [[-1, 1], [8, 1], [8, 7], [1, 7], [1, 4], [4, 4]]], // 입구 3개 29/32/27칸, 봇 53%
    [[[1, -1], [1, 4], [5, 4], [5, 7], [15, 7], [15, 4], [8, 4]], [[1, 9], [1, 4], [5, 4], [5, 7], [15, 7], [15, 4], [12, 4], [12, 1]]], // 입구 2개·출구 2개 31/30칸, 봇 56%
    [[[15, 9], [15, 1], [5, 1], [5, 4], [1, 4], [1, 8]], [[12, 9], [12, 8], [8, 8], [8, 4], [12, 4], [12, 1], [5, 1], [5, 4], [1, 4], [1, 1]]], // 입구 2개·출구 2개 28/32칸, 봇 49%
    [[[16, 0], [5, 0], [5, 7], [9, 7], [9, 4], [15, 4]], [[2, 9], [2, 0], [5, 0], [5, 7], [9, 7], [9, 4], [12, 4], [12, 7]]], // 입구 2개·출구 2개 30/31칸, 봇 52%
    [[[-1, 7], [5, 7], [5, 4], [2, 4], [2, 0], [11, 0], [11, 4]], [[11, 9], [11, 7], [5, 7], [5, 4], [2, 4], [2, 0], [14, 0]]], // 입구 2개·출구 2개 28/29칸, 봇 52%
    { lanes: [[[16, 0], [4, 0], [4, 7], [8, 7], [8, 4], [11, 4], [11, 7], [14, 7]], [[-1, 7], [1, 7], [1, 0], [4, 0], [4, 7], [8, 7], [8, 4], [11, 4], [11, 7], [14, 7]]], gates: true }, // 번갈아 열리는 입구 34/34칸, 봇 56%
    { lanes: [[[13, 9], [13, 4], [10, 4], [10, 8], [3, 8], [3, 4], [7, 4], [7, 1], [3, 1]], [[13, -1], [13, 1], [10, 1], [10, 8], [3, 8], [3, 4], [7, 4], [7, 1], [3, 1]]], gates: true }, // 번갈아 열리는 입구 33/33칸, 봇 52%
    { lanes: [[[-1, 8], [4, 8], [4, 4], [8, 4], [8, 0], [11, 0], [11, 8], [14, 8], [14, 4]], [[1, -1], [1, 0], [4, 0], [4, 4], [8, 4], [8, 0], [11, 0], [11, 8], [14, 8], [14, 4]]], gates: true }, // 번갈아 열리는 입구 34/33칸, 봇 57%
    { lanes: [[[16, 0], [14, 0], [14, 4], [8, 4], [8, 7], [5, 7], [5, 4], [2, 4], [2, 0], [8, 0]], [[16, 7], [11, 7], [11, 4], [8, 4], [8, 7], [5, 7], [5, 4], [2, 4], [2, 0], [8, 0]]], gates: true }, // 번갈아 열리는 입구 33/32칸, 봇 57%
];
// 타워는 길이 아닌 칸이면 어디든 놓을 수 있습니다. (배치 칸을 정해 두지 않음)

// --- 웨이브 (n = 1부터) ---
const WAVE = {
    count: (n) => 6 + Math.round(n * 0.5),                               // 적 수
    // 적 체력 배수 (웨이브 10에서 약 17배, 25에서 약 158배). 합칠 때마다 데미지가 MERGE_POWER배(C# DefenseRules)가 되어서, 합치는 횟수가 쌓이는 뒤쪽일수록 가파르게 올립니다.
    // 합쳐도 진화로 오른 능력치만큼만 세지던 때(1 + 0.1 × (n - 1) + 0.055 × (n - 1)², 25에서 약 35배)와 보통 난이도에서 막는 비율이 비슷하게(봇 45 → 50%) 맞춘 값 (2026-12-26, docs/research.md)
    hp: (n) => 1 + 0.2 * (n - 1) + 0.12 * (n - 1) ** 2 + 0.006 * (n - 1) ** 3,
    gap: (n) => Math.max(0.45, 1.1 - n * 0.03),                          // 나오는 간격 (초)
    rosterWindow: (n, size) => Math.min(size, 4 + Math.floor(n / 2)),    // 적 목록(약한 순)에서 앞쪽 몇 종까지 나오는지
};
// 끝없는 웨이브: 마지막 웨이브(setup.waves)를 다 막은 뒤 계속하면, 넘어선 수 k마다 아래처럼 어려워집니다. 보스는 bossEvery웨이브마다, twoBosses웨이브부터는 둘씩
// (두 숫자는 도움말 web.defense.guide.endless에도 적혀 있으니 바꾸면 같이 고치기)
const ENDLESS = { hp: 1.09, count: 0.5, maxCount: 28, gap: 0.008, minGap: 0.28, speed: 0.012, maxSpeed: 1.55, bossEvery: 5, bossHp: 0.02, twoBosses: 50, last: 100 };
// 타입 적응(어려움부터, C# DefenseRules.Levels의 Adapt): 이 웨이브부터, 가장 많이 놓은 기술 타입 하나가 적에게 덜 통합니다.
const ADAPT_FROM = 6;
// 메가진화 (보스를 잡으면 보상에 메가스톤 카드). 메가폼 종족값에 더해 데미지 ×MEGA_POWER, 사거리 +MEGA_RANGE칸
const MEGA_POWER = 1.25, MEGA_RANGE = 0.3, MEGA_CARDS = 3, MEGA_SIZE = 1.2;
const BOSS_SIZE = 3.1;       // 보스 그림 크기 (칸, 일반 적은 1.25)
const BOSS_APART = 3;        // 보스가 둘일 때 앞 보스와 벌리는 거리 (칸). 붙어 나오면 그림과 체력 막대가 겹쳐 한 마리처럼 보임
const BOSS_HP = 5;           // 보스 체력 배수 (그 웨이브 체력 배수에 더 곱함, 일반 적이 세진 만큼 12 → 6 → 5(25웨이브)로 낮춤)
// 적이 나오는 자리: 길 첫 점은 맵 밖 한 칸이라, 맵에 들어온 첫 칸(몬스터볼)부터 걷습니다. (2026-12-18, 그만큼 길이 1칸 짧아짐)
const START_D = 1;
const LEAK_DAMAGE = 1, BOSS_LEAK_DAMAGE = 5;
const LEVEL_POWER = 0.15;    // 타워 레벨 1마다 데미지 +15% (웨이브를 넘길 때마다 레벨 +1)
const SLOW_FACTOR = 0.6, SLOW_SECONDS = 1.2;

// 상태이상: 공격 기술이 원작에서 거는 것을 확률(C# DefenseRules.AilmentFor)로 겁니다.
// dps는 걸 때 준 데미지에 대한 1초당 비율, 보스는 멈추는 시간(얼음·잠듦·마비의 멈칫)이 BOSS_STOP배로 짧습니다.
const AILMENT = {
    burn: { seconds: 3, dps: 0.3 },                    // 화상: 3초 동안 계속 데미지 (다시 걸면 새로 3초)
    poison: { seconds: 4, dps: 0.12, stacks: 5 },      // 독: 4초 동안 계속 데미지, 최대 5번 겹침
    paralysis: { seconds: 1.5, speed: 0.75, stun: 0.25 }, // 마비: 1.5초 동안 속도 75% + 걸릴 때 0.25초 멈칫 (마비 기술은 원래 느려짐도 있음)
    freeze: { seconds: 0.7 },                          // 얼음: 0.7초 동안 멈춤
    sleep: { seconds: 1.5 },                           // 잠듦: 1.5초 동안 멈춤 (다시 맞으면 깸)
};
// STOP_IMMUNE: 멈춤(얼음·잠듦·마비 멈칫)이 끝난 뒤 이 시간(초) 동안은 다시 멈추지 않습니다. (빨리 때리는 포켓몬이 적을 계속 묶어 두지 않게)
const AILMENT_TICK = 0.5, BOSS_STOP = 0.3, STOP_IMMUNE = 1.5;
// 걸린 적 머리 위에 그리는 상태 그림 (survival-scenes.js). 독·얼음은 몸 색을 바꿔 보여 줍니다.
const AILMENT_MARK = { burn: "stBurning", sleep: "stSleep", paralysis: "stStunned" };

// 공격 모양별 타워 동작 (range: 사거리 칸, cd: 재사용 초, power: 데미지 배수)
const KIND = {
    bolt: { range: 3.2, cd: 1.0, power: 1.0 },                              // 한 마리에게 날아가는 탄
    chain: { range: 2.8, cd: 1.2, power: 0.8, jumps: 3, jumpRange: 1.4, falloff: 0.8 }, // 맞은 적 주변으로 튐
    spray: { range: 2.2, cd: 1.3, power: 0.7, arc: 0.6 },                   // 앞쪽 부채꼴 (반각, 라디안)
    aura: { range: 2.4, cd: 2.6, power: 0.3, radius: 0.9, life: 2.4, tick: 0.4 }, // 적 발밑에 지속 장판
    slash: { range: 1.5, cd: 0.9, power: 1.2, splash: 0.6 },               // 가까운 적 강타 + 바로 옆
    nova: { range: 1.7, cd: 2.0, power: 0.9 },                              // 주변 전부
    orbit: { range: 1.4, cd: 0.45, power: 0.3 },                            // 주변을 계속 때림
};
// 준비 시간(초): 이 시간이 지나면 다음 웨이브가 저절로 시작합니다. (버튼을 누르면 바로 시작)
// 첫 웨이브는 배치할 시간을 넉넉히 주고, 포켓몬을 한 마리 이상 놓은 뒤부터 셉니다.
const BUILD_TIME = { first: 20, next: 12 };
const PROJECTILE_SPEED = 9;  // 칸/초
const MAX_NUMBERS = 40;
const SECTOR_TO_ROW = [2, 1, 0, 7, 6, 5, 4, 3];
// 기술 효과(서바이벌과 같은 도트 그림): 한 점의 크기 = 칸 / FX_DOTS. 칸에 맞춘 포켓몬 그림의 한 점과 비슷한 크기입니다.
const FX_DOTS = 27;
const MAX_FX = { cast: 10, hit: 30, poof: 30, nova: 10, spray: 14, slash: 12, chain: 30, levelup: 4 }; // 종류마다 동시에 띄우는 수
const HIT_PICTURE = { bolt: "burst", spray: "hitSpark", slash: "hitSpark", nova: "hitBlunt", orbit: "hitRing", aura: "hitSpark" }; // 맞을 때 (연쇄 번개는 감전 그림이 대신함)
const SHOT_R = 6, ORB_R = 7;  // 탄과 구슬의 크기(점)
const TOP_BAR = 88;          // 위쪽 상태 줄 2줄(웨이브·기지 / 다음 웨이브·시너지) + 버튼 높이 (px)

// --- 시너지: 맵에 놓은 서로 다른 포켓몬(진화 계열) 수로 셉니다. 2종이면 1단계, 3종 이상이면 2단계 ---
const SYN_TIER = (count) => (count >= 3 ? 2 : count >= 2 ? 1 : 0);
const TYPE_SYN = [0, 0.15, 0.3];   // 같은 기술 타입: 그 타입 포켓몬 데미지 +15% / +30%
// 같은 공격 모양: 모양마다 다른 강화 (값은 [없음, 1단계, 2단계])
const KIND_SYN = {
    bolt: { dmg: [0, 0.15, 0.3] },      // 탄: 데미지 +
    orbit: { dmg: [0, 0.2, 0.4] },      // 회전: 데미지 +
    chain: { jumps: [0, 1, 2] },        // 연쇄: 튀는 횟수 +
    spray: { arc: [1, 1.25, 1.5] },     // 부채꼴: 각도 ×
    aura: { life: [1, 1.4, 1.8] },      // 장판: 남는 시간 ×
    slash: { splash: [0, 0.3, 0.6] },   // 베기: 옆 적 맞히는 거리 + (칸)
    nova: { cd: [1, 0.85, 0.7] },       // 충격파: 재사용 시간 ×
};
// 지닌 물건: 보스 웨이브를 막으면 셋 중 하나를 골라 그 판 동안 지닙니다. 같은 물건은 한 번만 나오고, 손해 보는 효과는 없습니다.
// 목록과 그림 순서는 Game/HeldItems.cs, 이름과 설명은 lang의 web.held.*.defense (수치를 바꾸면 설명도 같이 고치기)
// need: 이런 포켓몬이 있을 때만 나옵니다. (쓸모없는 물건이 나오지 않게)
const CLOSE_KINDS = new Set(["slash", "nova", "orbit"]); // 가까이서 싸우는 공격 모양 (나머지는 멀리서)
const HELD = {
    leftovers: { heal: 1, waves: 2 },                // 이만큼 막을 때마다 회복하는 기지 체력
    focusSash: { hp: 5 },                            // 기지가 무너질 때 한 번 버티고 남는 기지 체력
    assaultVest: { base: 5 },                        // 기지 최대 체력
    rockyHelmet: { bossLeak: 4 },                    // 보스가 기지에 닿았을 때 잃는 기지 체력 (원래 BOSS_LEAK_DAMAGE)
    muscleBand: { power: 1.2, need: (t) => CLOSE_KINDS.has(t.kind) },
    wiseGlasses: { power: 1.2, need: (t) => !CLOSE_KINDS.has(t.kind) },
    expertBelt: { power: 1.4 },                      // 효과가 굉장한 공격
    scopeLens: { chance: 0.2, power: 1.5 },          // 급소
    quickClaw: { rate: 1.1 },                        // 공격 속도
    wideLens: { range: 0.2 },                        // 사거리 (칸)
    ironBall: { speed: 0.92 },                       // 적 이동 속도
    luckyEgg: { waves: 3 },                          // 이만큼 막을 때마다 레벨 +1
    kingsRock: { chance: 0.15, stun: 1 },            // 맞은 적이 풀죽어 멈추는 확률과 시간(초). 보스는 짧게
    lightClay: { time: 2, chance: 1.5, need: (t) => !!t.ailment }, // 상태이상 시간과 걸리는 확률
};
const HELD_CARDS = 3;
// 위험한 거래: 3·8·13·18·23…웨이브를 막으면 두 장이 나오고, 안 받아도 됩니다. 보상은 바로 받고, 그 대신 waves웨이브 동안 적이 강해집니다. (운에 맡기는 것은 없음)
// speed·count·hp·boss·leak: 적 속도·적 수·적 체력·보스 체력·기지가 잃는 체력의 배수. 이름과 설명은 lang의 web.defense.deal.* (수치를 바꾸면 설명도 같이 고치기)
const DEALS = {
    rush: { waves: 4, speed: 1.4, base: 3 },    // 보상: 기지 최대 체력 +, 그만큼 회복
    horde: { waves: 4, count: 1.35, cards: 1 }, // 보상: 포켓몬 카드를 한 번 더 고름
    shell: { waves: 4, hp: 1.3, levels: 2 },    // 보상: 모든 포켓몬 레벨 +
    giant: { waves: 2, boss: 1.25, more: 1 },   // 보상: 이 판이 끝날 때까지 포켓몬 카드가 한 장 더 나오고, 다시 뽑기도 한 번 더
    brink: { waves: 3, leak: 1.5, item: 1 },    // 보상: 지닌 물건 고르기
};
const TEAM_SIZE = 5;          // 순위표에 올리는 포켓몬 수 (C# DefenseRules.TEAM_SIZE와 같게)
const DEAL_EVERY = 5, DEAL_AT = 3, DEAL_CARDS = 2;
const CARDS = 3, MAX_CARDS = 5;      // 포켓몬 카드 수
// 공격 대상 고르기: 선두(출구에 가장 가까운 적), 강함(지금 체력이 가장 많은 적), 가까움. 주변을 모두 때리는 공격 모양은 고를 필요가 없습니다.
const AIMS = ["first", "strong", "near"];
const NO_AIM = new Set(["nova", "orbit"]);
const HELD_CELL = 12;        // ui/held_items.png 한 칸 (점)
const REROLLS = 1;           // 보상 화면마다 다시 뽑기 횟수
// 다음 웨이브 상성 표시: 이 포켓몬 기술의 평균 상성이 이 값 이상이면 ▲, 이하이면 ▼ (보스는 3마리 몫으로 셈)
const PREVIEW_GOOD = 1.3, PREVIEW_BAD = 0.8, PREVIEW_BOSS_WEIGHT = 3;
const PORTAL = { steps: 12, ms: 105 }; // 기지 포탈의 소용돌이: 장면 수와 장면마다 시간
const ROAD_DEPTH = 0.2;      // 길이 풀밭보다 내려가 보이는 깊이 (칸). 흙벽이 이만큼 보이고 적도 이만큼 아래에 그립니다.

let game = null;

export async function start(canvas, setupJson, dotnet) {
    stop();
    const next = new Game(canvas, JSON.parse(setupJson), dotnet);
    game = next;
    await next.load();
    if (game === next) next.begin();
}

export function stop() {
    game?.destroy();
    game = null;
}

export function startWave() { return game?.startWave() ?? false; }
export function choose(index) { game?.choose(index); }
export function reroll() { return game?.reroll() ?? false; }
export function chooseItem(index) { game?.chooseItem(index); } // -1이면 받지 않음
export function chooseDeal(index) { game?.chooseDeal(index); } // -1이면 거래하지 않음
export function continueEndless() { game?.continueEndless(); }
export function endRun() { game?.finish(true); }               // 마지막 웨이브까지 막고 끝내기
export function getState() { return JSON.stringify(game ? { items: Object.keys(game.held ?? {}), deals: game.deals ?? [] } : {}); } // 일시정지 화면
export function setSpeed(speed) { if (game) game.speed = speed; }
export function setPaused(paused) { game?.setPaused(paused, false); }
export function quit() { game?.finish(false); }

function loadImage(src) {
    return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = src;
    });
}

// 스프라이트 시트: 가로는 프레임, 세로는 방향. 프레임 시간은 1/60초 단위입니다. (survival.js와 같음)
function makeSprite(data, image) {
    const durations = data.durations.length === data.cols ? data.durations.map(d => Math.max(1, d) * 1000 / 60) : Array(data.cols).fill(200);
    return { image, fw: data.fw, fh: data.fh, cols: data.cols, rows: data.rows, durations, total: durations.reduce((a, b) => a + b, 0), box: contentBox(image, data.fw, data.fh) };
}

// 모든 프레임에서 실제로 그려진(투명하지 않은) 부분을 합친 상자 (프레임 안 좌표).
// 포켓몬마다 그림 틀에 여백이 달라서(종이신도처럼 틀은 크고 그림은 작은 경우) 틀 높이로 맞추면 크기가 들쭉날쭉합니다.
function contentBox(image, fw, fh) {
    try {
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const g = canvas.getContext("2d", { willReadFrequently: true });
        g.drawImage(image, 0, 0);
        const px = g.getImageData(0, 0, image.width, image.height).data;
        // 자리는 모든 프레임을 합친 상자 가운데로, 크기는 프레임별 높이의 평균으로 잽니다.
        // (날개를 퍼덕이는 포켓몬은 합친 상자가 커서, 그걸로 크기를 맞추면 작게 보임)
        const cols = Math.floor(image.width / fw), rows = Math.floor(image.height / fh);
        const fTop = new Array(cols * rows).fill(fh), fBottom = new Array(cols * rows).fill(-1);
        let left = fw, right = -1, top = fh, bottom = -1;
        for (let y = 0; y < rows * fh; y++) {
            const fy = y % fh, fr = Math.floor(y / fh);
            for (let x = 0; x < cols * fw; x++) {
                if (px[(y * image.width + x) * 4 + 3] < 16) continue;
                const fx = x % fw, f = fr * cols + Math.floor(x / fw);
                if (fx < left) left = fx;
                if (fx > right) right = fx;
                if (fy < top) top = fy;
                if (fy > bottom) bottom = fy;
                if (fy < fTop[f]) fTop[f] = fy;
                if (fy > fBottom[f]) fBottom[f] = fy;
            }
        }
        if (right < 0) return null;
        let sum = 0, count = 0, tops = 0;
        for (let f = 0; f < fTop.length; f++) if (fBottom[f] >= 0) { sum += fBottom[f] - fTop[f] + 1; tops += fTop[f]; count++; }
        // head: 머리 끝 높이의 평균 (통통 튀는 포켓몬은 가장 높이 뛴 장면으로 재면 체력 막대가 머리에서 멀리 뜸)
        return { cx: (left + right + 1) / 2, cy: (top + bottom + 1) / 2, top, bottom: bottom + 1, h: sum / count, head: tops / count };
    } catch {
        return null; // 읽을 수 없으면 예전처럼 틀 높이 기준
    }
}

// 포켓몬 그림의 크기: 보통 포켓몬(키 24점)의 키가 자리 높이(drawSprite height)의 0.65배가 되는 점 크기로 모두 똑같이 그립니다.
// 그래서 작은 포켓몬은 작게, 진화한 포켓몬은 크게 보입니다. 키가 자리 높이의 1.07배를 넘는 포켓몬만 더 작은 점으로 그립니다.
const SPRITE_CONTENT = 0.65, SPRITE_TALL = 24, SPRITE_LIMIT = 1.07;

// 배율을 가까운 정수로 (한 점이 화면 픽셀 몇 개에 딱 떨어져야 점 크기가 고릅니다). 비율로 더 가까운 쪽을 고릅니다: 1.4배 → 1, 1.5배 → 2
const wholeScale = (v) => { const n = Math.max(1, Math.floor(v)); return v * v >= n * (n + 1) ? n + 1 : n; };

function frameAt(sprite, ms) {
    let t = ms % sprite.total;
    for (let i = 0; i < sprite.durations.length; i++) {
        if (t < sprite.durations[i]) return i;
        t -= sprite.durations[i];
    }
    return 0;
}

function rowFor(dx, dy) {
    const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return SECTOR_TO_ROW[(sector + 8) % 8];
}

function hash(x, y, salt) {
    let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

// 누른 키 이름. 한글 입력 상태에서는 글자가 "ㅇ"처럼 와서, 영문이 아니면 자판 자리로 봅니다. (P)
const keyOf = (e) => /^Key[A-Z]$/.test(e.code) && !/^[a-z]$/i.test(e.key) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();

class Game {
    constructor(canvas, setup, dotnet) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.setup = setup;
        this.level = setup.level || { hp: 1, count: 1, speed: 1, adapt: 0 }; // 난이도 (C# DefenseRules.Levels)
        this.dotnet = dotnet;
        this.texts = setup.texts || {};
        this.running = false;
        this.finished = false;
        this.raf = 0;
        this.listeners = [];
        this.route = PATHS[Math.floor(Math.random() * PATHS.length)]; // 이번 판의 길 (판마다 무작위, 갈래 목록 또는 { lanes, order, gates })
    }

    async load() {
        const sprite = async (data) => {
            if (!data) return null;
            const image = await loadImage(data.url);
            return image ? makeSprite(data, image) : null;
        };
        const s = this.setup;
        this.lineSprites = await Promise.all(s.lines.map(line => Promise.all(line.stages.map(st => sprite(st.idle)))));
        this.megaSprites = await Promise.all(s.lines.map(line => Promise.all((line.megas || []).map(m => sprite(m.idle)))));
        this.enemySprites = await Promise.all(s.enemies.map(e => sprite(e.sprite)));
        this.bossSprites = await Promise.all(s.bosses.map(e => sprite(e.sprite)));
        this.heldImage = await loadImage("ui/held_items.png");
        this.tiles = await import(`./field-dots.js${new URL(import.meta.url).search}`); // 맵 그림 (이 파일과 같은 버전 꼬리 ?v=)
        const looks = Object.keys(this.tiles.LOOKS);
        this.look = looks[Math.floor(Math.random() * looks.length)];                    // 이번 판의 배경 (길과 따로 무작위)
        this.mark = this.tiles.LOOKS[this.look].mark ?? "#ffffff";                      // 칸 표시 색
        await this.loadEffects();
    }

    // --- 기술 효과 (서바이벌과 같은 도트 그림. 그림은 survival-scenes.js, 점판은 survival-dots.js) ---

    async loadEffects() {
        this.fx = [];
        try { this.dots = await import(`./survival-dots.js${new URL(import.meta.url).search}`); } catch { return; } // 이 파일과 같은 버전 꼬리(?v=)
        this.ground = new this.dots.DotLayer(); // 포켓몬 아래 (장판, 갈라진 땅)
        this.air = new this.dots.DotLayer();    // 포켓몬 위
    }

    // 효과 하나를 띄웁니다. x, y는 칸 좌표. 같은 종류가 너무 많으면 건너뜁니다.
    // o: type(타입 색), range(크기, 칸) 또는 r(크기, 점), angle(방향), mirror(방향을 축으로 뒤집음), pace(재생 배속)
    addFx(name, group, x, y, o = {}) {
        const info = this.dots?.FX[name];
        if (!info || this.fx.filter(fx => fx.group === group).length >= (MAX_FX[group] ?? 20)) return;
        const fx = { ...o, name, group, x, y, t: 0, max: info.s / (o.pace ?? 1) };
        this.fx.push(fx);
        if (info.under) this.fx.push({ ...fx, name: info.under, group: "under", ground: true });
    }

    begin() {
        const s = this.setup;
        this.towers = [];
        this.options = null;    // 고르는 중인 보상 카드
        this.nextId = 1;
        // 서로 다른 포켓몬 START_TOWERS마리(처음 모습)로 시작합니다.
        const order = s.lines.map((_, i) => i).sort(() => Math.random() - 0.5);
        for (const line of order.slice(0, s.startTowers)) this.towers.push(this.makeTower(line, 0, 1));
        this.enemies = [];
        this.projectiles = [];
        this.zones = [];
        this.fx = [];
        this.numbers = [];
        this.wave = 0;          // 다 막아 낸 웨이브 수
        this.phase = "build";   // build(배치) → wave(전투) → reward(보상 고르기) → build … → over. 마지막 웨이브를 막으면 clear(계속할지 묻는 중)
        this.steps = [];        // 남은 보상 화면 (nextStep)
        this.deals = [];        // 켜져 있는 거래 { id, left(남은 웨이브) }
        this.dealOptions = null; // 고르는 중인 거래
        this.cardCount = CARDS;
        this.cleared = false;   // 마지막 웨이브까지 막았는지 (끝없는 웨이브에서 져도 클리어)
        this.endless = false;
        this.adapted = null;    // 적이 적응한 기술 타입
        this.buildLeft = BUILD_TIME.first;
        this.syn = { type: new Map(), kind: new Map() };
        this.rerolls = 0;
        this.nextQueue = this.rollQueue(1);
        this.baseMax = s.baseHp;
        this.baseHp = s.baseHp;
        this.held = {};           // 지닌 물건 (이름 → 효과 수치)
        this.itemOptions = null;  // 고르는 중인 지닌 물건 (이름)
        this.sashUsed = false;
        this.bonusLevels = 0;     // 웨이브 말고 다른 것으로 오른 레벨 (새로 오는 포켓몬도 같은 레벨로)
        this.kills = 0;
        this.time = 0;
        this.speed = 1;
        this.paused = false;
        this.selected = null;   // 고른 타워
        this.banner = null;
        this.spawnQueue = [];
        this.spawnTimer = 0;
        this.spawnCount = 0;

        this.resize();
        this.listen(window, "resize", () => this.resize());
        this.listen(this.canvas, "contextrestored", () => { this.redrawAt = 0; }); // 그래픽 드라이버가 다시 시작되면 그려 둔 것이 지워짐
        this.listen(document, "visibilitychange", () => {
            if (document.hidden) this.setPaused(true, true);
            else this.redrawSoon(); // 휴대폰은 다른 앱에 다녀오면 그려 둔 것을 지우기도 함
        });
        this.listen(this.canvas, "pointerdown", (e) => this.onPointerDown(e));
        this.listen(this.canvas, "pointermove", (e) => this.onPointerMove(e));
        this.listen(this.canvas, "pointerup", (e) => this.onPointerUp(e));
        this.listen(this.canvas, "pointercancel", (e) => { if (this.drag?.id === e.pointerId) { this.drag = null; this.redrawSoon(); } });
        this.listen(this.canvas, "pointerleave", () => { if (!this.drag) this.hover = null; });
        this.listen(this.canvas, "contextmenu", (e) => e.preventDefault());
        // 배속·일시정지 버튼을 마우스로 눌러도 초점이 남지 않게 합니다. (남으면 스페이스가 그 버튼을 또 누름)
        this.listen(this.canvas.parentElement, "mousedown", (e) => { if (e.target.closest(".defense-controls")) e.preventDefault(); });
        this.listen(window, "keydown", (e) => {
            const key = keyOf(e);
            if (key === "escape" || key === "p") this.setPaused(!this.paused, true);
            // 버튼에 초점이 있으면 그 버튼만 눌립니다. (계속하기를 Enter로 누를 때 웨이브까지 시작되지 않게)
            else if ((key === " " || key === "enter") && !this.paused && !(e.target instanceof HTMLButtonElement)) { if (this.startWave()) this.notifyPhase(); }
        });

        if (this.route.gates) this.showBanner(this.texts.gate || "", 3);
        this.notifyPhase();
        this.running = true;
        this.last = performance.now();
        const stopped = () => this.paused || this.phase === "over";
        const loop = (now) => {
            if (!this.running) return;
            const dt = Math.min(now - this.last, 50) / 1000;
            this.last = now;
            if (!stopped()) {
                // 2배속은 한 프레임을 두 번 진행합니다. (한 번에 크게 움직이면 탄이 적을 지나칠 수 있어서)
                for (let i = 0; i < this.speed; i++) this.update(dt);
            }
            if (!stopped()) {
                this.render(dt);
                this.redrawAt = now + REDRAW_AFTER;
            } else if (now >= this.redrawAt) {
                this.render(dt);
                this.redrawAt = Infinity;
            }
            this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
    }

    listen(target, type, handler) {
        target.addEventListener(type, handler);
        this.listeners.push(() => target.removeEventListener(type, handler));
    }

    destroy() {
        this.running = false;
        cancelAnimationFrame(this.raf);
        for (const remove of this.listeners) remove();
        this.listeners = [];
    }

    sound(notes) {
        if (!this.setup.muted) window.tamaPoke?.playNotes(notes);
    }

    setPaused(paused, notify) {
        if (this.phase === "over" || this.phase === "clear" || this.paused === paused) return;
        this.paused = paused;
        if (notify) this.dotnet.invokeMethodAsync("OnPauseChanged", paused);
    }

    notifyPhase() {
        this.dotnet.invokeMethodAsync("OnPhase", this.phase, this.wave);
    }

    // --- 맵과 화면 배치 ---

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.viewW = Math.max(1, rect.width);
        this.viewH = Math.max(1, rect.height);
        this.canvas.width = Math.round(this.viewW * this.dpr);
        this.canvas.height = Math.round(this.viewH * this.dpr);

        // 세로 화면이면 맵을 뒤집어(x ↔ y) 세로로 길게 씁니다. 경로 모양은 그대로입니다.
        const portrait = this.viewH > this.viewW * 1.05;
        if (portrait !== this.portrait) {
            this.portrait = portrait;
            this.buildMap();
            this.projectiles = [];
                this.zones = [];
        }
        this.cols = portrait ? MAP_ROWS : MAP_COLS;
        this.rows = portrait ? MAP_COLS : MAP_ROWS;

        // 대기석(아래)과 상태 줄(위)을 빼고 남은 곳에 맵을 가운데 맞춥니다.
        // 큰 화면(전체화면)에서는 대기석도 같이 커집니다. (64~132px)
        this.benchH = Math.round(Math.min(132, Math.max(64, this.viewH * 0.13)));
        const areaH = this.viewH - TOP_BAR - this.benchH - 8;
        this.tile = Math.max(8, Math.floor(Math.min(this.viewW / this.cols, areaH / this.rows)));
        this.mapX = Math.round((this.viewW - this.tile * this.cols) / 2);
        this.mapY = Math.round(TOP_BAR + (areaH - this.tile * this.rows) / 2);
        // 도트 한 점의 크기 (CSS 픽셀). 화면의 물리 픽셀 몇 개에 딱 맞춥니다. (점 크기가 들쭉날쭉하지 않게)
        this.dot = Math.max(1, Math.round(this.tile * this.dpr / FX_DOTS)) / this.dpr;
        // 맵 위 포켓몬의 한 점 (물리 픽셀). 보통 화면에서는 맵과 같은 점, 점이 촘촘한 휴대폰에서는 잘 보이게 칸에 맞춘 점입니다.
        this.monDot = this.dpr < 2 ? Math.round(this.dot * this.dpr) : this.fitDot(this.tile * 1.5);
        this.arts = new Map(); // 모아 둔 도트 그림 (dotArt). 점 크기가 바뀌면 새로 만듭니다.
        this.redrawAt = 0; // 캔버스 크기를 정하면 그림이 지워짐
    }

    // 멈춘 동안 바뀐 모습을 조금 뒤에 한 번 그립니다.
    redrawSoon() { this.redrawAt = performance.now() + REDRAW_AFTER; }

    buildMap() {
        const flip = ([x, y]) => this.portrait ? [y, x] : [x, y];
        // 갈래(lane)마다 입구부터 출구까지 꺾은선 하나. 갈라졌다 합쳐지는 길은 겹치는 구간을 여러 갈래가 같이 씁니다.
        const route = this.route.lanes ?? this.route;
        this.laneOrder = this.route.order ?? route.map((_, i) => i);
        this.lanes = route.map(points => {
            const path = points.map(c => flip(c)).map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
            const segments = [];
            let total = 0;
            for (let i = 1; i < path.length; i++) {
                const a = path[i - 1], b = path[i];
                const length = Math.hypot(b.x - a.x, b.y - a.y);
                segments.push({ a, b, from: total, length });
                total += length;
            }
            return { path, segments, length: total };
        });
        this.pathCells = new Set();
        for (const lane of this.lanes) {
            for (const { a, b, length } of lane.segments) {
                for (let d = 0; d <= length; d += 0.5) {
                    const x = Math.floor(a.x + (b.x - a.x) * d / length), y = Math.floor(a.y + (b.y - a.y) * d / length);
                    this.pathCells.add(`${x},${y}`);
                }
            }
        }
        // 놓을 수 있는 칸: 길이 아닌 모든 칸. 가로 맵 순서로 번호를 매겨, 화면 방향이 바뀌어도 타워가 같은 칸에 남습니다.
        this.slots = [];
        this.slotAt = new Map();
        for (let y = 0; y < MAP_ROWS; y++) {
            for (let x = 0; x < MAP_COLS; x++) {
                const [cx, cy] = flip([x, y]);
                if (this.pathCells.has(`${cx},${cy}`)) continue;
                this.slotAt.set(`${cx},${cy}`, this.slots.length);
                this.slots.push({ x: cx + 0.5, y: cy + 0.5 });
            }
        }
    }

    // lane 갈래의 입구에서 d칸 간 곳 (위치와 진행 방향)
    pointAt(d, lane = 0) {
        const { segments } = this.lanes[lane];
        for (const s of segments) {
            if (d <= s.from + s.length) {
                const k = Math.max(0, d - s.from) / s.length;
                return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k, dx: s.b.x - s.a.x, dy: s.b.y - s.a.y };
            }
        }
        const last = segments[segments.length - 1];
        return { x: last.b.x, y: last.b.y, dx: last.b.x - last.a.x, dy: last.b.y - last.a.y };
    }

    toScreen(x, y) { return [this.mapX + x * this.tile, this.mapY + y * this.tile]; }

    // --- 입력 (배치) ---

    benchTowers() { return this.towers.filter(t => t.slot < 0); }

    // --- 포켓몬 (타워) ---

    // rank: 합쳐서 오른 단계 (0 = 처음 모습). 진화 단계가 모자라면 남는 만큼 ★가 됩니다.
    makeTower(line, rank, level) {
        const t = { id: this.nextId++, line, rank, level, slot: -1, aim: AIMS[0], cd: 0, row: 0, animMs: Math.random() * 1000, spin: 0, dealt: 0, ko: 0 };
        this.applyRank(t);
        return t;
    }

    applyRank(t) {
        const line = this.setup.lines[t.line];
        t.stage = Math.min(t.rank, line.stages.length - 1);
        t.stars = t.rank - t.stage;
        t.def = line.stages[t.stage];
        t.sprite = this.lineSprites[t.line][t.stage];
        t.weapon = line.weapon;
        t.owned = line.owned;
        t.kind = KIND[line.weapon.kind] ? line.weapon.kind : "bolt";
        t.range = (line.range > 0 ? line.range : KIND[t.kind].range) + (this.held?.wideLens?.range ?? 0); // 기술별 사거리 (C# DefenseRules.RangeFor) + 광각렌즈
        t.ailment = AILMENT[line.ailment] ? line.ailment : "";
        t.ailmentChance = (line.ailmentChance || 0) / 100;
        // 메가진화한 포켓몬: 마지막 단계에서만 (합쳐서 ★가 올라도 메가폼 그대로)
        const mega = t.mega >= 0 && t.stage === line.stages.length - 1 ? line.megas?.[t.mega] : null;
        if (mega) {
            t.def = { name: mega.name, power: mega.power * MEGA_POWER, rate: mega.rate };
            t.sprite = this.megaSprites[t.line][t.mega] ?? t.sprite;
            t.range += MEGA_RANGE;
        }
        t.isMega = !!mega;
    }

    // 메가스톤을 쓸 수 있는 포켓몬: 마지막 단계이고 메가폼이 있으며 아직 메가진화하지 않은 것
    canMega(t) {
        const line = this.setup.lines[t.line];
        return !t.isMega && line.megas?.length > 0 && t.stage === line.stages.length - 1;
    }

    // 보스 웨이브 보상의 메가스톤 카드: 배치한 것, ★가 많은 것 먼저 MEGA_CARDS장
    megaOptions() {
        if (!this.isBossWave(this.wave)) return [];
        const towers = this.towers.filter(t => this.canMega(t))
            .sort((a, b) => (b.slot >= 0) - (a.slot >= 0) || b.stars - a.stars || b.level - a.level);
        const options = [];
        for (const t of towers) {
            for (let m = 0; m < this.setup.lines[t.line].megas.length && options.length < MEGA_CARDS; m++) {
                options.push({ line: t.line, have: 0, mega: m, tower: t.id, stars: t.stars });
            }
        }
        return options;
    }

    // 같은 포켓몬이 같은 단계로 mergeCount마리 모이면 하나로 합쳐 다음 단계로 올립니다. (배치한 것, 레벨이 높은 것을 남김)
    merge() {
        const s = this.setup;
        for (let again = true; again;) {
            again = false;
            for (const t of this.towers) {
                if (t.rank >= s.maxRank) continue;
                const same = this.towers.filter(o => o.line === t.line && o.rank === t.rank)
                    .sort((a, b) => (b.isMega === true) - (a.isMega === true) || (b.slot >= 0) - (a.slot >= 0) || b.level - a.level);
                if (same.length < s.mergeCount) continue;
                const [keep, ...rest] = same.slice(0, s.mergeCount);
                this.towers = this.towers.filter(o => !rest.includes(o));
                if (rest.includes(this.selected)) this.selected = null;
                keep.level = Math.max(...same.slice(0, s.mergeCount).map(o => o.level));
                keep.dealt += rest.reduce((sum, o) => sum + o.dealt, 0); // 순위표에 올릴 포켓몬을 고를 때 씀
                // 공격 대상은 합친 포켓몬들이 많이 고른 것으로 (같으면 남은 포켓몬의 것)
                const votes = (aim) => same.slice(0, s.mergeCount).filter(o => o.aim === aim).length;
                keep.aim = AIMS.reduce((best, aim) => votes(aim) > votes(best) ? aim : best, keep.aim);
                const before = keep.stage;
                keep.rank++;
                this.applyRank(keep);
                const evolved = keep.stage > before;
                this.showBanner(`${evolved ? this.texts.evolve || "" : this.texts.star || ""} ${keep.def.name}${evolved ? "" : " ★" + keep.stars}`, 2);
                if (keep.slot >= 0) {
                    const slot = this.slots[keep.slot];
                    this.addFx("levelup", "levelup", slot.x, slot.y, { r: 24 });
                }
                this.sound([[523, 80], [659, 80], [784, 80], [1047, 80], [1319, 220]]);
                again = true;
                break;
            }
        }
    }

    // 보상 카드(cardCount장): 서로 다른 포켓몬. 이미 가진 포켓몬은 2배 잘 나와서 3마리를 모을 수 있습니다.
    rollOptions() {
        const lines = this.setup.lines.map((_, i) => i);
        const options = [];
        while (options.length < this.cardCount && lines.length > 0) {
            const weight = (i) => this.towers.some(t => t.line === i) ? 2 : 1;
            let roll = Math.random() * lines.reduce((sum, i) => sum + weight(i), 0);
            let k = 0;
            for (; k < lines.length - 1; k++) {
                roll -= weight(lines[k]);
                if (roll <= 0) break;
            }
            const line = lines.splice(k, 1)[0];
            // 고르면 같은 타입·공격 모양 계열이 몇 종이 되는지 (가진 포켓몬 전체 기준, 놓아야 시너지가 켜짐)
            const w = this.setup.lines[line].weapon;
            const owned = new Set(this.towers.map(t => t.line));
            owned.add(line);
            const lines2 = [...owned].map(i => this.setup.lines[i].weapon);
            options.push({
                line, have: this.towers.filter(t => t.line === line && t.rank === 0).length,
                typeCount: lines2.filter(o => o.type === w.type).length, kindCount: lines2.filter(o => o.kind === w.kind).length,
            });
        }
        return options;
    }

    // 보상 다시 뽑기 (보상 화면마다 REROLLS번)
    reroll() {
        if (this.phase !== "reward" || this.rerolls <= 0) return false;
        this.rerolls--;
        this.options = [...this.rollOptions(), ...this.options.filter(o => o.mega >= 0)]; // 메가스톤 카드는 그대로
        this.sound([[440, 50], [554, 50], [659, 70]]);
        this.dotnet.invokeMethodAsync("OnReward", JSON.stringify(this.options), this.rerolls);
        return true;
    }

    choose(index) {
        if (this.phase !== "reward" || !this.options?.[index]) return;
        this.rerolls = 0;
        const option = this.options[index];
        this.options = null;
        if (option.mega >= 0) {
            this.megaEvolve(this.towers.find(t => t.id === option.tower), option.mega);
        } else {
            // 처음부터 있던 포켓몬과 같은 레벨로 들어옵니다. (Lv.1에서 시작해 웨이브마다 1씩 오름)
            this.towers.push(this.makeTower(option.line, 0, this.teamLevel));
            this.merge();
        }
        this.nextStep();
    }

    // 보상 화면을 차례대로 띄웁니다. (지닌 물건 → 포켓몬 카드 → 위험한 거래) 다 고르면 배치 시간입니다.
    nextStep() {
        const step = this.steps.shift();
        if (step === "item") this.offerItems();
        else if (step === "cards") this.offerCards();
        else if (step === "deal") this.offerDeals();
        else {
            this.phase = "build";
            this.buildLeft = BUILD_TIME.next;
            this.notifyPhase();
        }
    }

    // --- 지닌 물건 (보스 웨이브 보상) ---

    // 아직 없는 물건 가운데 지금 가진 포켓몬에게 쓸모 있는 것
    itemPool() {
        return (this.setup.items || []).filter(id => HELD[id] && !this.held[id] && (!HELD[id].need || this.towers.some(HELD[id].need)));
    }

    // 셋 중 하나를 고르게 합니다. 남은 물건이 없으면 모두 레벨을 올리고 다음으로 넘어갑니다.
    offerItems() {
        const pool = this.itemPool();
        if (pool.length === 0) {
            this.levelUpAll(1);
            this.nextStep();
            return;
        }
        this.itemOptions = pool.map(id => [Math.random(), id]).sort((a, b) => a[0] - b[0]).slice(0, HELD_CARDS).map(p => p[1]);
        this.dotnet.invokeMethodAsync("OnItems", JSON.stringify(this.itemOptions), this.teamLevel, this.levelGain(1));
    }

    // index가 -1이면 받지 않고, 대신 모든 포켓몬의 레벨이 1 오릅니다.
    chooseItem(index) {
        if (this.phase !== "reward" || !this.itemOptions) return;
        const id = this.itemOptions[index];
        this.itemOptions = null;
        if (id) this.takeItem(id);
        else this.levelUpAll(1);
        this.nextStep();
    }

    takeItem(id) {
        this.held[id] = HELD[id];
        if (id === "wideLens") for (const t of this.towers) this.applyRank(t); // 사거리를 다시 계산
        if (id === "assaultVest") this.raiseBase(HELD[id].base);
        this.sound([[659, 70], [784, 70], [1047, 70], [1319, 180]]);
    }

    // 모든 포켓몬이 함께 쓰는 레벨 (Lv.1에서 시작해 웨이브마다 1씩, 보너스만큼 더 오름)
    get teamLevel() { return this.wave + 1 + this.bonusLevels; }

    // 레벨이 n 오르면 데미지가 지금보다 몇 % 늘어나는지 (고르는 화면에 보여 줌)
    levelGain(n) { return Math.round(LEVEL_POWER * n / (1 + LEVEL_POWER * (this.teamLevel - 1)) * 100); }

    levelUpAll(n) {
        this.bonusLevels += n;
        for (const t of this.towers) t.level += n;
    }

    healBase(hp) { this.baseHp = Math.min(this.baseMax, this.baseHp + hp); }

    raiseBase(hp) {
        this.baseMax += hp;
        this.healBase(hp);
    }

    // --- 위험한 거래 ---

    // 지금 할 수 있는 거래 두 장을 보여 줍니다. (지닌 물건을 다 모았거나 카드가 이미 많으면 그 거래는 빠짐)
    offerDeals() {
        const can = (id) => !this.deals.some(d => d.id === id) && (id !== "brink" || this.itemPool().length > 0) && (id !== "giant" || this.cardCount < MAX_CARDS);
        this.dealOptions = Object.keys(DEALS).filter(can).map(id => [Math.random(), id]).sort((a, b) => a[0] - b[0]).slice(0, DEAL_CARDS).map(p => p[1]);
        if (this.dealOptions.length === 0) {
            this.dealOptions = null;
            this.nextStep();
            return;
        }
        this.dotnet.invokeMethodAsync("OnDeals", JSON.stringify(this.dealOptions), this.teamLevel, DEALS.shell.levels, this.levelGain(DEALS.shell.levels));
    }

    // index가 -1이면 거래하지 않습니다.
    chooseDeal(index) {
        if (this.phase !== "reward" || !this.dealOptions) return;
        const id = this.dealOptions[index];
        this.dealOptions = null;
        if (id) this.takeDeal(id);
        this.nextStep();
    }

    takeDeal(id) {
        const d = DEALS[id];
        this.deals.push({ id, left: d.waves });
        if (d.count) this.nextQueue = this.rollQueue(this.wave + 1); // 늘어난 수로 다시 뽑음
        if (d.base) this.raiseBase(d.base);
        if (d.levels) this.levelUpAll(d.levels);
        if (d.more) this.cardCount += d.more;
        if (d.cards) this.steps.unshift("cards");
        if (d.item) this.steps.unshift("item");
        this.sound([[330, 90], [392, 90], [494, 90], [330, 200]]);
    }

    // 켜져 있는 거래의 배수 (key: speed·count·hp·boss·leak)
    dealMul(key) { return this.deals.reduce((mul, d) => mul * (DEALS[d.id][key] ?? 1), 1); }

    // --- 공격 대상 ---

    canAim(t) { return !NO_AIM.has(t.kind); }

    cycleAim(t) {
        t.aim = AIMS[(AIMS.indexOf(t.aim) + 1) % AIMS.length];
        this.sound([[587, 40], [784, 60]]);
    }

    megaEvolve(t, mega) {
        if (!t || !this.canMega(t)) return;
        t.mega = mega;
        this.applyRank(t);
        this.showBanner(`${this.texts.mega || ""} ${t.def.name}`, 2.5);
        if (t.slot >= 0) {
            const slot = this.slots[t.slot];
            this.addFx("levelup", "levelup", slot.x, slot.y, { r: 30, pace: 0.7 });
        }
        this.sound([[392, 90], [523, 90], [659, 90], [784, 90], [1047, 120], [1319, 120], [1568, 300]]);
    }

    // 대기석 카드 위치 (가운데 정렬)
    benchLayout() {
        const list = this.benchTowers();
        const gap = 8;
        // 자리가 넉넉하면(넓은 화면) 카드를 가로로 넓혀 이름·기술을 함께 보여 주고, 모자라면 그림만 있는 정사각형 카드
        const full = this.benchH - 16;
        const wideW = Math.round(full * 3.1);
        if (list.length > 0 && list.length * (wideW + gap) - gap <= this.viewW - 16) {
            const width = list.length * (wideW + gap) - gap;
            const x0 = (this.viewW - width) / 2, y0 = this.viewH - this.benchH + 8;
            return list.map((tower, i) => ({ tower, x: x0 + i * (wideW + gap), y: y0, size: full, w: wideW, wide: true }));
        }
        const size = Math.min(full, Math.floor((this.viewW - 16) / Math.max(4, list.length)) - 8);
        const width = list.length * size + (list.length - 1) * gap;
        const x0 = (this.viewW - width) / 2, y0 = this.viewH - this.benchH + (this.benchH - size) / 2;
        return list.map((tower, i) => ({ tower, x: x0 + i * (size + gap), y: y0, size, w: size, wide: false }));
    }

    // 캔버스 안 좌표 (px)
    pointerXY(e) {
        const rect = this.canvas.getBoundingClientRect();
        return [e.clientX - rect.left, e.clientY - rect.top];
    }

    // 화면 좌표 아래의 칸 번호 (풀밭 칸이 아니면 -1)
    slotUnder(px, py) {
        if (py >= this.viewH - this.benchH) return -1;
        const x = (px - this.mapX) / this.tile, y = (py - this.mapY) / this.tile;
        return this.slotAt.get(`${Math.floor(x)},${Math.floor(y)}`) ?? -1;
    }

    // 화면 좌표 아래의 포켓몬 (대기석 카드 또는 배치한 칸)
    towerUnder(px, py) {
        if (py >= this.viewH - this.benchH) {
            return this.benchLayout().find(c => px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.size)?.tower ?? null;
        }
        const slot = this.slotUnder(px, py);
        return slot >= 0 ? this.towers.find(t => t.slot === slot) ?? null : null;
    }

    // 누르기: 배치 시간이면 누른 포켓몬을 끌 준비를 합니다. (조금 움직이면 끌기, 그대로 떼면 누르기)
    onPointerDown(e) {
        if (this.paused || this.phase === "over" || (this.drag && !e.isPrimary)) return; // 끄는 동안 다른 손가락은 무시
        const [px, py] = this.pointerXY(e);
        const aim = this.aimButton; // 설명 상자의 공격 대상 단추
        if (aim && px >= aim.x && px <= aim.x + aim.w && py >= aim.y && py <= aim.y + aim.h) {
            this.cycleAim(aim.tower);
            return;
        }
        const tower = this.phase === "build" ? this.towerUnder(px, py) : null;
        if (tower) {
            this.drag = { id: e.pointerId, tower, x0: px, y0: py, moved: false };
            this.canvas.setPointerCapture?.(e.pointerId);
            return;
        }
        this.tapAt(px, py);
    }

    // 움직이기: 끌고 있는 포켓몬이 손가락을 따라오고, 마우스를 올린 칸에 사거리를 미리 보여 줍니다.
    onPointerMove(e) {
        if (this.drag && this.drag.id !== e.pointerId) return;
        const [px, py] = this.pointerXY(e);
        this.hover = { x: px, y: py, slot: this.slotUnder(px, py) };
        const d = this.drag;
        if (d && !d.moved && Math.hypot(px - d.x0, py - d.y0) > 8) {
            d.moved = true;
            this.selected = d.tower;
        }
    }

    // 떼기: 끌었으면 그 자리에 놓고(대기석 위면 되돌림), 안 끌었으면 누르기로 처리합니다.
    onPointerUp(e) {
        const d = this.drag;
        if (d?.id !== e.pointerId) return;
        this.drag = null;
        this.redrawSoon();
        const [px, py] = this.pointerXY(e);
        if (!d.moved) {
            this.tapAt(px, py);
            return;
        }
        if (this.paused || this.phase !== "build") { this.selected = null; return; }
        const t = d.tower;
        if (py >= this.viewH - this.benchH) {
            if (t.slot >= 0) { t.slot = -1; this.sound([[659, 40], [523, 60]]); }
            this.selected = null;
            return;
        }
        const slot = this.slotUnder(px, py);
        if (slot >= 0 && slot !== t.slot) {
            const occupant = this.towers.find(o => o.slot === slot);
            if (occupant) occupant.slot = t.slot; // 다른 포켓몬이 있으면 자리를 바꿈
            t.slot = slot;
            this.sound([[523, 50], [659, 70]]);
        }
        this.selected = null;
    }

    // 누르기(끌지 않음): 대기석 포켓몬을 고르고 → 빈 칸을 누르면 놓습니다.
    tapAt(px, py) {
        if (this.paused || this.phase === "over") return;
        const building = this.phase === "build";

        // 대기석
        if (py >= this.viewH - this.benchH) {
            const card = this.benchLayout().find(c => px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.size);
            if (card) {
                this.selected = this.selected === card.tower ? null : card.tower;
            } else if (building && this.selected && this.selected.slot >= 0) {
                this.selected.slot = -1; // 배치한 타워를 대기석으로 되돌림
                this.selected = null;
            } else {
                this.selected = null;
            }
            return;
        }

        // 맵의 칸
        const x = (px - this.mapX) / this.tile, y = (py - this.mapY) / this.tile;
        const slotIndex = this.slotAt.get(`${Math.floor(x)},${Math.floor(y)}`) ?? -1;
        if (slotIndex < 0) {
            this.selected = null;
            return;
        }
        const occupant = this.towers.find(t => t.slot === slotIndex);
        const picked = this.selected;
        if (building && picked && picked !== occupant) {
            // 고른 타워를 이 칸에 놓습니다. 다른 타워가 있으면 자리를 바꿉니다.
            if (occupant) occupant.slot = picked.slot;
            picked.slot = slotIndex;
            this.selected = null;
            this.sound([[523, 50], [659, 70]]);
            return;
        }
        this.selected = occupant && occupant !== picked ? occupant : null;
    }

    // --- 웨이브 ---

    startWave() {
        if (this.phase !== "build") return false;
        if (!this.towers.some(t => t.slot >= 0)) {
            this.showBanner(this.texts.place || "", 1.6);
            return false;
        }
        // 준비 시간에 미리 뽑아 둔 적(다음 웨이브 예고에 보인 그대로)이 나옵니다.
        this.spawnQueue = this.nextQueue ?? this.rollQueue(this.wave + 1);
        this.nextQueue = null;
        if (this.spawnQueue.some(q => q.boss)) this.showBanner(this.texts.boss || "BOSS", 2);
        this.spawnTimer = 0;
        this.phase = "wave";
        this.selected = null;
        this.sound([[392, 90], [523, 90], [659, 160]]);
        return true;
    }

    // --- 웨이브마다의 세기: 표(WAVE) × 난이도 × 거래, 마지막 웨이브를 넘으면 ENDLESS ---

    over(n) { return Math.max(0, n - this.setup.waves); } // 마지막 웨이브를 넘어선 수
    isBossWave(n) { return this.setup.bossWaves.includes(n) || (this.over(n) > 0 && n % ENDLESS.bossEvery === 0); }
    waveHp(n, boss) {
        const k = this.over(n);
        return WAVE.hp(n - k) * Math.pow(ENDLESS.hp, k) * this.level.hp * this.dealMul("hp") * (boss ? BOSS_HP * (1 + ENDLESS.bossHp * k) * this.dealMul("boss") : 1);
    }
    waveCount(n) {
        const k = this.over(n), count = Math.min(Math.max(ENDLESS.maxCount, WAVE.count(n - k)), WAVE.count(n - k) + k * ENDLESS.count);
        return Math.round(count * this.level.count * this.dealMul("count"));
    }
    waveGap(n) {
        const k = this.over(n), gap = WAVE.gap(n - k);
        return Math.max(Math.min(gap, ENDLESS.minGap), gap - k * ENDLESS.gap) / this.level.count / this.dealMul("count");
    }
    waveSpeed(n) { return Math.min(ENDLESS.maxSpeed, 1 + this.over(n) * ENDLESS.speed) * this.level.speed * this.dealMul("speed"); }

    // n번째 웨이브에 나올 적 목록을 뽑습니다. (약한 적부터 조금씩 강한 적이 섞이고, 보스 웨이브면 끝에 보스)
    rollQueue(n) {
        const s = this.setup;
        const kinds = WAVE.rosterWindow(n, s.enemies.length);
        const queue = [];
        for (let i = 0; i < this.waveCount(n); i++) queue.push({ index: Math.floor(Math.random() * kinds), boss: false });
        if (!this.isBossWave(n)) return queue;
        const bossAt = s.bossWaves.indexOf(n), first = bossAt >= 0 ? Math.min(bossAt, s.bosses.length - 1) : Math.floor(Math.random() * s.bosses.length);
        queue.push({ index: first, boss: true });
        if (n >= ENDLESS.twoBosses) queue.push({ index: (first + 1) % s.bosses.length, boss: true });
        return queue;
    }

    // 이 포켓몬(계열)의 기술이 다음 웨이브 적들에게 평균 얼마나 잘 듣는지 (1 = 보통)
    previewEff(line) {
        const q = this.nextQueue;
        if (!q?.length) return 1;
        let sum = 0, weight = 0;
        for (const e of q) {
            const def = e.boss ? this.setup.bosses[e.index] : this.setup.enemies[e.index];
            const w = e.boss ? PREVIEW_BOSS_WEIGHT : 1;
            sum += (def?.eff?.[line] ?? 1) * w;
            weight += w;
        }
        return sum / weight;
    }

    // 시너지: 맵에 놓은 서로 다른 포켓몬(계열)을 기술 타입·공격 모양별로 셉니다.
    updateSynergy() {
        const type = new Map(), kind = new Map(), seen = new Set(), placed = new Map();
        for (const t of this.towers) {
            if (t.slot < 0) continue;
            placed.set(t.weapon.type, (placed.get(t.weapon.type) ?? 0) + 1);
            if (seen.has(t.line)) continue;
            seen.add(t.line);
            type.set(t.weapon.type, (type.get(t.weapon.type) ?? 0) + 1);
            kind.set(t.kind, (kind.get(t.kind) ?? 0) + 1);
        }
        this.syn = { type, kind };
        // 타입 적응: 가장 많이 놓은 기술 타입 하나 (2마리 이상, 수가 같은 타입이 있으면 적응하지 않음)
        const [most, next] = [...placed.entries()].sort((a, b) => b[1] - a[1]);
        this.adapted = this.level.adapt > 0 && this.wave + 1 >= ADAPT_FROM && most?.[1] >= 2 && most[1] > (next?.[1] ?? 0) ? most[0] : null;
    }

    typeTier(t) { return SYN_TIER(this.syn.type.get(t.weapon.type) ?? 0); }
    kindTier(t) { return SYN_TIER(this.syn.kind.get(t.kind) ?? 0); }
    kindSyn(t, key, fallback) { return KIND_SYN[t.kind]?.[key]?.[this.kindTier(t)] ?? fallback; }

    spawn(entry) {
        const n = this.wave + 1;
        const def = entry.boss ? this.setup.bosses[entry.index] : this.setup.enemies[entry.index];
        const sprite = entry.boss ? this.bossSprites[entry.index] : this.enemySprites[entry.index];
        const hp = def.hp * this.waveHp(n, entry.boss);
        const lane = this.nextLane(entry.boss);
        this.spawnCount++;
        const p = this.pointAt(START_D, lane);
        this.enemies.push({
            def, sprite, boss: entry.boss, hp, maxHp: hp, speed: def.speed * this.waveSpeed(n), d: START_D, lane, x: p.x, y: p.y,
            row: rowFor(p.dx, p.dy), animMs: Math.random() * 1000, slowUntil: 0, hitFlash: 0,
        });
    }

    // 이번에 나올 적이 걸을 갈래. 보통은 갈래마다 번갈아 나오고, 지름길이 있는 맵의 보스는 늘 먼 길로 갑니다.
    nextLane(boss) {
        if (this.route.gates) return this.gate();
        return this.laneOrder[boss && this.route.order ? 0 : this.spawnCount % this.laneOrder.length];
    }

    // 보스가 둘이면, 앞 보스가 BOSS_APART칸 앞서간 뒤에 다음 보스를 내보냅니다.
    // 다음 보스의 길이 더 짧으면 길이 합쳐지는 곳에서 다시 겹치지 않게, 그 차이만큼 더 기다립니다.
    waitForBoss() {
        const front = this.spawnQueue[0].boss && this.enemies.find(e => e.boss);
        if (!front) return false;
        const shorter = this.lanes[front.lane].length - this.lanes[this.nextLane(true)].length;
        return front.d < START_D + BOSS_APART + Math.max(0, shorter);
    }

    // 입구가 번갈아 열리는 맵(gates)에서 이번 웨이브에 열리는 입구 (준비 시간에는 다음 웨이브의 입구)
    gate() { return this.wave % this.lanes.length; }

    waveCleared() {
        this.wave++;
        // 웨이브를 넘길 때마다 모든 포켓몬(대기석 포함)이 1레벨 오릅니다.
        for (const t of this.towers) t.level++;
        for (const d of this.deals) d.left--;
        this.deals = this.deals.filter(d => d.left > 0);
        if (this.wave >= ENDLESS.last) {
            this.finish(true);
            return;
        }
        // 마지막 웨이브를 막으면 클리어: 끝낼지 끝없는 웨이브로 계속할지 C#(DefenseLayer)이 묻습니다.
        if (this.wave === this.setup.waves) {
            this.cleared = true;
            this.phase = "clear";
            this.sound([[523, 90], [659, 90], [784, 90], [1047, 260]]);
            this.notifyPhase();
            this.dotnet.invokeMethodAsync("OnCleared");
            return;
        }
        this.startRewards();
    }

    continueEndless() {
        if (this.phase !== "clear") return;
        this.endless = true;
        this.startRewards();
    }

    startRewards() {
        const { leftovers, luckyEgg } = this.held;
        if (leftovers && this.wave % leftovers.waves === 0) this.healBase(leftovers.heal);
        if (luckyEgg && this.wave % luckyEgg.waves === 0) this.levelUpAll(1);
        this.phase = "reward";
        this.nextQueue = this.rollQueue(this.wave + 1);
        this.showBanner(this.texts.clear || "", 1.2);
        this.sound([[523, 90], [659, 90], [784, 180]]);
        this.notifyPhase();
        this.steps = ["cards"];
        if (this.isBossWave(this.wave)) this.steps.unshift("item"); // 보스를 막으면 지닌 물건부터
        if (this.wave % DEAL_EVERY === DEAL_AT) this.steps.push("deal");
        this.nextStep();
    }

    // 보상 고르기: 카드는 C#(DefenseLayer)이 보여 주고, 고르면 choose()가 불립니다.
    offerCards() {
        this.options = [...this.rollOptions(), ...this.megaOptions()];
        this.rerolls = REROLLS + this.cardCount - CARDS; // 거래(giant)를 받으면 카드와 함께 늘어남
        this.dotnet.invokeMethodAsync("OnReward", JSON.stringify(this.options), this.rerolls);
    }

    // 순위표에 올릴 포켓몬: 데미지를 많이 준 순서, 같은 종은 한 번만
    bestTeam() {
        const team = [...this.towers].sort((a, b) => b.dealt - a.dealt).map(t => {
            const line = this.setup.lines[t.line];
            return { id: line.stages[t.stage].speciesId, form: t.isMega ? line.megas[t.mega].form : "" };
        });
        return team.filter((t, i) => team.findIndex(o => o.id === t.id) === i).slice(0, TEAM_SIZE);
    }

    finish(cleared) {
        if (this.finished) return;
        this.finished = true;
        this.phase = "over";
        this.redrawSoon();
        this.sound(cleared ? [[523, 90], [659, 90], [784, 90], [1047, 260]] : [[330, 140], [262, 140], [196, 300]]);
        const team = this.bestTeam();
        this.dotnet.invokeMethodAsync("OnGameOver", JSON.stringify({
            team: team.map(t => t.id), form: team[0]?.form ?? "",
            wave: this.wave, kills: this.kills, cleared: cleared || this.cleared, baseHp: Math.max(0, this.baseHp), baseMax: this.baseMax, items: Object.keys(this.held),
        }));
    }

    showBanner(text, seconds) {
        if (text) this.banner = { text, life: seconds, max: seconds };
    }

    // --- 진행 ---

    update(dt) {
        this.time += dt;
        this.updateSynergy();
        if (this.banner && (this.banner.life -= dt) <= 0) this.banner = null;
        for (const t of this.towers) t.animMs += dt * 1000;

        // 준비 시간: 다 되면 웨이브를 저절로 시작하고 C# 버튼도 바꿉니다. 배속이어도 놓는 시간은 그대로 흐릅니다.
        if (this.phase === "build" && this.towers.some(t => t.slot >= 0)) {
            this.buildLeft -= dt / this.speed; // 배속만큼 여러 번 불리므로 나눔
            if (this.buildLeft <= 0 && this.startWave()) this.notifyPhase();
        }

        if (this.phase === "wave") {
            this.spawnTimer -= dt;
            if (this.spawnQueue.length > 0 && this.spawnTimer <= 0 && !this.waitForBoss()) {
                this.spawn(this.spawnQueue.shift());
                this.spawnTimer = this.waveGap(this.wave + 1);
            }
            this.moveEnemies(dt);
            this.updateAilments(dt);
            this.updateTowers(dt);
            this.updateProjectiles(dt);
            this.updateZones(dt);
            if (this.baseHp <= 0 && !this.holdOn()) {
                this.finish(false);
                return;
            }
            if (this.spawnQueue.length === 0 && this.enemies.length === 0) this.waveCleared();
        }

        for (const fx of this.fx) fx.t += dt;
        this.fx = this.fx.filter(fx => fx.t < fx.max);
        for (const n of this.numbers) { n.life -= dt; n.y -= dt * 0.6; }
        this.numbers = this.numbers.filter(n => n.life > 0);
    }

    // 지닌 물건 기합의띠: 기지가 무너질 때 한 번 버팁니다.
    holdOn() {
        if (!this.held.focusSash || this.sashUsed) return false;
        this.sashUsed = true;
        this.baseHp = this.held.focusSash.hp;
        this.showBanner(this.texts.sash || "", 2);
        this.sound([[330, 80], [494, 80], [659, 80], [988, 220]]);
        return true;
    }

    // 적을 쓰러뜨렸을 때 (t: 쓰러뜨린 포켓몬, 없을 수도 있음)
    knockOut(e, t) {
        this.kills++;
        if (t) t.ko++;
        this.addFx("poof", "poof", e.x, e.y + ROAD_DEPTH, { r: e.boss ? 22 : 10 });
    }

    moveEnemies(dt) {
        const pace = this.held.ironBall?.speed ?? 1; // 지닌 물건 검은철구
        for (const e of this.enemies) {
            // 얼음·잠듦·마비 멈칫이면 서고, 마비는 절반, 얼음 기술은 느려짐
            const now = this.time;
            const stopped = e.freezeUntil > now || e.sleepUntil > now || e.stopUntil > now;
            const slow = stopped ? 0 : Math.min(e.slowUntil > now ? SLOW_FACTOR : 1, e.paraUntil > now ? AILMENT.paralysis.speed : 1);
            e.d += e.speed * pace * slow * dt;
            e.animMs += dt * 1000 * pace * slow;
            e.hitFlash = Math.max(0, e.hitFlash - dt);
            const p = this.pointAt(e.d, e.lane);
            e.x = p.x; e.y = p.y; e.row = rowFor(p.dx, p.dy);
            if (e.d >= this.lanes[e.lane].length) {
                e.leaked = true;
                this.baseHp -= Math.round((e.boss ? this.held.rockyHelmet?.bossLeak ?? BOSS_LEAK_DAMAGE : LEAK_DAMAGE) * this.dealMul("leak"));
                this.addFx("pulse", "leak", e.x, e.y, { type: "fire", range: 0.9 });
                this.sound([[196, 120]]);
            }
        }
        this.enemies = this.enemies.filter(e => !e.leaked && e.hp > 0);
    }

    // 사거리 안에서 때릴 적: 선두(갈래마다 길이가 달라서, 출구까지 남은 거리가 가장 짧은 적)·강함·가까움 (AIMS)
    targetFor(t, range) {
        const s = this.slots[t.slot];
        let best = null, least = Infinity;
        for (const e of this.enemies) {
            const d = dist2(s.x, s.y, e.x, e.y);
            if (e.hp <= 0 || d > range * range) continue;
            const value = t.aim === "strong" ? -e.hp : t.aim === "near" ? d : this.lanes[e.lane].length - e.d; // 작을수록 먼저
            if (value < least) { least = value; best = e; }
        }
        return best;
    }

    damageOf(t, e, mul) {
        const w = t.weapon;
        const eff = e.def.eff?.[t.line] ?? 1;
        const hits = 1 + (w.extra || 0) * 0.6;
        const merged = Math.pow(this.setup.mergePower || 1, t.rank); // 합칠 때마다 곱함 (진화해도, ★가 붙어도 같음)
        const syn = (1 + TYPE_SYN[this.typeTier(t)]) * (1 + this.kindSyn(t, "dmg", 0)) * (w.type === this.adapted ? 1 - this.level.adapt : 1);
        return w.power / 4 * t.def.power * merged * (1 + LEVEL_POWER * (t.level - 1)) * KIND[t.kind].power * syn * this.heldPower(t, eff) * mul * hits * eff * (0.9 + Math.random() * 0.2);
    }

    // 지닌 물건의 데미지 배수 (힘의머리띠·박식안경·달인의띠)
    heldPower(t, eff) {
        const h = this.held;
        return ((CLOSE_KINDS.has(t.kind) ? h.muscleBand : h.wiseGlasses)?.power ?? 1) * (eff > 1 ? h.expertBelt?.power ?? 1 : 1);
    }

    hit(t, e, mul) {
        if (e.hp <= 0) return;
        const lens = this.held.scopeLens, crit = !!lens && Math.random() < lens.chance; // 초점렌즈: 급소
        const amount = this.damageOf(t, e, mul) * (crit ? lens.power : 1);
        e.hp -= amount;
        e.hitFlash = 0.12;
        t.dealt += amount;
        this.hitFx(t, e);
        if (t.weapon.slow) e.slowUntil = this.time + SLOW_SECONDS;
        if (e.sleepUntil > this.time) e.sleepUntil = 0; // 맞으면 깸
        if (t.ailment && e.hp > 0 && Math.random() < t.ailmentChance * (this.held.lightClay?.chance ?? 1)) this.inflict(t, e, amount);
        const rock = this.held.kingsRock;
        if (rock && e.hp > 0 && Math.random() < rock.chance) e.stopUntil = Math.max(e.stopUntil ?? 0, this.stopFor(e, rock.stun)); // 풀죽음
        const eff = e.def.eff?.[t.line] ?? 1;
        if (this.numbers.length < MAX_NUMBERS) {
            this.numbers.push({ x: e.x + (Math.random() - 0.5) * 0.3, y: e.y - 0.4, text: Math.round(amount).toString() + (crit ? "!" : ""), eff, color: crit ? "#ffd84a" : undefined, life: 0.6, max: 0.6 });
        }
        if (e.hp <= 0) this.knockOut(e, t);
    }

    // 적을 seconds초 멈출 때 끝나는 시각. 보스는 BOSS_STOP배로 짧고, 멈춰 있거나 막 풀린 적에게는 다시 걸지 않습니다. (0)
    stopFor(e, seconds) {
        const now = this.time;
        if (now < (e.stopImmune ?? 0)) return 0;
        const until = now + seconds * (e.boss ? BOSS_STOP : 1);
        e.stopImmune = until + STOP_IMMUNE;
        return until;
    }

    // 상태이상 걸기. amount: 이번에 준 데미지 (계속 데미지의 기준)
    inflict(t, e, amount) {
        const a = AILMENT[t.ailment], now = this.time, long = this.held.lightClay?.time ?? 1; // 지닌 물건 빛의점토
        switch (t.ailment) {
            case "burn":
                e.burn = { t, until: now + a.seconds * long, dps: Math.max(e.burn?.until > now ? e.burn.dps : 0, amount * a.dps), tick: e.burn?.tick ?? AILMENT_TICK };
                break;
            case "poison": {
                const stacks = Math.min(a.stacks, (e.poison?.until > now ? e.poison.stacks : 0) + 1);
                e.poison = { t, until: now + a.seconds * long, stacks, dps: amount * a.dps, tick: e.poison?.tick ?? AILMENT_TICK };
                break;
            }
            case "paralysis":
                e.paraUntil = now + a.seconds * long;
                e.stopUntil = Math.max(e.stopUntil ?? 0, this.stopFor(e, a.stun * long));
                break;
            case "freeze":
                e.freezeUntil = Math.max(e.freezeUntil ?? 0, this.stopFor(e, a.seconds * long));
                break;
            case "sleep":
                e.sleepUntil = Math.max(e.sleepUntil ?? 0, this.stopFor(e, a.seconds * long));
                break;
        }
    }

    // 화상·독의 계속 데미지 (0.5초마다, 끝나는 순간의 마지막 한 번까지). 걸어 준 포켓몬의 처치로 칩니다.
    updateAilments(dt) {
        for (const e of this.enemies) {
            for (const key of ["burn", "poison"]) {
                const d = e[key];
                if (!d || e.hp <= 0) continue;
                d.tick -= dt;
                if (d.until <= this.time) e[key] = null;
                if (d.tick > 1e-6) continue; // 0.5초를 잘게 나눠 빼면 아주 조금 남을 수 있어서 0과 견주지 않습니다.
                d.tick += AILMENT_TICK;
                const amount = d.dps * AILMENT_TICK * (key === "poison" ? d.stacks : 1);
                e.hp -= amount;
                d.t.dealt += amount;
                if (this.numbers.length < MAX_NUMBERS) {
                    this.numbers.push({ x: e.x + (Math.random() - 0.5) * 0.3, y: e.y - 0.3, text: Math.max(1, Math.round(amount)).toString(), color: key === "burn" ? "#ff9a3c" : "#c77dff", life: 0.5, max: 0.5 });
                }
                if (e.hp <= 0) this.knockOut(e, d.t);
            }
        }
    }

    // 맞은 적 위에 기술 타입 색의 타격 효과 (한 적에 0.15초에 한 번만)
    hitFx(t, e) {
        if (e.sparkUntil > this.time) return;
        e.sparkUntil = this.time + 0.15;
        const s = this.slots[t.slot];
        if (t.kind === "chain") return; // 감전 그림이 대신합니다.
        this.addFx(HIT_PICTURE[t.kind] ?? "burst", "hit", e.x, e.y + ROAD_DEPTH - 0.1, {
            type: t.weapon.type, r: e.boss ? 14 : 9, angle: s ? Math.atan2(e.y - s.y, e.x - s.x) : 0,
        });
    }

    // 쏠 때마다 모양이 조금씩 달라지게: 번갈아 뒤집고(mirror) 재생 속도를 ±10% 흔듭니다. (survival.js shotVariant와 같음)
    variant(t) {
        t.shotNo = (t.shotNo ?? 0) + 1;
        return { mirror: t.shotNo % 2 === 0, pace: 0.9 + Math.random() * 0.2 };
    }

    // 공격 모양마다 기술 효과 그림을 띄웁니다. 크기는 실제로 맞는 범위에 맞춥니다.
    castFx(t, target, k) {
        const { type } = t.weapon, s = this.slots[t.slot], name = this.dots?.pictureOf(t.weapon);
        const angle = Math.atan2(target.y - s.y, target.x - s.x), v = this.variant(t);
        switch (t.kind) {
            case "bolt":
                this.addFx("cast", "cast", s.x + Math.cos(angle) * 0.45, s.y + Math.sin(angle) * 0.45, { type, angle });
                break;
            case "spray":
                this.addFx(name, "spray", s.x, s.y, { type, range: t.range, angle, ...v });
                break;
            case "slash":
                // 내 포켓몬 자리에서 적 쪽으로 휘두르고, 끝이 맞은 적 너머까지 닿게 합니다.
                this.addFx(name, "slash", s.x, s.y, { type, range: Math.min(t.range, Math.hypot(target.x - s.x, target.y - s.y) + k.splash), angle, ...v });
                break;
            case "nova":
                this.addFx(name, "nova", s.x, s.y + 0.15, { type, range: t.range, ...v });
                break;
        }
    }

    updateTowers(dt) {
        for (const t of this.towers) {
            if (t.slot < 0) continue;
            const k = KIND[t.kind], s = this.slots[t.slot];
            t.spin += dt * 4;
            t.cd -= dt;
            if (t.cd > 0) continue;
            const target = this.targetFor(t, t.range);
            if (!target) continue;
            t.cd = k.cd * (t.weapon.cooldown || 1) / (t.def.rate || 1) / (this.held.quickClaw?.rate ?? 1) * this.kindSyn(t, "cd", 1);
            t.row = rowFor(target.x - s.x, target.y - s.y);
            const inRange = (r) => this.enemies.filter(e => e.hp > 0 && dist2(s.x, s.y, e.x, e.y) <= r * r);

            switch (t.kind) {
                case "bolt":
                    this.projectiles.push({ t, target, x: s.x, y: s.y });
                    this.castFx(t, target, k);
                    break;
                case "chain": {
                    const points = [{ x: s.x, y: s.y }];
                    let current = target, mul = 1;
                    const done = new Set();
                    for (let i = 0; current && i <= k.jumps + this.kindSyn(t, "jumps", 0); i++) {
                        this.hit(t, current, mul);
                        done.add(current);
                        points.push({ x: current.x, y: current.y });
                        mul *= k.falloff;
                        const from = current;
                        current = this.enemies
                            .filter(e => e.hp > 0 && !done.has(e) && dist2(from.x, from.y, e.x, e.y) <= k.jumpRange * k.jumpRange)
                            .sort((a, b) => dist2(from.x, from.y, a.x, a.y) - dist2(from.x, from.y, b.x, b.y))[0];
                    }
                    // 맞은 순서대로 잇는 번개와, 맞은 적마다 감전 그림
                    if (this.dots) {
                        const hits = points.map((p, i) => i ? { x: p.x, y: p.y + ROAD_DEPTH } : p), name = this.dots.pictureOf(t.weapon);
                        this.fx.push({ group: "link", points: hits, type: t.weapon.type, seed: Math.floor(Math.random() * 1000), t: 0, max: 0.2 });
                        for (const p of hits.slice(1)) this.addFx(name, "chain", p.x, p.y, { type: t.weapon.type });
                    }
                    break;
                }
                case "spray": {
                    const angle = Math.atan2(target.y - s.y, target.x - s.x);
                    for (const e of inRange(t.range)) {
                        let diff = Math.atan2(e.y - s.y, e.x - s.x) - angle;
                        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
                        if (Math.abs(diff) <= k.arc * this.kindSyn(t, "arc", 1)) this.hit(t, e, 1);
                    }
                    this.castFx(t, target, k);
                    break;
                }
                case "aura":
                    // 적이 지나갈 앞쪽(조금 앞) 경로 위에 장판을 깝니다.
                    {
                        const ahead = this.pointAt(Math.min(this.lanes[target.lane].length, target.d + target.speed * 0.6), target.lane);
                        this.zones.push({ t, x: ahead.x, y: ahead.y, radius: k.radius, life: k.life * this.kindSyn(t, "life", 1), max: k.life * this.kindSyn(t, "life", 1), tick: 0 });
                    }
                    break;
                case "slash":
                    for (const e of this.enemies) {
                        if (e === target || (e.hp > 0 && dist2(target.x, target.y, e.x, e.y) <= (k.splash + this.kindSyn(t, "splash", 0)) ** 2)) this.hit(t, e, 1);
                    }
                    this.castFx(t, target, k);
                    break;
                case "nova":
                    for (const e of inRange(t.range)) this.hit(t, e, 1);
                    this.castFx(t, target, k);
                    break;
                case "orbit":
                    for (const e of inRange(t.range)) this.hit(t, e, 1);
                    break;
            }
        }
    }

    updateProjectiles(dt) {
        for (const p of this.projectiles) {
            const e = p.target;
            if (e.hp <= 0 || e.leaked) { p.dead = true; continue; }
            const dx = e.x - p.x, dy = e.y - p.y, length = Math.hypot(dx, dy);
            const step = PROJECTILE_SPEED * dt;
            if (length <= step + 0.15) {
                this.hit(p.t, e, 1);
                p.dead = true;
            } else {
                p.x += dx / length * step;
                p.y += dy / length * step;
            }
        }
        this.projectiles = this.projectiles.filter(p => !p.dead);
    }

    updateZones(dt) {
        const k = KIND.aura;
        for (const z of this.zones) {
            z.life -= dt;
            z.tick -= dt;
            if (z.tick > 0) continue;
            z.tick = k.tick;
            for (const e of this.enemies) {
                if (e.hp > 0 && dist2(z.x, z.y, e.x, e.y) <= z.radius * z.radius) this.hit(z.t, e, 1);
            }
        }
        this.zones = this.zones.filter(z => z.life > 0);
    }

    // --- 그리기 ---

    render() {
        const ctx = this.ctx, T = this.tile;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;

        this.drawGround();
        this.drawStart();
        this.drawPortal();
        this.drawSlots();
        this.dotLayer(this.ground, (layer, dots) => { this.stampZones(layer, dots); this.stampFx(layer, dots, true); });
        for (const e of [...this.enemies].sort((a, b) => a.y - b.y)) this.drawEnemy(e);
        for (const t of this.towers.filter(t => t.slot >= 0).sort((a, b) => this.slots[a.slot].y - this.slots[b.slot].y)) this.drawTower(t);
        this.dotLayer(this.air, (layer, dots) => {
            this.stampMarks(layer, dots);
            this.stampOrbs(layer, dots);
            this.stampShots(layer, dots);
            this.stampFx(layer, dots, false);
        });
        this.drawNumbers();
        this.drawHud();
        this.drawBench();
        this.drawInfo();
        this.drawDrag();
        if (this.banner) this.drawBanner();
    }

    // 바닥(배경과 길)은 움직이지 않고 화면을 다 덮으므로 한 번 그려 두고 매 프레임 그대로 붙입니다. (화면 크기가 바뀌면 다시 그림)
    drawGround() {
        const key = `${this.canvas.width}x${this.canvas.height}|${this.tile}|${this.mapX},${this.mapY}|${this.portrait}`;
        if (this.groundKey !== key) {
            this.groundKey = key;
            this.groundCache = this.renderGround();
        }
        const ctx = this.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(this.groundCache, 0, 0);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    // 입구(몬스터볼)·출구(포탈) 자리: 갈래끼리 같은 곳은 하나로
    laneEnds(which) {
        const seen = new Map();
        this.lanes.forEach((lane, i) => {
            const p = which === "start" ? this.pointAt(START_D, i) : lane.path[lane.path.length - 1];
            seen.set(`${p.x},${p.y}`, p);
        });
        return [...seen.values()];
    }

    renderGround() {
        const T = this.tile, dot = this.dot;
        const lanes = this.lanes.map((lane, i) => [this.pointAt(START_D, i), ...lane.segments.filter(s => s.from + s.length > START_D).map(s => s.b)]);
        // 바닥의 자갈 (같은 자리에 늘 같은 모양). 앞 갈래와 같이 쓰는 칸에는 또 뿌리지 않음
        const stones = [], stoneCells = new Set();
        for (let l = 0, i = 0; l < this.lanes.length; l++) {
            const laneCells = new Set();
            for (let d = START_D; d < this.lanes[l].length; d += 0.3, i++) {
                const p = this.pointAt(d, l), cell = `${Math.floor(p.x)},${Math.floor(p.y)}`;
                if (stoneCells.has(cell) || hash(i, 9, 5) > 0.55) continue;
                laneCells.add(cell);
                const len = Math.hypot(p.dx, p.dy) || 1, side = (hash(i, 1, 11) - 0.5) * 0.6;
                stones.push({ x: p.x - p.dy / len * side, y: p.y + p.dx / len * side, k: hash(i, 2, 13) });
            }
            for (const cell of laneCells) stoneCells.add(cell);
        }
        const board = this.tiles.toCanvas(this.tiles.ground({
            look: this.look, w: Math.ceil(this.viewW / dot), h: Math.ceil(this.viewH / dot), tile: T / dot, x0: this.mapX / dot, y0: this.mapY / dot,
            cols: this.cols, rows: this.rows, lanes, isRoad: (x, y) => this.pathCells.has(`${x},${y}`), depth: ROAD_DEPTH, stones,
        }));
        const canvas = document.createElement("canvas");
        canvas.width = this.canvas.width;
        canvas.height = this.canvas.height;
        const ctx = canvas.getContext("2d"), size = Math.round(dot * this.dpr);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(board, 0, 0, board.width * size, board.height * size);
        return canvas;
    }

    // 도트 그림 하나를 점 격자에 맞춰 그립니다. 같은 그림은 한 번만 만들어 모아 둡니다. (cx, cy: 그림 가운데, CSS 픽셀)
    dotArt(key, make, cx, cy) {
        let art = this.arts.get(key);
        if (!art) this.arts.set(key, art = this.tiles.toCanvas(make(this.tiles)));
        const dot = this.dot, x = Math.round(cx / dot) - (art.width >> 1), y = Math.round(cy / dot) - (art.height >> 1);
        this.ctx.drawImage(art, x * dot, y * dot, art.width * dot, art.height * dot);
    }

    // 칸 단위 길이를 점 수로
    inDots(tiles) { return Math.max(1, Math.round(tiles * this.tile / this.dot)); }

    // 출발점 (적이 나오는 곳): 맵에 들어오는 첫 칸의 몬스터볼
    // 입구가 번갈아 열리는 맵에서는 닫힌 입구의 볼이 회색이고, 준비 시간에 다음 입구 앞 길에 화살표가 흐릅니다.
    drawStart() {
        const T = this.tile, r = this.inDots(0.42), open = this.route.gates ? this.pointAt(START_D, this.gate()) : null;
        if (open && this.phase === "build") this.drawArrows(this.gate());
        for (const start of this.laneEnds("start")) {
            const [x, y] = this.toScreen(start.x, start.y), shut = !!open && (start.x !== open.x || start.y !== open.y);
            this.drawShadow(x, y + T * 0.35, T * 0.38);
            this.dotArt(`ball|${shut}`, (t) => t.ball(r, shut), x, y - T * 0.05);
        }
    }

    drawArrows(lane) {
        const r = this.inDots(0.2), lit = Math.floor(performance.now() / 260) % 3;
        for (let i = 0; i < 3; i++) {
            const p = this.pointAt(START_D + 1 + i * 0.6, lane), dx = Math.sign(p.dx), dy = Math.sign(p.dy);
            this.ctx.globalAlpha = i === lit ? 1 : 0.55;
            this.dotArt(`arrow|${dx},${dy}`, (t) => t.arrow(r, dx, dy), ...this.toScreen(p.x, p.y + 0.06));
        }
        this.ctx.globalAlpha = 1;
    }

    // 도착점(기지): 빙글빙글 도는 보라색 포탈. 적이 여기에 닿으면 기지 체력이 깎입니다.
    drawPortal() {
        for (const end of this.laneEnds("end")) this.drawPortalAt(end);
    }

    drawPortalAt(end) {
        const T = this.tile, [x, y] = this.toScreen(end.x, end.y), rx = this.inDots(0.46), ry = this.inDots(0.3);
        const step = Math.floor(performance.now() / PORTAL.ms) % PORTAL.steps;
        this.drawShadow(x, y + T * 0.15, T * 0.48);
        this.dotArt(`portal|${step}`, (t) => t.portal(rx, ry, step, PORTAL.steps), x, y);
    }

    drawSlots() {
        const ctx = this.ctx, T = this.tile;
        const placing = this.phase === "build" && this.selected;
        // 놓을 포켓몬을 골랐으면 놓을 수 있는 빈 칸을 표시합니다.
        if (placing) {
            const used = new Set(this.towers.filter(t => t.slot >= 0).map(t => t.slot)), n = this.inDots(0.84);
            this.slots.forEach((s, i) => { if (!used.has(i)) this.dotArt("free", (t) => t.cell(n, [this.mark, 0.22]), ...this.toScreen(s.x, s.y)); });
        }
        // 포켓몬을 놓은 칸에만 돌 받침대를 그립니다. 옆면(아래)이 보여 살짝 솟아 보입니다.
        const r = this.inDots(0.4), side = this.inDots(0.14);
        for (const tower of this.towers) {
            if (tower.slot < 0) continue;
            const s = this.slots[tower.slot], on = tower === this.selected;
            this.dotArt(`stand|${on}`, (t) => t.stand(r, side, on), ...this.toScreen(s.x, s.y));
        }
        // 고른 포켓몬의 사거리: 배치 중이면 손가락·마우스가 있는 칸에 미리, 아니면 지금 있는 칸에 그립니다.
        const t = this.selected;
        if (!t) return;
        const aim = placing && this.hover?.slot >= 0 ? this.hover.slot : t.slot;
        if (aim < 0) return;
        const [x, y] = this.toScreen(this.slots[aim].x, this.slots[aim].y), reach = this.inDots(t.range), color = t.weapon.color || "#ffffff";
        this.dotArt(`range|${reach}|${color}`, (k) => k.range(reach, color, this.mark), x, y);
        // 놓을 칸 테두리 (이미 다른 포켓몬이 있으면 자리를 바꾼다는 뜻으로 노란색)
        if (aim !== t.slot) this.drawCellLine(x, y, this.towers.some(o => o.slot === aim) ? "#ffd84a" : this.mark);
    }

    drawCellLine(x, y, color) { const n = this.inDots(0.92); this.dotArt(`line|${color}`, (t) => t.cell(n, null, [color, 0.95]), x, y); }

    // 끌고 있는 포켓몬: 손가락 위에 반투명하게 그립니다.
    drawDrag() {
        const d = this.drag;
        if (!d?.moved || !this.hover || !d.tower.sprite) return;
        this.ctx.globalAlpha = 0.75;
        this.drawSprite(d.tower.sprite, this.hover.x, this.hover.y - this.tile * 0.3, 0, d.tower.animMs, this.tile * 1.5, this.monDot);
        this.ctx.globalAlpha = 1;
    }

    // 높이가 height인 자리에 보통 포켓몬을 맞춘 점 크기 (물리 픽셀, 정수)
    fitDot(height) { return wholeScale(height * SPRITE_CONTENT / SPRITE_TALL * this.dpr); }

    // 배율. dot: 한 점의 크기(물리 픽셀, 정수). 자리(height)를 크게 넘는 포켓몬만 더 작은 점으로 그립니다. 0이면 그 포켓몬을 자리에 맞춥니다. (보스)
    // 그림 틀에 여백이 달라서 실제 그려진 높이(contentBox)로 잽니다.
    spriteScale(sprite, height, dot) {
        const tall = sprite.box ? Math.max(12, sprite.box.h) : Math.max(24, sprite.fh) * SPRITE_CONTENT;
        return (dot ? Math.max(1, Math.min(dot, Math.floor(height * SPRITE_LIMIT * this.dpr / tall))) : wholeScale(height * SPRITE_CONTENT * this.dpr / tall)) / this.dpr;
    }

    // 실제 그려진 부분의 가운데를 (x, y - height*0.12)에 맞춥니다. feet면 대신 발끝을 바닥에 맞춥니다. 머리 끝의 y를 돌려줍니다.
    drawSprite(sprite, x, y, row, ms, height, dot, feet = false) {
        const frame = frameAt(sprite, ms), dpr = this.dpr;
        const r = sprite.rows > row ? row : 0;
        const box = sprite.box, scale = this.spriteScale(sprite, height, dot);
        const left = x - (box ? box.cx : sprite.fw / 2) * scale;
        const top = !box ? y - sprite.fh * scale * 0.62 : feet ? y + height * (SPRITE_CONTENT / 2 - 0.12) - box.bottom * scale : y - height * 0.12 - box.cy * scale;
        this.ctx.drawImage(sprite.image, frame * sprite.fw, r * sprite.fh, sprite.fw, sprite.fh, Math.round(left * dpr) / dpr, Math.round(top * dpr) / dpr, sprite.fw * scale, sprite.fh * scale);
        return top + (box ? box.head * scale : 0);
    }

    // 대기석 카드의 포켓몬. 카드보다 조금 큰 포켓몬은 점이 작아지지 않게 머리를 맞추고, 카드 밖으로 나간 발치를 잘라 냅니다.
    drawOnCard(sprite, c, ms) {
        const ctx = this.ctx, height = c.size * 1.1, dot = this.fitDot(c.size * 0.95);
        const over = Math.max(0, (sprite.box?.h ?? 0) * this.spriteScale(sprite, height, dot) - c.size + 4);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(c.x + 1, c.y + 1, c.size, c.size - 2, 7);
        ctx.clip();
        this.drawSprite(sprite, c.x + c.size / 2, c.y + c.size / 2 + height * 0.12 + over / 2, 0, ms, height, dot);
        ctx.restore();
    }

    // 작은 칸(왼쪽 위 x, y)에 첫 장면을 그립니다. 칸보다 큰 포켓몬은 점이 일그러지지 않게 줄이지 않고, 머리부터 보이게 잘라 냅니다.
    drawInCell(sprite, x, y, w, h) {
        const ctx = this.ctx, dpr = this.dpr, box = sprite.box ?? { cx: sprite.fw / 2, top: 0, bottom: sprite.fh };
        const tall = box.bottom - box.top, scale = wholeScale(Math.min(1, h / tall) * dpr) / dpr, room = Math.max(2, (h - tall * scale) / 2);
        const snap = (v) => Math.round(v * dpr) / dpr;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.drawImage(sprite.image, 0, 0, sprite.fw, sprite.fh, snap(x + w / 2 - box.cx * scale), snap(y + room - box.top * scale), sprite.fw * scale, sprite.fh * scale);
        ctx.restore();
    }

    drawShadow(x, y, w) {
        const rx = Math.max(2, Math.round(w / this.dot)), ry = Math.max(1, Math.round(rx * 0.4));
        this.dotArt(`shadow|${rx}`, (t) => t.oval(rx, ry), x, y);
    }

    // 체력 막대: 점 격자에 맞춘 네모 (x: 가운데, y: 위)
    drawBar(x, y, width, height, ratio, color) {
        const ctx = this.ctx, dot = this.dot, snap = (v) => Math.round(v / dot) * dot;
        const w = snap(width), h = Math.max(dot, snap(height)), left = snap(x - w / 2), top = snap(y);
        ctx.fillStyle = "rgb(0 0 0 / 60%)";
        ctx.fillRect(left - dot, top - dot, w + dot * 2, h + dot * 2);
        ctx.fillStyle = color;
        ctx.fillRect(left, top, Math.max(dot, snap(w * ratio)), h);
    }

    drawTower(t) {
        const ctx = this.ctx, T = this.tile, s = this.slots[t.slot];
        const [x, y] = this.toScreen(s.x, s.y);
        if (t === this.selected) this.drawCellLine(x, y, this.mark);
        const rx = this.inDots(0.4), ry = this.inDots(0.19), color = t.weapon.color;
        this.dotArt(`ring|${color}`, (k) => k.ring(rx, ry, 2, color), x, y + T * 0.22);
        this.drawShadow(x, y + T * 0.22, T * 0.28);
        if (t.sprite) this.drawSprite(t.sprite, x, y, t.row, t.animMs, T * 1.5 * (t.isMega ? MEGA_SIZE : 1), this.monDot, true);
        this.drawLevel(x + T * 0.3, y + T * 0.38, t.level, t.stars);
        this.drawMatchup(x - T * 0.34, y - T * 0.5, t.line, Math.max(10, T * 0.3));
    }

    // 다음 웨이브 상성 표시: 준비 시간에만, 잘 들으면 초록 ▲, 안 들으면 빨간 ▼
    drawMatchup(x, y, line, size) {
        if (this.phase !== "build" || !this.nextQueue) return;
        const eff = this.previewEff(line);
        const mark = eff >= PREVIEW_GOOD ? "▲" : eff <= PREVIEW_BAD ? "▼" : "";
        if (!mark) return;
        const ctx = this.ctx;
        ctx.font = `bold ${Math.round(size)}px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgb(0 0 0 / 75%)";
        ctx.strokeText(mark, x, y);
        ctx.fillStyle = mark === "▲" ? "#5bea6b" : "#ff6a5a";
        ctx.fillText(mark, x, y);
    }

    // 레벨 숫자는 위쪽 상태 줄에 하나만 보이고(모두 같은 레벨로 오름), 최종 진화 뒤에 합친 ★만 그립니다.
    drawLevel(x, y, level, stars = 0) {
        if (stars <= 0) return;
        const ctx = this.ctx;
        const size = Math.max(9, Math.round(this.tile * 0.26));
        ctx.font = `bold ${size}px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgb(0 0 0 / 70%)";
        const text = "★".repeat(stars);
        ctx.strokeText(text, x, y);
        ctx.fillStyle = "#ffd84a";
        ctx.fillText(text, x, y);
    }

    drawEnemy(e) {
        const ctx = this.ctx, T = this.tile;
        const [x, y0] = this.toScreen(e.x, e.y);
        const y = y0 + T * ROAD_DEPTH; // 움푹 들어간 길 바닥 위
        const height = T * (e.boss ? BOSS_SIZE : 1.25);
        this.drawShadow(x, y + T * 0.18, T * (e.boss ? 0.65 : 0.26));
        const now = this.time;
        let head = y - height * 0.45; // 머리 끝 (체력 막대와 상태 그림 자리)
        if (e.slowUntil > now) { // 느려짐: 발밑의 하늘색 고리
            const rx = this.inDots(e.boss ? 0.7 : 0.36), ry = this.inDots(e.boss ? 0.3 : 0.17);
            this.dotArt(`slow|${rx}`, (t) => t.ring(rx, ry, 2, "#9ad4ff"), x, y + T * 0.18);
        }
        if (e.sprite) {
            // 얼음: 푸르게, 독: 보랏빛 (맞은 순간 번쩍임이 우선)
            if (e.hitFlash > 0) ctx.filter = "brightness(1.8)";
            else if (e.freezeUntil > now) ctx.filter = "grayscale(0.6) sepia(1) hue-rotate(160deg) saturate(2.5) brightness(1.15)";
            else if (e.poison?.until > now) ctx.filter = "grayscale(1) sepia(1) hue-rotate(225deg) saturate(4) brightness(0.85)";
            else if (e.burn?.until > now) ctx.filter = "sepia(0.7) saturate(3) hue-rotate(-25deg) brightness(1.05)"; // 화상: 붉게
            head = this.drawSprite(e.sprite, x, y, e.row, e.animMs, height, e.boss ? 0 : this.monDot, true);
            ctx.filter = "none";
        } else {
            ctx.fillStyle = "#7a5";
            ctx.beginPath(); ctx.arc(x, y, T * 0.3, 0, Math.PI * 2); ctx.fill();
        }
        e.head = head;
        // 체력 막대 (맞았을 때만)
        if (e.hp < e.maxHp) {
            const ratio = Math.max(0, e.hp / e.maxHp), h = Math.max(3, T * (e.boss ? 0.12 : 0.08));
            this.drawBar(x, head - h - 3, T * (e.boss ? 1.6 : 0.7), h, ratio, ratio > 0.5 ? "#5bd45b" : ratio > 0.2 ? "#ffc83d" : "#ff5a4a");
        }
    }

    // 도트 효과를 점판에 찍고 화면에 옮깁니다. 점 크기(this.dot)는 resize에서 정합니다.
    // draw(layer, dots): dots(칸 좌표 x, y)는 점판 좌표
    dotLayer(layer, draw) {
        if (!layer) return;
        const dot = this.dot;
        layer.begin(0, 0, this.viewW / dot, this.viewH / dot);
        draw(layer, (x, y) => this.toScreen(x, y).map(v => v / dot));
        this.ctx.save();
        this.ctx.scale(dot, dot);
        layer.end(this.ctx);
        this.ctx.restore();
    }

    // 범위(칸)를 그림 크기(점)로. 2점 단위로 맞춰 모아 두는 그림 수를 줄입니다.
    rangeDots(range) { return Math.round(range * this.tile / this.dot / 2) * 2; }

    // 띄워 둔 효과. ground: 포켓몬 아래에 깔리는 것 / 위에 그리는 것
    stampFx(layer, dots, ground) {
        for (const fx of this.fx) {
            if (!!fx.ground !== ground) continue;
            if (fx.points) layer.link(fx.points.map(p => dots(p.x, p.y)), fx.t / fx.max, fx.type, fx.seed);
            else layer.play(fx.name, fx.t / fx.max, ...dots(fx.x, fx.y), fx.range ? { ...fx, r: this.rangeDots(fx.range) } : fx);
        }
    }

    // 장판: 범위만큼 깔리고, 끝날 때 줄어들며 사라집니다.
    stampZones(layer, dots) {
        const { FX, pictureOf } = this.dots;
        for (const z of this.zones) {
            // 머리 위에 표시하는 그림(분노·가속·잠 등)은 마법진으로 바꿉니다.
            const w = z.t.weapon, name = FX[pictureOf(w)].head ? "rune" : pictureOf(w);
            const size = z.life < 0.1 ? 0.4 : z.life < 0.2 ? 0.7 : 1;
            layer.play(name, (z.max - z.life) / FX[name].s % 1, ...dots(z.x, z.y + ROAD_DEPTH), { type: w.type, r: this.rangeDots(z.radius * size) });
        }
    }

    // 적 머리 위 상태 그림: 화상·잠듦·마비 (여럿이면 하나만, 잠듦 > 마비 > 화상). 체력 막대보다 위에 둡니다.
    stampMarks(layer, dots) {
        const now = this.time;
        for (const e of this.enemies) {
            const mark = e.sleepUntil > now ? AILMENT_MARK.sleep : e.paraUntil > now ? AILMENT_MARK.paralysis : e.burn?.until > now ? AILMENT_MARK.burn : null;
            if (!mark) continue;
            layer.play(mark, now / this.dots.FX[mark].s % 1, dots(e.x, e.y)[0], e.head / this.dot - 16); // 머리 끝(drawEnemy가 적어 둠) 위
        }
    }

    // 회전형: 포켓몬 둘레를 도는 구슬 3개
    stampOrbs(layer, dots) {
        for (const t of this.towers) {
            if (t.slot < 0 || t.kind !== "orbit") continue;
            const name = this.dots.pictureOf(t.weapon), s = this.slots[t.slot], r = t.range * 0.75;
            for (let i = 0; i < 3; i++) {
                const a = t.spin + i * Math.PI * 2 / 3;
                layer.play(name, (this.time / this.dots.FX[name].s + i * 0.37) % 1, ...dots(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * 0.8), { type: t.weapon.type, r: ORB_R });
            }
        }
    }

    // 날아가는 탄
    stampShots(layer, dots) {
        for (const p of this.projectiles) {
            const name = this.dots.pictureOf(p.t.weapon), e = p.target;
            layer.play(name, this.time / this.dots.FX[name].s % 1, ...dots(p.x, p.y), { type: p.t.weapon.type, r: SHOT_R, angle: Math.atan2(e.y - p.y, e.x - p.x) });
        }
    }

    // 데미지 숫자: 효과가 굉장하면 노란색으로 크게, 별로면 회색으로 작게
    drawNumbers() {
        const ctx = this.ctx, T = this.tile;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const n of this.numbers) {
            const [x, y] = this.toScreen(n.x, n.y);
            const size = Math.max(9, Math.round(T * (n.eff > 1 ? 0.36 : n.eff < 1 ? 0.24 : 0.28)));
            ctx.globalAlpha = Math.min(1, n.life / n.max * 1.5);
            ctx.font = `bold ${size}px ${FONT}`;
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgb(0 0 0 / 65%)";
            ctx.strokeText(n.text, x, y);
            ctx.fillStyle = n.color ?? (n.eff > 1 ? "#ffd84a" : n.eff < 1 ? "#c8c8c8" : "#fff");
            ctx.fillText(n.text, x, y);
        }
        ctx.globalAlpha = 1;
    }

    drawHud() {
        const ctx = this.ctx, building = this.phase === "build";
        const waveNow = this.wave + (this.phase === "wave" ? 1 : 0);
        const base = `❤ ${Math.max(0, this.baseHp)}/${this.baseMax}`;
        // 다음 웨이브까지 남은 준비 시간 (포켓몬을 놓아야 줄어듦)
        const left = Math.max(0, Math.ceil(this.buildLeft)), timer = `⏱ ${left}`;
        const ticking = this.towers.some(t => t.slot >= 0), late = building && ticking && left <= 3;
        const dark = "rgb(20 24 40 / 72%)", red = "rgb(200 40 40 / 85%)";
        // 휴대폰의 준비 시간에는 오른쪽 시작 단추에 가리지 않게 한 칸에 짧게 보여 줍니다. (웨이브 번호는 단추에 있음)
        const narrow = building && this.viewW < 480;
        const text = narrow ? `${base}  ${timer}` : `${this.texts.wave || "Wave"} ${this.endless ? `${waveNow} ♾️` : `${waveNow}/${this.setup.waves}`}   ${base}   KO ${this.kills}`;
        ctx.font = `bold 14px ${FONT}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const w = ctx.measureText(text).width + 20;
        ctx.fillStyle = narrow && late ? red : dark;
        ctx.beginPath();
        ctx.roundRect(10, 16, w, 30, 8);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillText(text, 20, 31);

        this.drawHudRow2();

        if (building && !narrow) {
            const tw = ctx.measureText(timer).width + 20;
            ctx.fillStyle = late ? red : dark;
            ctx.beginPath();
            ctx.roundRect(10 + w + 8, 16, tw, 30, 8);
            ctx.fill();
            ctx.fillStyle = ticking ? "#fff" : "#9aa3b5";
            ctx.fillText(timer, 20 + w + 8, 31);
        }
    }

    // 상태 줄 둘째 줄: 팀 레벨, 다음 웨이브 예고(준비 시간에만)와 켜진 시너지
    drawHudRow2() {
        const ctx = this.ctx, h = 28;
        let x = 10, top = 52;
        const chip = (width, fill) => {
            ctx.fillStyle = fill;
            ctx.beginPath();
            ctx.roundRect(x, top, width, h, 8);
            ctx.fill();
        };
        ctx.font = `bold 12px ${FONT}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";

        // 팀 레벨: 모두 같은 레벨이라 하나만 보여 줍니다.
        const level = `⬆ ${(this.texts.level || "Lv.{0}").replace("{0}", this.teamLevel)}`;
        const levelW = ctx.measureText(level).width + 16;
        chip(levelW, "rgb(20 24 40 / 72%)");
        ctx.fillStyle = "#fff";
        ctx.fillText(level, x + 8, top + h / 2);
        x += levelW + 6;

        // 다음 웨이브: 나올 적 그림(종류별 한 번)과 마릿수, 보스면 👑
        if (this.phase === "build" && this.nextQueue?.length) {
            const kinds = [...new Map(this.nextQueue.map(q => [`${q.boss}|${q.index}`, q])).values()].slice(0, 5);
            const label = this.texts.next || "Next";
            const lw = ctx.measureText(label).width;
            const icon = 28; // 적 그림 칸
            const tail = `×${this.nextQueue.length}${this.nextQueue.some(q => q.boss) ? " 👑" : ""}`;
            const tw = ctx.measureText(tail).width;
            const width = 12 + lw + 6 + kinds.length * icon + 4 + tw + 10;
            chip(width, "rgb(20 24 40 / 72%)");
            ctx.fillStyle = "#ffd84a";
            ctx.fillText(label, x + 10, top + h / 2);
            let ix = x + 12 + lw + 6;
            for (const q of kinds) {
                const sprite = q.boss ? this.bossSprites[q.index] : this.enemySprites[q.index];
                if (sprite) this.drawInCell(sprite, ix, top, icon, h);
                ix += icon;
            }
            ctx.fillStyle = "#fff";
            ctx.fillText(tail, ix + 4, top + h / 2);
            x += width + 6;
        }

        // 조심할 것(적의 타입 적응, 켜져 있는 거래와 남은 웨이브) → 켜진 시너지: 타입(타입 색)과 공격 모양(회색)
        const chips = [];
        if (this.adapted) chips.push({ must: true, text: `⚠️ ${this.texts.adapt || ""} ${this.texts[`type.${this.adapted}`] || this.adapted} -${Math.round(this.level.adapt * 100)}%`, fill: "rgb(170 50 40 / 90%)" });
        for (const d of this.deals) chips.push({ must: true, text: `🔥 ${this.texts[`deal.${d.id}`] || d.id} ${d.left}`, fill: "rgb(140 60 20 / 90%)" });
        for (const [type, count] of this.syn.type) {
            const tier = SYN_TIER(count);
            if (!tier) continue;
            const color = this.towers.find(t => t.weapon.type === type)?.weapon.color ?? "#888";
            chips.push({ text: `${this.texts[`type.${type}`] || type} ${count} +${Math.round(TYPE_SYN[tier] * 100)}%`, fill: color });
        }
        for (const [kind, count] of this.syn.kind) {
            const tier = SYN_TIER(count), syn = KIND_SYN[kind];
            if (!tier || !syn) continue;
            const [key, values] = Object.entries(syn)[0];
            const v = values[tier];
            const amount = key === "dmg" ? Math.round(v * 100) : key === "arc" || key === "life" ? Math.round((v - 1) * 100) : key === "cd" ? Math.round((1 - v) * 100) : v;
            const effect = (this.texts[`syn.${kind}`] || "+{0}").replace("{0}", amount);
            chips.push({ text: `${this.texts[`kind.${kind}`] || kind} ${count} ${effect}`, fill: "rgb(60 66 90 / 88%)" });
        }
        for (const c of chips) {
            const width = ctx.measureText(c.text).width + 16;
            if (x + width > this.viewW - 8) {
                if (!c.must || top > 52) break;
                x = 10; // 자리가 모자라면 조심할 것만 한 줄 아래로
                top += h + 4;
            }
            chip(width, c.fill);
            ctx.fillStyle = "#fff";
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgb(0 0 0 / 45%)";
            ctx.strokeText(c.text, x + 8, top + h / 2);
            ctx.fillText(c.text, x + 8, top + h / 2);
            x += width + 6;
        }
    }

    drawBench() {
        const ctx = this.ctx;
        const top = this.viewH - this.benchH;
        ctx.fillStyle = "rgb(20 24 40 / 78%)";
        ctx.fillRect(0, top, this.viewW, this.benchH);
        const cards = this.benchLayout();
        if (cards.length === 0) {
            ctx.font = `13px ${FONT}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "rgb(255 255 255 / 75%)";
            ctx.fillText(this.phase === "build" ? (this.texts.move || "") : (this.texts.bench || ""), this.viewW / 2, top + this.benchH / 2);
            return;
        }
        for (const c of cards) {
            const t = c.tower;
            ctx.fillStyle = t === this.selected ? "#fff6d6" : "#f6f1e4";
            ctx.strokeStyle = t === this.selected ? "#ffb300" : t.weapon.color;
            ctx.lineWidth = t === this.selected ? 3 : 2;
            ctx.beginPath();
            ctx.roundRect(c.x, c.y, c.w, c.size, 8);
            ctx.fill();
            ctx.stroke();
            if (c.wide) this.drawBenchText(c, t);
            if (t.sprite) this.drawOnCard(t.sprite, c, t.animMs);
            if (t.owned) {
                ctx.font = `${Math.max(9, Math.round(c.size * 0.2))}px ${FONT}`;
                ctx.textAlign = "left";
                ctx.textBaseline = "top";
                ctx.fillText("📘", c.x + 3, c.y + 2);
            }
            const prevTile = this.tile;
            this.tile = c.size / 1.4; // 레벨 글씨 크기를 카드에 맞춤
            this.drawLevel(c.x + c.size - 14, c.y + c.size - 9, t.level, t.stars);
            this.tile = prevTile;
            this.drawMatchup(c.x + c.w - 9, c.y + 9, t.line, Math.max(10, c.size * 0.2)); // ▲▼: 카드 오른쪽 끝
        }
        if (this.phase === "build" && !this.towers.some(t => t.slot >= 0) && !this.infoTower()) {
            ctx.font = `bold 13px ${FONT}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillStyle = "#fff";
            ctx.strokeStyle = "rgb(0 0 0 / 70%)";
            ctx.lineWidth = 3;
            ctx.strokeText(this.texts.place || "", this.viewW / 2, top - 6);
            ctx.fillText(this.texts.place || "", this.viewW / 2, top - 6);
        }
    }

    // 넓은 대기석 카드의 글씨: 이름(★) / 타입·기술 / 공격 모양·사거리
    drawBenchText(c, t) {
        const ctx = this.ctx, tx = this.texts;
        const left = c.x + c.size + 2, room = c.x + c.w - 8 - left; // room: 글자 자리. 긴 글은 끝이 잘리지 않게 폭을 좁혀 씁니다.
        const fs = Math.max(11, Math.round(c.size * 0.15));
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, c.y, room, c.size);
        ctx.clip();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const rows = [c.y + c.size * 0.25, c.y + c.size * 0.52, c.y + c.size * 0.78];
        ctx.font = `bold ${fs + 2}px ${FONT}`;
        ctx.fillStyle = t.isMega ? "#b8860b" : "#2b2b38";
        ctx.fillText(`${t.def.name}${t.stars > 0 ? ` ★${t.stars}` : ""}`, left, rows[0], room);
        // 타입 색 점 + 기술 이름
        ctx.fillStyle = t.weapon.color || "#888";
        ctx.beginPath();
        ctx.arc(left + fs * 0.4, rows[1], fs * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `bold ${fs}px ${FONT}`;
        ctx.fillStyle = "#3a3a48";
        const ail = t.ailment && t.ailmentChance > 0 ? `  ${tx[`ail.${t.ailment}`] || ""} ${Math.round(t.ailmentChance * 100)}%` : "";
        ctx.fillText(t.weapon.name + ail, left + fs, rows[1], room - fs);
        ctx.font = `${fs - 1}px ${FONT}`;
        ctx.fillStyle = "#666";
        const range = (tx.range || "{0}").replace("{0}", (Math.round(t.range * 10) / 10).toString());
        ctx.fillText(`${tx[`kind.${t.kind}`] || t.kind} · ${range}`, left, rows[2], room);
        ctx.restore();
    }

    // 설명을 보여 줄 포켓몬: 고른 포켓몬, 없으면 마우스를 올린 포켓몬 (끄는 중에는 맵을 가리지 않게 숨김)
    infoTower() {
        if (this.drag?.moved) return null;
        if (this.selected && this.towers.includes(this.selected)) return this.selected;
        if (!this.hover || this.drag) return null;
        return this.towerUnder(this.hover.x, this.hover.y);
    }

    // 포켓몬 설명 상자 (대기석 바로 위): 이름·★ / 타입·기술·공격 모양·사거리·상태이상 / 공격 모양 설명
    drawInfo() {
        this.aimButton = null;
        const t = this.infoTower();
        if (!t) return;
        const ctx = this.ctx, tx = this.texts;
        const line = this.setup.lines[t.line];
        const fs = Math.round(Math.min(16, Math.max(12, this.benchH * 0.13)));
        const pad = Math.round(fs * 0.8), gap = Math.round(fs * 0.45);
        let title = `${t.def.name}${t.stars > 0 ? ` ★${t.stars}` : ""}${t.isMega ? " 💎" : ""}${t.owned ? " 📘" : ""}`;
        const typeName = tx[`type.${t.weapon.type}`] || t.weapon.type;
        const parts = [
            t.weapon.name,
            tx[`kind.${t.kind}`] || t.kind,
            (tx.range || "{0}").replace("{0}", (Math.round(t.range * 10) / 10).toString()),
        ];
        const ail = t.ailment && t.ailmentChance > 0 ? `${tx[`ail.${t.ailment}`] || t.ailment} ${Math.round(t.ailmentChance * 100)}%` : "";
        let detail = [...parts, ail].filter(Boolean).join(" · ");
        const desc = tx[`desc.${t.kind}`] || "";

        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.font = `bold ${fs - 1}px ${FONT}`;
        const pillW = ctx.measureText(typeName).width + fs;
        ctx.font = `${fs}px ${FONT}`;
        const maxW = Math.min(this.viewW - 16, Math.max(320, fs * 34));
        // 좁은 화면에서 둘째 줄이 넘치면 상태이상은 이름 줄로 옮깁니다.
        if (ail && pillW + gap + ctx.measureText(detail).width > maxW - pad * 2) {
            detail = parts.join(" · ");
            title += ` · ${ail}`;
        }
        const wDetail = pillW + gap + ctx.measureText(detail).width;
        ctx.font = `bold ${fs + 2}px ${FONT}`;
        const wTitle = ctx.measureText(title).width;
        ctx.font = `${fs}px ${FONT}`;
        const wDesc = Math.min(ctx.measureText(desc).width, maxW - pad * 2);
        let w = Math.min(maxW, Math.max(wTitle, wDetail, wDesc) + pad * 2);
        const rowH = Math.round(fs * 1.6);
        // 놓은 포켓몬을 골랐으면 이름 줄 오른쪽에 공격 대상 단추 (누를 때마다 선두 → 강함 → 가까움)
        const aimText = t === this.selected && t.slot >= 0 && this.canAim(t) ? `🎯 ${tx[`aim.${t.aim}`] || t.aim} ↻` : "";
        const aimH = aimText ? Math.max(32, rowH) : rowH, aimW = aimText ? ctx.measureText(aimText).width + fs * 1.6 : 0;
        w = Math.min(maxW, Math.max(w, aimText ? wTitle + aimW + pad * 3 : 0));
        const h = aimH + rowH * (desc ? 2 : 1) + pad;
        const x = Math.round((this.viewW - w) / 2), y = Math.round(this.viewH - this.benchH - h - 6);

        ctx.fillStyle = "rgb(20 24 40 / 90%)";
        ctx.strokeStyle = t.weapon.color || "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.rect(x + pad / 2, y, w - pad, h);
        ctx.clip();
        let cy = y + pad / 2 + aimH / 2;
        ctx.font = `bold ${fs + 2}px ${FONT}`;
        ctx.fillStyle = t.isMega ? "#ffe082" : "#fff";
        ctx.fillText(title, x + pad, cy, aimText ? w - aimW - pad * 3 : undefined);
        if (aimText) {
            const bx = x + w - pad - aimW, by = y + pad / 2 + 2, bh = aimH - 4;
            this.aimButton = { x: bx - 4, y: y, w: aimW + 8, h: aimH + pad / 2 + 4, tower: t }; // 손가락으로 누르기 쉽게 그림보다 조금 넓게
            ctx.fillStyle = "#ffd84a";
            ctx.beginPath();
            ctx.roundRect(bx, by, aimW, bh, 8);
            ctx.fill();
            ctx.font = `bold ${fs}px ${FONT}`;
            ctx.fillStyle = "#2b2b38";
            ctx.fillText(aimText, bx + fs * 0.8, by + bh / 2 + 1);
        }

        cy += aimH / 2 + rowH / 2;
        ctx.font = `bold ${fs - 1}px ${FONT}`;
        ctx.fillStyle = t.weapon.color || "#888";
        ctx.beginPath();
        ctx.roundRect(x + pad, cy - fs * 0.7, pillW, fs * 1.4, fs * 0.7);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgb(0 0 0 / 45%)";
        ctx.lineWidth = 2.5;
        ctx.strokeText(typeName, x + pad + fs / 2, cy);
        ctx.fillText(typeName, x + pad + fs / 2, cy);
        ctx.font = `${fs}px ${FONT}`;
        ctx.fillStyle = "#e8ecf8";
        ctx.fillText(detail, x + pad + pillW + gap, cy);

        if (desc) {
            cy += rowH;
            ctx.fillStyle = "rgb(255 255 255 / 72%)";
            ctx.fillText(desc, x + pad, cy);
        }
        ctx.restore();
    }

    drawBanner() {
        const ctx = this.ctx, b = this.banner;
        const k = Math.min(1, b.life / 0.3, (b.max - b.life) / 0.2 + 0.2);
        ctx.globalAlpha = Math.max(0, k);
        ctx.font = `bold 20px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const long = ctx.measureText(b.text).width, room = this.viewW - 56;
        if (long > room) ctx.font = `bold ${Math.floor(20 * room / long)}px ${FONT}`; // 좁은 화면에서는 글씨를 줄여 맞춤
        const w = ctx.measureText(b.text).width + 40;
        const y = this.mapY + this.tile * this.rows * 0.5;
        ctx.fillStyle = "rgb(20 24 40 / 78%)";
        ctx.beginPath();
        ctx.roundRect(this.viewW / 2 - w / 2, y - 22, w, 44, 12);
        ctx.fill();
        ctx.fillStyle = "#ffe082";
        ctx.fillText(b.text, this.viewW / 2, y);
        ctx.globalAlpha = 1;
    }
}
