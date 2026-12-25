// 자기 능력을 올리는 변화 기술의 장면. 기술마다 한눈에 알아볼 주인공 모양이 하나씩 있습니다. (능력 상승 화살표는 장면이 끝난 뒤에 따로 나옴)
// 그리는 판(Dots)과 재생은 battle-dots.js에, 어느 기술이 어느 장면과 모션을 쓰는지는 Game/MoveFx.cs의 Boosts에 있습니다.
// 장면 = { end: 끝(초), back(d, t, c): 포켓몬 뒤에 그릴 것, draw(d, t, c): 앞에 그릴 것, pose(t, c): 포켓몬을 옮기거나 키움 }
//   c: battle-scenes.js의 c에서 x, y, r, foot, size, p, colors. 여기에 더해 { hx, hy 얼굴, top 머리 끝 높이, face 보는 쪽(+1 오른쪽, -1 왼쪽), dot 포켓몬 한 점의 px,
//        shape(i, j) 그 점에 보이는 포켓몬 색(없으면 0), box 몸이 차지하는 칸, pose(t) 그때의 자세 }
//   pose: { x, y 옮길 거리(px), dot 한 점의 px (정수로 바꿔야 점이 깨지지 않음, 발끝 기준) }
const { lerp, clamp, rnd, ease, starPoints, path, hoop, tube, puff, glint, ball, flame, CHIP, ROCK_SMALL } = await import(`./battle-scenes.js${new URL(import.meta.url).search}`); // 이 파일과 같은 버전 꼬리(?v=)

const TAU = Math.PI * 2, WHITE = 0xffffffff;
const part = (t, from, to) => clamp((t - from) / (to - from)); // from~to초를 0~1로
const wave = k => Math.sin(Math.PI * clamp(k)); // 0 → 1 → 0
const pop = k => k <= 0 ? 0 : k < 0.65 ? lerp(0, 1.18, ease(k / 0.65)) : lerp(1.18, 1, clamp((k - 0.65) / 0.35)); // 뿅 하고 조금 넘쳤다가 제 크기로
const smooth = k => k * k * (3 - 2 * k);
const grown = c => c.foot - (c.foot - c.top) * (c.dot + 1) / c.dot; // 몸이 한 단계 커졌을 때의 머리 끝 높이
// 내 포켓몬은 머리 위를 상대 체력 칸이, 오른쪽 아래를 내 체력 칸이 덮습니다. 머리 오른쪽의 20~40칸 높이만 비어 있음
const mine = c => c.face > 0;
const roof = c => mine(c) ? 20 : 0; // 이보다 위는 체력 칸에 가려 안 보임
const reach = (c, far) => Math.min(c.r + far, c.x - 2); // 몸 둘레를 도는 반지름 (화면 왼쪽 끝을 넘지 않게)

// 앞뒤가 있는 장면: draw(d, t, c, front)를 뒤쪽(front = false)과 앞쪽에 한 번씩
const around = (end, draw) => ({ end, back: (d, t, c) => draw(d, t, c, false), draw: (d, t, c) => draw(d, t, c, true) });

// 몸 둘레를 도는 것 n개: 뒤쪽 절반은 포켓몬 뒤에, 앞쪽 절반은 앞에. piece(x, y, i, 앞으로 나온 정도)
function orbit(c, front, n, turn, R, flat, piece, cy = c.y) {
    for (const [i, a] of [...Array(n).keys()].map(i => [i, TAU * i / n + turn]).filter(([, a]) => Math.sin(a) >= 0 === front).sort((p, q) => Math.sin(p[1]) - Math.sin(q[1])))
        piece(c.x + Math.cos(a) * R, cy + Math.sin(a) * R * flat, i, Math.sin(a));
}

// 포켓몬 모양 그대로 (dx, dy) 옆에 찍습니다. paint(색, i, j)가 0이면 비움
function stamp(d, c, dx, dy, paint) {
    const [x0, y0, x1, y1] = c.box;
    dx = Math.round(dx);
    dy = Math.round(dy);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const q = c.shape(i, j), v = q && paint(q, i, j);
        if (v) d.px(i + dx, j + dy, v);
    }
}
// 포켓몬 색을 밝기대로 4색으로 (강철 조각상, 분홍 잔상처럼)
const tone = (q, p) => { const v = ((q & 255) * 3 + (q >> 8 & 255) * 6 + (q >> 16 & 255)) / 10; return v < 62 ? p.o : v < 125 ? p.m : v < 195 ? p.l : p.w; };
// 몸 테두리 바깥 한 겹 (gap점 떨어진 곳). on(i, j)이 참인 점만
function rim(d, c, color, gap = 1, on = () => true) {
    const [x0, y0, x1, y1] = c.box, near = (i, j, g) => c.shape(i - g, j) || c.shape(i + g, j) || c.shape(i, j - g) || c.shape(i, j + g);
    for (let j = y0 - gap; j <= y1 + gap; j++) for (let i = x0 - gap; i <= x1 + gap; i++) if (!c.shape(i, j) && near(i, j, gap) && (gap < 2 || !near(i, j, gap - 1)) && on(i, j)) d.px(i, j, color);
}

// 다른 타입 색으로 그리기 (테두리도 그 색)
const using = (d, p, draw) => { const keep = d.pal; d.pal = p; draw(); d.pal = keep; };

// 짧고 둥근 선 (놀람 표시, 힘주기)
const dash = (d, x0, y0, x1, y1, w, color, o) => d.outlined(() => d.line(x0, y0, x1, y1, w, color), o);
// 두툼한 꽃잎: (x, y)에서 각도 a로 길이 L, 폭 W
function petal(d, x, y, a, L, W, p, core = p.l) {
    if (L < 2) return;
    const ux = Math.cos(a), uy = Math.sin(a), side = s => [...Array(9).keys()].map(i => { const u = i / 8, w = W * Math.sin(Math.PI * u ** 0.75) * s; return [x + ux * L * u - uy * w, y + uy * L * u + ux * w]; });
    const leaf = k => [...side(k), ...side(-k).reverse()];
    d.outlined(() => d.poly(leaf(1), p.m));
    d.poly(leaf(0.58), core);
}

// 끝이 둥근 꽃잎: (x, y)에서 각도 a로 길이 L
function bulb(d, x, y, a, L, W, p, core = p.l) {
    if (L < 4) return;
    const dots = [...Array(8).keys()].map(i => { const u = i / 7; return [x + Math.cos(a) * (L - W) * u, y + Math.sin(a) * (L - W) * u, lerp(1.4, W, u ** 0.8)]; });
    d.outlined(() => dots.forEach(([X, Y, q]) => d.disc(X, Y, q, p.m)));
    dots.forEach(([X, Y, q], i) => i > 1 && d.disc(X, Y, q * 0.66, core));
}
// 색을 흰색 쪽으로 k만큼
const paler = (q, k) => { const f = s => Math.round(lerp(q >> s & 255, 255, k)) << s; return (255 << 24 | f(16) | f(8) | f(0)) >>> 0; };

// 뾰족하게 꺾이는 번개 (여러 번 꺾임)
function bolt(d, x0, y0, x1, y1, w, p, seed = 0) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.max(2, Math.round(len / 5.5)), nx = -(y1 - y0) / len, ny = (x1 - x0) / len, pts = [[x0, y0]];
    for (let i = 1; i < n; i++) { const off = ((i + seed) % 2 ? 1 : -1) * (2.6 + rnd(seed + i) * 1.8); pts.push([lerp(x0, x1, i / n) + nx * off, lerp(y0, y1, i / n) + ny * off]); }
    pts.push([x1, y1]);
    const all = (width, color) => { for (let i = 1; i < pts.length; i++) d.line(...pts[i - 1], ...pts[i], width, color); };
    d.outlined(() => all(w, p.m), p.o);
    all(1, WHITE);
}

// --- 글자로 그린 그림 ---
const SWORD = [
    "...o...",
    "..owo..",
    "..owo..",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    ".owwlo.",
    "ooooooo",
    "oYYyyyo",
    "ooooooo",
    "..obo..",
    "..obo..",
    "..oyo..",
    "...o...",
];
const SHUT = [ // 날개를 접은 나비
    ".oo..oo.",
    "owwoollo",
    "owwoollo",
    ".owoolo.",
    ".owoolo.",
    "..oomo..",
    "...oo...",
];
const QUESTION = [
    ".mmmm.",
    "mm..mm",
    "mm..mm",
    "....mm",
    "...mm.",
    "..mm..",
    "..mm..",
    "......",
    "..mm..",
    "..mm..",
];
const BERRY = [
    "..ooo.oo..",
    ".oGGgogGo.",
    "..ogGGgo..",
    ".owwllmoo.",
    "owwlllmmo.",
    "owllllmmmo",
    "ollllmmmmo",
    "olllmmmmo.",
    ".olmmmmo..",
    "..ooooo...",
];
const ARM = [ // 불끈 힘준 팔 (오른쪽이 어깨)
    "...ooooo..........",
    "..owwlllo.........",
    ".owwllllmo........",
    ".owlllllmo........",
    ".olllommmo........",
    "..ommmmmo.........",
    "..owllmo..oooo....",
    "..owllmooowwlloo..",
    ".owlllmowwwllllloo",
    ".owlllmwwwllllllll",
    ".owllllwwlllllllll",
    ".olllllllllllllllm",
    ".omllllllllllllmmm",
    "..ommllllllllmmmmm",
    "...oommmmmmmmmmmoo",
    ".....oooooooooooo.",
];
const DRAGON = [ // 오른쪽을 보는 용 머리
    "...oo..oo......",
    "..owo.owo......",
    "..owwoowwoooo..",
    ".oollllllllwwo.",
    "owolllowllllllo",
    ".oolllowlllmllo",
    "owollllllllllmo",
    ".oolllmoooooooo",
    "..ollmowwowwoo.",
    "...ommmmmmmmmo.",
    "....ooooooooo..",
];
const SNAKE = [ // 오른쪽을 보는 뱀 머리
    "...oooooo...",
    "..owwlllloo.",
    ".owwllwolllo",
    ".owlllooollo",
    ".ollllllllmo",
    "..olllmmmmoo",
    "...oooooo...",
];
const SCALE = [ // 비늘
    ".ooooooo.",
    "owwwlllmo",
    "owwllllmo",
    "owwllllmo",
    "owlllllmo",
    "owlllllmo",
    ".ollllmo.",
    ".ollllmo.",
    "..ollmo..",
    "...omo...",
    "....o....",
];
const SPROUT = [ // 새싹의 떡잎
    ".ooo...ooo.",
    "owwlo.owwlo",
    "owllmollllo",
    ".ollmmmmlo.",
    "..oommmoo..",
];

export const BOOSTS = {
    // 칼춤: 칼 여섯 자루가 몸 둘레를 점점 빠르게 돌다가, 하늘로 솟으며 번쩍
    swordsDance: around(1.16, (d, t, c, front) => {
        const s = c.colors("steel"), g = c.colors("electric"), up = part(t, 0.8, 1.12), flash = t > 0.78 && t < 0.88;
        const pal = flash ? { o: s.o, m: WHITE, l: WHITE, w: WHITE, y: WHITE, Y: WHITE, b: WHITE } : { ...s, y: g.m, Y: g.w, b: c.colors("ground").m };
        orbit(c, front, 6, 1.7 * TAU * part(t, 0, 0.9) ** 1.6 + 0.5, reach(c, 9) * lerp(0.6, 1, ease(part(t, 0, 0.18))), 0.34, (x, y, i) => {
            const rows = SWORD.slice(0, Math.round(SWORD.length * Math.min(1, 0.25 + part(t, i * 0.02, 0.14 + i * 0.02)) * (1 - up ** 2 * 0.9)));
            if (rows.length > 3) d.sprite(rows, x, y - 1 - Math.sin(t * 9 + i * 2) * 1.5 - ease(up) * 13 - (SWORD.length - rows.length) / 2, { pal });
        });
        if (front && t > 0.84) for (const i of [-1, 0, 1]) glint(d, c.x + i * c.r * 0.9, Math.max(roof(c) + (i ? 6 : 3), c.top - 6 - (i ? 0 : 5)), 7 * wave((t - 0.84 - (i + 1) * 0.04) / 0.24), { ...s, l: WHITE });
    }),

    // 그림자분신: 똑같은 모습이 옆으로 갈라져 자리를 바꾸다가 하나로 모임
    doubleTeam: {
        end: 1.12,
        // 진짜도 분신들 사이를 오감
        pose: (t, c) => ({ x: twin(t, c, 0) * c.size }),
        back(d, t, c) {
            const step = Math.floor(t * 15);
            for (const n of [3, 2, 1]) if ((n + step) % 5) stamp(d, c, twin(t, c, n), 0, (q, i, j) => (i + j + step) % 2 ? q : 0);
        },
        draw(d, t, c) {
            if (t > 1.03) rim(d, c, WHITE); // 하나로 합쳐지며 번쩍
        },
    },

    // 작아지기: 두 번에 나눠 쏙 줄어들어 콩콩 뛰다가 원래대로. 점선은 원래 크기
    minimize: {
        end: 1.12,
        pose(t, c) {
            const full = c.dot, small = full > 1 ? 1 : 0.5, mid = Math.max(small, full - 1);
            return { dot: t < 0.12 ? full : t < 0.24 ? mid : t < 0.92 ? small : t < 0.98 ? mid : full, y: t > 0.34 && t < 0.9 ? -Math.round(Math.abs(Math.sin((t - 0.34) / 0.28 * Math.PI)) * 9) : 0 };
        },
        draw(d, t, c) {
            const { p } = c, step = Math.floor(t * 10), mid = (c.top + c.foot) / 2;
            if (t > 0.12 && t < 0.94) rim(d, c, p.w, 1, (i, j) => (i + j + step) % 5 < 3);
            for (const at of [0.03, 0.15]) for (let i = 0; i < 8; i++) { // 안으로 모이는 짧은 선
                const k = (t - at) / 0.2, a = TAU * i / 8 + 0.4, q = lerp(c.r + 13, c.r * 0.7, k), L = 6 * (1 - k * 0.6);
                if (k > 0 && k < 1) dash(d, c.x + Math.cos(a) * q, mid + Math.sin(a) * q, c.x + Math.cos(a) * (q + L), mid + Math.sin(a) * (q + L), 2, p.w, p.o);
            }
            const k = (t - 0.94) / 0.18;
            if (k > 0 && k < 1) for (let i = 0; i < 6; i++) d.sprite(CHIP.normal, c.x + Math.cos(TAU * i / 6 + 0.5) * lerp(c.r * 0.7, c.r + 12, ease(k)), mid + Math.sin(TAU * i / 6 + 0.5) * lerp(c.r * 0.7, c.r + 9, ease(k)));
        },
    },

    // 성장: 양옆에서 새싹이 두 번에 나눠 쑥쑥 자라고, 그때마다 몸도 커짐
    growth: {
        end: 1.2,
        pose: (t, c) => ({ dot: t > 0.2 && t < 0.32 || t > 0.52 && t < 0.74 ? c.dot + 1 : c.dot }),
        draw(d, t, c) {
            const g = c.colors("grass"), tall = 0.4 * pop(part(t, 0.12, 0.34)) + 0.6 * pop(part(t, 0.46, 0.7)), top = grown(c), out = part(t, 0.98, 1.18), far = Math.min(c.r + 7, c.x - 7);
            using(d, g, () => { for (const s of [-1, 1]) {
                const H = (c.r * 1.7 + 3) * tall * (1 - out), x0 = c.x + s * far, y0 = c.foot + 1, at = u => [x0 + s * Math.sin(u * 5) * 2.4, y0 - H * u];
                if (H < 2) continue;
                d.outlined(() => { for (const [x, y] of path(at, () => 1, H)) d.rect(Math.round(x) - 1, Math.round(y), 2, 1, g.m); });
                [0.3, 0.6].forEach((u, i) => { // 번갈아 난 잎
                    const [x, y] = at(u), side = i % 2 ? s : -s, L = 8 * part(tall, 0.3 + i * 0.25, 0.6 + i * 0.3) * (1 - out);
                    petal(d, x, y, side > 0 ? -0.45 : Math.PI + 0.45, L, 2.6, g);
                });
                const [x, y] = at(1);
                d.sprite(H > 9 ? SPROUT : SPROUT.slice(1), x, y - 1, { pal: g });
            } });
            for (const at of [0.2, 0.52]) { // 커질 때 위로 뻗는 선
                const k = (t - at) / 0.26;
                if (k > 0 && k < 1 && top - 9 > roof(c)) for (const i of [-1, 0, 1]) dash(d, c.x + i * c.r * 0.75, top - 3 - ease(k) * 6, c.x + i * c.r * 0.75, top - 3 - ease(k) * 6 - 6 * (1 - k), 2, i ? c.p.l : c.p.w, c.p.o);
            }
        },
    },

    // 멀리짖기: 등 뒤로 보름달이 떠오르고, 입에서 하늘로 울음소리가 퍼짐
    howl: {
        end: 1.24,
        back(d, t, c) {
            const g = c.colors("electric"), up = ease(part(t, 0, 0.3)), R = Math.min(17, c.r + 1) * (1 - ease(part(t, 1.02, 1.22))), x = c.hx - c.face * 7, y = Math.max(roof(c) + R - 1, R + 2, c.top + 1) + (1 - up) * c.r * 1.6;
            if (R < 2) return;
            d.outlined(() => d.disc(x, y, R, g.l), g.o);
            d.disc(x - R * 0.12, y - R * 0.14, R * 0.78, WHITE);
            for (const [a, b, q] of [[0.35, -0.38, 0.2], [-0.5, -0.12, 0.15], [0.5, 0.18, 0.13], [-0.12, -0.62, 0.11]]) d.disc(x + a * R, y + b * R, R * q, g.l);
        },
        draw(d, t, c) {
            const turn = mine(c) ? -0.36 : Math.PI + 0.12, ux = Math.cos(turn), uy = Math.sin(turn);
            for (let i = 0; i < 4; i++) {
                const u = (t - 0.2 - i * 0.17) / 0.46, half = 0.95 * (u > 0.75 ? (1 - u) / 0.25 : 1), r = 4 + u * 11, far = 4 + u * 25;
                if (u < 0 || half < 0.2) continue;
                const at = v => { const a = turn + lerp(-half, half, v); return [c.hx + c.face * 3 + ux * (far - r) + Math.cos(a) * r, c.hy - 1 + uy * (far - r) + Math.sin(a) * r]; };
                tube(d, path(at, v => lerp(1.5, 2.3, u) * lerp(0.6, 1, wave(v)), half * 2 * r), i % 2 ? { ...c.p, m: c.p.l, l: c.p.w } : c.p);
            }
        },
    },

    // 분발: 웅크렸다가 발을 구르며 콧김을 흥! 흥!
    workUp: {
        end: 1.06,
        pose: t => ({ y: t < 0.12 ? 2 : -Math.round((wave((t - 0.12) / 0.26) + wave((t - 0.52) / 0.3) * 1.3) * 8) }),
        draw(d, t, c) {
            const { p } = c, h = c.colors("fire");
            for (const [n, at] of [0.12, 0.52].entries()) {
                const k = (t - at) / 0.42;
                if (k <= 0 || k >= 1) continue;
                const reached = i => 7 + ease(k) * (13 + n * 4) - i * 4.2 * Math.min(1, k * 3), size = i => (3.8 + n * 0.8 - i) * Math.min(1, k * 5) * (1 - k ** 2.2);
                for (const a of [-0.5, 0.5]) puff(d, [0, 1, 2].map(i => [c.hx + c.face * (2 + Math.cos(a) * reached(i)), c.hy + 2 + Math.sin(a) * reached(i) - k * 3, size(i)]), { ...p, m: p.l, l: WHITE });
                for (const i of [-1, 0, 1]) { // 머리 위 힘주기 선
                    const near = mine(c), q = (near ? 3 : 5) + ease(k) * (near ? 3 : 6), a = -Math.PI / 2 + i * 0.55, L = (near ? 5 : 6) * (1 - k);
                    if (L > 1) dash(d, c.hx + Math.cos(a) * q, c.top - 1 + Math.sin(a) * q, c.hx + Math.cos(a) * (q + L), c.top - 1 + Math.sin(a) * (q + L), 2, i ? h.m : h.l, h.o);
                }
                const e = (t - at - 0.26) / 0.26; // 착지할 때 발밑 먼지
                if (e > 0 && e < 1) for (const s of [-1, 1]) puff(d, [[c.x + s * (c.r * 0.6 + ease(e) * 10), c.foot - 1 - e * 3, 4.2 * (1 - e)], [c.x + s * (c.r * 0.4 + ease(e) * 5), c.foot - 1, 3 * (1 - e)]], p);
            }
        },
    },

    // 각지기: 둥근 공이 탁! 네모가 되고, 탁! 뾰족한 보석이 됨 (3세대 연출)
    sharpen: {
        end: 1.12,
        draw(d, t, c) {
            const { p } = c, far = Math.min(c.r + 9, c.x - 7), spots = mine(c) ? [[-far, 7], [-far * 0.9, -13], [c.r + 8, 30 - c.y]] : [[-far, 1], [0, c.top - c.y - 9], [far, 1]];
            spots.forEach(([ox, oy], i) => {
                const s = t - i * 0.05, x = Math.round(c.x + ox), y = Math.round(c.y + oy + Math.sin(s * 7) * 1.2), out = part(s, 0.9, 1.02), size = 6.4 * pop(part(s, 0, 0.16)) * (1 - out);
                if (size < 1.5) return;
                if (s < 0.3) ball(d, x, y, size, p);
                else if (s < 0.58) block(d, x, y, size * (s < 0.36 ? 1.2 : 1), p);
                else gem(d, x, y, size * (s < 0.64 ? 1.25 : 1.05), c.colors("ice"));
                for (const at of [0.3, 0.58]) { // 깎여 나간 조각
                    const k = (s - at) / 0.24;
                    if (k > 0 && k < 1) for (let j = 0; j < 5; j++) {
                        const a = TAU * (j + rnd(j + i * 5) * 0.5) / 5, q = lerp(9, 17, ease(k)), n = k < 0.55 ? 2 : 1;
                        d.outlined(() => d.rect(Math.round(x + Math.cos(a) * q), Math.round(y + Math.sin(a) * q + k * k * 5), n, n, j % 2 ? p.w : p.l));
                    }
                }
                glint(d, x + 4, y - 6, 6 * wave((s - 0.68) / 0.22), c.colors("ice"));
            });
        },
    },

    // 볼가득넣기: 나무열매 셋이 차례로 입에 쏙쏙, 삼킬 때마다 몸이 빵빵해짐
    stuffCheeks: {
        end: 1.24,
        pose: (t, c) => ({ dot: [0.28, 0.5, 0.72].some((at, i) => t > at && t < at + 0.09 + (i === 2 ? 0.17 : 0)) ? c.dot + 1 : c.dot }),
        draw(d, t, c) {
            const g = c.colors("grass"), mx = c.hx + c.face * 4, my = c.hy + 2;
            ["water", "electric", "fire"].forEach((type, i) => {
                const k = (t - i * 0.22) / 0.28, side = i % 2 ? -1 : 1, crumb = (k - 1) / 0.9;
                if (k > 0 && k < 1) d.sprite(BERRY, lerp(c.hx + c.face * 26 * (i === 1 ? 0.55 : 1), mx, k), lerp(c.top - 4, my, k * k) - Math.sin(k * Math.PI) * 9, { pal: { ...c.colors(type), g: g.m, G: g.l }, flip: side < 0 });
                else if (crumb > 0 && crumb < 1) for (let j = 0; j < 5; j++) { // 부스러기
                    const x = mx + (j - 2) * 3.4 * (0.5 + crumb), y = my - Math.sin(crumb * Math.PI) * (5 + j % 2 * 4) + crumb * crumb * 11, q = c.colors(type);
                    d.outlined(() => d.rect(Math.round(x), Math.round(y), crumb < 0.6 ? 2 : 1, crumb < 0.6 ? 2 : 1, j % 2 ? q.l : q.m), q.o);
                }
            });
            const k = (t - 0.84) / 0.34;
            if (k > 0 && k < 1) d.sprite(CHIP.fairy, c.hx - c.face * 7, Math.max(roof(c) + 4, c.top - 3 - ease(k) * 8), { pal: c.colors("fairy") });
        },
    },

    // 나비춤: 나비 떼가 빛나는 가루를 뿌리며 몸을 감고 날아오름
    quiverDance: around(1.24, (d, t, c, front) => {
        const wings = [c.p, c.colors("fairy"), c.colors("electric")], R = reach(c, 8);
        for (let i = 0; i < 9; i++) {
            const k = (t - i * 0.055) / 0.76, a = i * 2.2 + k * 5.4, z = Math.sin(a);
            if (k <= 0 || k >= 1 || z >= 0 !== front) continue;
            const x = c.x + Math.cos(a) * R * lerp(0.75, 1.05, wave(k)), y = lerp(c.foot - 5, c.top - 9, k) + z * R * 0.26 + Math.sin(t * 13 + i) * 1.4, shut = Math.floor(t * 13 + i * 1.3) % 3 === 0;
            for (let j = 1; j < 4; j++) { // 뒤에 남는 가루
                const b = a - j * 0.24, q = [c.x + Math.cos(b) * R * lerp(0.75, 1.05, wave(k)), y + j * 2.6 + rnd(i + j) * 2];
                if ((j + i + Math.floor(t * 14)) % 3) d.outlined(() => d.rect(Math.round(q[0]), Math.round(q[1]), j < 3 ? 2 : 1, j < 3 ? 2 : 1, WHITE), wings[i % 3].m);
            }
            if (k < 0.92) d.sprite(shut ? SHUT : CHIP.bug, x, y, { pal: wings[i % 3] });
            else d.outlined(() => d.disc(x, y, 1.6, wings[i % 3].l), wings[i % 3].o);
        }
        if (front && t > 0.86) for (let i = 0; i < 4; i++) glint(d, c.x + [-0.9, 0.95, -0.3, 0.5][i] * c.r, c.y + [-0.5, -0.2, 0.55, -1][i] * c.r, 5.5 * wave((t - 0.86 - i * 0.05) / 0.22), { ...c.p, l: c.p.w });
    }),

    // 반딧불: 반딧불이가 깜빡이며 모여들고, 꼬리의 등불이 세 번에 걸쳐 점점 크게 켜짐
    tailGlow: around(1.26, (d, t, c, front) => {
        const { p } = c, x = c.x - c.face * (c.r * 0.7 + 3), y = c.y + c.r * 0.3, out = part(t, 1.08, 1.24);
        const size = (3.2 * pop(part(t, 0.1, 0.26)) + 2.2 * pop(part(t, 0.38, 0.54)) + 2.8 * pop(part(t, 0.66, 0.84))) * (1 - out ** 2);
        if (!front) for (const [n, at] of [0.1, 0.38, 0.66].entries()) { // 켜질 때마다 포켓몬 뒤로 퍼지는 빛 고리
            const k = (t - at) / 0.4;
            if (k > 0 && k < 1) tube(d, hoop(x, y, lerp(6, 16 + n * 6, ease(k)), lerp(2.6, 0.9, k)), { ...p, m: p.l, l: p.w, o: p.m });
        }
        for (let i = 0; i < 11; i++) { // 반딧불이: 둥둥 떠다니며 켜졌다 꺼졌다
            const a = i * 2.4 + t * (i % 2 ? 0.9 : -0.7), far = 0.72 + rnd(i) * 0.42, k = part(t, i * 0.03, 0.16 + i * 0.03) * (1 - part(t, 1, 1.2)), on = Math.sin(t * 9 + i * 1.9) > -0.25;
            const px = c.x + Math.cos(a) * (c.r + 14) * far, py = c.y - 5 + Math.sin(a) * (c.r + 3) * far + Math.sin(t * 5 + i) * 2;
            if (k < 0.3 || Math.sin(a) >= 0 !== front) continue;
            if (!on) { d.rect(Math.round(px) - 1, Math.round(py) - 1, 2, 2, p.m); continue; }
            d.outlined(() => d.disc(px, py, 2, p.w), p.m);
            d.px(px, py, WHITE);
        }
        if (!front || size < 1.2) return;
        d.outlined(() => d.disc(x, y, size, p.m));
        d.disc(x, y, size * 0.84, p.l);
        d.disc(x, y, size * 0.64, p.w);
        d.disc(x, y, size * 0.36, WHITE);
    }),

    // 고속이동: 몸이 휙휙 돌아다니며 분홍 잔상을 남기고, 바람 줄기가 스쳐 감
    agility: {
        end: 1.02,
        pose(t, c) {
            const k = part(t, 0.02, 0.92), a = 3 * TAU * k ** 1.25, A = Math.min(15, c.x * 0.5) * c.size * wave(k) ** 0.6;
            return { x: Math.round(Math.sin(a) * A), y: Math.round((Math.cos(a) - 1) * A * 0.2) };
        },
        back(d, t, c) {
            for (let n = 4; n > 0; n--) {
                const q = c.pose(t - n * 0.034), now = c.pose(t);
                if (t - n * 0.034 < 0 || Math.abs(q.x - now.x) < 6) continue;
                stamp(d, c, q.x / c.size, q.y / c.size, (color, i, j) => (i + j) % 2 && n > 2 ? 0 : tone(color, n > 1 ? { ...c.p, o: c.p.m, m: c.p.l } : c.p));
            }
        },
        draw(d, t, c) {
            for (let i = 0; i < 6; i++) { // 바람 줄기: 가운데가 굵은 가로줄
                const k = (t - i * 0.13) / 0.3, way = i % 2 ? -1 : 1, L = 24 * wave(k) ** 0.7, x = c.x + way * lerp(-c.r - 22, c.r + 22, k), y = Math.round(c.y + [-0.9, 0.7, -0.2, 1, -1.2, 0.3][i] * c.r);
                if (k > 0 && k < 1 && L > 3) d.outlined(() => { d.rect(Math.round(x - L / 2), y, Math.round(L), 1, c.p.w); d.rect(Math.round(x - L / 3), y + 1, Math.round(L * 0.66), 1, c.p.w); }, c.p.m);
            }
        },
    },

    // 망각술: 생각 풍선에 물음표가 떠서 갸웃거리다가, 뿅 터지고 하얗게 잊어버림
    amnesia: {
        end: 1.26,
        pose: t => ({ x: t > 0.3 && t < 0.86 ? Math.round(Math.sin((t - 0.3) * 11) * 2) : 0 }),
        draw(d, t, c) {
            const { p } = c, m = mine(c), cloud = { o: p.o, m: p.l, l: WHITE, w: WHITE };
            const x = m ? Math.max(c.hx + 15, c.x + 20) : c.hx + 9 + Math.max(0, 20 - c.top) * 0.9, y = m ? 30 : Math.max(12, c.top - 10);
            const big = pop(part(t, 0.16, 0.36)) * (m ? 0.88 : 1), k = (t - 0.92) / 0.3; // 풍선이 부푼 정도, 터진 뒤(0부터)
            if (k < 0) for (const [u, r, at] of [[0.3, 1.8, 0], [0.66, 2.8, 0.08]]) { // 머리와 풍선을 잇는 작은 방울
                const q = r * pop(part(t, at, at + 0.14));
                if (q > 0.8) ball(d, m ? x - 17 + u * 7 : lerp(c.hx + 2, x, u), m ? y + 15 - u * 6 : lerp(c.hy - 6, y, u), q, cloud);
            }
            if (k < 0 && big > 0.1) {
                puff(d, [[-9, 1, 6], [9, 1, 6], [-4, -4, 6.6], [4.5, -4.4, 6.6], [-4, 4, 6], [4, 4.4, 6], [0, 0, 7]].map(([a, b, r]) => [x + a * big, y + b * big, r * big + Math.sin(t * 8 + a) * 0.35]), cloud);
                const q = pop(part(t, 0.34, 0.48));
                if (q > 0.3) d.outlined(() => d.sprite(QUESTION, x + Math.round(Math.sin((t - 0.34) * 11) * 2), y + (q < 0.9 ? 1 : 0), { pal: { m: p.m } }));
                return;
            }
            if (k < 1) for (let i = 0; i < 8; i++) { const a = TAU * i / 8 + 0.2, q = lerp(9, 17, ease(k)); ball(d, x + Math.cos(a) * q, y + Math.sin(a) * q * 0.75, 3.2 * (1 - k ** 1.5), cloud); }
            if (k > 0.1 && k < 1) for (let i = -1; i < 2; i++) if (k > 0.2 + (i + 1) * 0.14) d.outlined(() => d.rect(Math.round(x + i * 6) - 1, Math.round(y), 2, 2, WHITE), p.m); // …
        },
    },

    // 명상: 고요한 물 위에 물방울이 똑 떨어지고, 발밑에서 잔물결이 천천히 퍼짐
    calmMind: around(1.36, (d, t, c, front) => {
        const { p } = c, x = c.x, y = c.foot - 3, drop = t / 0.3;
        for (const at of [0.3, 0.5, 0.7]) {
            const k = (t - at) / 0.64, r = lerp(5, c.r + 19, smooth(clamp(k)) * 0.55 + clamp(k) * 0.45);
            if (k > 0 && k < 1) tube(d, hoop(x, y, r, lerp(2.3, 0.9, k), { flat: 0.34 }).filter(q => q[1] >= y === front), { ...p, m: p.l, l: p.w });
        }
        if (!front) return;
        if (drop < 1) { const Y = lerp(roof(c) - 3, c.foot - 4, drop ** 1.7); d.sprite(CHIP.water, x, Y, { pal: { ...p, m: p.l, l: p.w } }); }
        const k = (t - 0.3) / 0.34; // 수면에 닿아 퐁
        if (k > 0 && k < 1) for (const s of [-1, 0, 1]) ball(d, x + s * lerp(2, 10, ease(k)), c.foot - 3 - Math.sin(k * Math.PI) * (s ? 8 : 13), 2.5 * (1 - k * k), { ...p, m: p.l, l: p.w });
        glint(d, c.hx, c.hy - 5, 7 * wave((t - 0.84) / 0.3), { ...p, l: p.w });
    }),

    // 요가포즈: 발밑에 연꽃이 피고, 빛 구슬 둘이 양옆에서 천천히 올라 머리 위에서 만나면 둥근 후광이 켜짐
    meditate: around(1.36, (d, t, c, front) => {
        const { p } = c, out = ease(part(t, 1.16, 1.34)), open = pop(part(t, 0, 0.36)) * (1 - out), y = c.foot + 2, L = c.r * 0.85 + 5, up = -Math.PI / 2;
        if (!front) {
            const halo = pop(part(t, 0.8, 1)) * (1 - out), R = (c.r * 0.78 + 3) * halo;
            if (R > 3) tube(d, hoop(c.hx, c.hy - 2, R + 1, 1.9), { ...p, l: p.w });
            for (const s of [-1, 1]) petal(d, c.x + s * 3, y - 2, up + s * lerp(0.2, 0.86, Math.min(1, open)), L * 1.1 * open, 5, p);
            return;
        }
        for (const [far, long, core] of [[1.36, 1, p.l], [0.92, 0.84, p.w], [0.46, 0.66, p.w], [0, 0.56, WHITE]]) // 바깥 꽃잎부터: 벌어진 정도, 길이, 속 색
            for (const s of far ? [-1, 1] : [1]) petal(d, c.x + s * far * 3, y, up + s * far * Math.min(1, open), L * long * open, 4.4, p, core);
        const k = part(t, 0.3, 0.8), R = c.r + 7, mid = (c.top + c.foot) / 2 - 2, H = Math.min(R, mid - roof(c) - 4);
        if (k > 0 && k < 1) for (const s of [-1, 1]) for (let j = 2; j >= 0; j--) { // 꼬리 달린 구슬: 반원을 그리며 머리 위로
            const q = smooth(clamp(k - j * 0.07)), a = Math.PI / 2 - s * lerp(0.5, Math.PI, q);
            ball(d, c.x + Math.cos(a) * Math.min(R, c.x - 4), mid + Math.sin(a) * H, (3.3 - j * 0.9) * Math.min(1, k * 8), { ...p, l: p.w, w: WHITE });
        }
        glint(d, c.x, mid - H, 9 * wave((t - 0.76) / 0.24), { ...p, l: WHITE });
    }),

    // 똬리틀기: 뱀 한 마리가 발밑에서부터 몸을 두 바퀴 감아 오르고, 혀를 날름거리며 꽉 조임
    coil: around(1.3, (d, t, c, front) => {
        const { p } = c, tight = wave(part(t, 0.6, 0.76)) + wave(part(t, 0.8, 0.96)), head = smooth(part(t, 0, 0.56)), tail = part(t, 1, 1.28); // 조이는 정도, 뱀의 머리와 꼬리가 있는 곳
        const R = reach(c, 5) - tight * 3.2, H = clamp((c.foot - c.top) * 0.62, 12, 24), n = 120, start = c.face > 0 ? 0.6 : Math.PI - 0.6;
        const at = u => { const a = start + c.face * u * 2.1 * TAU; return [c.x + Math.cos(a) * R, c.foot - 3 - u * H + Math.sin(a) * R * 0.24, Math.sin(a), a]; };
        let run = [];
        const flush = () => {
            if (run.length > 1) {
                tube(d, run, p, false);
                for (const [x, y, q, i] of run) if (i % 7 < 2 && q > 2) d.rect(Math.round(x) - 1, Math.round(y - q * 0.5), 2, Math.round(q), p.w); // 줄무늬
            }
            run = [];
        };
        for (let i = 0; i <= n; i++) {
            const u = i / n, [x, y, z] = at(u);
            if (u < tail || u > head || z >= 0 !== front) { flush(); continue; }
            run.push([x, y, lerp(1.2, 3.1, clamp((u - tail) * 5)) * (1 - tail * 0.3), i]);
        }
        flush();
        const [x, y, z, a] = at(head), way = -Math.sin(a) * c.face;
        if (tail < 0.98 && z >= 0 === front) {
            const s = way < 0 ? -1 : 1, X = Math.round(x + s * 2), Y = Math.round(y - 1), red = c.colors("fire").m;
            if (Math.floor(t * 9) % 3 === 0) { d.rect(s > 0 ? X + 6 : X - 9, Y + 1, 3, 1, red); d.px(X + s * 9 - (s < 0 ? 1 : 0), Y, red); d.px(X + s * 9 - (s < 0 ? 1 : 0), Y + 2, red); } // 혀
            d.sprite(SNAKE, X, Y, { flip: s < 0 });
        }
        if (front && tight > 0.5) for (const s of [-1, 1]) for (const Y of [-0.5, 0.35]) dash(d, c.x + s * (R + 7), c.y + Y * c.r, c.x + s * (R + 12), c.y + Y * c.r + Y * 4, 2, p.w, p.o);
    }),

    // 나쁜음모: 등 뒤로 시커먼 그림자 악동이 떠올라 눈을 번뜩이며 씨익 웃음
    nastyPlot: {
        end: 1.3,
        back(d, t, c) {
            const come = ease(part(t, 0, 0.3)), out = ease(part(t, 1.08, 1.28)), m = mine(c), v = c.colors("poison"), dark = 0xff2c1c26; // 0xAABBGGRR
            const R = (m ? 8.6 : clamp((c.top - 2) / 2.4, 8, 15)) * lerp(0.4, 1, come) * (1 - out), laugh = t > 0.56 && t < 1.04 ? Math.floor(t * 18) % 2 : 0, low = c.foot - 2;
            if (R < 2) return;
            const x = m ? lerp(c.x + 4, Math.max(c.hx + 11, c.x + Math.min(c.r, 15) + 6), come * (1 - out)) : c.hx + 2 + Math.max(0, 22 - c.top) * 0.8;
            const y = (m ? 33 : Math.max(R * 1.3, c.top - 1 - R * 0.6)) + (1 - come) * c.r * (m ? 1 : 1.4) + out * c.r - laugh;
            const lean = u => m ? lerp(x, c.x + 2, smooth(u)) : x; // 내 쪽은 머리 위가 가려지므로 어깨 너머로 몸을 기울여 내다봄
            d.outlined(() => {
                d.disc(x, y, R, dark);
                for (const s of [-1, 1]) { // 휜 뿔
                    for (const [X, Y, q] of path(u => [x + s * R * (0.52 + 0.62 * u - 0.12 * u * u), y - R * (0.62 + 0.3 * u + 0.62 * u * u)], u => lerp(R * 0.3, 0.7, u), R)) d.disc(X, Y, q, dark);
                }
                for (let Y = Math.floor(y); Y < low; Y++) { // 아래로 갈수록 퍼지며 일렁이는 몸
                    const u = (Y - y) / Math.max(1, low - y), half = R * (0.8 + 0.42 * smooth(u)) + Math.sin(Y * 0.7 + t * 9) * 1.1 * u;
                    d.rect(Math.round(lean(u) - half), Y, Math.round(half * 2), 1, dark);
                }
                for (let i = -2; i <= 2; i++) d.disc(lean(1) + i * R * 0.5, low, R * 0.3 + Math.sin(t * 8 + i * 2) * 0.8, dark);
            }, v.m);
            const eye = part(t, 0.32, 0.42), grin = ease(part(t, 0.44, 0.62)), W = R * 0.72 * grin, blink = t > 0.8 && t < 0.86;
            if (eye > 0 && !blink) for (const s of [-1, 1])
                d.poly([[x + s * R * 0.82, y - R * (0.2 + 0.42 * eye)], [x + s * R * 0.14, y - R * 0.1], [x + s * R * 0.34, y + R * 0.08], [x + s * R * 0.72, y - R * 0.04]], t < 0.46 ? WHITE : v.w);
            if (W > 2) { // 톱니 웃음
                const lip = (v, k) => [x + lerp(-W, W, v), y + R * 0.2 + (1 - (v * 2 - 1) ** 2) * R * k - R * 0.1 * Math.abs(v * 2 - 1)], up = [], down = [];
                for (let i = 0; i <= 12; i++) { up.push(lip(i / 12, 0.12)); down.push(lip(i / 12, 0.46)); }
                d.poly([...up, ...down.reverse()], WHITE);
                for (let i = 2; i < 11; i += 2) { const [X, Y] = lip(i / 12, 0.12), [, Z] = lip(i / 12, 0.46); d.line(Math.round(X), Y, Math.round(X), Z, 1, dark); }
            }
        },
        draw(d, t, c) {
            for (let i = 0; i < 6; i++) { // 머리에서 스멀스멀 피어오르는 나쁜 생각
                const k = (t - 0.04 - i * 0.15) / 0.36, s = i % 2 && !mine(c) ? 1 : -1;
                const x = (mine(c) ? c.x : c.hx) + s * (c.r * 0.75 + rnd(i) * 5 - (mine(c) ? i % 2 * 9 : 0)) + Math.sin(k * 6 + i) * 1.6;
                if (k > 0 && k < 1) ball(d, x, c.top + 8 - k * 15, (1.8 + rnd(i + 3) * 1.2) * wave(k * 0.86 + 0.14), c.colors("poison"));
            }
        },
    },

    // 손톱갈기: 통나무를 벅! 벅! 긁어 손톱자국을 내다가, 날이 선 손톱으로 싹둑 베어 버림
    honeClaws: {
        end: 1.26,
        pose(t, c) { const at = [0.2, 0.42, 0.66].find(at => t >= at - 0.04 && t < at + 0.16); return { x: at === undefined ? 0 : Math.round(wave((t - at + 0.04) / 0.2) * 5) * c.face }; },
        back(d, t, c) {
            const H = Math.round(clamp(c.r * 1.7, 20, 28)), X = Math.round(c.x + c.face * (c.r + 9)), low = stumpFoot(c, H), y0 = Math.round(low - H * pop(part(t, 0, 0.16))), k = part(t, 0.72, 1.1);
            if (t > 1.1) return;
            const marks = [[0.2, 4, 1], [0.42, 13, -1]].map(([at, y, way]) => [part(t, at, at + 0.08), y, way * c.face]), edge = i => 11 - i * 0.7 * c.face; // 베인 자리
            if (t < 0.72) return log(d, X, y0, H, marks);
            log(d, X, y0 + ease(part(t, 0.92, 1.1)) * H, H, marks, (i, j) => j > edge(i), low + 1);
            log(d, X + c.face * ease(k) * 13, y0 - wave(Math.min(1, k * 1.6)) * 4 + k * k * 26, H, marks, (i, j) => j < edge(i) - 1, low + 2); // 윗동이 미끄러져 떨어짐
        },
        draw(d, t, c) {
            const wood = c.colors("ground"), H = clamp(c.r * 1.7, 20, 28), X = c.x + c.face * (c.r + 9), y0 = stumpFoot(c, H) - H;
            for (const [n, [at, y, way]] of [[0.2, 7, 1], [0.42, 16, -1], [0.66, 11, 1]].entries()) {
                const k = (t - at) / (n < 2 ? 0.13 : 0.18), L = n < 2 ? 12 : 17, s = way * c.face;
                if (k > 0 && k < 1) for (const i of [-1, 0, 1]) { // 손톱이 지나간 자리: 가운데가 굵은 흰 줄 셋
                    const from = clamp(k * 2 - 1), to = clamp(k * 2), pt = u => [X + s * lerp(-L, L, u) * 0.8, y0 + y + i * 4.4 + lerp(-L, L, u) * 0.5 * (n < 2 ? 1 : -1)];
                    d.outlined(() => { for (const [x, y, q] of path(pt, u => u < from || u > to ? 0 : lerp(0.5, n < 2 ? 1.4 : 1.9, wave(u)), L * 2)) if (q) d.disc(x, y, q, WHITE); }, c.p.o);
                }
                for (let i = 0; i < 6; i++) { // 튀는 나뭇조각
                    const u = (t - at - 0.03 - i % 3 * 0.02) / 0.36, w = i % 2 ? 1 : -1, L = u < 0.6 ? 2 : 1;
                    if (u <= 0 || u >= 1) continue;
                    const x = Math.round(X + w * (5 + u * (5 + (i >> 1) * 6))), Y = Math.round(y0 + y - Math.sin(u * Math.PI) * [14, 9, 4][(i + n) % 3] + (u * u - 0.2) * 11);
                    const [a, b] = [[1, 0], [1, 1], [0, 1], [1, -1]][(i + Math.floor(u * 5)) % 4]; // 길쭉한 조각이 빙글빙글
                    d.outlined(() => d.line(x - L * a, Y - L * b, x + L * a, Y + L * b, 1, i % 3 ? wood.w : wood.l), wood.o);
                }
            }
            for (const i of [-1, 0, 1]) glint(d, c.x + c.face * (c.r * 0.75 + i * 5.5), c.y + (mine(c) ? -6 : 1) - i * 1.5, 7.5 * wave((t - 0.9 - (i + 1) * 0.07) / 0.2), { ...c.colors("steel"), l: WHITE }); // 날카로워진 손톱
        },
    },

    // 일구기: 발밑 흙이 한쪽 끝에서부터 불룩불룩 솟고, 흙덩이가 튀고, 두둑마다 새싹이 쏙
    rototiller: {
        end: 1.22,
        pose: t => ({ y: t > 0.06 && t < 0.5 ? Math.floor(t * 20) % 2 * -1 : 0 }),
        draw(d, t, c) {
            const { p } = c, g = c.colors("grass"), n = 7, out = ease(part(t, 1.04, 1.2)), from = Math.max(3, c.x - c.r - 11), to = c.x + c.r + 11;
            for (let i = 0; i < n; i++) {
                const u = c.face > 0 ? i : n - 1 - i, s = t - u * 0.07, x = lerp(from, to, i / (n - 1)), y = c.foot + 2 + (i % 2), q = pop(part(s, 0, 0.16)) * (1 - out), k = s / 0.42;
                if (q > 0.1) {
                    const up = pop(part(s, 0.34, 0.5)) * (1 - out); // 새싹
                    if (up > 0.3) { const Y = y - 5 - 5 * up; d.outlined(() => d.rect(Math.round(x) - 1, Math.round(Y) + 1, 2, 5, g.m), g.o); if (i % 2 || up > 0.9) d.sprite(SPROUT.slice(up > 0.9 ? 0 : 1), x, Y - 1, { pal: g }); }
                    d.outlined(() => { d.disc(x, y, 5.4 * q, p.m); d.disc(x - 3, y + 1, 4 * q, p.m); d.disc(x + 3, y + 1, 4 * q, p.m); });
                    d.disc(x - 1, y - 1.4 * q, 3.2 * q, p.l);
                    if (q > 0.8) { d.rect(Math.round(x) - 2, Math.round(y - 3.6 * q), 3, 1, p.w); d.px(x + 2, y + 1, p.o); d.px(x - 4, y + 1, p.o); }
                }
                if (k > 0 && k < 1) for (const w of [-1, 1]) d.sprite(ROCK_SMALL, x + w * (3 + k * 8), y - 4 - Math.sin(k * Math.PI) * (15 + rnd(i) * 7) + k * 3, { flip: w < 0, pal: { ...p, w: p.l } }); // 튀는 흙덩이
            }
        },
    },

    // 벌크업: 등 뒤에서 우람한 팔이 불끈! 불끈! 솟고, 몸이 부풀며 김을 뿜음
    bulkUp: {
        end: 1.24,
        pose: (t, c) => ({ dot: t > 0.24 && t < 0.4 || t > 0.6 && t < 0.92 ? c.dot + 1 : c.dot }),
        back(d, t, c) {
            const k = pop(part(t, 0.06, 0.26)), big = t > 0.6 && t < 1.06, out = ease(part(t, 1.06, 1.22)), slide = (1 - Math.min(1, k) + out) * 16, shake = big && t < 0.92 ? Math.floor(t * 20) % 2 : 0;
            if (k <= 0 || out >= 1) return;
            for (const s of [-1, 1]) {
                const x = c.x + s * (c.r * 0.62 + 11 + (big ? 3 : 0) - slide), y = c.y - 6 - (big ? 3 : 0) + shake;
                if (!big) d.sprite(ARM, x, y, { flip: s > 0 });
                else bigSprite(d, ARM, x, y, s > 0, c.p); // 두 번째에는 더 크게
            }
        },
        draw(d, t, c) {
            const { p } = c;
            for (const at of [0.24, 0.6]) {
                const k = (t - at) / 0.4;
                if (k <= 0 || k >= 1) continue;
                for (const s of [-1, 1]) {
                    const x = c.hx + s * (c.r * 0.55 + 3 + ease(k) * 5), y = c.top + (mine(c) ? 5 - ease(k) * 8 : 3 - ease(k) * 14), q = Math.min(1, k * 4) * (1 - k ** 2.4);
                    puff(d, [[0, 0, 3.6], [-3.2, 1.2, 2.5], [3.2, 1.2, 2.5]].map(([a, b, r]) => [x + a * q, y + b * q, r * q]), { ...p, m: p.l, l: WHITE });
                }
            }
        },
    },

    // 배수의진: 등 뒤로 물결이 솟아 물러설 곳이 없고, 발을 쾅 구르며 투지가 타오름
    noRetreat: {
        end: 1.36,
        pose: t => ({ y: t > 0.42 && t < 0.62 ? -Math.round(wave((t - 0.42) / 0.2) * 9) : 0 }),
        back(d, t, c) {
            const p = c.colors("water"), up = ease(part(t, 0, 0.34)) * (1 - smooth(part(t, 1.12, 1.34)));
            [[1.75, 24, 0.23, 1], [1.05, 19, 0.29, -1]].forEach(([h, wide, f, way], n) => { // 뒤쪽 높은 물결, 앞쪽 낮은 물결
                const H = c.r * h * up * (1 + Math.sin(t * 6 + n) * 0.04), W = c.r + wide - 8, top = x => c.foot - 2 - H * Math.cos(clamp(Math.abs(x) / W) * Math.PI / 2) ** 0.45 - Math.abs(Math.sin(x * f + t * 7 * way + n)) * 4 * up;
                if (H < 2) return;
                d.outlined(() => { for (let x = -Math.floor(W); x <= W; x++) d.rect(Math.round(c.x + x), Math.round(top(x)), 1, Math.max(1, Math.round(c.foot - 1 - top(x))), p.m); }, p.o);
                for (let x = -Math.floor(W) + 1; x < W; x++) { // 물마루는 희고 그 아래는 밝게
                    const y = Math.round(top(x)), left = c.foot - 2 - y;
                    if (left > 1) d.rect(Math.round(c.x + x), y, 1, Math.min(2, left), p.w);
                    if (left > 4) d.rect(Math.round(c.x + x), y + 2, 1, Math.min(n ? 4 : 5, left - 3), p.l);
                }
            });
            const q = c.p, T = [], tall = c.foot - c.top + 9; // 몸 뒤에서 타오르는 투지
            for (let i = -2; i <= 2; i++) {
                const k = pop(part(t, 0.62 + Math.abs(i) * 0.03, 0.8)) * (1 - ease(part(t, 1.08, 1.26))), h = tall * [1, 0.86, 0.6][Math.abs(i)] * k * (0.9 + 0.2 * rnd(i + 5 + Math.floor(t * 14) * 7));
                if (h > 3) T.push([c.x + i * c.r * 0.5, c.foot, c.r * 0.75, h, t * 15 + i * 2]);
            }
            d.outlined(() => T.forEach(a => flame(d, ...a, q.m)), q.o);
            T.forEach(([x, y, w, h, a]) => h > 6 && flame(d, x, y - 1, w * 0.62, h * 0.7, a, q.l));
            T.forEach(([x, y, w, h, a]) => h > 11 && flame(d, x, y - 1, w * 0.32, h * 0.44, a, WHITE));
        },
        draw(d, t, c) {
            const { p } = c, s = t - 0.62, k = s / 0.34, dust = c.colors("normal"); // 발을 쾅
            const cloud = (w, i) => [c.x + w * (c.r * 0.6 + ease(k) * (17 - i * 5)), c.foot - 1 - (i % 2) * 2 - k * 3, (3.9 - i * 0.6) * (1 - k * k)]; // 발 구른 먼지
            if (k > 0 && k < 1) for (const w of [-1, 1]) using(d, dust, () => puff(d, [0, 1, 2, 3].map(i => cloud(w, i)), dust));
            if (s > 0 && s < 0.12) d.outlined(() => d.poly(starPoints(Math.round(c.x), Math.round(c.foot), 13, 0.4, 8), p.w));
        },
    },

    // 록커트: 광택이 몸을 두 번 훑고 지나가며 돌가루가 떨어지고, 모서리마다 반짝
    rockPolish: {
        end: 1.16,
        draw(d, t, c) {
            const [x0, y0, x1, y1] = c.box, far = x1 - x0 + (y1 - y0) * 0.6;
            for (const at of [0.04, 0.4]) {
                const k = (t - at) / 0.36, sweep = lerp(-7, far + 7, k);
                if (k > 0 && k < 1) stamp(d, c, 0, 0, (q, i, j) => { const v = Math.abs((i - x0) + (j - y0) * 0.6 - sweep); return v < 1.8 ? WHITE : v < 4.2 ? paler(q, 0.62) : v < 6.4 ? paler(q, 0.3) : 0; });
                for (let i = 0; i < 4; i++) { // 쓸려 나간 돌가루
                    const u = (t - at - 0.06 - i * 0.07) / 0.34, x = lerp(x0 + 1, x1 + 1, i / 3) + (i - 1) * 3 * u, n = u < 0.6 ? 3 : 2;
                    if (u > 0 && u < 1) d.outlined(() => d.rect(Math.round(x), Math.round(lerp(c.y + 3, c.foot + 1, u * u) - wave(u) * 5), n, n - 1, c.p.l));
                }
            }
            [[-0.85, -0.75, 9], [0.95, -0.35, 8], [-0.55, 0.6, 7], [0.5, -1.05, 10]].forEach(([a, b, q], i) => glint(d, c.x + a * c.r, c.y + b * c.r, q * wave((t - 0.72 - i * 0.07) / 0.26), { ...c.p, l: c.p.w, w: WHITE }));
            if (t > 0.74 && t < 0.82) stamp(d, c, 0, 0, q => paler(q, 0.45)); // 다 닦이고 온몸이 반짝
        },
    },

    // 충전: 양옆에서 전기가 흘러들고 몸 테두리가 찌릿찌릿, 마지막에 전기를 가득 머금음
    chargeUp: {
        end: 1.2,
        draw(d, t, c) {
            const { p } = c, step = Math.floor(t * 15), full = t > 0.72;
            if (t < 0.74) for (const [i, a] of [Math.PI, 0, -Math.PI * 0.72, -Math.PI * 0.28].entries()) {
                if ((step + i) % 3 === 2) continue;
                const u = part(t, i * 0.06, 0.16 + i * 0.06), x0 = c.x + Math.cos(a) * (c.r + 24), y0 = c.y + Math.sin(a) * (c.r + 18);
                bolt(d, x0, y0, lerp(x0, c.x + Math.cos(a) * c.r * 0.7, u), lerp(y0, c.y + Math.sin(a) * c.r * 0.65, u), 3, p, step * 3 + i);
            }
            if (t > 0.22 && t < 1.08) { rim(d, c, step % 2 ? p.w : p.l, 1); if (full || step % 3 === 0) rim(d, c, p.m, 2, (i, j) => (i * 3 + j * 5 + step * 7) % 4 > 0); }
            for (let i = 0; i < 5; i++) { // 몸 둘레의 정전기
                const at = 0.34 + i * 0.13, k = (t - at) / 0.22, a = i * 2.5 + 0.6;
                if (k > 0 && k < 1) d.sprite(CHIP.electric, c.x + Math.cos(a) * (c.r + 5), c.y + Math.sin(a) * (c.r + 2), { flip: i % 2 > 0 });
            }
            const k = (t - 0.74) / 0.32;
            if (k > 0 && k < 1) {
                d.outlined(() => d.ring(c.x, c.y, lerp(c.r * 0.8, c.r + 13, ease(k)), 2 * (1 - k) + 1, k < 0.4 ? WHITE : p.l), p.o);
                for (let i = 0; i < 8; i++) {
                    const a = TAU * i / 8 + 0.39, q = lerp(c.r + 6, c.r + 16, ease(k)), L = 6 * (1 - k);
                    if (L > 1.5) dash(d, c.x + Math.cos(a) * q, c.y + Math.sin(a) * q, c.x + Math.cos(a) * (q + L), c.y + Math.sin(a) * (q + L), 2, i % 2 ? p.m : WHITE, p.o);
                }
            }
        },
    },

    // 용의춤: 용 한 마리가 발밑에서 몸을 휘감고 올라 하늘로 날아감
    dragonDance: around(1.36, (d, t, c, front) => {
        const { p } = c, R = Math.min(c.r + 6, c.x - 10), go = part(t, 0, 1.2) ** 1.2 * 1.75, turns = 2.2, up = c.foot - c.top + 12, start = c.face > 0 ? Math.PI * 0.85 : Math.PI * 0.15, len = 0.62;
        const at = u => { const a = start - c.face * u * turns * TAU, over = Math.max(0, u - 0.86); return [c.x + Math.cos(a) * R * (1 - over * 0.6), c.foot - 2 - u * up - over * 34 + Math.sin(a) * R * 0.3, Math.sin(a), a]; };
        let run = [];
        const flush = () => {
            if (run.length > 1) {
                tube(d, run, p, false);
                for (const [x, y, q, i] of run) if (i % 6 === 0 && q > 1.8) d.outlined(() => d.poly([[x - 2, y - q + 1], [x, y - q - 3], [x + 2, y - q + 1]], p.w)); // 등지느러미
            }
            run = [];
        };
        const n = 90;
        for (let i = 0; i <= n; i++) {
            const u = go - len * (1 - i / n), [x, y, z] = at(u);
            if (u < 0 || y < -12 || z >= 0 !== front) { flush(); continue; }
            run.push([x, y, lerp(0.9, 3.2, Math.sin(Math.min(1, i / n * 1.5) * Math.PI / 2)), i]);
        }
        flush();
        const [x, y, z, a] = at(go), way = Math.sin(a) * c.face;
        if (y > -10 && z >= 0 === front) d.sprite(DRAGON, x + (way < 0 ? -4 : 4), y - 1, { flip: way < 0 });
        if (front) for (let i = 0; i < 5; i++) glint(d, c.x + [-0.9, 0.95, -0.35, 0.6, 0][i] * c.r, c.y + [-0.5, -0.1, 0.5, -0.95, -0.2][i] * c.r, 6 * wave((t - 0.98 - i * 0.05) / 0.24), { ...p, l: WHITE }); // 용의 기운이 몸에 남아 반짝
    }),

    // 소울비트: 온몸의 비늘이 둘러서서 쨍! 쨍! 울리며 소리를 퍼뜨림
    clangorousSoul: around(1.3, (d, t, c, front) => {
        const { p } = c, gold = c.colors("electric"), beats = [0.34, 0.62, 0.84], come = pop(part(t, 0, 0.24)) * (1 - ease(part(t, 1.1, 1.28)));
        const hit = Math.max(...beats.map(b => t >= b ? Math.exp(-(t - b) * 11) : 0)), R = Math.min(c.r + 8, c.x - 4) * come + hit * 5; // 울릴 때마다 비늘이 바깥으로 튐
        const flash = beats.some(b => t >= b && t < b + 0.1) && { o: gold.o, m: gold.l, l: WHITE, w: WHITE }, yellow = { o: gold.o, m: gold.m, l: gold.l, w: WHITE };
        if (come < 0.4) return;
        orbit(c, front, 8, Math.PI / 8 + t * 0.7, R, 0.86, (x, y, i) => d.sprite(SCALE, x + (hit > 0.3 ? Math.floor(t * 30 + i) % 2 : 0), y, { pal: flash || (i % 2 ? p : yellow) }));
        if (front) for (const b of beats) for (const s of [-1, 1]) { // 양옆으로 퍼지는 울림
            const k = (t - b) / 0.34, r = c.r * 0.8 + 6, turn = s > 0 ? 0 : Math.PI, half = 0.62 * (1 - k ** 3);
            if (k > 0 && k < 1) for (const j of [0, 1]) {
                const far = c.r + 7 + ease(k) * 15 - j * 6 - r, at = v => { const a = turn + lerp(-half, half, v); return [c.x + s * far + Math.cos(a) * r, c.y - (mine(c) ? 9 : 0) + Math.sin(a) * r]; };
                if (far + r > c.r + 5) tube(d, path(at, v => 1.9 * lerp(0.6, 1, wave(v)), half * 2 * r), { ...p, m: p.l, l: WHITE });
            }
        }
    }),

    // 바디퍼지: 온몸이 강철로 덮였다가 반으로 쩍 갈라져 떨어지고, 가벼워진 몸이 둥실
    autotomize: {
        end: 1.24,
        pose: t => ({ y: t > 0.44 ? -Math.round((wave((t - 0.44) / 0.34) * 1.4 + wave((t - 0.8) / 0.28)) * 9) : 0 }),
        draw(d, t, c) {
            const { p } = c, k = (t - 0.42) / 0.56, cover = part(t, 0, 0.16), line = part(t, 0.24, 0.4), [x0, y0, x1, y1] = c.box;
            const crack = j => (x0 + x1) / 2 + Math.abs(((j % 8) + 8) % 8 - 4) - 2; // 지그재그로 갈라진 금
            if (k < 0) {
                const edge = lerp(y1, y0 - 1, cover), shine = t > 0.16 && t < 0.24 ? lerp(x0 + y0 * 0.6 - 4, x1 + y1 * 0.6 + 4, part(t, 0.16, 0.24)) : -1e9; // 강철이 덮인 높이, 훑고 지나가는 광택
                stamp(d, c, 0, 0, (q, i, j) => j <= edge ? 0 : Math.abs(i + j * 0.6 - shine) < 3 ? WHITE : tone(q, p));
                if (cover > 0.9) rim(d, c, p.o);
                if (line > 0) stamp(d, c, 0, 0, (q, i, j) => j < lerp(y0, y1, line) && Math.abs(i - crack(j)) < 1.2 ? 0xff101010 : 0);
            } else if (k < 1) for (const s of [-1, 1]) { // 갈라진 두 쪽: 옆으로 밀려나며 떨어지고, 아래부터 잘려 사라짐
                const dx = s * (2 + ease(k) * 15), dy = -wave(Math.min(1, k * 1.7)) * 5 + k * k * 10, cut = c.foot + 3 - dy - Math.max(0, k - 0.6) * 60;
                d.outlined(() => stamp(d, c, dx, dy, (q, i, j) => (i - crack(j)) * s > 0 && j < cut ? tone(q, p) : 0));
            }
            for (let i = 0; i < 6; i++) { // 튀는 나사와 쇳조각
                const u = (t - 0.42 - i % 3 * 0.02) / 0.46, s = i % 2 ? 1 : -1;
                if (u > 0 && u < 1) d.sprite(CHIP.steel, c.x + s * (4 + u * (12 + i * 3)), c.y - 4 - Math.sin(u * Math.PI) * (14 + i * 2) + u * u * 12, { flip: s < 0 });
            }
            for (const s of [-1, 0, 1]) { // 가벼워져 떠오름
                const u = (t - 0.62 - (s + 1) * 0.07) / 0.4, x = c.x + s * c.r * 0.8, y = c.foot + 1 - u * 6;
                if (u > 0 && u < 1) dash(d, x, y, x, y - 8 * wave(u), 2, WHITE, p.m);
            }
        },
    },

    // 기어체인지: 등 뒤의 큰 톱니와 앞의 작은 톱니가 맞물려 돌다가, 철컥! 하고 빨라짐
    shiftGear: around(1.28, (d, t, c, front) => {
        const { p } = c, gold = c.colors("electric"), red = c.colors("fire"), k = pop(part(t, 0, 0.22)) * (1 - ease(part(t, 1.08, 1.26))), turn = t < 0.5 ? t * 1.6 : 0.8 + (t - 0.5) * 8.5;
        const wide = Math.min(c.r + 6, mine(c) ? 22 : 26), R = wide * k, r = 8 * k, bx = c.x - c.face * 3, by = mine(c) ? c.y - 2 : c.y - 6; // 큰 톱니의 크기와 자리
        const far = wide + 7, at = mine(c) ? Math.asin(clamp((31 - by) / far, -0.9, 0.9)) : Math.PI - 0.42, x = bx + Math.cos(at) * far, y = by + Math.sin(at) * far; // 맞물린 작은 톱니
        if (!front) { if (R > 4) gear(d, bx, by, R, 12, turn, p); return; }
        if (r > 3) gear(d, x, y, r, 7, -turn * 12 / 7 + 0.2, { o: gold.o, m: gold.m, l: gold.l, w: WHITE });
        const s = (t - 0.5) / 0.24, mx = bx + Math.cos(at) * (wide - 1), my = by + Math.sin(at) * (wide - 1);
        if (s > 0 && s < 1) { // 철컥
            const n = s < 0.6 ? 2 : 1;
            if (s < 0.5) d.outlined(() => d.poly(starPoints(Math.round(mx), Math.round(my), 9, 0.42, 4), WHITE), red.m);
            for (let i = 0; i < 7; i++) {
                const a = TAU * i / 7 + 0.3, q = lerp(4, 17, ease(s));
                d.outlined(() => d.rect(Math.round(mx + Math.cos(a) * q), Math.round(my + Math.sin(a) * q + s * s * 5), n, n, red.w), red.m);
            }
        }
    }),

    // 어시스트기어: 플러스 톱니와 마이너스 톱니가 양옆에서 돌며 전기로 이어지고, 기호가 퐁퐁 떠오름
    gearUp: {
        end: 1.28,
        draw(d, t, c) {
            const k = pop(part(t, 0, 0.2)) * (1 - ease(part(t, 1.1, 1.26))), far = Math.min(c.r + 11, c.x - 9), y = c.y - 5, plus = c.colors("fire"), minus = c.colors("water"), step = Math.floor(t * 16);
            const arc = part(t, 0.3, 0.42), peak = Math.max(roof(c) + 4, Math.min(c.top - 7, y - 12)), volt = c.colors("electric"); // 두 톱니를 잇는 전기: 머리 위로 휘어 넘어감
            if (arc > 0 && t < 1.08 && step % 4 !== 3) for (const s of [-1, 1]) {
                bolt(d, c.x + s * far, y - 8, c.x + s * lerp(far, far * 0.5, arc), lerp(y - 8, peak + 2, arc), 3, volt, step + s);
                if (arc >= 1) bolt(d, c.x + s * far * 0.5, peak + 2, c.x, peak, 3, volt, step * 2 + s);
            }
            // 왼쪽은 플러스, 오른쪽은 마이너스 기호 (L: 절반 길이, w: 굵기)
            const sign = (s, x, y, L, w) => {
                const h = w >> 1;
                d.rect(Math.round(x) - L, Math.round(y) - h, L * 2 + 1, w, WHITE);
                if (s < 0) d.rect(Math.round(x) - h, Math.round(y) - L, w, L * 2 + 1, WHITE);
            };
            for (const s of [-1, 1]) {
                const x = c.x + s * far, r = 9.5 * k, q = s < 0 ? plus : minus, sideways = s === c.face; // 체력 칸에 위가 가려지는 쪽은 기호가 옆으로 나감
                if (r > 3) {
                    gear(d, x, y, r, 8, s * t * 5, c.p, true);
                    d.disc(x, y, r * 0.62, q.o);
                    d.disc(x, y, r * 0.62 - 1, q.m);
                    if (k > 0.7) sign(s, x, y, 3, 3);
                }
                for (let i = 0; i < 3; i++) { // 떠오르는 기호
                    const u = (t - 0.4 - i * 0.18) / 0.44;
                    if (u <= 0 || u >= 1) continue;
                    const X = sideways ? x + s * (12 + u * 11) : x + s * 3 + Math.sin(u * 5 + i * 2) * 2 + (i - 1) * 5, Y = sideways ? y - 5 + i * 5 - u * 3 : y - 12 - u * 13;
                    d.outlined(() => sign(s, X, Y, u > 0.84 ? 1 : 3, 1), q.m);
                }
            }
        },
    },

    // 지오컨트롤: 땅에 빛의 고리가 켜지고, 여섯 빛깔 기운이 솟아 가슴으로 모인 뒤 등 뒤에 커다란 꽃이 핌
    geomancy: around(1.6, (d, t, c, front) => {
        const { p } = c, hues = ["fire", "electric", "grass", "water", "psychic", "poison"].map(c.colors), out = ease(part(t, 1.4, 1.58)), y = c.foot - 3, R = reach(c, 13) * ease(part(t, 0, 0.26)) * (1 - out);
        if (!front) {
            const bloom = pop(part(t, 0.86, 1.1)) * (1 - out), L = (c.r + 9) * bloom;
            if (L > 3) for (let i = 0; i < 6; i++) bulb(d, c.x, c.y - 4, -Math.PI / 2 + TAU * i / 6 + (1 - Math.min(1, bloom)) * 0.8, L, L * 0.31, p, i % 2 ? p.w : p.l);
            if (L > 8) for (let i = 0; i < 6; i++) ball(d, c.x + Math.cos(-Math.PI / 3 + TAU * i / 6) * L * 0.92, c.y - 4 + Math.sin(-Math.PI / 3 + TAU * i / 6) * L * 0.92, 2.4, hues[i]);
        }
        if (R > 3) tube(d, hoop(c.x, y, R, 1.9, { flat: 0.32 }).filter(q => q[1] >= y === front), { ...p, l: p.w });
        for (let i = 0; i < 12; i++) { // 땅에서 솟아 가슴으로 모이는 기운
            const a = TAU * i / 6 + 0.4 + (i > 5 ? 0.5 : 0), k = (t - 0.16 - i * 0.036) / 0.42, z = Math.sin(a);
            if (k <= 0 || k >= 1 || (z >= 0) !== front) continue;
            const x0 = c.x + Math.cos(a) * R, y0 = y + z * R * 0.32; // 고리에서 솟아 머리 위로 휘었다가 가슴으로
            const spot = u => { const v = 1 - u; return [v * v * x0 + 2 * v * u * (x0 + Math.cos(a) * 7) + u * u * c.x, v * v * y0 + 2 * v * u * (c.top - 5) + u * u * (c.y - 2)]; };
            const h = hues[i % 6], size = 2.6 * Math.min(1, k * 6) * (k > 0.88 ? (1 - k) / 0.12 : 1);
            for (const [X, Y, u] of path(u => spot(clamp(k - (1 - u) * 0.3)), u => u, 40)) if (u > 0.5) d.rect(Math.round(X) - 1, Math.round(Y) - 1, 2, 2, h.l); else d.px(X, Y, h.m); // 가늘어지는 꼬리
            using(d, h, () => ball(d, ...spot(k), size, { ...h, l: h.w, w: WHITE }));
        }
        if (front) {
            const s = (t - 0.84) / 0.2;
            if (s > 0 && s < 1) d.outlined(() => d.poly(starPoints(Math.round(c.x), Math.round(c.y - 2), lerp(4, c.r * 0.85, wave(s)), 0.42, 8), WHITE), p.m);
            for (let i = 0; i < 5; i++) glint(d, c.x + [-1.2, 1.15, -0.5, 0.75, 0][i] * c.r, c.y + [-0.7, -0.4, -1.4, -1.25, 0.5][i] * c.r, 6.5 * wave((t - 1.06 - i * 0.05) / 0.26), { ...p, l: WHITE });
        }
    }),
};

// 분신 n(0은 진짜)이 t초에 서 있는 자리 (점). 네 자리를 두 번 바꿈
function twin(t, c, n) {
    const gap = Math.max(13, c.r * 1.2), open = ease(part(t, 0.02, 0.2)) * (1 - smooth(part(t, 0.88, 1.08))), seat = k => ((n + k) % 4 - 1) * gap * c.face, swaps = [[0.34, 0.42], [0.52, 0.6], [0.7, 0.78]];
    let x = seat(1);
    swaps.forEach(([a, b], i) => { x = lerp(x, seat(2 + i), smooth(part(t, a, b))); });
    return Math.round(x * open);
}
// 정육면체: 윗면이 밝고 오른쪽이 어두움
function block(d, x, y, s, p) {
    d.outlined(() => { d.poly([[x, y - s * 1.1], [x + s, y - s * 0.55], [x + s, y + s * 0.6], [x, y + s * 1.15], [x - s, y + s * 0.6], [x - s, y - s * 0.55]], p.l); });
    d.poly([[x, y], [x + s, y - s * 0.55], [x + s, y + s * 0.6], [x, y + s * 1.15]], p.m);
    d.poly([[x, y - s * 1.1], [x + s, y - s * 0.55], [x, y], [x - s, y - s * 0.55]], p.w);
}
// 위아래가 뾰족한 보석
function gem(d, x, y, s, p) {
    const T = [x, y - s * 1.5], B = [x, y + s * 1.5], L = [x - s, y - s * 0.1], R = [x + s, y - s * 0.1], M = [x + s * 0.15, y + s * 0.3];
    d.outlined(() => d.poly([T, R, B, L], p.m));
    d.poly([T, M, L], p.w);
    d.poly([T, R, M], p.l);
    d.poly([L, M, B], p.l);
}
// 글자 그림을 1.4배로 키워 찍음 (테두리는 늘 1점)
function bigSprite(d, rows, x, y, flip, p) {
    const h = Math.round(rows.length * 1.4), w = Math.round(rows[0].length * 1.4), pal = { m: p.m, l: p.l, w: p.w };
    d.outlined(() => {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const q = rows[Math.floor(j / 1.4)][Math.floor((flip ? w - 1 - i : i) / 1.4)];
            if (pal[q]) d.px(Math.round(x - w / 2) + i, Math.round(y - h / 2) + j, pal[q]);
        }
    });
}
// 톱니바퀴: 이 n개, 가운데 구멍 (solid면 구멍 없이)
function gear(d, x, y, R, n, turn, p, solid) {
    const r = R * 0.8;
    d.outlined(() => {
        d.disc(x, y, r, p.m);
        for (let i = 0; i < n; i++) {
            const a = turn + TAU * i / n, half = Math.PI / n * 0.62, q = (b, far) => [x + Math.cos(b) * far, y + Math.sin(b) * far];
            d.poly([q(a - half * 1.25, r * 0.9), q(a - half * 0.85, R), q(a + half * 0.85, R), q(a + half * 1.25, r * 0.9)], p.m);
        }
    });
    d.disc(x, y, r * 0.84, p.l);
    d.disc(x - r * 0.1, y - r * 0.12, r * 0.66, p.m);
    if (solid) return;
    d.disc(x, y, r * 0.46, p.o);
    d.disc(x, y, r * 0.46 - 1, 0);
}
// 손톱갈기: 통나무 밑동의 높이 (내 쪽은 아래가 체력 칸에 가려지므로 올려서 세움)
const stumpFoot = (c, H) => mine(c) ? Math.max(c.foot - 10, roof(c) + 5 + H) : c.foot + 6;
// 손톱갈기: 통나무. (X, y0)가 윗면 가운데, 높이 H. marks는 손톱자국 [그어진 정도, 높이, 방향], keep(i, j)가 거짓이거나 바닥(low) 아래인 점은 비움
function log(d, X, y0, H, marks, keep = () => true, low = 1e9) {
    // 색은 0xAABBGGRR
    const bark = 0xff2f4f7a, light = 0xff4a72a6, dark = 0xff20385a, wood = 0xff9cd0f0, ring = 0xff6aa4d0;
    X = Math.round(X); y0 = Math.round(y0);
    d.outlined(() => {
        for (let j = -2; j < H; j++) for (let i = -6; i < 6; i++) {
            const r = Math.hypot((i + 0.5) / 6, (j + 0.5) / 2.6), top = r <= 1;
            if (j < 0 && !top || y0 + j > low || !keep(i, j)) continue;
            let q = top ? r > 0.42 && r < 0.72 ? ring : wood : (i * 5 + Math.floor(j / 5) * 7 + 60) % 9 === 0 ? dark : i < -2 ? light : i > 3 ? dark : bark;
            if (!top) for (const [k, y, way] of marks) for (const n of [-1, 0, 1]) if ((way > 0 ? i + 6 : 5 - i) < k * 12 && Math.abs(j - (y + 4 + n * 4 + way * i * 0.6)) < 1) q = wood;
            d.px(X + i, y0 + j, q);
        }
    }, 0xff101c30);
}
