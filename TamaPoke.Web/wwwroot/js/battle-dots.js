// 배틀 화면의 도트 효과와 돌진. 게임이 원래 쓰던 효과 그림(ui/fx_skill_*.png)과 같은 그림체로 그립니다.
//   - 한 점은 상대 쪽 2px, 내 쪽 3px (포켓몬 그림의 점 크기와 비슷하게)
//   - 색은 타입마다 테두리·중간·밝은 색·흰색 4가지뿐, 어두운 테두리 1점, 빛 번짐·반투명 없음
//   - 그림을 비스듬히 돌리지 않음 (돌리면 점이 격자에서 어긋나 도트처럼 보이지 않음)
// 장면(scene) 그림은 battle-scenes.js와 battle-boosts.js(자기 능력을 올리는 기술)에 있고, 여기서는 캔버스·점 찍기·시간·포켓몬 위치를 맡습니다.
const tail = new URL(import.meta.url).search; // 이 파일과 같은 버전 꼬리(?v=)
const [{ SCENES }, { BOOSTS }] = await Promise.all([import(`./battle-scenes.js${tail}`), import(`./battle-boosts.js${tail}`)]);

const FIELD_W = 288, FIELD_H = 173;
const DOT_ENEMY = 2, DOT_PLAYER = 3;
const FRAME_MS = 1000 / 30;

// 타입별 4색: 테두리, 중간, 밝은 색, 흰색 (ui/fx_skill_*.png에서 뽑은 색)
const PALETTES = {
    normal: ["#5a5240", "#c8be9c", "#f4eedc", "#ffffff"], fire: ["#5e1408", "#e8391e", "#ff9a1e", "#ffe860"],
    water: ["#123a78", "#3a9cf0", "#a8dcff", "#ffffff"], electric: ["#6a4e00", "#ffd820", "#fff27a", "#ffffff"],
    grass: ["#14501a", "#58c840", "#a8ee78", "#eaffd0"], ice: ["#1a5a88", "#7adcf8", "#b8f0ff", "#ffffff"],
    fighting: ["#5a2410", "#f06028", "#ffd8a8", "#ffffff"], poison: ["#3c1460", "#a050d8", "#c87ce8", "#f0d8ff"],
    ground: ["#42300f", "#8e6a38", "#c49a58", "#ead098"], rock: ["#3c3018", "#7c6a48", "#b09870", "#dcc89c"],
    psychic: ["#8c1c4c", "#f05898", "#ffa8cc", "#ffffff"], ghost: ["#28184c", "#7050b0", "#9880d0", "#ffffff"],
    dark: ["#12101a", "#4a4058", "#c8b8e0", "#ffffff"], steel: ["#3c4450", "#88909c", "#c0c8d8", "#ffffff"],
    flying: ["#3c6488", "#a4c8e4", "#d8ecfa", "#ffffff"], bug: ["#404c08", "#a8c020", "#d0e040", "#ffffa8"],
    dragon: ["#1c1468", "#5a50e8", "#8c78f8", "#ffffff"], fairy: ["#882858", "#f890c8", "#ffc0e0", "#ffffff"],
    statup: ["#6a1e08", "#f8703a", "#ffb070", "#ffe8c8"], statdown: ["#12286e", "#3e78e8", "#8cb4f4", "#dce8ff"],
};

const u32 = hex => { const v = parseInt(hex.slice(1), 16); return (255 << 24 | (v & 255) << 16 | (v >> 8 & 255) << 8 | v >> 16) >>> 0; };
export function paletteOf(type) {
    const [o, m, l, w] = (PALETTES[type] ?? PALETTES.normal).map(u32);
    return { o, m, l, w };
}

// 점 찍는 판. 좌표는 모두 점 단위(배틀 화면 px ÷ 점 크기)이고, 소수는 버림합니다.
export class Dots {
    constructor(size, w = Math.ceil(FIELD_W / size), h = Math.ceil(FIELD_H / size)) {
        this.size = size; this.w = w; this.h = h;
        this.buf = new Uint32Array(w * h);
        this.tmp = new Uint32Array(w * h);
        this.to = this.buf;
        this.box = null;
        this.pal = null; // sprite()의 글자 색: o 테두리, m 중간, l 밝은 색, w 흰색
    }
    clear() { this.buf.fill(0); }

    px(x, y, c) {
        x = Math.floor(x); y = Math.floor(y);
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        this.to[y * this.w + x] = c;
        const b = this.box;
        if (b) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    }
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); }
    // 굵기 w점인 선
    line(x0, y0, x1, y1, w, c) {
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), o = (w - 1) / 2;
        for (let i = 0; i <= n; i++) {
            const x = Math.round(x0 + (x1 - x0) * i / n - o), y = Math.round(y0 + (y1 - y0) * i / n - o);
            if (w <= 1) this.px(x, y, c); else this.rect(x, y, Math.round(w), Math.round(w), c);
        }
    }
    disc(x, y, r, c) {
        for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
            const dx = i + 0.5 - x, dy = j + 0.5 - y;
            if (dx * dx + dy * dy <= r * r) this.px(i, j, c);
        }
    }
    // 바깥 반지름 r, 두께 w인 고리. from~to(라디안)를 주면 그 각도만 (소리 물결)
    ring(x, y, r, w, c, from = 0, to = Math.PI * 2) {
        const r0 = Math.max(0, r - w);
        for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
            const dx = i + 0.5 - x, dy = j + 0.5 - y, d2 = dx * dx + dy * dy;
            if (d2 > r * r || d2 < r0 * r0) continue;
            const a = Math.atan2(dy, dx) - from;
            if (a - Math.floor(a / (Math.PI * 2)) * Math.PI * 2 <= to - from) this.px(i, j, c);
        }
    }
    // 채운 다각형 [[x, y], ...]
    poly(pts, c) {
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        for (let j = Math.floor(Math.min(...ys)); j <= Math.max(...ys); j++) for (let i = Math.floor(Math.min(...xs)); i <= Math.max(...xs); i++) {
            const x = i + 0.5, y = j + 0.5;
            let inside = false;
            for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
                const [xa, ya] = pts[a], [xb, yb] = pts[b];
                if (ya > y !== yb > y && x < (xb - xa) * (y - ya) / (yb - ya) + xa) inside = !inside;
            }
            if (inside) this.px(i, j, c);
        }
    }
    // 글자로 그린 그림을 (x, y)가 가운데 오도록 찍습니다. '.'과 빈칸은 비움
    sprite(rows, x, y, { flip = false, flipY = false, pal = this.pal } = {}) {
        const h = rows.length, w = rows[0].length, left = Math.round(x - w / 2), top = Math.round(y - h / 2);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const c = pal[rows[flipY ? h - 1 - j : j][flip ? w - 1 - i : i]];
            if (c) this.px(left + i, top + j, c);
        }
    }
    // draw 안에서 그린 모양 바깥에 1점짜리 어두운 테두리를 두릅니다. (겹친 모양은 하나로 묶임)
    outlined(draw, color = this.pal.o) {
        const box = this.box = [1e9, 1e9, -1, -1];
        this.to = this.tmp;
        draw();
        this.to = this.buf;
        this.box = null;
        if (box[2] < 0) return;
        const { w, h, tmp, buf } = this, [x0, y0, x1, y1] = box;
        for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x1 + 1); x++) {
            const i = y * w + x;
            if (tmp[i]) buf[i] = tmp[i];
            else if (x > 0 && tmp[i - 1] || x < w - 1 && tmp[i + 1] || y > 0 && tmp[i - w] || y < h - 1 && tmp[i + w]) buf[i] = color;
        }
        for (let y = y0; y <= y1; y++) tmp.fill(0, y * w + x0, y * w + x1 + 1);
    }
}

// --- 그림에서 점 읽기 ---
const MAX_CACHED_ROWS = 40;
const rowCache = new Map(); // 이름 → Promise<ImageData|null>. 다 읽으면 promise의 image에도 넣어서, 그리는 중에는 기다리지 않고 꺼냅니다.

// 스프라이트 시트에서 방향 줄 하나만 읽습니다. (시트 전체를 들고 있으면 메모리를 많이 씁니다)
function readRow(key, src, row, fh) {
    const name = `${key}|${row}`;
    if (!rowCache.has(name)) {
        if (rowCache.size >= MAX_CACHED_ROWS) rowCache.clear();
        const reading = readImage(src, row * fh, fh).catch(() => { rowCache.delete(name); return null; });
        reading.then(image => { reading.image = image; });
        rowCache.set(name, reading);
    }
    return rowCache.get(name);
}

async function readImage(src, top = 0, height = 0) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    // decode()는 화면이 가려져 있으면 끝나지 않을 때가 있어서 쓰지 않습니다. (여기서 멈추면 배틀에 포켓몬이 나타나지 않음)
    await new Promise((done, fail) => { img.onload = done; img.onerror = fail; img.src = src; });
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = height || img.height;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, -top);
    return g.getImageData(0, 0, canvas.width, canvas.height);
}

// 줄 그림의 한 칸에서 몸이 차지하는 자리 (칸 가운데 기준, 원본 점 단위)
function boxOf(image, fw, fh, frame) {
    let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        if (image.data[(y * image.width + frame * fw + x) * 4 + 3] < 60) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x0: x0 - fw / 2, y0: y0 - fh / 2, x1: x1 + 1 - fw / 2, y1: y1 + 1 - fh / 2 };
}

// 모션의 한 방향 줄에서 몸이 차지하는 자리 (모든 장면을 합친 것). 배틀 화면이 포켓몬 그림의 크기를 정할 때 씁니다. (SpriteLoader.GetBodyAsync)
// firstOnly: 멈춘 그림(파티, 도감)처럼 첫 장면만 볼 때
// 돌려주는 값: [왼쪽, 위, 오른쪽, 아래] (칸 가운데 기준, 원본 점 단위). 못 읽으면 null
export async function measureBody(key, src, row, fw, fh, firstOnly = false) {
    const image = await readRow(key + "#pose", src, row, fh), boxes = [];
    for (let i = 0; image && (i + 1) * fw <= image.width && !(firstOnly && i > 0); i++) {
        const box = boxOf(image, fw, fh, i);
        if (box) boxes.push(box);
    }
    const edge = (pick, name) => pick(...boxes.map(b => b[name]));
    return boxes.length ? [edge(Math.min, "x0"), edge(Math.min, "y0"), edge(Math.max, "x1"), edge(Math.max, "y1")] : null;
}

// --- 포켓몬 위치 (배틀 화면 px) ---
const CENTER = { enemy: [214, 90], player: [80, 139] }; // app.css의 .battle-sprite-enemy/player
const REST = { enemy: { x0: 192, y0: 52, x1: 236, y1: 104 }, player: { x0: 47, y0: 82, x1: 113, y1: 160 } }; // 그림을 못 읽을 때: 보통 포켓몬의 자리

const spriteOf = side => document.querySelector(`.battle-sprite-${side} .sprite`);

// 화면에 보이는 스프라이트의 정보: 칸 크기, 지금 칸, 칸 가운데의 자리(cx, cy), 원본 한 점이 화면에서 몇 px인지
function shown(side) {
    const el = spriteOf(side), img = el?.querySelector("img");
    if (!img) return null;
    // dx, dy: 큰 포켓몬을 화면 안에 넣느라 옮긴 거리 (AnimatedSprite의 FitArea)
    const [fw, fh, frame, row, dx, dy] = ["fw", "fh", "frame", "row", "dx", "dy"].map(k => Number(el.dataset[k] ?? 0));
    return { fw, fh, frame, row, cx: CENTER[side][0] + dx, cy: CENTER[side][1] + dy, offsets: el.dataset.offsets, src: img.src, dot: parseFloat(el.style.width) / fw };
}

// 지금 보이는 장면에서 몸이 차지하는 자리
async function bodyOf(side) {
    const s = shown(side), image = s && await readRow(s.offsets + "#pose", s.src, s.row, s.fh), found = image && boxOf(image, s.fw, s.fh, s.frame);
    const box = found ? { x0: s.cx + found.x0 * s.dot, y0: s.cy + found.y0 * s.dot, x1: s.cx + found.x1 * s.dot, y1: s.cy + found.y1 * s.dot } : REST[side];
    return { ...box, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, r: Math.max(box.x1 - box.x0, box.y1 - box.y0) / 2 };
}

const sleep = ms => new Promise(done => setTimeout(done, ms));
const HEAD_WAIT_MS = 100; // 머리 위치 그림을 기다리는 최대 시간

const headRow = s => readRow(s.offsets + "#head", s.offsets, s.row, s.fh);

// 배틀이 열리면 부릅니다. 첫 공격이 늦지 않게, 두 포켓몬이 나타나는 대로 머리 위치 그림을 미리 받습니다.
export async function warm() {
    const waiting = new Set(["player", "enemy"]);
    for (let i = 0; i < 40 && waiting.size && canvasOf(); i++) {
        for (const side of waiting) {
            const s = shown(side);
            if (s) { waiting.delete(side); headRow(s); }
        }
        await sleep(250);
    }
}

// 입 위치: 스프라이트의 Offsets 그림(검은 점 = 머리)에서 지금 장면의 머리를 찾습니다. 없으면 null
// dir: 공격 방향, r: 쓰는 쪽 몸 크기(반지름 px)
function mouthIn(image, s, dir, r) {
    for (let y = 0; y < s.fh; y++) for (let x = 0; x < s.fw; x++) {
        const i = (y * image.width + s.frame * s.fw + x) * 4, d = image.data;
        if (d[i + 3] === 0 || d[i] >= 40 || d[i + 1] >= 40 || d[i + 2] >= 40) continue;
        // 머리 점은 얼굴 가운데라서 공격 방향으로 조금 띄웁니다. (얼굴을 덮지 않게)
        return { x: s.cx + (x + 0.5 - s.fw / 2) * s.dot + dir * r * 0.3, y: s.cy + (y + 0.5 - s.fh / 2) * s.dot - dir * r * 0.1 };
    }
    return null;
}

// 공격을 준비할 때의 입 위치. 못 찾거나 늦으면 몸 위쪽. r이 0이면 얼굴 가운데
async function mouthOf(side, body, r = body.r) {
    const s = shown(side), dir = side === "player" ? 1 : -1;
    const image = s && await Promise.race([headRow(s), sleep(HEAD_WAIT_MS)]);
    return image && mouthIn(image, s, dir, r) || { x: body.x + dir * (body.x1 - body.x0) * 0.25, y: body.y - (body.y1 - body.y0) * 0.2 };
}

// 입에서 나가는 장면과, 시작점이 입을 따라가는 시간(초).
// 쏘는 모션은 고개를 젖혔다가 앞으로 내밀어서, 준비할 때의 입 자리에 두면 큰 포켓몬은 머리와 한참 벌어집니다.
// 뿜는 기술은 끝까지 따라가고, 한 번 쏘는 기술은 쏘는 순간에만 맞춥니다. (이미 날아간 것이 고개를 따라 흔들리지 않게)
const FROM_MOUTH = new Map([[SCENES.stream, Infinity], [SCENES.torrent, Infinity], [SCENES.beam, Infinity], [SCENES.voice, Infinity], [SCENES.shots, 0.05], [SCENES.orb, 0.05], [SCENES.fireBlast, 0.05], [SCENES.inferno, 0.05],
    [SCENES.cutter, 0.2], [SCENES.spark, 0.2], [SCENES.gloom, 0.2]]);

// 장면이 쓰는 입 자리(mx, my)를 지금 보이는 장면에 맞춥니다. 머리 위치 그림을 아직 못 읽었으면 그대로 둡니다.
function followMouth(ctx) {
    const s = shown(ctx.user), image = s && headRow(s).image, m = image && mouthIn(image, s, ctx.dir, ctx.bodyR);
    if (m) { ctx.mx = m.x / ctx.size; ctx.my = m.y / ctx.size; }
}

// --- 재생 ---
let running = []; // { scene, dots, layer, image, ctx, startMs, hiding }
let timer = 0;

const canvasOf = () => document.querySelector(".battle-field .battle-dots");
const backOf = () => document.querySelector(".battle-field .battle-dots-back"); // 포켓몬 뒤에 그리는 판

function cleared(canvas) {
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.imageSmoothingEnabled = false;
    return g;
}

// 찍어 둔 점을 배틀 화면 크기로 키워 옮깁니다.
function enlarge(r, g) {
    r.layer.getContext("2d").putImageData(r.image, 0, 0);
    g.drawImage(r.layer, 0, 0, r.dots.w * r.dots.size, r.dots.h * r.dots.size);
}

function paint() {
    const canvas = canvasOf(), now = performance.now(), live = r => canvas && now - r.startMs < r.scene.end * 1000;
    for (const r of running) if (!live(r)) r.hiding?.cancel(); // 숨겼던 포켓몬을 다시 보입니다.
    running = running.filter(live);
    if (!running.length) { clearInterval(timer); timer = 0; }
    if (!canvas) return;
    const g = cleared(canvas), under = cleared(backOf());
    for (const r of running) {
        const t = (now - r.startMs) / 1000;
        if (t < 0) continue;
        if (t < FROM_MOUTH.get(r.scene)) followMouth(r.ctx);
        r.dots.clear();
        try {
            if (r.ctx.side) drawBehind(r, t, under);
            r.scene.draw(r.dots, t, r.ctx);
        } catch (err) { // 장면 하나가 잘못돼도 나머지는 계속 그립니다.
            console.error("배틀 장면을 그리다 멈췄습니다:", err);
            r.startMs = -Infinity;
            continue;
        }
        enlarge(r, g);
    }
}

// --- 자기 능력을 올리는 장면 (battle-boosts.js) ---
// 지금 보이는 포켓몬을 읽어 둡니다. 새 모션의 그림을 읽는 동안에는 바로 전 모습을 그대로 씁니다.
function lookAt(c) {
    const s = shown(c.side), image = s && readRow(s.offsets + "#pose", s.src, s.row, s.fh).image, b = image && boxOf(image, s.fw, s.fh, s.frame), z = c.size;
    if (!b) return;
    const left = s.cx - s.fw * s.dot / 2, top = s.cy - s.fh * s.dot / 2, data = image.data;
    c.shape = (i, j) => {
        const x = Math.floor(((i + 0.5) * z - left) / s.dot), y = Math.floor(((j + 0.5) * z - top) / s.dot);
        if (x < 0 || y < 0 || x >= s.fw || y >= s.fh) return 0;
        const q = (y * image.width + s.frame * s.fw + x) * 4;
        return data[q + 3] < 60 ? 0 : (255 << 24 | data[q + 2] << 16 | data[q + 1] << 8 | data[q]) >>> 0;
    };
    c.box = [Math.floor((s.cx + b.x0 * s.dot) / z), Math.floor((s.cy + b.y0 * s.dot) / z), Math.ceil((s.cx + b.x1 * s.dot) / z), Math.ceil((s.cy + b.y1 * s.dot) / z)];
    // 지금 장면만 원본 크기로 오려 둡니다. (drawPosed)
    c.cell.width = s.fw;
    c.cell.height = s.fh;
    c.cell.getContext("2d").putImageData(image, -s.frame * s.fw, 0);
    c.cellAt = [left, top, s.dot];
}

// 포켓몬 뒤에 보이는 것: 장면의 뒤쪽 그림과, 옮기거나 키운 포켓몬 (진짜 포켓몬은 그동안 숨김)
function drawBehind(r, t, g) {
    const { scene, ctx, dots } = r;
    lookAt(ctx);
    if (scene.back) { scene.back(dots, t, ctx); enlarge(r, g); dots.clear(); }
    if (!ctx.moves || !ctx.cellAt) return;
    drawPosed(g, ctx, ctx.pose(t));
    // 그리는 것이 멈춰도 포켓몬이 숨은 채로 남지 않게 끝나는 때를 정해 둡니다.
    r.hiding ??= spriteOf(ctx.side)?.animate({ visibility: ["hidden", "hidden"] }, (scene.end - t) * 1000 + 300);
}

// 발끝을 기준으로 키웁니다. 한 점의 크기를 늘 정수로 바꿔서 점이 깨지지 않습니다.
function drawPosed(g, c, { x = 0, y = 0, dot = c.dot }) {
    const [left, top, now] = c.cellAt, k = dot / now, [fx, fy] = c.footPx;
    g.drawImage(c.cell, Math.round(fx + (left - fx) * k + x), Math.round(fy + (top - fy) * k + y), c.cell.width * dot, c.cell.height * dot);
}

// 장면을 delayMs 뒤에 시작합니다.
function run(scene, ctx, delayMs) {
    const dots = new Dots(ctx.size), layer = document.createElement("canvas");
    dots.pal = ctx.p;
    layer.width = dots.w;
    layer.height = dots.h;
    running.push({ scene, dots, layer, image: new ImageData(new Uint8ClampedArray(dots.buf.buffer), dots.w, dots.h), ctx, startMs: performance.now() + delayMs });
    timer ||= setInterval(paint, FRAME_MS);
}

// 장면이 쓰는 자리와 색 (battle-scenes.js 맨 위 설명 참고)
async function contextOf(type, toEnemy) {
    const [target, user] = toEnemy ? ["enemy", "player"] : ["player", "enemy"], size = toEnemy ? DOT_ENEMY : DOT_PLAYER;
    const [t, a] = await Promise.all([bodyOf(target), bodyOf(user)]), m = await mouthOf(user, a);
    const radius = r => Math.min(20, Math.max(8, r / size));
    return {
        size, x: t.x / size, y: t.y / size, r: radius(t.r), foot: t.y1 / size,
        ax: a.x / size, ay: a.y / size, ar: radius(a.r), afoot: a.y1 / size,
        mx: m.x / size, my: m.y / size, dir: toEnemy ? 1 : -1, type, p: paletteOf(type), colors: paletteOf,
        user, bodyR: a.r, body: t, // 여기서만 씀 (followMouth, addOwn)
    };
}

// 자기 능력을 올리는 장면에 더 필요한 것 (battle-boosts.js 맨 위 설명 참고)
async function addOwn(c, scene, side) {
    const { body, size } = c, face = await mouthOf(side, body, 0);
    Object.assign(c, {
        side, hx: face.x / size, hy: face.y / size, top: body.y0 / size, face: side === "player" ? 1 : -1, dot: shown(side)?.dot ?? size,
        footPx: [body.x, body.y1], cell: document.createElement("canvas"), shape: () => 0, box: [0, 0, -1, -1],
        moves: scene.pose && !matchMedia("(prefers-reduced-motion: reduce)").matches, // 움직임 줄이기를 켰으면 포켓몬은 가만히 둡니다.
        pose: t => c.moves ? scene.pose(t, c) : { x: 0, y: 0 },
    });
}

const LATE_MS = 1200; // 그림을 읽는 데 이보다 오래 걸렸으면 그만둡니다. (부른 쪽이 이미 예전 이펙트로 넘어갔을 수 있음)

// 장면 하나를 delayMs 뒤에 틉니다. toEnemy: 상대 쪽에 보이는지
// 돌려주는 값: 장면이 끝날 때까지 ms. 못 그리면 -1
export async function play(name, type, toEnemy, delayMs = 0) {
    const own = BOOSTS[name], scene = own ?? SCENES[name], began = performance.now();
    if (!scene || !canvasOf()) return -1;
    const ctx = await contextOf(type, toEnemy);
    if (own) await addOwn(ctx, own, toEnemy ? "enemy" : "player");
    if (performance.now() - began > LATE_MS) return -1;
    run(scene, ctx, delayMs);
    return delayMs + scene.end * 1000;
}

// --- 때리는 모션과 돌진 ---
// 온몸으로 부딪히는 기술은 상대에게 가서 부딪힙니다. 움직임별로 부딪히기까지 걸리는 시간(ms)
const DASH = { dash: 340, quick: 230, leap: 460, spin: 380 };
const REACH = 1; // 얼마나 멀리 가는지: 1이면 상대에게 닿고, 0.3이면 예전 본가처럼 제자리에서 조금만 나갑니다.
const OVERLAP = 0.3; // 상대 몸 폭의 이만큼 겹쳐서 부딪힘
const LEAP_PX = 20; // 뛰어오를 때 모션 자체의 높이에 더하는 높이
const WINDUP_MS = 80, HOLD_MS = 110, BACK_MS = 260;

// 모션에서 때리는 장면까지 걸리는 시간(ms), 모션 길이(length), 처음 몸 자리(rest). lunging이면 몸이 가장 앞으로 나간 장면을 찾습니다.
async function reachOf(pose, lunging) {
    const image = await readRow(pose.key + "#pose", pose.url, pose.row, pose.fh);
    if (!image) return null;
    const n = pose.durations.length, box = i => boxOf(image, pose.fw, pose.fh, i), rest = box(0);
    let frame = pose.hit < 0 ? Math.floor(n * 0.4) : Math.min(n - 1, pose.hit); // 때리는 장면이 안 적힌 모션은 대략 가운데
    if (pose.hit >= 0 && lunging && rest) {
        const moved = [];
        for (let i = frame; i <= Math.min(n - 1, frame + 5); i++) {
            const b = box(i);
            moved.push(b ? Math.hypot(b.x0 + b.x1 - rest.x0 - rest.x1, b.y0 + b.y1 - rest.y0 - rest.y1) / 2 : 0);
        }
        frame += moved.findIndex(m => m >= Math.max(...moved) * 0.9);
    }
    const sum = count => pose.durations.slice(0, count).reduce((a, b) => a + b, 0);
    return { rest, ms: sum(frame), length: sum(n) };
}

// 쓰는 쪽 스프라이트를 hitMs에 상대와 부딪히도록 움직였다가 제자리로 돌려보냅니다.
function dashTo(side, style, body, target, hitMs) {
    const el = document.querySelector(`.battle-sprite-${side}`), s = shown(side), dir = side === "player" ? 1 : -1;
    if (!el || !s || !body) return;
    // 몸 앞쪽 끝이 상대 몸에 겹치는 자리까지
    const lead = s.cx + (dir > 0 ? body.x1 : body.x0) * s.dot, inside = (target.x1 - target.x0) * OVERLAP;
    const goal = dir > 0 ? target.x0 + inside : target.x1 - inside;
    const dx = dir * Math.max(0, dir * (goal - lead)) * REACH, dy = Math.max(-70, Math.min(40, target.y - s.cy - (body.y0 + body.y1) / 2 * s.dot)) * REACH;

    // 살짝 물러났다가 → 점점 빠르게 달려들어 → 부딪힌 채 잠깐 멈추고 → 껑충 뛰어 제자리로
    const at = ms => {
        if (ms < WINDUP_MS) return [-dir * 6 * ms / WINDUP_MS, 0];
        if (ms < hitMs) {
            const k = (ms - WINDUP_MS) / (hitMs - WINDUP_MS), e = k * k;
            return [-dir * 6 + (dx + dir * 6) * e, dy * e - (style === "leap" ? Math.sin(Math.PI * k) * LEAP_PX * REACH : 0)];
        }
        if (ms < hitMs + HOLD_MS) return [dx, dy];
        const k = Math.min(1, (ms - hitMs - HOLD_MS) / BACK_MS), e = 1 - (1 - k) * (1 - k);
        return [dx * (1 - e), dy * (1 - e) - Math.sin(Math.PI * k) * 14 * REACH];
    };
    const total = hitMs + HOLD_MS + BACK_MS, steps = Math.ceil(total / FRAME_MS), frames = [];
    for (let i = 0; i <= steps; i++) {
        const [x, y] = at(total * i / steps);
        frames.push({ translate: `${Math.round(x)}px ${Math.round(y)}px`, zIndex: 1 }); // 부딪힐 때 상대보다 앞에 보이게
    }
    // 화면이 잠깐 멈춰도 장면·체력과 같은 시계로 움직이게, 다음 화면이 아니라 지금을 시작으로 정합니다.
    el.animate(frames, { duration: total }).startTime = performance.now();
}

// 공격 한 번을 준비합니다. side: 쓰는 쪽, name: 장면, dash: 움직임(DASH, 없으면 제자리)
// key·url·fw·fh·row·hit·durations: 때리는 모션의 이름, 그림, 칸 크기, 방향 줄, 때리는 장면 번호(-1 모름), 장면별 시간(ms)
// 돌려주는 값: [모션을 시작할 때, 맞는 순간, 모션 길이] (지금부터 ms). 못 그리면 null
export async function attack(side, name, type, dash, key, url, fw, fh, row, hit, durations) {
    const began = performance.now(), toEnemy = side === "player", scene = SCENES[name];
    if (!scene || !canvasOf()) return null;
    for (let i = 0; i < 15 && !shown(side); i++) await sleep(20); // 공중날기처럼 숨었다가 막 나타난 참이면 그림이 그려질 때까지
    const lunging = scene.touch && name !== "whip"; // 꼬리나 덩굴을 휘두를 때는 몸이 나가는 장면이 아니라 때리는 장면에 맞춥니다.
    const [reach, ctx, target] = await Promise.all([
        reachOf({ key, url, fw, fh, row, hit, durations }, lunging), contextOf(type, toEnemy), bodyOf(toEnemy ? "enemy" : "player"),
        FROM_MOUTH.has(scene) && Promise.race([headRow({ offsets: key, row, fh }), sleep(HEAD_WAIT_MS)])]); // 때리는 모션의 머리 위치 (followMouth)
    if (!reach || performance.now() - began > LATE_MS) return null;

    // 닿는 기술은 몸이 닿는 순간과 장면이 맞는 순간을 맞추고, 쏘는 기술은 쏘는 순간에 장면을 시작합니다.
    const sceneHit = scene.hit * 1000;
    if (DASH[dash]) {
        // 달려가는 동안 걷기·돌기 모션을 계속 틀고, 뛰어올라 덮칠 때는 뛰는 모션이 끝나면서 떨어지게 합니다.
        const leap = dash === "leap", contact = Math.max(DASH[dash], sceneHit, leap ? reach.length : 0);
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) dashTo(side, dash, reach.rest, target, contact);
        run(scene, ctx, contact - sceneHit);
        return leap ? [contact - reach.length, contact, reach.length] : [0, contact, contact + HOLD_MS];
    }
    const contact = Math.max(reach.ms, scene.touch ? sceneHit : 0);
    run(scene, ctx, scene.touch ? contact - sceneHit : contact);
    return [contact - reach.ms, scene.touch ? contact : contact + sceneHit, reach.length];
}
