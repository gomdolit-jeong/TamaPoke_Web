// 순위표의 등급 액자(wwwroot/ui/rank_frames.png)와 등급 공(wwwroot/ui/rank_balls.png)을 만듭니다. 원작 그림을 쓰지 않고 직접 찍은 도트입니다.
// 액자: 왼쪽부터 몬스터볼·슈퍼볼·하이퍼볼·마스터볼·1위 (css의 --tier 0~4). 한 칸은 30x31점이고, 26x26점 액자가 (2, 5)에 있습니다. (위는 왕관 자리)
// 공: 왼쪽부터 같은 순서로 10x10점
// 쓰는 법: node tools/make_rank_frames.mjs
import zlib from "node:zlib";
import fs from "node:fs";

const COLORS = {
    k: "#2b2b36", w: "#ffffff", s: "#cfd6e6", S: "#9aa5bd",
    o: "#ff8d7d", r: "#eb564b", R: "#b8323c",   // 몬스터볼
    c: "#8fc0ff", b: "#4f92eb", B: "#2f5ea8",   // 슈퍼볼
    e: "#767c94", d: "#54596e", D: "#383b4d",   // 하이퍼볼
    v: "#b98af0", p: "#935cd4", P: "#61369e", m: "#f57eb6", M: "#c94f8d", // 마스터볼
    g: "#fff4b8", y: "#ffd859", Y: "#d69529", O: "#9a5f14", // 금색
};

const CELL_W = 30, CELL_H = 31, LEFT = 2, TOP = 5, N = 26, RADIUS = 5;
const FRAMES = 5, w = CELL_W * FRAMES, h = CELL_H;

const canvas = (width, height) => ({ width, height, px: Buffer.alloc(width * height * 4) });
const rgba = (ch) => { const c = COLORS[ch]; if (!c) throw new Error(`없는 색 ${ch}`); return [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)).concat(255); };
const dot = (cv, x, y, ch) => { if (x >= 0 && y >= 0 && x < cv.width && y < cv.height) cv.px.set(rgba(ch), (y * cv.width + x) * 4); };
const stamp = (cv, art, x0, y0, map = {}) => art.trim().split("\n").forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") dot(cv, x0 + x, y0 + y, map[ch] ?? ch); }));

// 둥근 네모의 바깥 가장자리에서 안쪽으로 몇 점인지 (0보다 작으면 바깥)
function depth(x, y) {
    const half = N / 2, qx = Math.abs(x + 0.5 - half) - (half - RADIUS), qy = Math.abs(y + 0.5 - half) - (half - RADIUS);
    return RADIUS - (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0));
}

// 고리 하나: 바깥선 1점, 몸 2점, 안쪽 선 1점. body(x, y, 바깥쪽 점인지, 빛을 받는 쪽인지)가 몸 색을 정합니다. 빛은 왼쪽 위에서 옵니다.
function ring(cv, frame, body, inner = () => "k") {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const d = depth(x, y);
        if (d < 0.1 || d >= 4) continue;
        const layer = d < 1.1 ? 0 : d < 2.1 ? 1 : d < 3.1 ? 2 : 3;
        const ch = layer === 0 ? "k" : layer === 3 ? inner(x, y) : body(x, y, layer === 1, x + y < N - 1);
        dot(cv, frame * CELL_W + LEFT + x, TOP + y, ch);
    }
}

// 공처럼 위쪽은 등급 색, 아래쪽은 흰색, 가운데는 검은 띠와 단추
const MID = N / 2;
const ball = (light, base, dark, mark = () => null) => (x, y, outer, lit) => {
    if (y === MID - 1 || y === MID) return "k";
    const marked = mark(x, y, outer, lit);
    if (marked) return marked;
    if (y > MID) return outer ? (lit ? "w" : "S") : (lit ? "w" : "s");
    return outer ? (lit ? light : dark) : base;
};
const BUTTON = `
kkkkkk
kwwssk
kwwssk
kkkkkk`;
const SIDE_BUTTON = `
.kkkk.
kkwskk
kwwssk
kwwssk
kkwskk
.kkkk.`;

const frames = canvas(w, h);
const at = (frame, x) => frame * CELL_W + LEFT + x;
const buttons = (frame, map) => { stamp(frames, SIDE_BUTTON, at(frame, -1), TOP + MID - 3, map); stamp(frames, SIDE_BUTTON, at(frame, N - 5), TOP + MID - 3, map); };

// 1. 몬스터볼급: 빨강과 흰색
ring(frames, 0, ball("o", "r", "R"));
buttons(0);

// 2. 슈퍼볼급: 파랑에 양쪽 위 빨간 띠
const corner = (x) => Math.min(x, N - 1 - x);
ring(frames, 1, ball("c", "b", "B", (x, y, outer, lit) => y < MID - 1 && Math.abs(corner(x) - y) <= 3 && corner(x) < 9 && y < 9 ? (outer ? (lit ? "o" : "R") : "r") : null));
buttons(1);

// 3. 하이퍼볼급: 검정에 노란 띠, 안쪽 선은 금색
ring(frames, 2, ball("e", "d", "D", (x, y, outer, lit) => {
    if (y >= MID - 1) return null;
    const c = corner(x);
    return (y < 4 && c >= 7 && c <= 9) || (c < 4 && y >= 6 && y <= 8) ? (outer ? (lit ? "g" : "Y") : "y") : null;
}), (x, y) => y < MID - 1 ? "Y" : "k");
buttons(2);

// 4. 마스터볼급: 보라에 분홍 점, 위에 M
ring(frames, 3, ball("v", "p", "P", (x, y, outer, lit) => y < 8 && corner(x) < 8 && Math.abs(corner(x) - y) <= 2 ? (outer ? (lit ? "m" : "M") : "m") : null));
buttons(3);
stamp(frames, `
.kkkkkkkkk.
kvvvvvvvvPk
kvwwpppwwPk
kvwwwpwwwPk
kvwswwwswPk
kvwspwpswPk
kPwspppswPk
.kkkkkkkkk.`, at(3, 7) + 0, TOP - 3);

// 5. 1위: 금테에 붉은 보석과 왕관
ring(frames, 4, (x, y, outer, lit) => outer ? (lit ? "g" : "Y") : "y", () => "O");
const GEM = `
.kkkk.
kyYYOk
kyorRk
kyrRRk
kyYYOk
.kkkk.`;
stamp(frames, GEM, at(4, -1), TOP + MID - 3);
stamp(frames, GEM, at(4, N - 5), TOP + MID - 3);
stamp(frames, `
......kk......
.....kygk.....
.kk..kyyk..kk.
kygkkyyyYkkygk
kyykygyyyYkyYk
.kyygyyyyyYYk.
.kyyyyrryyYYk.
.kyyyyrRyyYYk.
.kYYYYYYYYYOk.
..kkkkkkkkkk..`, at(4, 6), TOP - 5);

// 등급 공
const TOPS = {
    1: `
...kkkk...
..kowrrk..
.kowrrrRk.
korrrrrRRk
krrrkkrRRk`,
    2: `
...kkkk...
..kcwbbk..
.krrbbrRk.
krrbbbbrRk
kbbbkkbBBk`,
    3: `
...kkkk...
..kedddk..
.kyyddyYk.
kdyydDyYDk
kdyykkyYDk`,
    4: `
...kkkk...
..kvppPk..
.kmmppmMk.
kpwwpwwPPk
kpwskkswPk`,
};
const BOTTOM = `
kkkkwwkkkk
kwwwkksssk
.kwwwsssk.
..kwsssk..
...kkkk...`;
const balls = canvas(40, 10);
for (const [i, top] of Object.entries(TOPS)) {
    stamp(balls, top, (i - 1) * 10, 0);
    stamp(balls, BOTTOM, (i - 1) * 10, 5);
}

// PNG로 저장 (RGBA, 줄 필터 없음)
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    data.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
};
function save(cv, file) {
    const raw = Buffer.alloc((cv.width * 4 + 1) * cv.height), head = Buffer.alloc(13);
    for (let y = 0; y < cv.height; y++) cv.px.copy(raw, y * (cv.width * 4 + 1) + 1, y * cv.width * 4, (y + 1) * cv.width * 4);
    head.writeUInt32BE(cv.width, 0);
    head.writeUInt32BE(cv.height, 4);
    head.set([8, 6], 8);
    fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
    console.log(`${cv.width}x${cv.height}점`);
}
const UI = process.argv[2] ? new URL(`file:///${process.argv[2].replace(/\\/g, "/")}/`) : new URL("../TamaPoke.Web/wwwroot/ui/", import.meta.url);
save(frames, new URL("rank_frames.png", UI));
save(balls, new URL("rank_balls.png", UI));
