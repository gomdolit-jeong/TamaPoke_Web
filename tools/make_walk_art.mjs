// 산책 화면의 소품과 풀밭 그림을 만듭니다. 원작 그림을 쓰지 않고 직접 그린 도트입니다.
//   wwwroot/walk/*.png             나무, 덤불, 바위, 꽃, 버섯, 풀 20개 (서바이벌 들판의 장식으로도 씁니다)
//   wwwroot/ui/bg_walk.png         이어 붙이는 땅
//   wwwroot/ui/bg_walk_sway_N.png  땅 위에 겹치는 풀잎 4장. 차례로 보여 주면 바람에 흔들립니다.
//   wwwroot/ui/fx_bush.png         포켓몬이 뒤적이는 풀숲
// 먼 산, 언덕, 절벽, 구름은 make_walk_scene.py가 만듭니다.
//
// 그림체: 빛은 왼쪽 위에서 옵니다. 재질마다 색 5~6개와 같은 계열의 짙은 테두리 1점을 쓰고, 잡티는 넣지 않습니다.
// 그림 크기는 화면에 그리는 크기(Game/WalkScenery.cs의 WalkPropKind)와 같아야 합니다. 그래야 모든 소품의 점 크기가 같습니다.
// 쓰는 법: node tools/make_walk_art.mjs [저장할 wwwroot 폴더]
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WEB = fileURLToPath(new URL("../TamaPoke.Web/", import.meta.url));
const SHADOW = "#18422446"; // 땅 그림자 (반투명)

// ---- 도화지와 공통 도구 ----

class Art {
    constructor(w, h) {
        this.w = w;
        this.h = h;
        this.p = new Array(w * h).fill(null); // 점마다 색 문자열, 빈 점은 null
    }

    get(x, y) {
        return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.p[y * this.w + x];
    }

    dot(x, y, color) {
        x = Math.round(x);
        y = Math.round(y);
        if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.p[y * this.w + x] = color;
    }

    each(visit) {
        for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) visit(x, y);
    }

    // inside(x, y)인 점을 모두 칠합니다. color는 색이거나 (x, y) => 색 (null이면 그대로 둠)
    fill(inside, color) {
        this.each((x, y) => {
            if (!inside(x, y)) return;
            const c = typeof color === "function" ? color(x, y) : color;
            if (c) this.p[y * this.w + x] = c;
        });
    }

    line(x0, y0, x1, y1, color) {
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
        for (let i = 0; i <= n; i++) this.dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, color);
    }

    // 글자 그림을 찍습니다. '.'은 빈 점입니다.
    stamp(rows, x, y, palette) {
        rows.trim().split("\n").forEach((row, j) => [...row.trim()].forEach((ch, i) => { if (ch !== ".") this.dot(x + i, y + j, palette[ch]); }));
    }

    put(art) {
        art.each((x, y) => { const c = art.get(x, y); if (c) this.dot(x, y, c); });
    }

    // 바깥 테두리 1점. 모서리로만 닿는 점은 빼서 둥글게 보입니다.
    outline(color) {
        const edge = [];
        this.each((x, y) => { if (!this.get(x, y) && SIDES.some(([a, b]) => this.get(x + a, y + b))) edge.push([x, y]); });
        for (const [x, y] of edge) this.dot(x, y, typeof color === "function" ? color(x, y) : color);
    }

    // 혼자 떨어진 한 점은 둘레에서 가장 많은 색으로 바꿉니다.
    clean() {
        const lone = [];
        this.each((x, y) => {
            const c = this.get(x, y), near = SIDES.map(([a, b]) => this.get(x + a, y + b)).filter(Boolean);
            if (!c || near.length < 3 || near.includes(c) || CORNERS.some(([a, b]) => this.get(x + a, y + b) === c)) return;
            const count = (v) => near.filter(n => n === v).length;
            lone.push([x, y, near.sort((p, q) => count(q) - count(p))[0]]);
        });
        for (const [x, y, c] of lone) this.dot(x, y, c);
    }

    // 그림 안에 갇힌 빈 점을 메웁니다.
    fillHoles(color) {
        const outside = new Set(), todo = [];
        for (let x = 0; x < this.w; x++) todo.push([x, 0], [x, this.h - 1]);
        for (let y = 0; y < this.h; y++) todo.push([0, y], [this.w - 1, y]);
        while (todo.length) {
            const [x, y] = todo.pop(), k = y * this.w + x;
            if (x < 0 || y < 0 || x >= this.w || y >= this.h || outside.has(k) || this.p[k]) continue;
            outside.add(k);
            for (const [a, b] of SIDES) todo.push([x + a, y + b]);
        }
        this.p.forEach((c, k) => { if (!c && !outside.has(k)) this.p[k] = color; });
    }

    save(file) {
        const row = this.w * 4 + 1, raw = Buffer.alloc(row * this.h), head = Buffer.alloc(13);
        this.each((x, y) => { const c = this.get(x, y); if (c) raw.set(rgba(c), y * row + 1 + x * 4); });
        head.writeUInt32BE(this.w, 0);
        head.writeUInt32BE(this.h, 4);
        head.set([8, 6], 8);
        fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
    }
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], CORNERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const rgba = (c) => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)).concat(c.length === 9 ? parseInt(c.slice(7), 16) : 255);
const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    data.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
};

// 같은 숫자를 넣으면 늘 같은 0~1 값. 다시 만들어도 그림이 똑같습니다.
const hash = (a, b, c = 0) => {
    let n = Math.imul(a * 374761 + b * 668265 + c * 9127 + 12345, 1274126177);
    n = Math.imul(n ^ n >>> 13, 1103515245);
    return ((n ^ n >>> 16) >>> 0) / 4294967296;
};

const ellipse = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const shadow = (cx, cy, rx, ry) => ellipse(cx, cy, rx + 0.25, ry + 0.25);

function inPolygon(points, x, y) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i], [xj, yj] = points[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

// ---- 나무와 덤불 ----
// 작은 잎(동그란 점 묶음)이 모인 잎 뭉치를 그늘진 아래쪽부터 빛 받는 위쪽까지 겹칩니다.
// 잎 하나는 한 색이라 밝고 어두운 경계가 잎 모양이 되고, 색이 같은 잎은 이어져 넓은 면이 됩니다.

// 잎 색은 밝은 색부터, 테두리는 [빛 받는 쪽, 그늘진 쪽]
const LEAVES = {
    green: { ramp: ["#d0f07c", "#9cda58", "#5fb84a", "#38914a", "#256c48", "#1b5140"], line: ["#2a6b46", "#17403a"] },
    deep: { ramp: ["#a9de6c", "#66ba58", "#3b9552", "#26744e", "#1b5746", "#144339"], line: ["#205a45", "#0f3431"] },
    blossom: { ramp: ["#fff2f5", "#ffcfe0", "#fba6c6", "#e67aa6", "#bd598e", "#8a4274"], line: ["#a04a80", "#5f2c58"] },
    autumn: { ramp: ["#ffe88e", "#fdc65a", "#f39a40", "#d66e36", "#aa4c34", "#7c3731"], line: ["#94452f", "#542729"] },
    pine: { ramp: ["#a4d97c", "#62b264", "#378b58", "#246a51", "#184f47", "#123e3c"], line: ["#1e5a48", "#0e3133"] },
    bush: { ramp: ["#c2ea78", "#86cc58", "#4fa64c", "#30804a", "#216046", "#194a3e"], line: ["#26643f", "#153c36"] },
};
const LEAF = { r: 2.7, gap: 4.7, row: 3.5 }, SMALL_LEAF = { r: 2.5, gap: 4.4, row: 3.2 };

// 잎 뭉치 하나. tone은 놓인 자리의 밝기(0 빛 ~ 2 그늘), cut은 색이 한 단계씩 어두워지는 자리입니다.
function clump(art, ramp, cx, cy, rx, ry, tone, seed, { r, gap, row }, cut = [-0.6, -0.08, 0.48]) {
    const color = (i) => ramp[Math.min(ramp.length - 1, i)];
    const level = (x, y, shift = 0) => {
        const d = (x - cx) / rx * 0.35 + (y - cy) / ry * 0.9 + shift;
        return tone + (d < cut[0] ? 0 : d < cut[1] ? 1 : d < cut[2] ? 2 : 3);
    };
    const leaves = [];
    const add = (x, y, i, j) => {
        x += (hash(i, j, seed) - 0.5) * 0.8;
        y += (hash(j, i, seed + 7) - 0.5) * 0.8;
        leaves.push([x, y, level(x, y, (hash(i + 3, j + 5, seed) - 0.5) * 0.24)]);
    };

    // 안쪽 잎: 한 줄씩 엇갈리게
    for (let j = 0, y = cy - ry + r + row * 0.6; y <= cy + ry - r - row * 0.5; y += row, j++) {
        const half = (rx - r) * Math.sqrt(Math.max(0, 1 - ((y - cy) / (ry - r * 0.5)) ** 2));
        for (let i = 0, x = cx - half + (j % 2 ? gap / 2 : 0); x <= cx + half; x += gap, i++) add(x, y, i, j);
    }

    // 둘레 잎: 타원을 따라 같은 간격으로 놓아 가장자리가 물결처럼 보입니다.
    const ex = rx - r * 0.5, ey = ry - r * 0.5, STEPS = 400, step = 2 * Math.PI / STEPS;
    const count = Math.round(Math.PI * (3 * (ex + ey) - Math.sqrt((3 * ex + ey) * (ex + 3 * ey))) / gap);
    const start = hash(seed, 1) * 0.6, walked = [];
    let around = 0;
    for (let i = 0; i < STEPS; i++) {
        walked.push(around);
        around += Math.hypot(Math.sin(i * step) * ex, Math.cos(i * step) * ey) * step;
    }
    for (let i = 0; i < count; i++) {
        const at = (i + start) / count * around % around, next = walked.findIndex(v => v > at);
        const angle = ((next < 0 ? STEPS : next) - 1) * step;
        add(cx + Math.cos(angle) * ex, cy + Math.sin(angle) * ey, i, 40);
    }

    const me = new Art(art.w, art.h);
    me.fill(ellipse(cx, cy, rx - r * 0.7, ry - r * 0.7), (x, y) => color(level(x, y)));
    leaves.sort((p, q) => q[1] - p[1] || q[0] - p[0]); // 아래 잎부터 그려서 위 잎이 덮게 합니다.
    for (const [lx, ly, i] of leaves) me.fill((x, y) => (x - lx) ** 2 + (y - ly) ** 2 <= r * r, color(i));

    // 아래와 오른쪽 가장자리에 짙은 선을 그어 뒤 뭉치와 나눕니다.
    const rim = [];
    me.each((x, y) => { if (me.get(x, y) && (!me.get(x, y + 1) || !me.get(x + 1, y) && y > cy)) rim.push([x, y]); });
    for (const [x, y] of rim) me.dot(x, y, color(tone + 3));
    art.put(me);
}

const WOOD = { L: "#c69060", M: "#9c6c44", D: "#744e3a", K: "#533831", line: "#3c2a2a" };
const DARKER_WOOD = { [WOOD.L]: WOOD.M, [WOOD.M]: WOOD.D, [WOOD.D]: WOOD.K };
const TRUNK = `
...LLMMMMDD...
...LLMMMMDD...
...LLMMMMDD...
...LLMMMMDD...
...LMMMDMDD...
...LMMMDMDD...
...LMMMDMDD...
...LLMMMMDD...
...LLMMMMDD...
...LLMDMMDD...
...LMMDMMDD...
..LLMMDMMDDD..
..LLMMMMMDDD..
.LLMMMMMMMDDD.
LLLMMMMMMMDDDD
.LL..MMMD..DD.`;

// spots는 잎 뭉치의 [가운데 x, y, 반지름 x, y, 밝기]. 뒤에 겹칠 아래쪽부터 적습니다.
// 넉넉히 적어 둔 자리를 조금 좁혀서 놓습니다. (나무가 포켓몬을 덜 가리게)
function tree({ w, h, trunkX, trunkY, spots, leaves, ground, leaf = LEAF, fallen }) {
    const wood = new Art(w, h), top = new Art(w, h), out = new Art(w, h), { ramp, line } = LEAVES[leaves];
    const cx = ground[0], bottom = trunkY + 3;
    wood.stamp(TRUNK, trunkX, trunkY, WOOD);
    wood.outline(WOOD.line);
    spots.forEach(([x, y, rx, ry, tone], i) => clump(top, ramp, cx + (x - cx) * 0.89, bottom - (bottom - y) * 0.96, rx * 0.89, ry * 0.96, tone, i + 1, leaf, tone ? [-1.2, -0.16, 0.48] : undefined));
    top.fillHoles(ramp[4]);
    top.clean();
    top.outline((x, y) => top.get(x, y + 1) && y < h * 0.45 && x < w * 0.62 ? line[0] : line[1]);

    // 잎 바로 아래 줄기 3점은 그늘입니다.
    for (let x = 0; x < w; x++) {
        let y = h - 1;
        while (y > 0 && !top.get(x, y)) y--;
        for (let k = 1; y > 0 && k <= 3; k++) { const c = DARKER_WOOD[wood.get(x, y + k)]; if (c) wood.dot(x, y + k, c); }
    }

    out.fill(shadow(...ground), SHADOW);
    out.put(wood);
    out.put(top);
    // 땅에 떨어진 꽃잎이나 낙엽
    fallen?.at.forEach(([x, y], i) => {
        for (const px of [x, x + 1]) { const c = out.get(px, y); if (!c || c === SHADOW) out.dot(px, y, ramp[fallen.colors[i % fallen.colors.length]]); }
    });
    return out;
}

const treeGreen = () => tree({
    w: 63, h: 72, trunkX: 24, trunkY: 51, leaves: "green", ground: [31, 66.5, 21, 4],
    spots: [[31, 46, 13, 8, 2], [15, 41, 11, 8, 2], [47, 41, 11, 8, 2], [12, 30, 9.5, 9, 1], [50, 30, 9.5, 9, 2], [31, 35, 15, 10, 1], [18, 20, 12, 10, 0], [44, 20, 12, 10, 1], [31, 13, 14, 11, 0]],
});
const treeDeep = () => tree({
    w: 69, h: 81, trunkX: 27, trunkY: 60, leaves: "deep", ground: [34, 75.5, 23, 4],
    spots: [[34, 54, 14, 9, 2], [17, 49, 12, 9, 2], [51, 49, 12, 9, 2], [13, 36, 10.5, 10, 1], [55, 36, 10.5, 10, 2], [34, 42, 17, 11, 1], [19, 24, 13, 11, 0], [50, 24, 13, 11, 1], [35, 29, 14, 10, 1], [34, 14, 15, 12, 0]],
});
const treeBlossom = () => tree({
    w: 63, h: 69, trunkX: 24, trunkY: 48, leaves: "blossom", ground: [31, 63.5, 21, 4], leaf: SMALL_LEAF,
    spots: [[31, 42, 13, 8, 2], [16, 38, 11, 8, 2], [46, 38, 11, 8, 2], [11, 29, 8.5, 8, 1], [51, 29, 8.5, 8, 2], [31, 34, 14, 9, 1], [17, 20, 12, 9, 0], [45, 20, 12, 9, 1], [31, 24, 11, 9, 1], [31, 12, 13, 10, 0]],
    fallen: { at: [[13, 63], [19, 66], [40, 65], [46, 62], [8, 66], [52, 66], [35, 67]], colors: [1, 2] },
});
const treeAutumn = () => tree({
    w: 57, h: 65, trunkX: 21, trunkY: 44, leaves: "autumn", ground: [28, 59.5, 19, 4],
    spots: [[28, 41, 13, 8, 2], [14, 36, 11, 8, 2], [42, 36, 11, 8, 2], [28, 31, 15, 9, 1], [12, 25, 9.5, 9, 0], [44, 25, 9.5, 9, 1], [28, 14, 14, 12, 0]],
    fallen: { at: [[12, 59], [17, 62], [37, 61], [42, 58], [7, 62], [48, 62], [31, 63]], colors: [1, 2, 3] },
});

// 소나무: 끝이 처진 가지를 층층이 놓고, 위층이 아래층을 덮습니다.
function pine() {
    const w = 42, h = 75, cx = 20.5, wood = new Art(w, h), top = new Art(w, h), out = new Art(w, h), { ramp, line } = LEAVES.pine;
    wood.stamp("LLMMMMDD\nLLMMMMDD\nLLMMMMDD\nLMMDMMDD\nLMMDMMDD\nLMMDMMDD\nLLMMMMDD\nLLMMMMDD\n.LL.MM.D", 17, 61, WOOD);
    wood.outline(WOOD.line);

    // 층마다 [위, 아래, 위쪽 반폭, 아래쪽 반폭]
    [[43, 64, 8, 18], [32, 53, 6, 15.5], [22, 42, 4, 13], [12, 31, 2, 10], [2, 20, 0, 6.8]].forEach(([y0, y1, narrow, wide], tier) => {
        const me = new Art(w, h), leaves = [], rows = Math.round((y1 - y0) / 3);
        for (let j = 0; j <= rows; j++) {
            const t = j / rows, half = narrow + (wide - narrow) * t ** (tier < 4 ? 1.35 : 0.9), n = Math.max(1, Math.round(half * 2 / 4.8) + 1);
            for (let i = 0; i < n; i++) {
                const u = n > 1 ? i / (n - 1) * 2 - 1 : 0;
                const dark = u * 0.5 + (t - 0.5) * 1.1 + (hash(i, j, tier) - 0.5) * 0.2;
                leaves.push([cx + u * half, y0 + (y1 - y0 - 3) * t - u * u * 3.2 * t + 1.5, dark < -0.5 ? 0 : dark < 0 ? 1 : dark < 0.5 ? 2 : 3]);
            }
        }
        for (const [lx, ly, i] of leaves.reverse()) me.fill(ellipse(lx, ly, 2.7, 3), ramp[i + (tier < 2 ? 1 : 0)]);
        me.fillHoles(ramp[3]);

        // 위층 가지 바로 아래는 그늘: 첫 줄은 짙게, 다음 두 줄은 한 단계 어둡게
        const cast = [];
        top.each((x, y) => {
            const i = ramp.indexOf(top.get(x, y)), under = [1, 2, 3].find(k => me.get(x, y - k));
            if (i >= 0 && !me.get(x, y) && under) cast.push([x, y, under === 1 ? Math.max(4, i + 1) : i + 1]);
        });
        for (const [x, y, i] of cast) top.dot(x, y, ramp[Math.min(5, i)]);
        top.put(me);
    });
    top.clean();
    top.outline((x, y) => top.get(x, y + 1) && x < cx ? line[0] : line[1]);

    out.fill(shadow(cx, 69.5, 15, 3.5), SHADOW);
    out.put(wood);
    out.put(top);
    return out;
}

function bush(leaves, berries = []) {
    const w = 40, h = 26, top = new Art(w, h), out = new Art(w, h), { ramp, line } = LEAVES[leaves];
    [[19.5, 17, 15, 6, 2], [9.5, 14, 7.5, 7.5, 1], [29.5, 14, 7.5, 7.5, 1], [19.5, 10.5, 12, 8.5, 0]].forEach(([x, y, rx, ry, tone], i) => clump(top, ramp, x, y, rx, ry, tone, i + 3, SMALL_LEAF));
    top.clean();
    top.outline((x, y) => top.get(x, y + 1) && x < 26 ? line[0] : line[1]);
    for (const [x, y] of berries) top.stamp(".rr.\nrwrr\nrrrd\n.dd.", x, y, { r: "#ea4742", w: "#ffc2b2", d: "#a92b42" });
    out.fill(shadow(19.5, 22, 18, 3), SHADOW);
    out.put(top);
    return out;
}

// ---- 바위 ----
// 짙은 밑그림 하나를 그리고, 그 안에서 면마다 색을 달리 칠합니다. (위쪽 면이 가장 밝음)

const STONE = { a: "#f4f1e6", b: "#d5d2ca", m: "#bdbabb", c: "#a5a3a9", d: "#7f7f90", e: "#5e5e73", line: "#373850" };
const GRASS = { a: "#c6ee7e", b: "#8ed35a", c: "#55ae4c", d: "#33864a", e: "#226646", line: "#1a4b3c" };

// 밑동에 붙는 짧은 풀 (바위나 버섯이 땅에 앉아 보이게)
const TUFTS = ["c...c.\nbc.bcd\n.bcbd.", ".c..\nbc.c\n.bcd", "c.c\nbcd"];
const tuft = (art, x, y, kind = 0) => art.stamp(TUFTS[kind], x, y, GRASS);

function rock(w, h, planes, { ground, lines = [], tufts = [] } = {}) {
    const me = new Art(w, h), out = new Art(w, h);
    planes.forEach(([color, points], i) => me.fill((x, y) => inPolygon(points, x, y), (x, y) => !i || me.get(x, y) ? STONE[color] : null));
    for (const [color, ...p] of lines) for (let i = 0; i + 3 < p.length; i += 2) me.line(p[i], p[i + 1], p[i + 2], p[i + 3], STONE[color]);
    me.clean();
    me.outline(STONE.line);
    if (ground) out.fill(shadow(...ground), SHADOW);
    out.put(me);
    for (const t of tufts) tuft(out, ...t);
    return out;
}

const rockMid = () => rock(33, 25, [
    ["d", [[5, 8], [9, 3], [16, 1.5], [22, 3], [27, 9], [30.5, 15], [30.5, 20], [26, 23], [7, 23], [2, 20], [2, 13]]],
    ["e", [[21, 18], [31, 14], [31, 21], [26, 24], [18, 24]]],
    ["c", [[2, 13], [5, 8], [10, 12], [19, 10.5], [17, 17], [19, 24], [7, 24], [2, 20]]],
    ["m", [[1, 12], [5, 8], [10, 12], [8.5, 17], [5, 19], [1, 17]]],
    ["b", [[4.5, 9], [9, 3], [16, 1], [22, 3], [25, 7], [19, 10.5], [10, 12]]],
    ["a", [[5.5, 8.5], [10, 3], [16, 1], [18, 3], [12, 6.5], [9, 9]]],
], { ground: [16, 21.5, 16, 3], lines: [["d", 12, 20, 15, 20], ["e", 24, 11, 26, 13]], tufts: [[0, 20], [27, 21, 1]] });

const rockBig = () => rock(48, 35, [
    ["d", [[8, 9], [13, 4], [21, 1.5], [28, 3], [33, 8], [40, 11], [45, 18], [45.5, 26], [42, 32], [30, 33.5], [12, 33.5], [4, 31], [2, 23], [4, 15]]],
    ["e", [[33, 26], [46, 20], [46, 27], [42, 33], [28, 34]]],
    ["c", [[2, 23], [4, 15], [7, 11], [15, 15], [26, 13], [24, 22], [27, 34], [12, 34], [4, 31]]],
    ["m", [[1, 23], [4, 14], [7, 11], [15, 15], [13, 22], [7, 26], [2, 26]]],
    ["b", [[6, 12], [8, 9], [13, 4], [21, 1], [28, 3], [32, 8], [26, 13], [15, 15]]],
    ["a", [[7.5, 11], [13, 4], [21, 1], [25, 3], [18, 7], [12, 11]]],
    ["c", [[32, 15], [41, 13], [44, 19], [40, 24], [34, 26], [30, 21]]],
    ["b", [[31, 13], [36, 10], [41, 12], [43, 16], [37, 18], [32, 16]]],
], { ground: [23.5, 31, 23, 3.4], lines: [["e", 29, 11, 28, 17, 30, 22, 29, 28], ["d", 14, 28, 19, 28], ["d", 17, 29, 19, 29]], tufts: [[0, 29], [41, 30], [20, 32, 1]] });

// 돌 두 개: 작은 돌을 먼저 그리고 큰 돌로 살짝 가립니다.
function rockSmall() {
    const out = rock(24, 14, [
        ["d", [[14, 9], [16, 6.5], [19, 6], [22, 8], [22.6, 11], [21, 13], [14, 13]]],
        ["c", [[14, 9], [16, 7], [18.5, 8.5], [18.5, 13], [14, 13]]],
        ["b", [[15, 8], [16, 6], [19, 6], [21, 7.5], [18.5, 9]]],
    ], { ground: [11.5, 11.5, 11, 2] });
    out.put(rock(24, 14, [
        ["d", [[2, 8], [4, 4], [8, 1.5], [12, 2], [15, 5], [16.5, 9], [16, 13], [3, 13], [1, 11]]],
        ["c", [[1, 11], [2, 7], [4, 5], [7, 7], [11, 6.5], [11, 13], [3, 13]]],
        ["b", [[3, 6.5], [4, 4], [8, 1], [12, 1.5], [14.5, 4.5], [11, 6.5], [7, 7]]],
        ["a", [[4, 5], [8, 1], [10, 1.5], [8, 4], [6, 5.5]]],
    ]));
    return out;
}

// ---- 풀과 꽃 ----

// 휘어진 잎 하나. path는 [뿌리 x, y, 휘는 점 x, y, 끝 x, y], width(t)는 뿌리(0)에서 끝(1)까지의 반폭입니다.
// colors는 [밝은 쪽, 어두운 쪽, 가운데 줄(없으면 null), 밑동 색]이고, 밑동 색은 root(0~1)까지 칠합니다.
function leaf(art, path, width, colors, root = 0) {
    const STEPS = 60, spine = [], me = new Art(art.w, art.h);
    for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS, m = 1 - t, on = (k) => m * m * path[k] + 2 * m * t * path[k + 2] + t * t * path[k + 4];
        spine.push([on(0), on(1)]);
    }
    me.each((x, y) => {
        let best = Infinity, k = 0;
        spine.forEach(([u, v], i) => { const d = (u - x) ** 2 + (v - y) ** 2; if (d < best) { best = d; k = i; } });
        const away = Math.sqrt(best);
        if (away > width(k / STEPS)) return;
        const [u, v] = spine[Math.min(STEPS - 1, k)], [u2, v2] = spine[Math.min(STEPS, k + 1)];
        const side = ((u2 - u) * (y - v) - (v2 - v) * (x - u)) * (u2 >= u ? 1 : -1); // 0보다 작으면 빛 받는 위쪽
        me.dot(x, y, k / STEPS < root ? colors[3] : colors[2] && away < 0.55 ? colors[2] : side <= 0.2 ? colors[0] : colors[1]);
    });

    // 뒤에 있는 잎과 맞닿은 곳에는 짙은 선을 그어 나눕니다.
    const cut = [];
    me.each((x, y) => { if (!me.get(x, y) && art.get(x, y) && (me.get(x - 1, y) || me.get(x + 1, y) || me.get(x, y - 1))) cut.push([x, y]); });
    for (const [x, y] of cut) art.dot(x, y, GRASS.e);
    art.put(me);
}

// 풀 색 네 벌: 뒤쪽(D)일수록 어둡습니다.
const BLADE = {
    A: [GRASS.a, GRASS.b, null, GRASS.d], B: [GRASS.b, GRASS.c, null, GRASS.d],
    C: [GRASS.c, GRASS.d, null, GRASS.e], D: [GRASS.d, GRASS.e, null, GRASS.e],
};
const taper = (half, power = 3, tip = 0.25) => (t) => half * (1 - t ** power) + tip; // 끝으로 갈수록 가늘게

function finish(art, line, ground) {
    const out = new Art(art.w, art.h);
    if (line) { art.clean(); art.outline(line); }
    out.fill(shadow(...ground), SHADOW);
    out.put(art);
    return out;
}

function grass() {
    const a = new Art(26, 22);
    for (const [path, half, tone] of [
        [[10, 17, 7, 9, 4, 7], 1.2, "D"], [[15, 17, 18, 9, 21, 6], 1.2, "D"], [[12, 17, 11, 8, 9, 2], 1.25, "C"], [[14, 17, 14, 8, 16, 1], 1.25, "C"],
        [[9, 18, 5, 13, 1, 13], 1.2, "C"], [[16, 18, 20, 13, 24, 12], 1.2, "C"], [[11, 19, 9, 12, 6, 9], 1.25, "B"], [[15, 19, 17, 12, 20, 9], 1.25, "B"],
        [[13, 19, 12, 12, 12, 6], 1.3, "B"], [[11, 20, 8, 16, 5, 15], 1.2, "A"], [[15, 20, 18, 16, 21, 15], 1.2, "B"], [[13, 20, 14, 15, 15, 11], 1.25, "A"],
    ]) leaf(a, path, taper(half), BLADE[tone], 0.3);
    return finish(a, GRASS.line, [12.5, 19.5, 10, 2]);
}

// 넓은 잎 풀: 가장자리가 톱니처럼 들쭉날쭉한 잎 다섯 장
function fern() {
    const a = new Art(34, 28), G = GRASS;
    const jagged = (t) => 3.2 * Math.min(1, t * 3.2 + 0.15) * (1 - t ** 2.4) * (0.55 + 0.45 * (1 - (t * 6) % 1)) + 0.45;
    for (const [path, colors] of [
        [[16, 23, 11, 8, 5, 6], [G.c, G.d, G.b]], [[18, 23, 23, 8, 29, 6], [G.d, G.e, G.c]], [[17, 23, 17, 10, 18, 2], [G.c, G.d, G.b]],
        [[16, 24, 9, 13, 2, 16], [G.b, G.c, G.a]], [[18, 24, 25, 13, 32, 16], [G.c, G.d, G.b]],
    ]) leaf(a, path, jagged, colors);
    return finish(a, GRASS.line, [16.5, 24.5, 11, 2.2]);
}

const PETALS = {
    white: { w: "#ffffff", s: "#c7d2ec", y: "#ffd23e", line: "#5f6f96" }, yellow: { w: "#ffe05a", s: "#f5ad34", y: "#c4662a", line: "#8f5420" },
    pink: { w: "#ffb0cf", s: "#ec70a4", y: "#fff3a6", line: "#96406e" }, blue: { w: "#9cc0ff", s: "#6284e6", y: "#fff6b4", line: "#3a4a94" },
};
const BLOOMS = ["..www..\n..www..\nwwwywww\nwwyyyww\n.wwyws.\n.ws.ss.\n.s...s.", "ww..ww\nwwwwww\n.wyyw.\n.wyys.\nwwsssw\nss..ss", ".www.\nwwyws\nwyyys\nwwyss\n.sss."];

function flowers(color) {
    const a = new Art(36, 21);
    for (const [path, half, tone] of [
        [[7, 18, 5, 14, 2, 13], 1.3, "C"], [[28, 18, 31, 14, 34, 13], 1.3, "D"], [[12, 18, 11, 13, 8, 11], 1.4, "C"], [[23, 18, 25, 13, 28, 11], 1.4, "C"],
        [[17, 18, 17, 13, 15, 10], 1.4, "C"], [[20, 18, 21, 13, 23, 12], 1.4, "C"], [[9, 19, 6, 17, 4, 17], 1.3, "B"], [[26, 19, 29, 17, 32, 17], 1.3, "C"],
        [[14, 19, 13, 16, 10, 15], 1.4, "B"], [[21, 19, 22, 16, 25, 15], 1.4, "B"], [[17, 19, 18, 16, 18, 14], 1.4, "B"],
    ]) leaf(a, path, taper(half, 2, 0.3), BLADE[tone]);
    a.clean();
    a.outline(GRASS.line);
    for (const [kind, x, y] of [[1, 3, 5], [0, 11, 1], [1, 21, 3], [2, 29, 7], [2, 16, 9]]) {
        const bloom = new Art(a.w, a.h);
        bloom.stamp(BLOOMS[kind], x, y, PETALS[color]);
        bloom.outline(PETALS[color].line);
        a.put(bloom);
    }
    return finish(a, null, [17.5, 18.5, 15, 2]);
}

const TULIPS = {
    red: { h: "#ff8f84", r: "#ee4a4e", d: "#b92a44", line: "#6a1f38" },
    yellow: { h: "#fff0a0", r: "#ffcb3e", d: "#ea952c", line: "#8a5220" },
};

function tulip(color) {
    const a = new Art(24, 24);
    for (const [x, top] of [[5, 12], [12, 8], [19, 12]]) for (let y = top; y < 21; y++) { a.dot(x - 0.6, y, GRASS.b); a.dot(x + 0.4, y, GRASS.d); }
    for (const [path, half, tone] of [[[7, 21, 4, 17, 1, 16], 1.5, "C"], [[16, 21, 20, 17, 22, 16], 1.5, "D"], [[10, 21, 8, 16, 8, 13], 1.6, "B"], [[14, 21, 16, 17, 16, 13], 1.6, "C"]]) leaf(a, path, taper(half, 2.2, 0.3), BLADE[tone]);
    a.clean();
    a.outline(GRASS.line);
    for (const [x, y] of [[1, 6], [16, 6], [8, 1]]) {
        const cup = new Art(a.w, a.h);
        cup.stamp("h..r..d\nhh.r.dd\nhhrrrdd\nhhrrrdd\nhrrrrdd\n.rrrdd.\n..rdd..", x, y, TULIPS[color]);
        cup.outline(TULIPS[color].line);
        a.put(cup);
    }
    return finish(a, null, [11.5, 21.5, 10, 1.8]);
}

function sunflower() {
    const w = 30, h = 46, a = new Art(w, h), G = GRASS, wide = (t) => 3 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.8 + 0.4;
    for (let y = 18; y < 44; y++) { a.dot(13, y, G.b); a.dot(14, y, G.c); a.dot(15, y, G.d); }
    leaf(a, [14, 35, 7, 27, 1, 31], wide, [G.b, G.c, G.d]);
    leaf(a, [15, 39, 22, 30, 28, 34], wide, [G.c, G.d, G.e]);
    a.clean();
    a.outline(G.line);

    // 꽃잎 14장: 어두운 뒤 7장, 밝은 앞 7장. 앞 꽃잎은 옆에 짙은 선을 둘러 나눕니다.
    const bloom = new Art(w, h), cx = 14.5, cy = 10.5, PETALS_EACH = 7;
    for (const back of [true, false]) for (let i = 0; i < PETALS_EACH; i++) {
        const angle = (i + (back ? 0.5 : 0)) / PETALS_EACH * Math.PI * 2 - Math.PI / 2, ux = Math.cos(angle), uy = Math.sin(angle);
        const petal = (x, y) => (((x - cx) * ux + (y - cy) * uy - 6.6) / 3.1) ** 2 + ((-(x - cx) * uy + (y - cy) * ux) / 2.1) ** 2 <= 1;
        if (!back) {
            const edge = [];
            bloom.each((x, y) => { if (bloom.get(x, y) && !petal(x, y) && SIDES.some(([p, q]) => petal(x + p, y + q))) edge.push([x, y]); });
            for (const [x, y] of edge) bloom.dot(x, y, "#c8701e");
        }
        bloom.fill(petal, (x, y) => back ? "#f0a030" : (x - cx) * 0.4 + (y - cy) > 4.5 ? "#fdc23c" : "#ffe25c");
    }
    bloom.fill(ellipse(cx, cy, 5.2, 5), "#6b3f2a");
    bloom.fill(ellipse(cx - 0.5, cy - 0.6, 3.9, 3.7), "#8f5a34");
    bloom.fill((x, y) => ellipse(cx - 0.5, cy - 0.6, 3.2, 3)(x, y) && (x + y) % 2 === 0, "#b57a42");
    bloom.outline("#7a431f");
    a.put(bloom);
    return finish(a, null, [14, 43.5, 8, 1.8]);
}

function mushroom() {
    const a = new Art(20, 20), stem = { L: "#fff6e2", M: "#ecd9ba", D: "#c4a888" }, red = { L: "#ff8d74", M: "#ee4b45", D: "#b92d43" };
    a.fill((x, y) => y >= 10 && y <= 17 && Math.abs(x - 9.5) <= 3.1 + (y > 15 ? 0.9 : 0), (x) => x < 9 ? stem.L : x < 12 ? stem.M : stem.D);
    a.fill((x, y) => a.get(x, y) && y <= 12, stem.D); // 갓 아래 그늘
    const cap = (x, y) => y <= 11 && ((x - 9.5) / 8.7) ** 2 + ((y - 9) / (y < 9 ? 7.6 : 2.9)) ** 2 <= 1;
    a.fill(cap, (x, y) => { const d = (x - 9.5) * 0.45 + (y - 7); return d > 2.6 ? red.D : d < -5 ? red.L : red.M; });
    for (const [cx, cy, r] of [[6, 5, 1.6], [12.5, 3.5, 1.3], [14.5, 8, 1.4], [9.5, 9, 1.2], [2.6, 9, 0.9]]) a.fill((x, y) => cap(x, y) && ellipse(cx, cy, r, r)(x, y), "#fff8ec");
    a.outline("#55242f");
    const out = finish(a, null, [9.5, 17.5, 8, 1.8]);
    tuft(out, 2, 16, 2);
    tuft(out, 14, 16, 1);
    return out;
}

// ---- 풀밭 (이어 붙이는 타일) ----

const FIELD = { base: "#7ec850", light: "#8bd45c", dark: "#74bf4a", mark: "#6db646", a: "#62ac42", b: "#549c3a", l: "#a6e26c" };

// 타일 안에서 서로 고르게 떨어진 자리 n개. 이어 붙인 옆 타일과의 거리도 셉니다.
function spread(n, size, seed) {
    const list = [], gap = (p, q) => Math.min(Math.abs(p - q), size - Math.abs(p - q));
    for (let i = 0; i < n; i++) {
        let best = null, far = -1;
        for (let k = 0; k < 30; k++) {
            const x = Math.floor(hash(i, k, seed) * size), y = Math.floor(hash(k, i, seed + 1) * size);
            const d = list.reduce((near, [u, v]) => Math.min(near, gap(u, x) ** 2 + gap(v, y) ** 2), 1e9);
            if (d > far) { far = d; best = [x, y]; }
        }
        list.push(best);
    }
    return list;
}

// 타일 밖으로 나간 점은 반대쪽에 찍어서 이어 붙여도 경계가 보이지 않습니다.
const wrap = (art, x, y, color) => { art.p[((y % art.h) + art.h) % art.h * art.w + ((x % art.w) + art.w) % art.w] = color; };
const stampWrap = (art, rows, x, y, palette) => rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") wrap(art, x + i, y + j, palette[ch]); }));

function ground() {
    const size = 160, a = new Art(size, size);
    a.p.fill(FIELD.base);

    // 얼룩: 크기가 다른 동그라미 셋을 물방울처럼 이은 모양. 방향이 제각각이라 화면을 돌려도 한쪽으로 늘어져 보이지 않습니다.
    spread(11, size, 5).forEach(([cx, cy], i) => {
        const seed = i + 11, r = i % 2 ? 8 + hash(i, 3) * 4 : 10 + hash(i, 4) * 6, turn = hash(seed, 1) * Math.PI * 2, bend = 0.5 + hash(seed, 2) * 0.9;
        const balls = [
            [cx, cy, r * 0.8],
            [cx + Math.cos(turn) * r * 1.15, cy + Math.sin(turn) * r * 1.15, r * (0.5 + hash(seed, 3) * 0.2)],
            [cx - Math.cos(turn + bend) * r * 1.1, cy - Math.sin(turn + bend) * r * 1.1, r * (0.42 + hash(seed, 4) * 0.25)],
        ];
        for (let y = Math.floor(cy - r * 2.6); y < cy + r * 2.6; y++) for (let x = Math.floor(cx - r * 2.6); x < cx + r * 2.6; x++) {
            if (balls.reduce((sum, [u, v, q]) => sum + q * q / ((x - u) ** 2 + (y - v) ** 2 + 0.5), 0) > 1.15) wrap(a, x, y, i % 2 ? FIELD.dark : FIELD.light);
        }
    });

    // 짧은 풀 자국, 작은 꽃, 조약돌
    spread(34, size, 21).forEach(([x, y], i) => stampWrap(a, i % 3 ? ["x.x", ".x."] : ["xx"], x, y, { x: FIELD.mark }));
    const petals = ["#ffffff", "#ffe25c", "#ffa8c4"];
    spread(9, size, 33).forEach(([x, y], i) => stampWrap(a, [".p.", "pcp", ".p.", ".s."], x, y, { p: petals[i % 3], c: i % 3 === 1 ? "#e8902c" : "#ffc93c", s: FIELD.b }));
    spread(4, size, 47).forEach(([x, y]) => stampWrap(a, [".ll.", "lmmd", ".dd."], x, y, { l: "#dcdccf", m: "#b9bbb0", d: "#8f9688" }));
    return a;
}

// 흔들리는 풀잎. 땅과 타일 크기를 다르게 해서 같은 무늬가 반복되어 보이는 것을 줄입니다.
const BLADES = [
    ["...a...", "a..a..a", "aa.a.aa", ".abbba.", "..bbb.."],
    ["a...a", "a.a.a", ".bbb."],
    ["a.a", ".b."],
];

function sway(frame) {
    const size = 224, a = new Art(size, size), kinds = [...Array(16).fill(0), ...Array(26).fill(1), ...Array(30).fill(2)];
    const tufts = spread(kinds.length, size, 61).map(([x, y], i) => ({ x, y, rows: BLADES[kinds[i]], isLight: i % 5 === 4 }));
    for (const { x, y, rows, isLight } of tufts.sort((p, q) => p.y - q.y)) {
        // 자리마다 박자가 달라 바람이 풀밭을 훑고 지나갑니다. (정수 배라 타일 경계가 이어집니다)
        const lean = Math.round(Math.sin(2 * Math.PI * (frame / 4 - 2 * x / size - y / size)) * 1.2);
        rows.forEach((row, j) => {
            const up = rows.length - 1 - j, shift = up >= Math.ceil(rows.length / 2) || rows.length === 2 && up ? lean : 0; // 위쪽 줄만 기웁니다.
            stampWrap(a, [row], x + shift, y + j, { a: isLight ? FIELD.l : FIELD.a, b: FIELD.b });
        });
    }
    return a;
}

function rummage() {
    const a = new Art(40, 20);
    const row = (blades, bottom, half, tones, root) => blades.forEach(([x, tipX, tipY], i) =>
        leaf(a, [x, bottom, x + (tipX - x) * 0.35, (bottom + tipY) / 2 - 1, tipX, tipY], taper(half), BLADE[tones[i % tones.length]], root));
    a.fill(ellipse(19.5, 15.5, 14.5, 3.5), GRASS.e);
    row([[8, 4, 6], [12, 9, 3], [16, 14, 1], [20, 19, 3], [23, 24, 1], [27, 30, 3], [31, 35, 6]], 16, 1.3, "D", 0.2);
    row([[7, 1, 10], [10, 6, 7], [14, 11, 5], [18, 17, 6], [21, 22, 5], [25, 27, 6], [29, 33, 7], [32, 38, 10]], 17, 1.3, "C", 0.3);
    row([[9, 5, 13], [14, 11, 10], [19, 18, 9], [24, 26, 10], [30, 34, 13]], 18.5, 1.6, "BABBB", 0.35);
    a.clean();
    a.outline(GRASS.line);
    return a;
}

// ---- 저장 ----

const PROPS = {
    tree_green: treeGreen, tree_deep: treeDeep, tree_blossom: treeBlossom, tree_autumn: treeAutumn, pine,
    bush: () => bush("bush"), bush_berry: () => bush("deep", [[7, 12], [14, 5], [18, 13], [25, 8], [31, 14]]),
    rock: rockMid, rock_big: rockBig, rock_small: rockSmall, mushroom, sunflower, fern, grass,
    flowers_white: () => flowers("white"), flowers_yellow: () => flowers("yellow"), flowers_pink: () => flowers("pink"), flowers_blue: () => flowers("blue"),
    tulip_red: () => tulip("red"), tulip_yellow: () => tulip("yellow"),
};
const FIELDS = { bg_walk: ground, bg_walk_sway_0: () => sway(0), bg_walk_sway_1: () => sway(1), bg_walk_sway_2: () => sway(2), bg_walk_sway_3: () => sway(3), fx_bush: rummage };

const root = process.argv[2] ?? path.join(WEB, "wwwroot");
const shown = Object.fromEntries([...fs.readFileSync(path.join(WEB, "Game/WalkScenery.cs"), "utf8").matchAll(/new\("(\w+)", (\d+), (\d+)/g)].map(([, name, w, h]) => [name, `${w}x${h}`]));
for (const [folder, arts] of [["walk", PROPS], ["ui", FIELDS]]) {
    fs.mkdirSync(path.join(root, folder), { recursive: true });
    for (const [name, make] of Object.entries(arts)) {
        const art = make(), size = `${art.w}x${art.h}`;
        if (folder === "walk" && shown[name] !== size) throw new Error(`${name}: 그림은 ${size}인데 화면에는 ${shown[name]}로 그립니다. (Game/WalkScenery.cs)`);
        art.save(path.join(root, folder, `${name}.png`));
        console.log(`${folder}/${name}.png ${size}, 색 ${new Set(art.p.filter(Boolean)).size}개`);
    }
}
