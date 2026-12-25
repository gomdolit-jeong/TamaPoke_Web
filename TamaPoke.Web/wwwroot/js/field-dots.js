// 디펜스·서바이벌 맵의 도트 그림: 디펜스의 배경·길·포탈·받침대, 서바이벌의 사탕과 떨어진 물건, 함께 쓰는 몬스터볼·그림자.
//   - 한 점은 포켓몬 그림·기술 효과의 한 점과 같은 크기이고, 매끈한 선이나 빛 번짐 없이 점으로만 찍습니다.
//   - 그림마다 점 배열 { px, w, h }를 만들고, 쓰는 쪽(defense.js, survival.js의 dotArt)이 toCanvas로 한 번 바꿔 모아 둡니다.
const { Dots } = await import(`./battle-dots.js${new URL(import.meta.url).search}`); // 이 파일과 같은 버전 꼬리(?v=)

// "#rrggbb"와 불투명도(0~1)를 점 배열의 값(0xAABBGGRR)으로
const c = (hex, alpha = 1) => { const v = parseInt(hex.slice(1), 16); return (Math.round(alpha * 255) << 24 | (v & 255) << 16 | (v >> 8 & 255) << 8 | v >> 16) >>> 0; };
const LINE = c("#2b2b36"), WHITE = c("#ffffff"), SHADOW = c("#000000", 0.24);
// 자갈: a 빛 받는 쪽, b 가운데, c 그늘
const STONES = [["aab", "bcc"], [".aa.", "abbc", ".cc."], ["ab", "bc"], [".aab", "abbc"]];

// --- 디펜스 배경 ---
// 그리는 방법은 모두 같고(ground) 색과 장식만 다릅니다. defense.js가 판마다 하나를 무작위로 고릅니다. (난이도와 상관없음)
//   land: 바닥 색 (a·b 체크무늬, blade 무늬, light 반짝이는 점, dark 길을 두른 선, out·outBlade 맵 밖), road: 길 색 (위쪽 흙벽 → 바닥)
//   marks·outMarks: 바닥 무늬 [흔한 것, 작은 것], gravel: 자갈 색, decor: 길이 아닌 칸에 드문드문 놓는 장식, many: 장식이 놓이는 비율
//   shore: 맵 둘레의 [물거품, 얕은 물], mark: 칸 표시·사거리 선의 색 (없으면 흰색. 바닥이 밝으면 흰색이 안 보임)
const palette = (colors) => Object.fromEntries(Object.entries(colors).map(([key, hex]) => [key, c(hex)]));
// 장식 하나: 글자마다 색 하나, `,`는 바닥 무늬 색, `;`는 그늘(dark) 색, `.`은 빈 점
const sprite = (colors, ...rows) => ({ rows, colors: palette(colors) });
const flower = (p, h) => sprite({ p, h }, ".p.", "php", ".p.", ",;,");
const gravel = (...list) => list.map(([a, b, d]) => ({ a: c(a), b: c(b), c: c(d) }));
const MARKS = {
    grass: [[[0, 0], [2, 0], [1, 1]], [[0, 0], [1, 0]]],
    ripple: [[[0, 1], [1, 0], [2, 0], [3, 0], [4, 1]], [[0, 0], [1, 0], [2, 0]]],
    snow: [[[0, 0], [1, 0], [2, 0]], [[0, 0]]],
    rock: [[[0, 0], [1, 1], [2, 1], [3, 2]], [[0, 0], [0, 1]]],
    wave: [[[0, 1], [1, 0], [2, 0], [3, 1], [4, 1], [5, 0], [6, 0]], [[0, 0], [1, 0], [2, 1], [3, 1]]],
};
export const LOOKS = {
    meadow: {
        land: palette({ a: "#7fc65e", b: "#78bf57", blade: "#69ad4b", light: "#92d773", dark: "#4f8f3a", out: "#5fa548", outBlade: "#539640" }),
        road: palette({ crack: "#735431", wall: "#8b6a3f", low: "#a9824f", shade: "#c9a26a", floor: "#e3c38b", light: "#efd6a4", dark: "#d3b077" }),
        gravel: gravel(["#fbeecb", "#efd9aa", "#c4a06a"], ["#d9b884", "#c19c66", "#96764a"]), marks: MARKS.grass, many: 0.18,
        decor: [flower("#f4a6c0", "#fff0a8"), flower("#f6e27a", "#e8952e"), flower("#ffffff", "#f6c945")],
    },
    desert: {
        land: palette({ a: "#f1dda3", b: "#ebd497", blade: "#dcbf80", light: "#fbf0c8", dark: "#b3864c", out: "#dfc588", outBlade: "#cfb070" }),
        road: palette({ crack: "#64382a", wall: "#8c4f36", low: "#ad6a47", shade: "#c4875d", floor: "#dba676", light: "#edc297", dark: "#cd9465" }),
        gravel: gravel(["#f8dcba", "#e6bb90", "#b9805a"], ["#c98f66", "#b1774f", "#8a5538"]), marks: MARKS.ripple, many: 0.18, mark: "#a2541c",
        decor: [
            sprite({ l: "#a5dc7c", g: "#6fbf5f", d: "#3f8a4a" }, "...l...", "..lgd..", "l.lgd.l", "g.lgd.g", "ggggd.g", "..lgggd", "..lgd..", "..lgd..", ".,;;;,."),
            sprite({ l: "#a5dc7c", g: "#6fbf5f", d: "#3f8a4a", p: "#f08fb0", w: "#ffd3e0" }, "..pwp..", ".lgpgd.", "lglgdgd", "lglgdgd", ".lgdgd.", ".,;;;,."),
            sprite({ b: "#c08a4c", d: "#96652f" }, "b..b..b", ".b.b.b.", "..bdb..", "...d...", ".,,;,,."),
            sprite({ l: "#fbe9c8", m: "#d3ab78", d: "#a87a4e" }, "..ll...", ".lmmd..", "lmmmmdl", "mmmmddm", ",;;;;;,"),
        ],
    },
    snow: {
        land: palette({ a: "#f3f8fd", b: "#e8f0f9", blade: "#cad9eb", light: "#ffffff", dark: "#94aecd", out: "#d2dfee", outBlade: "#bccde2" }),
        road: palette({ crack: "#48618a", wall: "#6380ab", low: "#819dc4", shade: "#a0bada", floor: "#bfd5eb", light: "#e2f0fb", dark: "#adc6e1" }),
        gravel: gravel(["#ffffff", "#dcebf8", "#93b0d2"], ["#9fb9d9", "#87a4c9", "#6683ad"]), marks: MARKS.snow, many: 0.18, mark: "#2a5cc0",
        decor: [
            sprite({ w: "#ffffff", t: "#58a690", k: "#33705f", b: "#7a5a44" }, "....w....", "...wtk...", "..wwttk..", "...ttk...", "..wtttk..", ".wwttkkk.", "..ttttk..", ".wwtttkk.", "wwwttkkkk", "....b....", ".,,;;;,,."),
            sprite({ w: "#ffffff", i: "#c9efff", b: "#86cdf0", d: "#4d92c4" }, "...w...", "..wib..", "w.wib..", "iwwibwb", "ibwibib", ".bwibd.", ".,;;;,."),
            sprite({ w: "#ffffff", s: "#d3e2f1", d: "#a9c1dc" }, "...www...", ".wwwwwss.", "wwwwwwwsd", ",ddddddd,"),
        ],
    },
    cave: {
        land: palette({ a: "#857a8e", b: "#7d7286", blade: "#6c6276", light: "#a096a9", dark: "#40384c", out: "#554d61", outBlade: "#494154" }),
        road: palette({ crack: "#2b2534", wall: "#4b4157", low: "#65596f", shade: "#a49389", floor: "#c8b7a4", light: "#dccfbe", dark: "#b7a593" }),
        gravel: gravel(["#efe4d4", "#d6c6b2", "#9c8b7c"], ["#a8988c", "#8f7f76", "#6a5d5b"]), marks: MARKS.rock, many: 0.18,
        decor: [
            sprite({ w: "#ecfdff", l: "#a8eaf8", b: "#62c4e4", d: "#3a86b8" }, "....w....", "...wld...", ".w.wlbd..", "wldwlbd.w", "wlbdlbdwl", "wlbdlbdld", ".lbdlbdd.", ".,;;;;;,."),
            sprite({ w: "#fbefff", l: "#dcb4f6", b: "#b67fe0", d: "#7d4fb0" }, "..w....", ".wld.w.", ".wlbdld", "wwlbdld", "lblbdbd", ".,;;;;,"),
            sprite({ l: "#bdb3c6", s: "#978ca0", k: "#665b70" }, "..ll...", ".lssk..", "lssskl.", "lssskks", ".,;;;;,"),
        ],
    },
    beach: {
        land: palette({ a: "#f8ebc4", b: "#f3e3b6", blade: "#e2cd9a", light: "#fffbe8", dark: "#c0a068", out: "#4eb0de", outBlade: "#8ad4f1" }),
        road: palette({ crack: "#a8854f", wall: "#c7a469", low: "#a98a5b", shade: "#58b4d6", floor: "#86d4ec", light: "#c9f1fb", dark: "#74c7e3" }), // 얕은 물길
        gravel: gravel(["#ffffff", "#d9f5fc", "#a5e0f1"], ["#e6dcc0", "#cdbd96", "#a08e68"]), marks: MARKS.ripple, outMarks: MARKS.wave, shore: [c("#f2fcff"), c("#7fcdec")], many: 0.17, mark: "#a2541c",
        decor: [
            sprite({ w: "#fff0f4", p: "#f7a8bf", d: "#d9708f" }, "..pwp..", ".pwpwd.", "pwpwpwd", "pwpwpwd", ".ppddd.", "..,;,.."),
            sprite({ l: "#ffc794", o: "#f08a4b", d: "#c9602c" }, "...o...", "..olo..", "ooollod", ".ollod.", ".oolod.", "oo...od", ",.....,"),
            sprite({ g: "#7cc77a", d: "#3f8f55" }, ".g...g.", "gdg.gd.", "..dgd..", ".gdgdg.", "g..d..g", ".,,;,,."),
        ],
    },
    night: {
        land: palette({ a: "#437f68", b: "#3e7761", blade: "#326653", light: "#69aa8b", dark: "#1f4439", out: "#2c5a4a", outBlade: "#244d3f" }),
        road: palette({ crack: "#2c2842", wall: "#403a5b", low: "#564e75", shade: "#736a92", floor: "#8f86ad", light: "#aea5c9", dark: "#8178a0" }),
        gravel: gravel(["#d3ccec", "#b4abd0", "#736a92"], ["#7b729a", "#665d85", "#494165"]), marks: MARKS.grass, many: 0.2,
        decor: [
            sprite({ w: "#eafffb", c: "#7cece5", d: "#36a9b4", s: "#dcebe4", k: "#9dbfb4" }, "..ccc....", ".cwccd...", "cwccdcd..", "...sk.cc.", "...skcwcd", "...sk.sk.", ".,;;;;;;,"),
            sprite({ y: "#94bd62", w: "#fff8ae" }, ".y.....", "ywy....", ".y...y.", "....ywy", ".....y."), // 반딧불
            flower("#a9b7ff", "#fff0a8"),
        ],
    },
};

// 같은 자리에는 늘 같은 값이 나오는 난수 (0~1)
function noise(x, y, salt) {
    let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const art = (dots) => ({ px: dots.buf, w: dots.w, h: dots.h });
export function toCanvas({ px, w, h }) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
    return canvas;
}

// 가운데가 (rx, ry)인 판을 점마다 칠합니다. paint(dx, dy): 점 가운데의 위치로 색을 고름 (0이면 비움)
function paint(rx, ry, color, w = rx * 2, h = ry * 2) {
    const dots = new Dots(1, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) dots.buf[y * w + x] = color(x + 0.5 - rx, y + 0.5 - ry, x, y);
    return dots;
}

// 맵 바닥 한 장. 길은 바닥보다 움푹 들어가서, 위쪽 가장자리에는 흙벽이 보이고 길바닥은 그만큼 아래에 있습니다.
//   look: 배경 이름 (LOOKS)
//   w, h: 화면 크기(점), tile: 한 칸(점, 소수), x0, y0: 맵 왼쪽 위(점), lanes: 갈래마다 꺾이는 곳 목록(칸 좌표, 가로·세로로만 꺾임)
//   isRoad(x, y): 길이 지나는 칸인지, depth: 길 깊이(칸), stones: 자갈 자리(칸 좌표) [{ x, y, k }]
export function ground({ look, w, h, tile, x0, y0, cols, rows, lanes, isRoad, depth, stones }) {
    const { land: LAND, road: ROAD, gravel: GRAVEL, marks, outMarks = marks, decor, many, shore } = LOOKS[look];
    const px = new Uint32Array(w * h), road = new Uint8Array(w * h); // road: 1 길, 2 길을 두른 풀, 3 길 바닥
    const put = (x, y, color) => { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = color; };

    const half = Math.round(tile * 0.43), rim = half + 1.5;
    for (const points of lanes) for (let k = 1; k < points.length; k++) {
        const xs = [points[k - 1].x, points[k].x].map(v => Math.round(x0 + v * tile)), ys = [points[k - 1].y, points[k].y].map(v => Math.round(y0 + v * tile));
        const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
        for (let y = Math.max(0, Math.floor(t - rim)); y < Math.min(h, b + rim); y++) for (let x = Math.max(0, Math.floor(l - rim)); x < Math.min(w, r + rim); x++) {
            const dx = Math.max(l - x - 0.5, 0, x + 0.5 - r), dy = Math.max(t - y - 0.5, 0, y + 0.5 - b), d = dx * dx + dy * dy, i = y * w + x;
            if (d <= half * half) road[i] = 1;
            else if (d <= rim * rim && !road[i]) road[i] = 2;
        }
    }

    // 바닥: 체크무늬
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const cx = Math.floor((x + 0.5 - x0) / tile), cy = Math.floor((y + 0.5 - y0) / tile);
        px[y * w + x] = cx < 0 || cy < 0 || cx >= cols || cy >= rows ? LAND.out : (cx + cy) % 2 ? LAND.b : LAND.a;
    }
    // 물가: 맵 둘레에 물거품과 얕은 물
    if (shore) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = Math.max(x0 - x, 0, x + 1 - x0 - cols * tile), dy = Math.max(y0 - y, 0, y + 1 - y0 - rows * tile), d = Math.hypot(dx, dy) + Math.sin((x + y) / 4) * 0.9;
        if (d < 9 && px[y * w + x] === LAND.out) px[y * w + x] = shore[d < 2.6 ? 0 : 1];
    }
    // 바닥 무늬 (풀잎, 모래 물결, 바위 금 등)
    const GAP = 10;
    for (let gy = 0; gy * GAP < h; gy++) for (let gx = 0; gx * GAP < w; gx++) {
        const k = noise(gx, gy, 3);
        if (k > 0.6) continue;
        const x = gx * GAP + Math.floor(noise(gx, gy, 5) * (GAP - 2)), y = gy * GAP + Math.floor(noise(gx, gy, 9) * (GAP - 2)), out = px[Math.min(h - 1, y) * w + Math.min(w - 1, x)] === LAND.out;
        if (k < 0.46) for (const [i, j] of (out ? outMarks : marks)[k < 0.32 ? 0 : 1]) put(x + i, y + j, out ? LAND.outBlade : LAND.blade);
        else if (!out) put(x, y, LAND.light);
    }
    // 작은 장식: 길이 아닌 칸에 드문드문
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
        if (noise(cx, cy, 3) >= many || isRoad(cx, cy)) continue;
        const { rows: shape, colors } = decor[Math.floor(noise(cx, cy, 5) * decor.length)];
        const x = Math.round(x0 + (cx + 0.2 + noise(cx, cy, 7) * 0.6) * tile) - (shape[0].length >> 1), y = Math.round(y0 + (cy + 0.2 + noise(cx, cy, 9) * 0.6) * tile) - (shape.length - 1 >> 1);
        shape.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") put(x + i, y + j, ch === "," ? LAND.blade : ch === ";" ? LAND.dark : colors[ch]); }));
    }

    // 길: 위에서부터 늘어진 풀(눈, 모래) → 흙벽 → 벽 그늘 → 길바닥
    const wall = Math.round(tile * depth), upper = Math.round(wall / 2), shade = Math.round(wall * 1.6);
    for (let x = 0; x < w; x++) for (let y = 0, run = 0; y < h; y++) {
        const i = y * w + x;
        if (road[i] !== 1) { run = 0; if (road[i] === 2) px[i] = LAND.dark; continue; }
        run++;
        const n = noise(x, y, 7), hang = [1, 0, 2, 1, 0, 1, 2, 0, 1, 3][Math.floor(noise(x, 0, 21) * 10)];
        if (run <= Math.min(hang, upper)) px[i] = LAND.dark;
        else if (run <= upper) px[i] = n < 0.14 ? ROAD.crack : ROAD.wall;
        else if (run <= wall) px[i] = n < 0.1 ? ROAD.wall : ROAD.low;
        else if (run < shade || run === shade && x % 2) px[i] = ROAD.shade;
        else {
            road[i] = 3;
            px[i] = x === 0 || !road[i - 1] || road[i - 1] === 2 ? ROAD.shade : n < 0.02 ? ROAD.light : n < 0.05 ? ROAD.dark : ROAD.floor; // 왼쪽 가장자리는 한 점 그늘
        }
        // 앞쪽(아래) 가장자리의 풀잎이 길 위로 조금 올라옴
        if (y + 1 < h && road[i + w] === 2 && noise(x, y, 31) < 0.4) px[i] = LAND.dark;
    }
    for (const s of stones) {
        const rowsOf = STONES[Math.floor(s.k * STONES.length)], color = GRAVEL[Math.floor(s.k * 97) % 2], X = Math.round(x0 + s.x * tile) - 1, Y = Math.round(y0 + s.y * tile + wall * 1.3) - 1;
        const cells = rowsOf.flatMap((row, j) => [...row].map((ch, i) => [X + i, Y + j, color[ch]])).filter(p => p[2]);
        if (cells.every(([x, y]) => x > 0 && y > 0 && x < w - 1 && y < h - 1 && road[y * w + x] === 3)) for (const [x, y, v] of cells) px[y * w + x] = v;
    }
    return { px, w, h };
}

// 몬스터볼 (반지름 r점). 빛은 왼쪽 위에서 옵니다. shut: 닫힌 입구면 회색
export function ball(r, shut = false) {
    const red = (shut ? ["#b4b8c4", "#9196a5", "#6c7181"] : ["#ff8478", "#e53935", "#ad2430"]).map(v => c(v)), pale = (shut ? ["#d3d6de", "#b9bdc9", "#9297a6"] : ["#ffffff", "#dfe3ee", "#adb4c8"]).map(v => c(v)), hub = Math.max(2, r * 0.34);
    return art(paint(r, r, (dx, dy) => {
        const d = Math.hypot(dx, dy);
        if (d > r) return 0;
        if (d < hub) return d > hub - 1.2 ? LINE : dx + dy > hub * 0.5 ? pale[1] : pale[0];
        if (d > r - 1.2 || Math.abs(dy) < 1) return LINE;
        const lit = (-dx * 0.6 - dy * 0.8) / r;
        return dy < 0 ? red[lit > 0.72 ? 0 : lit > 0.12 ? 1 : 2] : pale[lit > -0.34 ? 0 : lit > -0.66 ? 1 : 2];
    }));
}

// 길 위의 화살표 (> 모양, 반 크기 r점). (dx, dy)가 가리키는 쪽: 위아래나 양옆으로 1칸
export function arrow(r, dx, dy) {
    const fill = c("#ffd84a"), shine = c("#fff3b0"), line = c("#5d3b12"), tip = r * 0.55, thick = r * 0.62;
    return art(paint(r, r, (x, y) => {
        const side = Math.abs(dx * y - dy * x), back = tip - side - (dx * x + dy * y); // back: 화살표 앞면에서 뒤로 물러난 거리
        if (side > r - 0.5 || back < -1 || back > thick + 1) return 0;
        return side > r - 1.5 || back < 0 || back > thick ? line : back < thick * 0.4 ? shine : fill;
    }));
}

// 도착점(기지) 포탈: 보라색 소용돌이. step/steps로 한 바퀴를 나눠 돕니다.
export function portal(rx, ry, step, steps) {
    const tones = ["#170a2b", "#33155f", "#5b2a9e", "#8a56d6", "#c4a2ff"].map(v => c(v)), rim = c("#e9d8ff"), rimDark = c("#9a74d8"), line = c("#241041");
    return art(paint(rx + 1, ry + 1, (dx, dy) => {
        const outer = Math.hypot(dx / (rx + 1), dy / (ry + 1)), d = Math.hypot(dx / rx, dy / ry), inner = Math.hypot(dx / (rx - 1.4), dy / (ry - 1.4));
        if (outer > 1) return 0;
        if (d > 1) return line;
        if (inner > 1) return dx + dy * 1.4 > ry * 0.7 ? rimDark : rim; // 테두리 (오른쪽 아래는 그늘)
        if (inner < 0.2) return tones[0];
        const swirl = (((Math.atan2(dy / ry, dx / rx) / (Math.PI * 2) * 3 - inner * 1.7 + step / steps) % 1) + 1) % 1;
        return tones[swirl < 0.16 ? (inner > 0.45 ? 4 : 3) : swirl < 0.4 ? 3 : swirl < 0.66 ? 2 : inner > 0.6 ? 2 : 1];
    }));
}

// 모서리를 점 단위로 깎은 네모 안인지 (x, y: 왼쪽 위 기준, cut: 모서리마다 깎는 점 수를 줄별로)
const CUT = [3, 1, 1];
const inBox = (x, y, w, h) => { const j = Math.min(y, h - 1 - y), i = Math.min(x, w - 1 - x); return j >= 0 && i >= (CUT[j] ?? 0); };

// 포켓몬을 놓은 칸의 돌 받침대: 윗면(반 크기 r점) 아래로 옆면이 side점 보입니다. on: 고른 포켓몬이면 흰 테두리
export function stand(r, side, on) {
    const n = r * 2, edge = on ? WHITE : c("#8f866f"), top = c("#bdb49e"), light = c("#d8d0bd"), spot = c("#a79d86"), face = c("#857c69"), faceDark = c("#6c6453"), line = c("#544d3f");
    return art(paint(0, 0, (_, __, x, y) => {
        if (inBox(x, y, n, n)) {
            if (!inBox(x - 1, y - 1, n - 2, n - 2)) return edge;
            if (!inBox(x - 2, y - 2, n - 3, n - 3)) return light;
            return noise(x, y, 41) < 0.06 ? spot : top;
        }
        if (!inBox(x, y - side, n, n)) return inBox(x, y - side - 1, n, n) ? SHADOW : 0;
        return !inBox(x, y - side + 1, n, n) ? line : y - side > n - 1 - side / 2 ? faceDark : face;
    }, n, n + side + 1));
}

// 기술 타입 색 고리 (받침대 위). 아래쪽 반은 조금 어둡게
export function ring(rx, ry, thick, hex) {
    const light = c(hex), dim = c("#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, "0")).join(""));
    return art(paint(rx, ry, (dx, dy) => Math.hypot(dx / rx, dy / ry) > 1 || Math.hypot(dx / (rx - thick), dy / Math.max(1, ry - thick * 0.75)) <= 1 ? 0 : dy > 0 ? dim : light));
}

// 한 가지 색으로 칠한 타원 (발밑 그림자, 엘리트·보스 표시, 사탕의 빛)
export function oval(rx, ry, hex = "#000000", alpha = 0.24) {
    const color = c(hex, alpha);
    return art(paint(rx, ry, (dx, dy) => Math.hypot(dx / rx, dy / ry) <= 1 ? color : 0));
}

// 사거리: 옅게 칠한 원과 점선 테두리(edge 색)
export function range(r, hex, edge) {
    const fill = c(hex, 0.17), line = c(edge, 0.92);
    return art(paint(r, r, (dx, dy) => {
        const d = Math.hypot(dx, dy);
        return d > r ? 0 : d <= r - 1 ? fill : Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * r * Math.PI / 5) % 2 ? line : fill;
    }));
}

// 칸 표시: 놓을 수 있는 칸(채움), 고른 칸(테두리)
export function cell(n, fill, line) {
    const f = fill ? c(...fill) : 0, l = line ? c(...line) : f;
    return art(paint(0, 0, (_, __, x, y) => !inBox(x, y, n, n) ? 0 : inBox(x - 1, y - 1, n - 2, n - 2) ? f : l, n, n));
}

// --- 서바이벌: 떨어진 것 ---

// 사탕 색: [몸통, 빛, 그늘, 포장지, 포장지 그늘, 테두리]
const CANDY = {
    pink: ["#f48fb1", "#ffffff", "#c2185b", "#ffc23c", "#dd8d1c", "#6a1238"],
    blue: ["#4aa8ff", "#e6f6ff", "#1f62c8", "#c4e8ff", "#7dbcec", "#123a78"],
    gold: ["#ffd23c", "#fffbe0", "#d98a10", "#fff2b0", "#eec25a", "#6a4a00"],
};
// 사탕: 몸통 지름 body점, 양쪽 포장지 wrap점. rim이면 어두운 테두리를 한 점 두릅니다.
export function candy(body, wrap, kind, rim = false) {
    const [base, shine, shade, paper, fold, line] = CANDY[kind].map(v => c(v)), r = body / 2, w = body + wrap * 2 + 2, h = body + 2, dots = new Dots(1, w, h);
    const draw = () => {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2, out = Math.abs(dx) - r; // out: 몸통 옆으로 나간 거리
            const glint = Math.hypot(dx + r * 0.42, dy + r * 0.36) < Math.min(r * 0.34, 1.3) || r > 4 && Math.hypot(dx + r * 0.02, dy + r * 0.55) < 0.8; // 왼쪽 위의 빛 (큰 사탕은 점 하나 더)
            if (Math.hypot(dx, dy) <= r) dots.px(x, y, glint ? shine : dx + dy > r * 0.72 ? shade : base);
            else if (out > 0 && out <= wrap && Math.abs(dy) <= out + 0.5) dots.px(x, y, dy > 0 ? fold : paper);
        }
    };
    if (rim) dots.outlined(draw, line); else draw();
    return art(dots);
}

// 떨어진 물건: 자석, 얼음(적 멈춤), 폭탄
const ITEMS = {
    magnet: { line: "#3a1016", colors: { r: "#f0444e", R: "#b3202e", w: "#f4f6fb", s: "#b9c0d0" }, rows: [
        "www...wss", "wws...wss", "rrR...rRR", "rrR...rRR", "rrR...rRR", "rrrR.rrRR", ".rrrrrRR.", "..rrRRR.."] },
    ice: { line: "#1f5f96", colors: { w: "#ffffff", b: "#a9e4ff" }, rows: [
        ".....w.....", ".b..wbw..b.", "..w..w..w..", "...w.w.w...", ".w..www..w.", "wbwwwbwwwbw", ".w..www..w.", "...w.w.w...", "..w..w..w..", ".b..wbw..b.", ".....w....."] },
    bomb: { line: "#12142a", colors: { k: "#444b72", d: "#2c3152", w: "#e4e9ff", f: "#c9a26a", y: "#ffd23c", o: "#ff7a2a" }, rows: [
        "........o..", ".......yyo.", "......f.o..", ".....f.....", "...kkkkk...", "..kwwkkkk..", ".kwwkkkkkd.", ".kwkkkkkkd.", ".kkkkkkkdd.", "..kkkkddd..", "...ddddd..."] },
};
export function item(name) {
    const { rows, colors, line } = ITEMS[name], w = rows[0].length + 2, h = rows.length + 2, dots = new Dots(1, w, h);
    dots.outlined(() => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) dots.px(x + 1, y + 1, c(colors[ch])); })), c(line));
    return art(dots);
}
