// 서바이벌 화면의 도트 효과. 한 점은 게임 좌표 1이고, 이것은 포켓몬 그림의 한 점과 같은 크기입니다.
//   - 색은 타입마다 테두리·진한 색·밝은 색·흰색 4가지뿐, 빛 번짐·반투명 없음 (배틀 효과와 같은 팔레트)
//   - 그림을 돌리거나 늘리지 않음: 방향과 크기마다 처음부터 다시 그립니다. (돌리면 점이 격자에서 어긋남)
//   - 같은 장면은 한 번만 그려 모아 두고(frame), 화면만 한 점판(DotLayer)에 찍은 뒤 한 번에 옮깁니다.
// 그림은 survival-scenes.js에 있습니다.
const tail = new URL(import.meta.url).search; // 이 파일과 같은 버전 꼬리(?v=)
const { Dots, paletteOf } = await import(`./battle-dots.js${tail}`);
const { FX, PICTURES, zig } = await import(`./survival-scenes.js${tail}`);
export { FX };

const TURNS = 16;             // 방향이 있는 그림은 16방향으로 그립니다.
const HALF = 150;             // 한 장면을 그리는 판의 반 크기(점)
const MAX_CACHED = 5_000_000; // 모아 두는 점 수 한도 (점마다 4바이트). 넘으면 비우고 다시 모읍니다.
const UNION_RIM = 0xff7cf0ff; // 합체한 기술의 바깥 테두리 (#fff07c)

const board = new Dots(1, HALF * 2, HALF * 2);
let cache = new Map(), cachedDots = 0;

// 효과의 step번째 장면. { px, w, h, x, y } (x, y: 효과 가운데에서 그림 왼쪽 위까지)
//   type: 타입 색, r: 크기(점), angle: 방향(라디안), union: 합체한 기술이면 밝은 테두리를 한 겹 더
export function frame(name, step, type, r, angle = 0, union = false) {
    const fx = FX[name], size = Math.round(r ?? fx.r), turn = fx.turns ? (Math.round(angle / (Math.PI * 2) * TURNS) % TURNS + TURNS) % TURNS : 0;
    const key = `${name}|${step}|${type}|${size}|${turn}|${union}`;
    const old = cache.get(key);
    if (old) return old;
    const a = turn * Math.PI * 2 / TURNS, p = paletteOf(fx.type ?? type);
    board.clear();
    board.pal = p;
    fx.draw(board, (step + 0.5) / fx.n, { x: HALF, y: HALF, r: size, a, ux: Math.cos(a), uy: Math.sin(a), p, colors: paletteOf, type: fx.type ?? type });
    const made = cut(union);
    if (cachedDots > MAX_CACHED) { cache = new Map(); cachedDots = 0; }
    cache.set(key, made);
    cachedDots += made.w * made.h;
    return made;
}

// 기술이 쓰는 그림 이름 (효과 이름은 C#의 SurvivalRules.FxFor가 고릅니다). 모르는 이름이면 그 공격 모양의 첫 번째 그림
export function pictureOf(w) {
    const names = PICTURES[w.kind] ?? PICTURES.bolt;
    return names[w.fx] ?? Object.values(names)[0];
}

// 판에서 그림이 있는 자리만 잘라 냅니다.
function cut(union) {
    const { buf, w: W, h: H } = board;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) {
        if (!buf[i]) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
    }
    if (x1 < 0) return { px: new Uint32Array(0), w: 0, h: 0, x: 0, y: 0 };
    if (union) { x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(H - 1, y1 + 1); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const X = x0 + x, Y = y0 + y, i = Y * W + X;
        px[y * w + x] = buf[i] || (union && (X > 0 && buf[i - 1] || X < W - 1 && buf[i + 1] || Y > 0 && buf[i - W] || Y < H - 1 && buf[i + W]) ? UNION_RIM : 0);
    }
    return { px, w, h, x: x0 - HALF, y: y0 - HALF };
}

// 화면에 보이는 만큼의 점판. begin → stamp/lines → end 순서로 한 장면을 그립니다.
export class DotLayer {
    constructor() {
        this.canvas = document.createElement("canvas");
        this.dots = null;
        this.dirty = null; // 이번 장면에 찍은 자리 [왼쪽, 위, 오른쪽, 아래] (판 좌표)
    }

    // left, top: 화면 왼쪽 위의 게임 좌표, w, h: 화면 크기(점)
    begin(left, top, w, h) {
        this.left = Math.floor(left);
        this.top = Math.floor(top);
        w = Math.ceil(w) + 1;
        h = Math.ceil(h) + 1;
        if (this.dots?.w !== w || this.dots.h !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
            this.ctx = this.canvas.getContext("2d");
            this.dots = new Dots(1, w, h);
            this.image = new ImageData(new Uint8ClampedArray(this.dots.buf.buffer), w, h);
        } else if (this.dirty) {
            const [x0, y0, x1, y1] = this.dirty;
            for (let y = y0; y <= y1; y++) this.dots.buf.fill(0, y * w + x0, y * w + x1 + 1);
        }
        this.dirty = null;
    }

    mark(x0, y0, x1, y1) {
        x0 = Math.max(0, x0);
        y0 = Math.max(0, y0);
        x1 = Math.min(this.dots.w - 1, x1);
        y1 = Math.min(this.dots.h - 1, y1);
        if (x0 > x1 || y0 > y1) return false;
        const d = this.dirty;
        this.dirty = d ? [Math.min(d[0], x0), Math.min(d[1], y0), Math.max(d[2], x1), Math.max(d[3], y1)] : [x0, y0, x1, y1];
        return true;
    }

    // frame()이 준 그림을 게임 좌표 (x, y)가 가운데 오도록 찍습니다.
    stamp(f, x, y, flip = false) {
        const { buf, w: W, h: H } = this.dots, { px, w, h } = f;
        const X = Math.round(x) - this.left + (flip ? -f.x - w : f.x), Y = Math.round(y) - this.top + f.y;
        if (!w || !this.mark(X, Y, X + w - 1, Y + h - 1)) return;
        const i0 = Math.max(0, -X), i1 = Math.min(w, W - X);
        for (let j = Math.max(0, -Y), end = Math.min(h, H - Y); j < end; j++) {
            const to = (Y + j) * W + X, from = j * w;
            for (let i = i0; i < i1; i++) {
                const c = px[from + (flip ? w - 1 - i : i)];
                if (c) buf[to + i] = c;
            }
        }
    }

    // 효과의 진행 k(0~1)에 맞는 장면을 찍습니다. mirror: 방향(angle)을 축으로 뒤집은 그림
    play(name, k, x, y, { type, r, angle = 0, union = false, mirror = false } = {}) {
        const n = FX[name].n;
        this.stamp(frame(name, Math.min(n - 1, Math.floor(k * n)), type, r, mirror ? Math.PI - angle : angle, union), x, y, mirror);
    }

    // 점들을 차례로 잇는 번개. 세 번 모양을 바꾸며 번쩍이고 끝에서 가늘어집니다.
    link(points, k, type, seed) {
        const at = points.map(([x, y]) => [Math.round(x) - this.left, Math.round(y) - this.top]), xs = at.map(p => p[0]), ys = at.map(p => p[1]);
        if (!this.mark(Math.min(...xs) - 9, Math.min(...ys) - 9, Math.max(...xs) + 9, Math.max(...ys) + 9)) return;
        const pal = this.dots.pal = paletteOf(type), step = Math.floor(k * 3);
        for (let i = 1; i < at.length; i++) zig(this.dots, ...at[i - 1], ...at[i], step < 2 ? 3 : 1, pal, seed + step * 7 + i * 3);
    }

    end(ctx) {
        if (!this.dirty) return;
        const [x0, y0, x1, y1] = this.dirty, w = x1 - x0 + 1, h = y1 - y0 + 1;
        this.ctx.putImageData(this.image, 0, 0, x0, y0, w, h);
        ctx.drawImage(this.canvas, x0, y0, w, h, this.left + x0, this.top + y0, w, h);
    }
}
