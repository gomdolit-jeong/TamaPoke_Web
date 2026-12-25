// 배틀 도트 효과의 장면 그림. 그리는 판(Dots)과 재생은 battle-dots.js에 있습니다.
// 장면 = { hit: 맞는 순간(초), end: 끝(초), touch: 몸이 닿는 순간에 맞추는지 (없으면 쏘는 순간에 시작), draw(d, t, c) }
//   d: 점 찍는 판, t: 시작하고 지난 시간(초)
//   c: { x, y 맞는 쪽 몸 가운데, foot 발밑 높이, r 몸 크기(반지름), mx, my 쓰는 쪽 입, dir 공격 방향(+1 오른쪽, -1 왼쪽),
//        ax, ay, ar, afoot 쓰는 쪽 몸, type 타입 이름, p 타입 4색 { o 테두리, m 중간, l 밝은 색, w 흰색 }, colors(타입) 다른 타입의 4색 } (모두 점 단위)
// 그림은 덩어리를 크고 단순하게, 테두리는 어두운 1점, 색은 4가지만. 사라질 때는 흐려지지 않고 작아집니다.

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// 번호마다 늘 같은 값을 주는 난수 (0~1): 장면마다 다시 그려도 조각이 튀지 않게
export const rnd = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// 뾰족한 별: 바깥 r, 안쪽 r * inner, 갈래 n개
export function starPoints(x, y, r, inner, n, turn = 0) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
        const a = turn + Math.PI * i / n, q = i % 2 ? r * inner : r;
        pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]);
    }
    return pts;
}

// 휜 띠: 세 점으로 휜 곡선의 u0~u1 구간. shape(0~1)가 굵기를 정합니다. (기본은 가운데가 굵고 양 끝이 가늚)
const thinEnds = k => Math.sin(Math.PI * k);
function ribbon([ax, ay], [bx, by], [cx, cy], u0, u1, w, shape = thinEnds, n = 10) {
    const left = [], right = [];
    for (let i = 0; i <= n; i++) {
        const u = lerp(u0, u1, i / n), v = 1 - u;
        const x = v * v * ax + 2 * v * u * bx + u * u * cx, y = v * v * ay + 2 * v * u * by + u * u * cy;
        const tx = v * (bx - ax) + u * (cx - bx), ty = v * (by - ay) + u * (cy - by), len = Math.hypot(tx, ty) || 1, r = w * shape(i / n);
        left.push([x - ty / len * r, y + tx / len * r]);
        right.push([x + ty / len * r, y - tx / len * r]);
    }
    return [...left, ...right.reverse()];
}

const WHITE = 0xffffffff;

// --- 배틀과 서바이벌이 함께 쓰는 붓 ---
const TAU = Math.PI * 2;
export const ease = k => 1 - (1 - k) * (1 - k); // 처음에 빠르고 끝에 느림

// 길 at(u)(0 꼬리 ~ 1 머리)을 따라 늘어놓은 동그라미 [x, y, 반지름]. thick(u): 굵기, len: 길의 길이
export function path(at, thick, len) {
    const n = Math.max(3, Math.ceil(len / 1.5)), list = [];
    for (let i = 0; i <= n; i++) list.push([...at(i / n), thick(i / n)]);
    return list;
}

// 고리를 이루는 동그라미. r: 바깥 반지름, w: 굵기(반지름), flat: 세로로 눌린 정도, gap(0~1)만큼 pieces 토막 사이가 벌어짐, wave: [물결 수, 높이, 돌린 각]
export function hoop(x, y, r, w, { flat = 1, gap = 0, pieces = 8, turn = 0, wave = null } = {}) {
    const n = Math.ceil(TAU * r / 1.5), list = [];
    for (let i = 0; i < n; i++) {
        if (gap && Math.abs(i / n * pieces % 1 - 0.5) * 2 > 1 - gap) continue;
        const b = i / n * TAU + turn, q = r - w + (wave ? Math.sin(b * wave[0] + wave[2]) * wave[1] : 0);
        list.push([x + Math.cos(b) * q, y + Math.sin(b) * q * flat, w]);
    }
    return list;
}

// 동그라미들을 이은 둥근 띠: 바깥부터 테두리, 진한 색, 밝은 색, 흰색
export function tube(d, list, p, white = true) {
    list = list.filter(b => b[2] >= 0.8);
    d.outlined(() => { for (const [x, y, q] of list) d.disc(x, y, q, p.m); });
    for (const [x, y, q] of list) if (q >= 1.7) d.disc(x, y, q * 0.66, p.l);
    if (white) for (const [x, y, q] of list) if (q >= 3) d.disc(x, y, q * 0.36, p.w);
}

// 겹친 동그라미 [x, y, r]들을 하나로 묶은 구름
export function puff(d, list, p) {
    list = list.filter(b => b[2] >= 0.8);
    d.outlined(() => { for (const [x, y, r] of list) d.disc(x, y, r, p.m); });
    for (const [x, y, r] of list) if (r >= 1.6) d.disc(x - r * 0.12, y - r * 0.2, r * 0.76, p.l);
    for (const [x, y, r] of list) if (r >= 2.6) d.disc(x - r * 0.25, y - r * 0.38, r * 0.42, p.w);
}

// 가운데가 두껍고 양 끝이 뾰족한 초승달 (바깥 반지름 r, 두께 w)
export function crescent(x, y, r, w, from, to) {
    const out = [], back = [];
    for (let i = 0; i <= 20; i++) {
        const b = lerp(from, to, i / 20), q = r - w * Math.sin(Math.PI * i / 20);
        out.push([x + Math.cos(b) * r, y + Math.sin(b) * r]);
        back.push([x + Math.cos(b) * q, y + Math.sin(b) * q]);
    }
    return [...out, ...back.reverse()];
}

// 반짝: 통통한 네 갈래 별
export function glint(d, x, y, r, p) {
    if (r < 1.5) return;
    d.outlined(() => d.poly(starPoints(Math.round(x), Math.round(y), r, 0.42, 4), p.l));
    if (r > 4) d.poly(starPoints(Math.round(x), Math.round(y), r * 0.6, 0.45, 4), p.w);
}

// 테두리 있는 지그재그 번개
export function zig(d, x0, y0, x1, y1, w, p, seed = 0) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.max(2, Math.round(len / 9)), nx = -(y1 - y0) / len, ny = (x1 - x0) / len, pts = [[x0, y0]];
    for (let i = 1; i < n; i++) {
        const off = ((i + seed) % 2 ? 1 : -1) * (2 + rnd(seed + i) * 2.5);
        pts.push([lerp(x0, x1, i / n) + nx * off, lerp(y0, y1, i / n) + ny * off]);
    }
    pts.push([x1, y1]);
    const all = (width, color) => { for (let i = 1; i < pts.length; i++) d.line(...pts[i - 1], ...pts[i], width, color); };
    d.outlined(() => all(w, p.m));
    all(Math.max(1, w - 2), p.w);
}

// 땅에서 솟은 얼음 기둥. (x, y): 밑동 가운데, h: 높이, w: 폭
export function crystal(d, x, y, h, w, p) {
    x = Math.round(x);
    y = Math.round(y);
    const s = w / 2;
    d.outlined(() => d.poly([[x - s, y - 1], [x - s, y - h * 0.62], [x, y - h], [x + s, y - h * 0.62], [x + s, y - 1], [x, y + 1]], p.m));
    d.poly([[x - s, y - 1], [x - s, y - h * 0.62], [x, y - h], [x, y]], p.l);
    if (h > 8) d.rect(x - Math.ceil(s / 2) - 1, Math.round(y - h * 0.62), 2, Math.round(h * 0.4), p.w);
}

// 땅에서 솟은 바위 기둥. (x, y): 밑동 가운데, lean: 기운 쪽(-1~1). 윗면이 밝고 모서리가 빛남
export function slab(d, x, y, w, h, p, lean) {
    x = Math.round(x);
    y = Math.round(y);
    const s = w / 2, X = x + lean * h * 0.35, t = y - h, left = [X - s, t + s * 0.4], back = [X - s * 0.15, t - s * 0.3], right = [X + s, t + s * 0.2], front = [X + s * 0.2, t + s * 0.85];
    d.outlined(() => d.poly([[x - s, y], left, back, right, [x + s, y], [x + s * 0.2, y + s * 0.5]], p.m));
    d.poly([left, back, right, front], p.l);
    d.line(...left, ...back, 1, p.w);
    if (h > w * 0.6) d.line(front[0], front[1] + 1, x + s * 0.2, y + s * 0.3, 1, p.o);
}

// --- 글자로 그린 그림 (o 테두리, m 중간, l 밝은 색, w 흰색) ---
export const FANGS = [ // 윗니: 양쪽 큰 송곳니와 가운데 작은 이 (아랫니는 위아래를 뒤집음)
    ".ooooooooooooooooooooooo.",
    "owwwwwowwwowwwowwwowwwwwo",
    "owwwwlowwlowwlowwlowwwwlo",
    "owwwwlowwlowwlowwlowwwwlo",
    "owwwwlowwlowwlowwlowwwwlo",
    "owwwlo.owo.owo.owo.owwwlo",
    ".owwlo..o...o...o..owwlo.",
    "..owo...............owo..",
    "...o.................o...",
];
const FIST = [
    ".oo.oo.oo.oo..",
    "owlowlowlowlo.",
    "owlowlowlowlo.",
    "ollollollollo.",
    "olmolmolmolmo.",
    "olmoooooooooo.",
    "olmowwwwlllllo",
    "ommowwlllllmmo",
    ".omoooooollmmo",
    ".omllmmmmmmmmo",
    ".omlmmmmmmmmo.",
    "..ommmmmmmmo..",
    "...oooooooo...",
];
const FOOT = [ // 발바닥
    ".....ooo.....",
    ".oo.owwlo.oo.",
    "owwoowlloowlo",
    "owlmowlmowllo",
    "ollmollmollmo",
    ".oo.ooooo.oo.",
    "..oowwwllooo.",
    ".owwwwlllllmo",
    "owwwwlllllllo",
    "owwwllllllllo",
    "owwlllllllllo",
    ".owlllllllmo.",
    ".owllllllmmo.",
    "..owlllllmo..",
    "..owlllllmo..",
    ".owwllllllmo.",
    ".owlllllllmo.",
    ".olllllllmmo.",
    "..ollllmmmo..",
    "...ooooooo...",
];
export const ROCK_BIG = [
    "....oooooo....",
    "..oowwlllloo..",
    ".owwwlllllmoo.",
    "owwwllllllmmmo",
    "owwllllolmmmmo",
    "owllllommllmmo",
    "owllllommmmmmo",
    "omlllmmommmmmo",
    "omllmmmmommmmo",
    ".omlmmmmmmmmo.",
    ".ommmmmmmmmmo.",
    "..oommmmmmmo..",
    "....ooooooo...",
];
export const ROCK_MID = [
    "..ooooo...",
    ".owwllloo.",
    "owwllllmmo",
    "owlllommmo",
    "owllommmmo",
    "olllmommmo",
    "ommmmmmmmo",
    "omlmmmmmmo",
    ".oommmmmo.",
    "...ooooo..",
];
export const ROCK_SMALL = [
    ".ooo..",
    "owllo.",
    "owlomo",
    "olmmmo",
    ".ommo.",
    "..oo..",
];

// 타입마다 날아다니는 조각
export const CHIP = {
    normal: [ // 별 조각
        "....o....",
        "...owo...",
        ".oowwloo.",
        "owwwllmlo",
        ".owwllmo.",
        ".ollllmo.",
        ".olmomlo.",
        "..oo.oo..",
    ],
    fire: [ // 불꽃
        "....oo...",
        "...olo...",
        ".o.owlo..",
        "oloowllo.",
        "olwwwllmo",
        "omwwlllmo",
        "omwlllmlo",
        ".ommmmmo.",
        "..ooooo..",
    ],
    water: [ // 물방울
        "...oo...",
        "..olmo..",
        ".oolmoo.",
        ".owllmo.",
        "owwlllmo",
        "owllllmo",
        "olllmmmo",
        ".ommmmo.",
        "..oooo..",
    ],
    electric: [ // 번개
        "...oooo.",
        "..owwmo.",
        ".owwlo..",
        "owwllooo",
        "owwwllmo",
        ".ooowmo.",
        "..owmo..",
        ".olmo...",
        ".ooo....",
    ],
    grass: [ // 잎사귀
        ".....ooo.",
        "...oollo.",
        "..owllloo",
        ".owwlmlmo",
        ".owllmmmo",
        ".oolmmmo.",
        "oomoooo..",
        "ooo......",
    ],
    ice: [ // 눈 결정
        "...ooo...",
        "..oowoo..",
        "ooowwlooo",
        "owwlwlmlo",
        ".oolwloo.",
        "owmlwlmmo",
        "ooolmmooo",
        "..oomoo..",
        "...ooo...",
    ],
    fighting: [ // 불똥
        "...o.o...",
        ".oowowoo.",
        ".owwwwlo.",
        "oowwwlloo",
        ".owwlllo.",
        "oowlllmoo",
        ".olllmmo.",
        ".oololoo.",
        "...o.o...",
    ],
    poison: [ // 독 거품
        "..oooo...",
        ".owwllo..",
        "owwlllmo.",
        "owllllmo.",
        "olllmoooo",
        "olllmowlo",
        ".ommmommo",
        "..ooooooo",
    ],
    ground: [ // 흙덩이
        "..ooo....",
        ".ollmooo.",
        "owllmollo",
        "olllmmlmo",
        "omlmmmmmo",
        "ommmmmmmo",
        ".ooooooo.",
    ],
    rock: [ // 돌
        "..oooo..",
        ".owwwloo",
        "owwlllmo",
        "owllmmmo",
        "oolmmmmo",
        ".ommmmmo",
        "..ommmmo",
        "...oooo.",
    ],
    psychic: [ // 고리
        "..ooooo..",
        ".owwlllo.",
        "owlooolmo",
        "owo...olo",
        "olo...omo",
        "olo...omo",
        "omlooommo",
        ".ommmmmo.",
        "..ooooo..",
    ],
    ghost: [ // 도깨비불
        "....oo..",
        "...olo..",
        "..ollo..",
        "...oloo.",
        "..ollmo.",
        ".olwwlmo",
        ".omwwmmo",
        "..ommmo.",
        "...ooo..",
    ],
    dark: [ // 초승달
        ".oooo...",
        "oolwwo..",
        "oomllwo.",
        "..omllwo",
        "...omlwo",
        "..omllwo",
        "oomlllo.",
        "oommmo..",
        ".oooo...",
    ],
    steel: [ // 쇳조각
        "....o....",
        "...olo...",
        "..olwlo..",
        ".olwwlmo.",
        "olwwllmmo",
        ".owwlmmo.",
        "..olmmo..",
        "...omo...",
        "....o....",
    ],
    flying: [ // 깃털
        "....oooo.",
        "..oolwwo.",
        ".ollwwmo.",
        ".olwlmmo.",
        "oolwlooo.",
        "olwlmmo..",
        "oommmo...",
        ".omoo....",
        ".ooo.....",
    ],
    bug: [ // 나비
        "oo.....oo",
        "owo...olo",
        "owwo.ollo",
        "olwwollmo",
        ".olwolmo.",
        "..olomo..",
        ".owo.olo.",
        ".ooo.ooo.",
    ],
    dragon: [ // 소용돌이
        "..ooooo..",
        ".owwlllo.",
        "owwlooolo",
        "olmoowwlo",
        "olowwmlmo",
        "olwmoomlo",
        "omlooommo",
        ".ommmmmo.",
        "..ooooo..",
    ],
    fairy: [ // 하트
        ".ooo.ooo.",
        "owwlollmo",
        "owwllllmo",
        "owllllmmo",
        ".olllmmo.",
        "..olmmo..",
        "...omo...",
        "....o....",
    ],
};
export const ARROW = [
    ".....o.....",
    "....owo....",
    "...owwlo...",
    "..owwwllo..",
    ".owwwwlllo.",
    "owwwwwlllmo",
    "oooowlmoooo",
    "...owlmo...",
    "...owlmo...",
    "...olmmo...",
    "...ooooo...",
];
const EYES = [ // 어둠 속에서 노려보는 눈
    "ww...........ww",
    "wwww.......wwww",
    ".wwwww...wwwww.",
    "..lwww...wwwl..",
    "....ll...ll....",
];
const NOTE = [
    "...ooooo.",
    "...owwloo",
    "...olommo",
    "...oloooo",
    ".ooolo...",
    "owwlllo..",
    "owlllmo..",
    ".ommmmo..",
    "..oooo...",
];
const NOTE_PAIR = [
    "..ooooooooo",
    "..owwllllmo",
    "..olooooolo",
    "..olo...olo",
    ".oolo..oolo",
    "owwlo.owwlo",
    "olmlo.olmlo",
    ".ooo...ooo.",
];

// 맞은 표시: 작은 별 → 큰 별 → 속이 빈 별 → 사방으로 튀는 조각
function impact(d, t, c, size = 1, x = c.x - c.dir * c.r * 0.25, y = c.y) {
    if (t < 0) return;
    const { p } = c, r = Math.round((9 + c.r * 0.25) * size);
    x = Math.round(x);
    y = Math.round(y);
    if (t < 0.05) d.outlined(() => d.poly(starPoints(x, y, r * 0.55, 0.45, 4), p.w));
    else if (t < 0.16) {
        d.outlined(() => d.poly(starPoints(x, y, r, 0.5, 8, 0.2), p.m));
        d.poly(starPoints(x, y, r * 0.72, 0.5, 8, 0.2), p.l);
        d.disc(x, y, r * 0.3, p.w);
    } else if (t < 0.23) {
        d.outlined(() => d.poly(starPoints(x, y, r * 1.15, 0.6, 8), p.l));
        d.poly(starPoints(x, y, r * 0.8, 0.55, 8), p.o);
        d.poly(starPoints(x, y, r * 0.68, 0.5, 8), 0);
    }
    const k = (t - 0.12) / 0.22;
    if (k < 0 || k > 1) return;
    const far = r * lerp(0.8, 1.8, 1 - (1 - k) * (1 - k));
    for (let i = 0; i < 7; i++) {
        const a = Math.PI * 2 * (i + rnd(i) * 0.6) / 7, q = far * lerp(0.75, 1.1, rnd(i + 9)), s = k < 0.6 ? 2 : 1;
        d.outlined(() => d.rect(Math.round(x + Math.cos(a) * q), Math.round(y + Math.sin(a) * q + k * k * 4), s, s, i % 2 ? p.l : p.w));
    }
}

// 쓰는 쪽에서 맞는 쪽으로 가는 방향 (단위 벡터)
function aim(c) {
    const dx = c.x - c.mx, dy = c.y - c.my, len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
}

// 윗부분이 반짝이는 공
export function ball(d, x, y, r, p) {
    x = Math.round(x);
    y = Math.round(y);
    d.outlined(() => d.disc(x, y, r, p.m));
    if (r >= 2.2) d.disc(x - r * 0.22, y - r * 0.22, r * 0.64, p.l);
    if (r >= 3.2) d.disc(x - r * 0.34, y - r * 0.34, Math.max(1, r * 0.26), p.w);
    else if (r >= 1.5) d.px(x - 1, y - 1, p.w);
}

const star = (d, x, y, r, color, inner = 0.4, turn = 0) => d.outlined(() => d.poly(starPoints(Math.round(x), Math.round(y), r, inner, 4, turn), color));

// 능력치 변화: 굵은 화살표 세 개가 차례로 지나가고 양옆에 짧은 줄 (up: 1 오름, -1 내림)
function arrows(d, t, c, up) {
    const { p } = c;
    for (let i = 0; i < 4; i++) {
        const u = (t - i % 2 * 0.08 - 0.03) / 0.44, len = Math.round(9 * Math.sin(u * Math.PI));
        if (u < 0 || u > 1 || len < 2) continue;
        const x = Math.round(c.x + (i < 2 ? -1 : 1) * (c.r + 5 + i % 2 * 4)), y = Math.round(c.y - up * lerp(-11, 11, u) - len / 2);
        d.outlined(() => d.rect(x - 1, y, 2, len, i % 2 ? p.w : p.l));
    }
    for (let i = 0; i < 3; i++) {
        const u = (t - i * 0.11) / 0.42, x = Math.round(c.x + (i - 1) * 9), y = Math.round(c.y - up * lerp(-13, 14, 1 - (1 - u) * (1 - u)));
        if (u < 0 || u > 1) continue;
        if (u < 0.85) d.sprite(ARROW, x, y, { flipY: up < 0 });
        else d.outlined(() => d.rect(x - 1, y - 2, 3, 4, p.w));
    }
}

// 음표·하트: 입에서 물결치며 날아가 상대에서 톡 터짐
function floats(d, t, c, pictures) {
    const { p, dir } = c;
    pictures.forEach((picture, i) => {
        const u = (t - i * 0.12) / 0.4, x = c.x + dir * (i % 3 - 1) * 6, y = c.y + (i % 3 - 1) * 5;
        if (u < 0 || u > 1.35) return;
        if (u < 1) d.sprite(picture, Math.round(lerp(c.mx, x, u)), Math.round(lerp(c.my, y, u) + Math.sin(u * Math.PI * 3 + i * 1.1) * 7));
        else star(d, x, y, lerp(7, 2, (u - 1) / 0.35), p.w);
    });
}

// 그림이 (ux, uy) 방향으로 속도선을 끌고 날아와 0.12초에 꽂힘
function strike(d, t, c, picture, ux, uy) {
    const { p } = c, k = clamp(t / 0.12), far = lerp(34, 2, k * k), x = c.x - ux * far, y = c.y - uy * far, tail = t < 0.12 ? 1 : 1 - (t - 0.12) / 0.05;
    const back = 8 + (picture.length - 13) * uy * 0.6; // 긴 그림은 속도선을 더 뒤에서 시작
    if (tail > 0) d.outlined(() => {
        for (const i of [-1, 0, 1]) {
            const sx = x - ux * back - uy * i * 6, sy = y - uy * back + ux * i * 6, len = (i ? 12 : 17) * tail;
            d.line(sx, sy, sx - ux * len, sy - uy * len, 2, i ? p.l : p.w);
        }
    });
    trace(d, t - 0.21, c);
    impact(d, t - 0.12, c, 1.1, c.x, c.y);
    if (t < 0.25) d.sprite(picture, Math.round(x), Math.round(y), { flip: c.dir < 0 });
}

// 발밑에 이는 흙먼지: 가운데에서 좌우로 밀려나며 작아짐
function dust(d, k, c, wide = 1) {
    if (k < 0 || k > 1) return;
    const { p } = c, r = k < 0.25 ? lerp(2, 4.6, k * 4) : lerp(4.6, 0.6, (k - 0.25) / 0.75);
    const puffs = [-1, -0.45, 0.45, 1].map((s, i) => [c.x + s * wide * lerp(8, 20, Math.sqrt(k)), c.foot - 1 - k * 4 * (i % 3 ? 1.6 : 1), i % 3 ? r * 0.75 : r]);
    d.outlined(() => puffs.forEach(([x, y, q]) => d.disc(x, y, q, p.l)));
    puffs.forEach(([x, y, q]) => q > 2 && d.disc(x - 1, y - 1, q * 0.55, p.w));
}

// 불길 하나: 아래가 둥글고 끝이 뾰족하게 흔들림. x 가운데, y 바닥, w 폭, h 높이
export function flame(d, x, y, w, h, sway, color) {
    for (let j = 0; j < h; j++) {
        const u = j / h, wide = w * (u < 0.28 ? 0.6 + 0.4 * Math.sin(u / 0.28 * Math.PI / 2) : (1 - (u - 0.28) / 0.72) ** 0.8), n = Math.max(1, Math.round(wide));
        d.rect(Math.round(x + Math.sin(u * 4 + sway) * 2.2 * u - n / 2), Math.round(y - j), n, 1, color);
    }
}

// 大 자 불길. (x, y) 획이 만나는 곳, R 크기, s 붙은 뒤 지난 시간(초), live 타오르는 시간(초)
export function dai(d, x, y, R, s, p, live) {
    const k = s / live;
    if (k < 0 || k >= 1) return;
    const open = 1 - (1 - clamp(s / 0.12)) ** 2, out = clamp((k - 0.68) / 0.32), step = Math.floor(s * 15);
    const pop = 1 + 0.12 * Math.sin(Math.PI * clamp(s / 0.2)), W = Math.max(2.6, R * 0.17) * pop * (1 - out * 0.85), dots = [], tips = [];
    // 획 다섯 개: 위, 왼쪽, 오른쪽, 왼쪽 아래(삐침), 오른쪽 아래(파임). [끝 x, 끝 y, 휘는 정도]
    for (const [i, [ex, ey, bend]] of [[0, -0.72, 1], [-1.08, 0.03, 1], [1.08, 0.03, 1], [-0.98, 1.3, 1.9], [0.98, 1.3, 1.9]].entries()) {
        const n = Math.ceil(R / 1.6), from = out * 0.55; // 꺼질 때는 가운데부터 끊어짐
        for (let j = 0; j <= n; j++) {
            const u = j / n * open;
            if (u < from) continue;
            const wob = Math.sin(j * 1.3 + step * 2.1 + i * 2) * 0.09 * u, q = W * (1.08 - 0.42 * u * u) * (0.9 + 0.2 * rnd(i * 31 + j + step * 7));
            const X = x + ex * u ** bend * R + wob * R * (ex ? 0.3 : 1), Y = y + ey * u * R + wob * R * (ex ? 0.6 : 0);
            dots.push([X, Y, q]);
            if (j % 3 === (step + i) % 3 && u > 0.1) tips.push([X, Y, q * 1.5, Math.min(q * 2.6, q + 5) * (0.8 + rnd(j + i * 9 + step * 3) * 0.5), step + j]);
        }
    }
    d.outlined(() => { dots.forEach(([X, Y, q]) => d.disc(X, Y, Math.max(0.8, q), p.m)); tips.forEach(([X, Y, w, h, a]) => h > 2 && flame(d, X, Y, w, h, a, p.m)); });
    dots.forEach(([X, Y, q]) => q > 1.3 && d.disc(X, Y + q * 0.12, q * 0.68, p.l));
    if (k < 0.8) dots.forEach(([X, Y, q]) => q > 1.8 && d.disc(X, Y + q * 0.2, q * 0.36, s < 0.1 ? WHITE : p.w));
}

// --- 타입별 흔적: 맞은 자리에 잠깐 남는 것 (불은 불길, 물은 물방울, 전기는 불꽃). 닿는 기술, 구슬, 광선이 함께 씁니다. ---

// 둘레로 고르게 퍼져 나가는 조각 n개. piece(x, y, k, i): 진행 k(0~1)일 때 i번째 조각 그리기
//   turn: 첫 조각의 각도, spin: 날아가며 도는 각도, life: 걸리는 시간(초)
function scatter(t, c, n, piece, { turn = 0.3, spin = 0, life = 0.42 } = {}) {
    const k = t / life;
    if (k > 0 && k < 1) for (let i = 0; i < n; i++) {
        const a = turn + TAU * i / n + spin * k, far = c.r * lerp(0.45, 1.45, ease(k));
        piece(c.x + Math.cos(a) * far, c.y + Math.sin(a) * far * 0.85, k, i);
    }
}

// 위로 튀었다가 떨어지는 조각 n개. up: 높이, wide: 퍼지는 폭
function toss(t, c, n, up, wide, piece, life = 0.42) {
    for (let i = 0; i < n; i++) {
        const k = (t - rnd(i + 3) * 0.04) / (life * (0.8 + rnd(i) * 0.3)), side = (i + 0.5) / n * 2 - 1;
        if (k > 0 && k < 1) piece(c.x + side * wide * (0.35 + 0.65 * ease(k)), c.y + 3 - up * (0.7 + rnd(i + 7) * 0.5) * 4 * k * (1 - k) + k * k * 9, k, i);
    }
}

// 타입 조각이 둘레로 튀어 나가다가 끝에서 점이 됨. fall: 끝에서 떨어지는 높이
function chips(d, t, c, n, fall, how) {
    scatter(t, c, n, (x, y, k, i) => {
        y += k * k * fall;
        if (k < 0.72) d.sprite(CHIP[c.type], Math.round(x), Math.round(y), { flip: (i + Math.floor(k * 5)) % 2 > 0 });
        else d.outlined(() => d.disc(x, y, 1.4, c.p.l));
    }, how);
}

const TRACES = {
    normal: (d, t, c) => chips(d, t, c, 5, 5, { turn: -Math.PI / 2 }),
    ice: (d, t, c) => chips(d, t, c, 6, 6),
    bug: (d, t, c) => chips(d, t, c, 7, 5, { turn: 0.1 }),
    fairy: (d, t, c) => chips(d, t, c, 5, -5, { turn: -Math.PI / 2 }),
    grass: (d, t, c) => chips(d, t, c, 6, 5, { spin: 1.3, life: 0.46 }), // 잎이 휘돌며 흩어짐
    flying: (d, t, c) => chips(d, t, c, 5, 8, { turn: 0.6, spin: 0.5, life: 0.46 }),

    // 발밑에서 솟는 불길 다섯
    fire(d, t, c) {
        const list = [];
        for (let i = -2; i <= 2; i++) {
            const k = (t - Math.abs(i) * 0.03) / 0.4, h = k > 0 && k < 1 ? (17 - Math.abs(i) * 3.2) * Math.sin(Math.PI * k ** 0.6) : 0;
            if (h > 2) list.push([c.x + i * c.r * 0.52, c.foot + 1 - k * k * 9, 8 * (1 - k * k * 0.7), h, t * 16 + i * 2]);
        }
        flames(d, list, c.p);
    },
    // 왕관 모양으로 튀는 물방울
    water: (d, t, c) => toss(t, c, 7, 16, c.r * 1.55, (x, y, k, i) => {
        if (k < 0.75) d.sprite(CHIP.water, Math.round(x), Math.round(y + 4 - (3 - Math.abs(i - 3)) * 5 * Math.sin(Math.PI * k)));
        else ball(d, x, y, 1.8, c.p);
    }),
    // 몸 둘레에서 번쩍이는 짧은 번개
    electric(d, t, c) {
        if (t > 0.38) return;
        const step = Math.floor(t * 16), len = c.r * 1.05 * ease(clamp(t / 0.12)), bolts = [];
        for (let i = 0; i < 5; i++) {
            if ((i + step) % 3 === 0 && t > 0.1) continue;
            const a = 0.35 + TAU * i / 5 + step * 0.25, ux = Math.cos(a), uy = Math.sin(a) * 0.85, from = c.r * 0.55;
            bolts.push([[0, 0], [0.35, 3], [0.6, -3], [1, 1]].map(([q, side]) => [c.x + ux * (from + len * q) - uy * side, c.y + uy * (from + len * q) + ux * side]));
        }
        const all = (w, color) => bolts.forEach(b => b.slice(1).forEach((q, i) => d.line(...b[i], ...q, w, color)));
        d.outlined(() => all(3, c.p.m));
        all(1, c.p.w);
    },
    // 튀는 돌
    rock: (d, t, c) => toss(t, c, 7, 14, c.r * 1.4, (x, y, k, i) => d.sprite(i % 3 === 1 && k < 0.7 ? ROCK_MID : ROCK_SMALL, Math.round(x), Math.round(y), { flip: i % 2 > 0 }), 0.46),
    // 양옆으로 번지는 흙먼지와 흙덩이
    ground(d, t, c) {
        const k = t / 0.46;
        if (k < 1) for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
            ball(d, c.x + side * (5 + (4 + i * 9.5) * ease(k)), c.foot - 1 - i % 2 * 4 - k * 4, (6.2 - i * 1.3) * (1 - k ** 2.2), c.p);
        toss(t, c, 4, 12, c.r, (x, y, u, i) => d.sprite(ROCK_SMALL, Math.round(x), Math.round(y), { flip: i % 2 > 0 }), 0.44);
    },
    // 떠오르다 톡 터지는 거품
    poison(d, t, c) {
        for (let i = 0; i < 6; i++) {
            const k = (t - i % 3 * 0.04) / 0.38, x = c.x + (i / 2.5 - 1) * c.r * 1.4 + Math.sin(k * 7 + i) * 2, y = c.y + 7 - i % 2 * 7 - k * (14 + rnd(i) * 9);
            if (k <= 0 || k >= 1) continue;
            if (k < 0.82) ball(d, x, y, (2.4 + rnd(i + 5) * 2.4) * Math.min(1, 0.5 + k * 2), c.p);
            else d.outlined(() => { for (const [ox, oy] of [[-3, 0], [3, 0], [0, -3]]) d.rect(Math.round(x + ox), Math.round(y + oy), 1, 1, c.p.l); });
        }
    },
    // 잇따라 퍼지는 고리 둘
    psychic(d, t, c) {
        for (const i of [0, 1]) {
            const k = (t - i * 0.11) / 0.32;
            if (k > 0 && k < 1) d.outlined(() => d.ring(c.x, c.y, c.r * lerp(0.6, 1.6, ease(k)), 3.4 * (1 - k) + 1, i ? c.p.w : c.p.m));
        }
    },
    // 꼬리를 끌며 떠오르는 도깨비불
    ghost(d, t, c) {
        for (let i = 0; i < 4; i++) {
            const k = (t - i % 2 * 0.05) / 0.4, list = [];
            if (k <= 0 || k >= 1) continue;
            for (let j = 0; j < 5; j++) {
                const u = k - j * 0.07;
                if (u > 0) list.push([c.x + (i - 1.5) * c.r * 0.85 + Math.sin(u * 8 + i * 1.7) * 4, c.y + 7 - u * (20 + i % 2 * 6), (4.2 - j * 0.75) * (1 - k ** 3)]);
            }
            tube(d, list, c.p);
        }
    },
    // 둘레로 밀려나는 검은 덩어리
    dark: (d, t, c) => scatter(t, c, 7, (x, y, k, i) => {
        const r = (4.6 + i % 2) * (1 - k * k);
        if (r <= 1) return;
        d.outlined(() => d.disc(x, y, r, c.p.m));
        if (r > 2.5) d.disc(x - 1, y - 1, r * 0.35, c.p.l);
    }, { turn: 0.9 }),
    // 튀는 쇳조각과 마지막 반짝임
    steel(d, t, c) {
        const k = t / 0.3, shine = (t - 0.14) / 0.24;
        if (k < 1) for (let i = 0; i < 8; i++) {
            const a = 0.2 + TAU * i / 8, ux = Math.cos(a), uy = Math.sin(a) * 0.85, q = c.r * lerp(0.6, 1.5, ease(k)), to = q + 7 * (1 - k);
            d.outlined(() => d.line(c.x + ux * q, c.y + uy * q, c.x + ux * to, c.y + uy * to, k < 0.6 ? 2 : 1, i % 2 ? c.p.w : c.p.l));
        }
        if (shine > 0 && shine < 1) star(d, c.x + c.r * 0.7, c.y - c.r * 0.7, 7 * Math.sin(Math.PI * shine), c.p.w, 0.3);
    },
    // 충격 고리와 파편
    fighting(d, t, c) {
        const k = t / 0.34;
        if (k < 1) d.outlined(() => d.ring(c.x, c.y, c.r * lerp(0.5, 1.7, ease(k)), 4.5 * (1 - k) + 1, k < 0.4 ? c.p.w : c.p.l));
        scatter(t, c, 6, (x, y, u) => u < 0.85 && ball(d, x, y, 3.6 * (1 - u * u), c.p), { life: 0.36 });
    },
    // 몸을 감싸며 도는 구슬 넷
    dragon(d, t, c) {
        const k = t / 0.44;
        if (k < 1) for (let i = 0; i < 4; i++) {
            const list = [];
            for (let j = 3; j >= 0; j--) {
                const u = k - j * 0.05, a = TAU * i / 4 + u * 4.5, far = c.r * lerp(0.6, 1.5, ease(u));
                if (u > 0) list.push([c.x + Math.cos(a) * far, c.y + Math.sin(a) * far * 0.8, (4.6 - j) * (1 - k ** 3)]);
            }
            tube(d, list, c.p);
        }
    },
};

// 흔적 그리기. t: 흔적이 시작하고 지난 시간(초). 0.48초 안에 끝납니다.
const trace = (d, t, c) => t > 0 && (TRACES[c.type] ?? TRACES.normal)(d, t, c);

// 불길 여러 개 [x, 바닥 y, 폭, 높이, 흔들림]를 하나로 묶음. 안쪽으로 갈수록 밝음
function flames(d, list, p) {
    d.outlined(() => list.forEach(f => flame(d, ...f, p.m)));
    list.forEach(([x, y, w, h, sway]) => h > 5 && flame(d, x, y - 1, w * 0.6, h * 0.65, sway, p.l));
    list.forEach(([x, y, w, h, sway]) => h > 9 && flame(d, x, y - 1, w * 0.32, h * 0.36, sway, p.w));
}

// --- 날아가는 구슬: 타입마다 생김새와 꼬리가 다름 ---
// body(d, x, y, r, t, p): 구슬. t: 지난 시간(초)
// tail: 뒤따르는 것. "smoke" 연기, "drip" 떨어지는 방울, "chip" 타입 조각, "comet" 하나로 이어진 꼬리, 없으면 작은 구슬
const lump = (d, x, y, r, t, p) => puff(d, Array.from({ length: 5 }, (_, i) => { // 물렁한 덩어리
    const a = TAU * i / 5 + 0.5, q = r * (0.52 + 0.1 * Math.sin(t * 26 + i * 2.4));
    return [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.45, q];
}), p);
const disk = (d, x, y, r, p, inner = 0.76, white = 0) => { // 고르게 겹친 동그라미
    d.outlined(() => d.disc(x, y, r, p.m));
    d.disc(x, y, r * inner, p.l);
    if (white) d.disc(x, y, r * white, p.w);
};
const shadowOrb = { // 섀도볼: 검은 속을 연기가 감싸고 돎
    tail: "smoke",
    body(d, x, y, r, t, p) {
        d.outlined(() => {
            for (let i = 0; i < 4; i++) { const a = t * 11 + i * TAU / 4; d.disc(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, r * 0.74, p.m); }
        });
        d.disc(x, y, r * 0.74, p.o);
        d.disc(x - r * 0.28, y - r * 0.3, r * 0.28, p.l);
        d.rect(Math.round(x - r * 0.38), Math.round(y - r * 0.42), 2, 1, p.w);
    },
};
const ORBS = {
    normal: { body: (d, x, y, r, t, p) => { ball(d, x, y, r, p); star(d, x, y, r * 0.8, p.w, 0.5, Math.floor(t * 12) % 2 * TAU / 8); } },
    fire: { tail: "comet", body: (d, x, y, r, t, p) => { d.disc(x, y, r * 0.72, p.l); d.disc(x, y, r * 0.42, p.w); } },
    dragon: { tail: "comet", body: (d, x, y, r, t, p) => { d.disc(x, y, r * 0.72, p.l); d.ring(x, y, r * 0.62, 1.6, p.w, t * 16, t * 16 + 2); d.ring(x, y, r * 0.62, 1.6, p.w, t * 16 + 3.14, t * 16 + 5.14); } },
    // 물의파동: 거품 고리가 감싼 물 뭉치
    water: {
        tail: "drip",
        body(d, x, y, r, t, p) {
            ball(d, x, y, r, p);
            for (let i = 0; i < 4; i++) { const a = t * 13 + i * TAU / 4; d.outlined(() => d.disc(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1) * 0.5, 1.7, p.w)); }
        },
    },
    // 일렉트릭볼, 전자포: 번개 띠가 자리를 바꿔 가며 감쌈
    electric: {
        body(d, x, y, r, t, p) {
            disk(d, x, y, r * 0.86, p, 0.76, 0.42);
            const step = Math.floor(t * 18);
            for (let i = 0; i < 3; i++) {
                const a = step * 1.1 + i * TAU / 3, at = (b, q) => [x + Math.cos(a + b) * r * q, y + Math.sin(a + b) * r * q], bend = [at(-0.5, 0.95), at(-0.12, 1.5), at(0.1, 1.02), at(0.5, 1.55)];
                d.outlined(() => bend.slice(1).forEach((q, j) => d.line(...bend[j], ...q, 2, p.m)));
                bend.slice(1).forEach((q, j) => d.line(...bend[j], ...q, 1, p.w));
            }
        },
    },
    // 에너지볼, 씨폭탄: 톱니처럼 꿈틀대는 기운
    grass: {
        tail: "chip",
        body(d, x, y, r, t, p) {
            d.outlined(() => d.poly(starPoints(x, y, r * 1.2, 0.72, 6, t * 7), p.m));
            d.disc(x, y, r * 0.68, p.l);
            d.disc(x - r * 0.12, y - r * 0.14, r * 0.38, p.w);
        },
    },
    // 기운이 두 줄기로 감아 도는 구슬 (파동탄, 기합구슬)
    fighting: {
        tail: "ring",
        body(d, x, y, r, t, p) {
            disk(d, x, y, r, p, 0.78, 0.5);
            for (const off of [0, Math.PI]) d.ring(x, y, r * 0.95, r * 0.26, p.w, t * 20 + off, t * 20 + off + 1.5);
        },
    },
    // 사이코쇼크: 가운데가 빈 고리를 두른 구슬
    psychic: {
        tail: "ring",
        body(d, x, y, r, t, p) {
            disk(d, x, y, r, p, 0.7);
            d.outlined(() => d.disc(x, y, r * 0.3, p.w));
            tube(d, hoop(x, y, r * 1.45, 1.1, { flat: 0.35, turn: t * 10 }).filter(b => b[1] > y), p);
        },
    },
    poison: { tail: "drip", body: lump },
    ground: { tail: "drip", body: lump },
    ghost: shadowOrb,
    dark: shadowOrb,
    // 문포스: 보름달
    fairy: {
        tail: "chip",
        body(d, x, y, r, t, p) {
            disk(d, x, y, r * 1.08, p, 0.84);
            d.disc(x - r * 0.2, y - r * 0.22, r * 0.62, p.w);
            d.disc(x + r * 0.42, y + r * 0.12, r * 0.2, p.m);
            d.disc(x + r * 0.02, y + r * 0.52, r * 0.16, p.m);
        },
    },
    // 마그넷봄: 띠를 두른 쇠공
    steel: {
        body(d, x, y, r, t, p) {
            ball(d, x, y, r, p);
            d.rect(Math.round(x - r * 0.86), Math.round(y), Math.round(r * 1.72), 2, p.o);
            d.outlined(() => d.disc(x + Math.sin(t * 20) * r * 0.5, y + 1, 1.7, p.w));
        },
    },
    // 꽃가루경단: 보송보송한 뭉치
    bug: {
        tail: "chip",
        body(d, x, y, r, t, p) { puff(d, Array.from({ length: 7 }, (_, i) => { const a = TAU * i / 7 + t * 4; return [x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5]; }), p); d.disc(x, y, r * 0.42, p.w); },
    },
    ice: {
        tail: "chip",
        body(d, x, y, r, t, p) { d.outlined(() => d.poly(starPoints(x, y, r * 1.25, 0.62, 6, 0.52), p.m)); d.disc(x, y, r * 0.7, p.l); d.disc(x - 1, y - 1, r * 0.4, p.w); },
    },
    rock: { body: (d, x, y) => d.sprite(ROCK_BIG, x, y) },
};

const SPLAT = new Set(["water", "poison", "ground", "fire", "ghost", "grass", "bug"]); // 터질 때 덩어리가 튀는 타입
const RINGED = new Set(["psychic", "fighting", "dark"]);                               // 흔적에 이미 고리나 덩어리가 있는 타입

// 구슬과 꼬리. at(s): 쏘고 s초 뒤의 자리
function flyingOrb(d, t, c, r, at) {
    const { p } = c, { body, tail } = ORBS[c.type] ?? { body: (d, x, y, r, t, p) => ball(d, x, y, r, p) }, [x, y] = at(t).map(Math.round), late = i => t - i * 0.04;
    if (tail === "comet") {
        d.outlined(() => { for (let i = 6; i >= 0; i--) if (late(i / 2) >= 0) { const [X, Y] = at(late(i / 2)); d.disc(X, Y + Math.sin(t * 45 + i * 2) * i * 0.3, r * (1 - i * 0.12), p.m); } });
        for (let i = 4; i > 0; i--) if (late(i / 2) >= 0) d.disc(...at(late(i / 2)), r * 0.7 * (1 - i * 0.12), p.l);
    } else for (const i of [3, 2, 1]) {
        if (late(i) < 0) continue;
        const [X, Y] = at(late(i)), q = r * (0.7 - i * 0.13);
        if (tail === "smoke") d.outlined(() => d.disc(X, Y + Math.sin(t * 30 + i * 2) * 2, q * 1.2, p.m));
        else if (tail === "drip") ball(d, X, Y + i * i * 1.3, q * 0.75, p);
        else if (tail === "ring") d.outlined(() => d.ring(X, Y, r * (0.75 + i * 0.12), 1.5, i % 2 ? p.l : p.m));
        else if (tail === "chip" && i % 2) d.sprite(CHIP[c.type], Math.round(X), Math.round(Y + (i - 2) * 4), { flip: i > 1 });
        else ball(d, X, Y, q, p);
    }
    body(d, x, y, r, t, p);
}

// --- 굵은 줄기(torrent)의 두 가지 모습 ---
// flow: 줄기를 이루는 덩어리 [x, y, 반지름, 자리 0~1, 번호], hub: 부딪힌 곳의 크기, s: 닿은 뒤 지난 시간(초), size: 내 쪽은 점이 커서 조금 줄이는 배율

// 불: 줄기 위로 불꽃이 일렁이고, 맞은 쪽은 불길에 휩싸임
function blazing(d, t, c, flow, hub, s, size) {
    const { p } = c, R = c.r * size, fade = clamp((0.76 - s) / 0.16), beat = Math.floor(t * 15), tongues = [];
    for (const [x, y, r, u, i] of flow) if (u > 0.15 && (i + Math.floor(t * 20)) % 4 === 0) tongues.push([x, y - r * 0.2, r * 1.5, r * 2, t * 18 + i]);
    if (s > 0) for (let i = -2; i <= 2; i++) {
        const h = (25 - Math.abs(i) * 4.5) * size * clamp(s / 0.12) * fade * (0.85 + 0.3 * rnd(i + 5 + beat * 7));
        if (h > 4) tongues.push([c.x + i * R * 0.5, c.foot + 1, 10 * size * fade, h, t * 16 + i * 2]);
    }
    d.outlined(() => {
        for (const [x, y, r] of flow) d.disc(x, y, r, p.m);
        for (const f of tongues) flame(d, ...f, p.m);
        if (hub > 1) d.disc(c.x, c.y, hub, p.m);
    });
    for (const [x, y, w, h, sway] of tongues) if (h > 6) flame(d, x, y - 1, w * 0.6, h * 0.65, sway, p.l);
    for (const [x, y, w, h, sway] of tongues) if (h > 12) flame(d, x, y - 1, w * 0.32, h * 0.36, sway, p.w);
    for (const [x, y, r] of flow) d.disc(x, y, r * 0.66, p.l);
    for (const [x, y, r] of flow) d.disc(x, y, r * 0.36, p.w);
    if (hub > 1) { d.disc(c.x, c.y, hub * 0.72, p.l); d.disc(c.x, c.y, hub * 0.42, p.w); }
    // 몸 위로 날리는 불똥
    if (s > 0) for (let i = 0; i < 12; i++) {
        const k = (s - i * 0.045) / 0.32, n = k < 0.8 ? 2 : 1;
        if (k > 0.55 && k < 1) d.outlined(() => d.rect(Math.round(c.x + (rnd(i * 3) * 2 - 1) * R * 1.4), Math.round(c.y - 6 - k * 24), n, n, n > 1 ? p.w : p.l));
    }
}

// 물: 매끈한 줄기 속을 밝은 결이 흐르고, 부딪힌 곳에서 둥근 물보라가 부서져 물방울이 떨어짐
function gushing(d, t, c, flow, hub, s, size) {
    const { p } = c, R = c.r * size, beat = Math.floor(t * 15) % 2, crown = [];
    if (hub > 1) for (let i = 0; i < 9; i++) {
        const a = TAU * i / 9 + beat * 0.35;
        crown.push([c.x + Math.cos(a) * hub * 1.05, c.y + Math.sin(a) * hub, 3.2 + (i + beat) % 2 * 1.4]);
    }
    d.outlined(() => {
        for (const [x, y, r] of flow) d.disc(x, y, r, p.m);
        for (const b of crown) d.disc(...b, p.m);
        if (hub > 1) d.disc(c.x, c.y, hub, p.m);
    });
    for (const [x, y, r] of flow) d.disc(x, y - r * 0.22, r * 0.62, p.l);
    for (const [x, y, r, u] of flow) if ((u * 5 - t * 7 + 20) % 1 < 0.5) d.disc(x, y - r * 0.3, Math.max(1, r * 0.3), p.w);
    if (hub > 1) d.disc(c.x, c.y, hub * 0.72, p.l);
    for (const [x, y, r] of crown) d.disc(x - 0.5, y - 0.5, r * 0.62, p.l);
    if (hub > 1) d.disc(c.x, c.y, hub * 0.42, p.w);
    if (s > 0) for (let i = 0; i < 13; i++) {
        const k = (s - i * 0.043) / 0.34, side = rnd(i * 3) * 2 - 1;
        if (k <= 0 || k >= 1) continue;
        const x = c.x + side * (R * 0.8 + 22 * k) + c.dir * 7 * k, y = c.y - (12 + rnd(i) * 14) * 3.2 * k * (1 - k) + k * k * 15;
        if (k < 0.7 && i % 2) d.sprite(CHIP[c.type], Math.round(x), Math.round(y));
        else ball(d, x, y, 2.4 * (1 - k * 0.4), p);
    }
}

// 몸을 가두는 얼음 기둥. (x, y): 밑동 가운데. shine(0~1): 비스듬히 스쳐 지나가는 빛
function iceblock(d, x, y, h, w, p, shine) {
    const s = Math.round(w / 2), top = Math.round(y - h), bend = Math.round(y - h * 0.74);
    x = Math.round(x);
    y = Math.round(y);
    const face = (a, b, color) => d.poly([[x + a * s, y], [x + a * s, bend], [x + a * s * 0.45, top], [x + b * s * 0.45, top], [x + b * s, bend], [x + b * s, y]], color); // 폭의 a~b(-1~1)만큼인 면
    d.outlined(() => face(-1, 1, p.m));
    face(-1, 0.45, p.l);
    if (h < 9) return;
    face(-0.75, -0.4, p.w);
    if (shine > 0 && shine < 1) for (let Y = top + 1; Y < y; Y++) for (let i = 0; i < 4; i++) {
        const X = Math.round(lerp(-s * 1.6, s * 1.6, shine)) + i - Math.round((Y - top) * 0.4), half = Y < bend ? s * lerp(0.45, 1, (Y - top) / (bend - top)) : s;
        if (Math.abs(X) < half - 1) d.px(x + X, Y, WHITE);
    }
}

export const SCENES = {
    // ---------- 닿는 기술 ----------
    hit: { touch: true, hit: 0, end: 0.57, draw(d, t, c) { trace(d, t - 0.09, c); impact(d, t, c); } },

    // 발톱 자국 세 줄: 위에서 아래로 차례로 그어지고, 시작한 쪽부터 사라짐
    claw: {
        touch: true, hit: 0.14, end: 0.7,
        draw(d, t, c) {
            const { p, dir } = c;
            trace(d, t - 0.22, c);
            for (let i = 0; i < 3; i++) {
                const u1 = clamp((t - i * 0.035) / 0.08), u0 = clamp((t - 0.24 - i * 0.03) / 0.12);
                if (u1 - u0 < 0.05) continue;
                const off = (i - 1) * 7, len = c.r + (i === 1 ? 3 : 0), x = c.x - dir * off, y = c.y + off * 0.6;
                const curve = [[x - dir * len, y - len], [x + dir * 5, y - 5], [x + dir * len * 0.8, y + len]], w = (i === 1 ? 2.8 : 2.3) * Math.min(1, (u1 - u0) * 1.6);
                d.outlined(() => d.poly(ribbon(...curve, u0, u1, w), p.l));
                d.poly(ribbon(...curve, u0, u1, w * 0.5), p.w);
            }
        },
    },

    // 베기: 몸을 덮는 초승달이 휙 그어지고 얇아짐
    slash: {
        touch: true, hit: 0.1, end: 0.66,
        draw(d, t, c) {
            trace(d, t - 0.18, c);
            const { p, dir } = c, R = c.r + 4, k = clamp(t / 0.1), out = clamp((t - 0.12) / 0.2);
            const u1 = 1 - (1 - k) * (1 - k), u0 = out * 0.35, w = lerp(2.4, 5.4, k) * (1 - out);
            const curve = [[c.x - dir * R, c.y - R + 1], [c.x + dir * (R + 2), c.y - R + 1], [c.x + dir * R * 0.8, c.y + R]];
            if (w < 0.6) return;
            d.outlined(() => d.poly(ribbon(...curve, u0, u1, w), p.m));
            d.poly(ribbon(...curve, u0, u1, w * 0.72), p.l);
            d.poly(ribbon(...curve, u0, u1, w * 0.36), p.w);
            if (t > 0.08 && t < 0.2) d.outlined(() => d.poly(starPoints(curve[2][0], curve[2][1], lerp(7, 2, (t - 0.08) / 0.12), 0.35, 4), p.w));
        },
    },

    // 가위 베기: 두 줄이 차례로 엇갈리고, 엇갈리는 순간 가운데가 번쩍
    cross: {
        touch: true, hit: 0.14, end: 0.7,
        draw(d, t, c) {
            trace(d, t - 0.22, c);
            const { p, dir } = c, R = c.r + 3;
            for (const [i, s] of [dir, -dir].entries()) {
                const u1 = clamp((t - i * 0.08) / 0.06), out = clamp((t - 0.22 - i * 0.02) / 0.14), w = 3.2 * (1 - out) * Math.min(1, u1 * 1.5);
                if (w < 0.6) continue;
                const curve = [[c.x - s * R, c.y - R + 1], [c.x + s * 3, c.y - 4], [c.x + s * R, c.y + R - 1]];
                d.outlined(() => d.poly(ribbon(...curve, out * 0.35, u1, w), p.l));
                d.poly(ribbon(...curve, out * 0.35, u1, w * 0.45), p.w);
            }
            if (t > 0.13 && t < 0.27) d.outlined(() => d.poly(starPoints(c.x, c.y, lerp(11, 2, (t - 0.13) / 0.14), 0.35, 4), p.w));
        },
    },

    // 깨물기: 벌어진 위아래 이빨이 콱 닫히고, 잠깐 물고 있다가 벌어지며 사라짐
    bite: {
        touch: true, hit: 0.16, end: 0.72,
        draw(d, t, c) {
            trace(d, t - 0.24, c);
            const { p } = c, open = c.r + 4, x = Math.round(c.x), shut = clamp((t - 0.08) / 0.08);
            const gap = t < 0.27 ? lerp(open, 2, shut * shut) : lerp(2, 8, (t - 0.27) / 0.08), pal = { ...p, w: WHITE };
            if (t < 0.35) {
                d.sprite(FANGS, x, Math.round(c.y - gap), { pal });
                d.sprite(FANGS, x, Math.round(c.y + gap), { flipY: true, pal });
            }
            const k = (t - 0.16) / 0.26;
            if (k < 0 || k > 1) return;
            for (let i = 0; i < 4; i++) {
                const sx = i < 2 ? -1 : 1, sy = i % 2 ? 1 : -1;
                d.outlined(() => d.disc(x + sx * (13 + k * 11), c.y + sy * (2 + k * 6) + k * k * 5, lerp(2.4, 0.7, k), i % 2 ? p.l : p.w));
            }
        },
    },

    // 주먹과 발: 속도선을 끌고 날아와 꽂힘 (발은 위에서 비스듬히)
    punch: { touch: true, hit: 0.12, end: 0.69, draw: (d, t, c) => strike(d, t, c, FIST, ...aim(c)) },
    kick: { touch: true, hit: 0.12, end: 0.69, draw: (d, t, c) => strike(d, t, c, FOOT, c.dir * 0.64, 0.77) },

    // 찌르기: 나사 홈이 있는 굵은 뿔이 쑥 들어왔다 빠짐
    horn: {
        touch: true, hit: 0.12, end: 0.69,
        draw(d, t, c) {
            trace(d, t - 0.21, c);
            const { p } = c, [ux, uy] = aim(c), side = ux > 0 ? -1 : 1, nx = -uy * side, ny = ux * side;
            impact(d, t - 0.12, c, 0.95);
            if (t >= 0.32) return;
            const k = clamp(t / 0.12), out = clamp((t - 0.2) / 0.12), at = t < 0.12 ? lerp(-24, 7, 1 - (1 - k) * (1 - k)) : lerp(7, -24, out * out);
            const size = 1 - out * 0.45, L = 24 * size, W = 7 * size, tip = [c.x + ux * at, c.y + uy * at], bx = tip[0] - ux * L, by = tip[1] - uy * L;
            const up = [bx + nx * W, by + ny * W], down = [bx - nx * W, by - ny * W], back = [bx - ux * 3 * size, by - uy * 3 * size];
            d.outlined(() => d.poly([up, back, down, tip], p.m));
            d.poly([up, back, tip], p.l);
            d.poly([[bx + nx * W * 0.65, by + ny * W * 0.65], [bx + nx * W * 0.15, by + ny * W * 0.15], tip], p.w);
            for (const f of [0.35, 0.65]) {
                const x = lerp(bx, tip[0], f), y = lerp(by, tip[1], f), w = W * (1 - f) * 0.85;
                d.line(x + nx * w, y + ny * w, x - nx * w, y - ny * w, 1, p.o);
            }
            if (t < 0.14) d.outlined(() => {
                for (const s of [-1, 1]) {
                    const x = tip[0] - ux * 8 + nx * s * 11, y = tip[1] - uy * 8 + ny * s * 11;
                    d.line(x, y, x - ux * 13, y - uy * 13, 2, p.w);
                }
            });
        },
    },

    // 덩굴·꼬리 휘두르기: 끝으로 갈수록 가는 굵은 띠가 위에서 후려침
    whip: {
        touch: true, hit: 0.13, end: 0.7,
        draw(d, t, c) {
            const { p, dir } = c;
            trace(d, t - 0.22, c);
            impact(d, t - 0.13, c, 0.95, c.x + dir * 3, c.y + 1);
            if (t >= 0.3) return;
            // [밑동, 휜 곳, 끝]을 몸 가운데에서 본 자리 (오른쪽 공격 기준): 치켜듦 → 넘어옴 → 후려침 → 빠짐
            const [a, b, e] = t < 0.06 ? [[-30, 8], [-30, -26], [-6, -24]] : t < 0.13 ? [[-30, 6], [-14, -30], [12, -16]]
                : t < 0.22 ? [[-31, 5], [-8, -17], [8, 3]] : [[-33, 8], [-18, -2], [-2, 13]];
            const curve = [a, b, e].map(([x, y]) => [c.x + dir * x, c.y + y]), shape = k => lerp(1, 0.45, k);
            d.outlined(() => d.poly(ribbon(...curve, 0, 1, 3.4, shape, 14), p.m));
            d.poly(ribbon(...curve.map(([x, y]) => [x, y - 0.8]), 0, 1, 1.7, shape, 14), p.l);
        },
    },

    // ---------- 땅과 바위 ----------
    // 바위가 차례로 떨어져 부딪히고 튕겨 나감
    rocks: {
        hit: 0.22, end: 0.66,
        draw(d, t, c) {
            const { dir } = c;
            dust(d, (t - 0.22) / 0.4, c);
            for (const [at, rock, ox, oy, vx, up] of [[0, ROCK_MID, -10, -1, -17, 11], [0.08, ROCK_BIG, 1, -2, 18, 14], [0.16, ROCK_SMALL, 11, 1, 15, 10], [0.24, ROCK_BIG, -6, 2, -15, 9]]) {
                const k = (t - at) / 0.14, b = (t - at - 0.14) / 0.26;
                if (k < 0 || b > 1) continue;
                const x = c.x + dir * (ox + (b > 0 ? vx * b : 3 * (k - 1))), y = c.y + oy + (b > 0 ? b * b * 18 - Math.sin(Math.PI * b) * up : -42 * (1 - k * k));
                d.sprite(b > 0.7 ? ROCK_SMALL : rock, Math.round(x), Math.round(y), { flip: b > 0.35 });
            }
        },
    },

    // 뾰족한 바위 기둥 다섯 개가 땅을 뚫고 솟음
    spikes: {
        hit: 0.22, end: 0.6,
        draw(d, t, c) {
            const { p, dir } = c, sink = clamp((t - 0.44) / 0.14), wide = 21 * clamp(t / 0.18) * (1 - sink);
            if (wide > 2) d.line(c.x - wide, c.foot + 2, c.x + wide, c.foot + 2, 2, p.o);
            for (const [ox, w, high, dy, order] of [[-16, 7, 14, 1, 0], [16, 7, 13, 1, 4], [-9, 8, 21, 0, 1], [9, 8, 19, 0, 3], [0, 10, 29, 2, 2]]) {
                const rise = clamp((t - order * 0.035) / 0.08), h = high * (1 - (1 - rise) * (1 - rise)) * (1 - sink * sink);
                if (h < 2) continue;
                const x = c.x + dir * ox, y = c.foot + dy, half = w / 2, sh = h * 0.7;
                d.outlined(() => d.poly([[x - half, y], [x - half * 0.85, y - sh], [x - 1, y - h], [x + 1, y - h], [x + half * 0.85, y - sh], [x + half, y]], p.m));
                d.poly([[x - half, y], [x - half * 0.85, y - sh], [x - 1, y - h], [x, y - h], [x, y]], p.l);
                if (h > 8) d.line(x - half * 0.85 + 1, y - sh, x - 1, y - h + 1, 1, p.w);
            }
            const k = (t - 0.05) / 0.32;
            if (k > 0 && k < 1) for (let i = 0; i < 4; i++)
                d.outlined(() => d.disc(c.x + dir * ((i - 1.5) * 12 + (i < 2 ? -6 : 6) * k), c.foot - Math.sin(Math.PI * k) * (9 + i % 2 * 5), lerp(2.6, 1, k), p.m));
        },
    },

    // 지진: 발밑이 양옆으로 갈라지며 바위가 번갈아 솟구쳤다 꺼지고, 흙먼지와 돌이 튐
    quake: {
        hit: 0.2, end: 0.88,
        draw(d, t, c) {
            const { p, foot } = c, open = ease(clamp(t / 0.16)) * (1 - clamp((t - 0.68) / 0.18)), wide = c.r * 2.5, size = c.r / (c.dir < 0 ? 16 : 14), crack = [[0, 1], [0.24, 5], [0.48, 0], [0.74, 5], [1, 1]];
            const split = (more, color, down) => {
                for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
                    const g = clamp(open * 4 - i), [x0, y0] = crack[i], [x1, y1] = crack[i + 1];
                    if (g > 0) d.line(c.x + s * x0 * wide, foot + y0 + down, c.x + s * lerp(x0, x1, g) * wide, foot + lerp(y0, y1, g) + down, 5 - i + more, color);
                }
            };
            split(2, p.m, 0);
            split(0, p.l, 1);
            split(0, p.o, 0);
            dust(d, (t - 0.12) / 0.3, c, 1.6);
            // 바위 [자리, 폭, 높이, 솟는 차례]
            for (const [x, w, h, turn] of [[-0.62, 11, 15, 0], [0.75, 12, 18, 1], [-1.45, 12, 14, 2], [1.6, 11, 12, 3], [-2.2, 9, 8, 4], [2.3, 9, 8, 5]]) {
                const s = t - 0.1 - turn * 0.035, up = s < 0.1 ? ease(clamp(s / 0.1)) : 1 - clamp((s - 0.34) / 0.2) ** 2;
                if (s > 0 && up > 0.12) slab(d, c.x + x * c.r, foot + 4 - turn % 2 * 3, w * size, h * size * up, p, x * 0.45);
            }
            for (const [late, n, up] of [[0.14, 3, 24], [0.3, 4, 15]]) toss(t - late, c, n, up * size, c.r * 2, (x, y, k, i) => d.sprite((i + n) % 3 && k < 0.75 ? ROCK_MID : ROCK_SMALL, Math.round(x), Math.round(y + 4), { flip: i % 2 > 0 }), 0.48);
        },
    },

    // 쓰러질 때: 몸이 땅에 닿으면서 먼지구름이 발밑에서 양옆으로 갈라져 나감
    poof: {
        hit: 0.1, end: 0.6,
        draw(d, t, c) {
            const { p } = c, k = t / 0.6, e = 1 - (1 - k) ** 2, puffs = [];
            for (const s of [-1, 1]) for (const [far, up, size] of [[14, 0, 5], [8, 3, 6], [2, 1, 5]]) {
                const r = size * (k < 0.2 ? 0.6 + k * 2 : 1 - ((k - 0.2) / 0.8) ** 1.5);
                if (r > 1) puffs.push([c.x + s * (far * 0.8 + e * (c.r + far * 0.4)), c.foot - r * 0.5 - up * (1 + e), r]);
            }
            d.outlined(() => puffs.forEach(([x, y, r]) => d.disc(x, y, r, p.m)));
            puffs.forEach(([x, y, r]) => r > 2 && d.disc(x - r * 0.1, y - r * 0.25, r * 0.75, p.l));
        },
    },

    // ---------- 날아가는 기술 ----------
    // 입에서 타입 조각이 줄지어 뿜어져 나가 상대에서 흩어짐
    stream: {
        hit: 0.24, end: 0.88,
        draw(d, t, c) {
            const { p } = c, chip = CHIP[c.type];
            if (t < 0.46) ball(d, c.mx, c.my, 3 + (Math.floor(t * 20) & 1) * 1.5, p);
            for (let i = 0; i < 13; i++) {
                const u = (t - i * 0.035) / 0.24, flip = ((Math.floor(t * 14) + i) & 1) === 1;
                if (u < 0 || u > 1.7) continue;
                if (u < 1) {
                    d.sprite(chip, Math.round(lerp(c.mx, c.x, u)), Math.round(lerp(c.my, c.y, u) + Math.sin(u * 10 + i * 1.5) * (1 + u * 4)), { flip });
                    continue;
                }
                const v = (u - 1) / 0.7, turn = (i % 6 - 2.5) * 0.72 + (rnd(i * 5) - 0.5) * 0.4, far = (3 + c.r * 1.25) * v;
                const x = Math.round(c.x + Math.cos(turn) * far * c.dir), y = Math.round(c.y + Math.sin(turn) * far);
                if (v < 0.6) d.sprite(chip, x, y, { flip });
                else ball(d, x, y, (1 - v) * 6, p);
            }
            trace(d, t - 0.4, { ...c, r: c.r * 0.85 });
            impact(d, t - 0.24, c);
        },
    },

    // 굵은 줄기(화염방사, 하이드로펌프): 입에서 상대까지 이어진 줄기 속을 덩어리가 흘러가고, 뿜는 동안 닿은 곳에 계속 부딪힘
    torrent: {
        hit: 0.24, end: 1,
        draw(d, t, c) {
            const { p } = c, fire = c.type === "fire", size = c.dir < 0 ? 0.8 : 1, s = t - 0.22, flow = [];
            const head = clamp(t / 0.24), tail = clamp((t - 0.7) / 0.18), beat = Math.floor(t * 15) % 2;
            for (let i = 0; i <= 26; i++) {
                const u = i / 26, x = lerp(c.mx, c.x, u), y = lerp(c.my, c.y, u), push = Math.sin(u * 15 - t * 42);
                if (u < tail || u > head) continue;
                if (fire) flow.push([x, y + Math.sin(u * 7 - t * 22) * 2.2 * u, (lerp(2.8, 7.6, u) + push * 1.3) * size, u, i]);
                else flow.push([x, y + Math.sin(u * 9 - t * 30) * 0.8, (lerp(3.4, 6, u) + push * 0.5) * size, u, i]);
            }
            const hub = s > 0 && t < 0.86 ? c.r * size * (0.62 + beat * 0.1) * clamp(s / 0.06) * clamp((0.9 - t) / 0.14) : 0;
            (fire ? blazing : gushing)(d, t, c, flow, hub, s, size);
            if (t > 0 && !tail) { d.outlined(() => d.disc(c.mx, c.my, 4 + beat, p.l)); d.disc(c.mx, c.my, 2.4 + beat, WHITE); }
        },
    },

    // 조각 세 개가 곧장 날아가 꽂힘 (씨앗, 바늘, 고드름)
    shots: {
        hit: 0.18, end: 0.88,
        draw(d, t, c) {
            const { p } = c, [ux, uy] = aim(c);
            trace(d, t - 0.4, { ...c, r: c.r * 0.85 });
            for (let i = 0; i < 3; i++) {
                const u = (t - i * 0.06) / 0.18, x = c.x + uy * (i - 1) * 9, y = c.y - ux * (i - 1) * 9, sx = c.mx + uy * (i - 1) * 4, sy = c.my - ux * (i - 1) * 4;
                if (u < 0) continue;
                if (u < 1) {
                    const px = lerp(sx, x, u), py = lerp(sy, y, u), len = Math.min(13, u * 40);
                    d.outlined(() => d.line(px - ux * 5, py - uy * 5, px - ux * len, py - uy * len, 2, p.l));
                    d.sprite(CHIP[c.type], Math.round(px), Math.round(py), { flip: c.dir < 0 });
                } else impact(d, t - i * 0.06 - 0.18, c, 0.65, x, y);
            }
        },
    },

    // 타입마다 다른 구슬이 꼬리를 끌고 날아가 터지고, 그 자리에 타입 흔적이 남음
    orb: {
        hit: 0.34, end: 0.92,
        draw(d, t, c) {
            const { p } = c, k = (t - 0.34) / 0.3;
            if (k < 0) {
                flyingOrb(d, t, c, 7 * (0.55 + 0.45 * clamp(t / 0.1)), s => { const u = clamp(s / 0.34) ** 1.3; return [lerp(c.mx, c.x, u), lerp(c.my, c.y, u) - Math.sin(u * Math.PI) * 5]; });
                return;
            }
            trace(d, t - 0.42, c);
            // 기운은 고리로 퍼지고, 물·독·흙·불·그림자 같은 덩어리는 사방으로 튐
            if (SPLAT.has(c.type)) scatter(t - 0.36, c, 9, (x, y, u, i) => ball(d, x, y + u * u * 5, (i % 2 ? 5 : 3.6) * (1 - u ** 1.7), p), { turn: 0.15, life: 0.34 });
            else if (k < 1 && !RINGED.has(c.type)) d.outlined(() => d.ring(c.x, c.y, lerp(8, c.r + 13, ease(k)), k < 0.5 ? 3 : 2, p.l));
            impact(d, t - 0.34, c, 1.15, c.x, c.y);
        },
    },

    // 바람 칼날(에어슬래시): 둥근 초승달 셋이 솜구름을 끌고 잇따라 날아가 스치고, 지나간 자리가 번쩍
    cutter: {
        hit: 0.22, end: 0.84,
        draw(d, t, c) {
            const { p } = c, [ux, uy] = aim(c), a = Math.atan2(uy, ux);
            for (let i = 0; i < 3; i++) {
                const u = (t - i * 0.08) / 0.22, side = [0, -9, 8][i], R = i ? 10 : 12, thin = u > 1 ? 1 - (u - 1) / 0.5 : Math.min(1, 0.5 + u);
                if (u < 0) continue;
                const at = (v, off = 0) => [lerp(c.mx, c.x, v) - uy * side * Math.min(1, v) - ux * off, lerp(c.my, c.y, v) + ux * side * Math.min(1, v) - uy * off];
                if (u < 1.5) {
                    puff(d, [1, 2, 3].map(j => [...at(u, R * 0.5 + j * 5), (3.4 - j * 0.8) * thin]), p);
                    const [x, y] = at(u, R * 0.7), moon = (q, w, half, color) => d.poly(crescent(x, y, q, w * thin, a - half, a + half), color);
                    d.outlined(() => moon(R, R * 0.66, 1.35, p.m));
                    moon(R - 1, R * 0.46, 1.1, p.l);
                    moon(R - 2, R * 0.24, 0.85, p.w);
                }
                const cut = (t - 0.22 - i * 0.08) / 0.24; // 베인 자국
                if (cut > 0 && cut < 1) {
                    const [x, y] = at(1), L = c.r * 0.8, line = [[x + uy * L - ux * 4, y - ux * L - uy * 4], [x + ux * 5, y + uy * 5], [x - uy * L - ux * 4, y + ux * L - uy * 4]];
                    d.outlined(() => d.poly(ribbon(...line, cut * 0.5, 1 - cut * 0.5, 2.6 * (1 - cut)), p.w));
                }
            }
            trace(d, t - 0.38, { ...c, r: c.r * 0.9 });
        },
    },

    // 약한 전기(전기쇼크, 전기자석파): 가는 번개가 상대까지 이어지고 몸 둘레에서 찌릿찌릿
    spark: {
        hit: 0.16, end: 0.62,
        draw(d, t, c) {
            const { p } = c, step = Math.floor(t * 18), u = clamp(t / 0.14), gone = clamp((t - 0.24) / 0.1);
            if (gone < 1) zig(d, lerp(c.mx, c.x, gone), lerp(c.my, c.y, gone), lerp(c.mx, c.x, u), lerp(c.my, c.y, u), 3, p, step * 5);
            if (t < 0.2) ball(d, c.mx, c.my, 3 + step % 2, p);
            trace(d, t - 0.16, c);
            if (t > 0.16 && t < 0.26) star(d, c.x, c.y, c.r * 0.7, p.w, 0.45, step % 2 * TAU / 8);
            for (let i = 0; i < 4; i++) { // 튀는 전기 조각
                const k = (t - 0.2 - i * 0.05) / 0.26;
                if (k > 0 && k < 1) d.sprite(CHIP.electric, Math.round(c.x + [-1.2, 1.15, -0.8, 0.9][i] * c.r), Math.round(c.y + [-6, 4, 9, -9][i] - k * 5), { flip: step % 2 > 0 });
            }
        },
    },

    // 굵은 광선: 입 앞에 구슬이 모였다가 상대까지 쭉 뻗고, 가늘어지며 사라짐
    beam: {
        hit: 0.18, end: 0.96,
        draw(d, t, c) {
            trace(d, t - 0.48, c);
            if (t >= 0.72) return;
            const { p } = c, dx = c.x - c.mx, dy = c.y - c.my, n = Math.max(1, Math.abs(dx), Math.abs(dy)), level = Math.abs(dx) >= Math.abs(dy);
            if (t < 0.12) {
                for (let i = 0; i < 4; i++) d.outlined(() => d.disc(Math.round(c.mx + Math.cos(i * 1.57 + 0.4) * lerp(11, 2, t / 0.12)), Math.round(c.my + Math.sin(i * 1.57 + 0.4) * lerp(11, 2, t / 0.12)), 1.6, p.w));
                ball(d, c.mx, c.my, lerp(2, 5.4, t / 0.12), p);
                return;
            }
            const reach = Math.round(n * clamp((t - 0.12) / 0.06)), out = clamp((t - 0.52) / 0.2), big = out ? 0 : Math.floor(t * 22) & 1;
            const half = out ? (out < 0.45 ? 1 : 0) : 2 + big, burst = reach === Math.round(n) ? (c.r + big * 2.5) * (1 - out * 0.85) : 0, mouth = Math.max(1.5, (4.5 + big) * (1 - out * 0.8));
            // 한 줄씩 세로로 채워서 비스듬한 광선도 계단이 고르게 보입니다.
            const layer = (w, r, r2, color) => {
                d.disc(c.mx, c.my, r, color);
                for (let i = 0; i <= reach; i++) {
                    const x = Math.round(c.mx + dx * i / n), y = Math.round(c.my + dy * i / n);
                    if (level) d.rect(x, y - w, 1, w * 2 + 1, color); else d.rect(x - w, y, w * 2 + 1, 1, color);
                }
                if (r2 >= 3) d.poly(starPoints(c.x, c.y, r2, 0.48, 8, t * 7 * c.dir), color);
            };
            d.outlined(() => layer(half, mouth, burst, half ? p.m : p.w));
            if (half >= 2) layer(half - 1, mouth * 0.72, burst * 0.72, p.l);
            if (half >= 1) layer(Math.max(0, half - 2), mouth * 0.42, burst * 0.4, p.w);
        },
    },

    // 소리: 입에서 굵은 물결이 퍼져 나가고, 닿은 상대 둘레가 부르르 떨림
    voice: {
        hit: 0.28, end: 0.72,
        draw(d, t, c) {
            const { p } = c, turn = Math.atan2(c.y - c.my, c.x - c.mx), far = Math.hypot(c.x - c.mx, c.y - c.my) + c.r, shake = (t - 0.3) / 0.4;
            for (let i = 0; i < 4; i++) {
                const u = (t - i * 0.08) / 0.38, half = u > 0.85 ? (1 - u) / 0.15 : 1.05;
                if (u < 0 || half < 0.2) continue;
                // 멀리 가도 ")" 모양이 펴지지 않게, 고리를 크게 키우지 않고 통째로 앞으로 보냅니다.
                const r = 7 + u * 14, ahead = lerp(9, far, u) - r, w = lerp(1.7, 2.6, u);
                tube(d, path(v => { const a = turn + lerp(-half, half, v); return [c.mx + Math.cos(turn) * ahead + Math.cos(a) * r, c.my + Math.sin(turn) * ahead + Math.sin(a) * r]; }, v => w * lerp(0.55, 1, Math.sin(v * Math.PI)), half * 2 * r), i % 2 ? { ...p, m: p.l, l: p.w } : p);
            }
            if (shake > 0 && shake < 1) tube(d, hoop(c.x, c.y, lerp(c.r * 0.9, c.r + 11, ease(shake)), lerp(2, 1, shake), { wave: [11, 1.7, Math.floor(t * 30) * 2], gap: clamp((shake - 0.4) / 0.6), pieces: 6 }), p);
        },
    },

    // 흡수: 상대 몸에서 구슬이 떠올라 쓰는 쪽으로 빨려 가고, 도착할 때마다 반짝
    drain: {
        hit: 0.08, end: 0.98,
        draw(d, t, c) {
            const { p } = c, squeeze = t / 0.22;
            if (squeeze < 1) d.outlined(() => d.ring(c.x, c.y, lerp(c.r + 5, 4, squeeze), 2, p.l));
            for (let i = 0; i < 7; i++) {
                const u = (t - i * 0.065) / 0.44, x0 = c.x + (rnd(i * 3) - 0.5) * 12, y0 = c.y + (rnd(i * 3 + 1) - 0.5) * 12, v = 1 - u;
                if (u > 0 && u < 1) {
                    const bend = Math.max(8, Math.min(y0, c.ay) - 14 - i % 3 * 7);
                    ball(d, v * v * x0 + v * u * (x0 + c.ax) + u * u * c.ax, v * v * y0 + 2 * v * u * bend + u * u * c.ay, (2.6 + i % 3 * 0.7) * (u > 0.85 ? v / 0.15 : 1), p);
                } else if (u >= 1 && u < 1.3) star(d, c.ax + (rnd(i + 20) - 0.5) * c.ar, c.ay + (rnd(i + 30) - 0.5) * c.ar, u < 1.15 ? 6 : 3, p.w, 0.3);
            }
        },
    },

    // 굵은 번개가 두 번 떨어짐
    thunder: {
        hit: 0.22, end: 0.86,
        draw(d, t, c) {
            const { p, dir } = c, k = (t - 0.24) / 0.34;
            // 땅으로 퍼지는 전기
            if (k > 0 && k < 1) tube(d, hoop(c.x, c.foot, lerp(6, c.r + 17, ease(k)), lerp(2.4, 1.1, k), { flat: 0.3, wave: [9, 1.8, Math.floor(t * 24) * 2], gap: clamp((k - 0.5) / 0.5), pieces: 7 }), p);
            const bolt = (x, s, w) => {
                const pts = [[x + s * 6, 0], [x - s * 7, c.y * 0.34], [x + s * 8, c.y * 0.66], [x - s * 5, c.y * 0.94], [x, c.foot - 2]];
                const zigzag = (thick, color) => pts.slice(1).forEach((q, i) => d.line(...pts[i], ...q, thick, color));
                d.outlined(() => zigzag(w, p.m));
                zigzag(Math.max(1, w - 2), p.l);
                zigzag(1, p.w);
            };
            if (t > 0.03 && t < 0.14) bolt(c.x - dir * 6, -dir, 4);
            if (t > 0.22 && t < 0.46 && (t < 0.36 || Math.floor(t * 26) & 1)) bolt(c.x, dir, t < 0.36 ? 5 : 3);
            if (t > 0.22 && t < 0.34) {
                const r = c.r * (t < 0.28 ? 1.15 : 0.8);
                d.outlined(() => d.poly(starPoints(c.x, c.y, r, 0.48, 6, 0.3), p.l));
                d.poly(starPoints(c.x, c.y, r * 0.55, 0.48, 6, 0.3), p.w);
            }
            trace(d, t - 0.38, c);
        },
    },

    // 염력(사이코키네시스): 납작한 고리 셋이 몸을 위아래로 훑으며 조여들다가 한꺼번에 터져 나감
    rings: {
        hit: 0.42, end: 0.9,
        draw(d, t, c) {
            const { p } = c, v = (t - 0.42) / 0.48, half = [];
            if (v < 0) {
                const u = t / 0.42, R = lerp(c.r + 13, c.r * 0.6, u * u);
                for (let i = 0; i < 3; i++) {
                    const y = c.y + Math.sin(t * 17 + i * TAU / 3) * c.r * lerp(1.1, 0.35, u), list = hoop(c.x, y, R, 2.2, { flat: 0.34 });
                    half.push([list.filter(b => b[1] < y), list.filter(b => b[1] >= y)]);
                }
                // 몸 뒤로 돌아가는 쪽은 가늘고 진하게, 앞쪽은 굵고 밝게
                for (const [back] of half) d.outlined(() => { for (const [x, y] of back) d.disc(x, y, 1, p.m); });
                for (const [, front] of half) tube(d, front.map(([x, y]) => [x, y, 1.9]), p);
                if (u > 0.5) for (let i = 0; i < 4; i++) glint(d, c.x + Math.cos(i * TAU / 4 + 0.6 + t * 6) * R * 1.3, c.y + Math.sin(i * TAU / 4 + 0.6 + t * 6) * R, 4, p);
                return;
            }
            if (v < 0.2) d.outlined(() => d.poly(starPoints(c.x, c.y, lerp(c.r + 8, 6, v / 0.2), 0.5, 8, 0.2), p.w));
            for (const [late, w] of [[0.12, 2.4], [0, 3]]) { // 물결치는 고리 둘
                const u = (v - late) / (1 - late);
                if (u > 0 && u < 1) tube(d, hoop(c.x, c.y, lerp(7, c.r + 17, ease(u)), w * (1 - u * 0.5), { wave: [6, 1.8, t * 14 + late * 20], gap: clamp((u - 0.5) / 0.5), pieces: 6 }), p);
            }
            scatter(t - 0.42, c, 5, (x, y, k) => glint(d, x, y, 6.5 * Math.sin(Math.PI * Math.min(1, k + 0.15)), p), { turn: -Math.PI / 2, life: 0.44 });
        },
    },

    // 악과 고스트의 기운(악의파동, 나이트헤드): 굵은 고리가 밀려가 상대를 먹구름으로 덮고, 그 속의 어둠에서 눈이 번뜩임
    gloom: {
        hit: 0.36, end: 1.04,
        draw(d, t, c) {
            const { p } = c, s = t - 0.3, open = ease(clamp(s / 0.14)), out = clamp((s - 0.42) / 0.3), cloud = [];
            for (let i = 0; i < 3; i++) {
                const u = (t - i * 0.09) / 0.28;
                if (u < 0 || u > 1) continue;
                const x = lerp(c.mx, c.x, u), y = lerp(c.my, c.y, u), r = lerp(4, c.r * 0.95, u);
                d.outlined(() => d.ring(x, y, r, 3.4, p.m));
                d.ring(x, y, r - 1, 1.2, p.l);
            }
            if (s < 0 || out >= 1) return;
            for (let i = 0; i < 8; i++) {
                const a = TAU * (i + rnd(i) * 0.45) / 8 + s * 2.6 * c.dir, far = c.r * (0.94 + rnd(i + 4) * 0.2) * open * (1 + out * 0.6);
                cloud.push([c.x + Math.cos(a) * far, c.y + Math.sin(a) * far * 0.92 - out * 10, (c.r * 0.34 + rnd(i + 8) * 4.5) * open * (1 - out ** 1.5)]);
            }
            const dark = c.r * 0.98 * open * (1 - clamp(out * 2.2)); // 가운데의 어둠
            d.outlined(() => { d.disc(c.x, c.y, dark, p.m); for (const [x, y, r] of cloud) if (r > 1) d.disc(x, y, r, p.m); });
            for (const [x, y, r] of cloud) if (r > 3) { // 덩어리마다 위쪽 가장자리가 밝음
                d.disc(x, y, r - 0.6, p.l);
                d.disc(x + r * 0.14, y + r * 0.26, r * 0.86, p.m);
            }
            if (dark > 2) d.disc(c.x, c.y, dark * 0.9, p.o);
            if (s > 0.1 && s < 0.42 && !(s > 0.23 && s < 0.28)) d.sprite(EYES, c.x, c.y - 1); // 한 번 깜빡임
        },
    },

    // 최면(최면술): 고리 셋이 물결치며 떠가 상대 머리 둘레에 과녁처럼 겹쳐 흔들리다 끊어짐
    hypno: {
        hit: 0.36, end: 0.92,
        draw(d, t, c) {
            for (let i = 0; i < 3; i++) {
                const u = (t - i * 0.08) / 0.34, v = clamp((t - 0.5) / 0.42), k = clamp(u), beat = (Math.floor(t * 9) + i) % 3 === 0;
                if (u < 0 || v >= 1) continue;
                const x = lerp(c.mx, c.x, k) + Math.sin(t * 13) * 3.5 * clamp((t - 0.44) / 0.1), y = lerp(c.my, c.y - c.r * 0.3, k) + Math.sin(k * Math.PI * 2.5 + i * 0.6) * 6 * (1 - k);
                const list = hoop(x, y, lerp(3.6, [13, 8.4, 3.8][i], k * k) * (1 + v * 0.3), 1.4, { gap: v && 0.1 + v * 0.85, pieces: 6 });
                d.outlined(() => { for (const [X, Y, q] of list) d.disc(X, Y, q, beat ? c.p.w : c.p.l); });
            }
        },
    },

    // 도깨비불(도깨비불, 이상한빛): 불꽃 셋이 둥실 떠가 상대 둘레를 돌다가 꺼짐
    wisps: {
        hit: 0.4, end: 1.06,
        draw(d, t, c) {
            const { p } = c, list = [];
            for (let i = 0; i < 3; i++) {
                const u = (t - i * 0.07) / 0.4, v = clamp((u - 1) / 1.2), a = TAU * i / 3 + v * 5.4 * c.dir;
                if (u < 0 || v >= 1) continue;
                const X = c.x + Math.cos(a) * (c.r + 5), Y = c.y + Math.sin(a) * c.r * 0.45, k = Math.min(1, u);
                list.push([lerp(c.mx, X, k), lerp(c.my, Y, k) + Math.sin(k * Math.PI * 2 + i) * 6 * (1 - k), v > 0.75 ? (1 - v) / 0.25 : Math.min(1, 0.5 + u), i]);
            }
            for (const [x, y, q, i] of list.sort((a, b) => a[1] - b[1])) {
                if (q < 0.3) { d.outlined(() => d.disc(x, y, 1.2, p.l)); continue; }
                flames(d, [[x, y + 5 * q, 9 * q, 13 * q, t * 15 + i * 2]], p);
                if (q > 0.7) d.disc(x, y + 1.5, 1.8, p.w);
            }
        },
    },

    // 잎사귀·깃털이 저마다 휜 길로 날아와 스치고 지나감
    leaves: {
        hit: 0.3, end: 0.8,
        draw(d, t, c) {
            impact(d, t - 0.3, c, 0.95);
            for (let i = 0; i < 8; i++) {
                const u = (t - i * 0.05) / 0.42, x0 = c.ax + c.dir * 5, y0 = c.ay + (i - 3) * 3;
                if (u < 0 || u > 1) continue;
                const x = Math.round(lerp(x0, lerp(x0, c.x, 1.36), u)), y = Math.round(lerp(y0, lerp(y0, c.y, 1.36) + (i - 3) * 4, u) + Math.sin(u * Math.PI * 1.35) * (i % 2 ? 1 : -1) * (9 + i % 3 * 4));
                const turn = Math.floor(t * 18 + i * 1.7) & 3;
                if (u < 0.88) d.sprite(CHIP[c.type], x, y, { flip: turn === 1 || turn === 2, flipY: turn >= 2 });
                else d.outlined(() => d.disc(x, y, 1.5, c.p.l));
            }
        },
    },

    // 회오리: 위로 갈수록 넓은 띠 다섯 층이 흔들리며 돎
    wind: {
        hit: 0.32, end: 0.76,
        draw(d, t, c) {
            const { p, dir } = c, size = t < 0.14 ? t / 0.14 : t > 0.58 ? (0.76 - t) / 0.18 : 1;
            if (size < 0.2) return;
            // from~to: 띠를 위에서 본 각도 (0~π가 앞쪽)
            const band = (i, from, to, w, color) => {
                const f = i / 4, x = c.x + Math.sin(t * 13 + i * 1.1) * (1.5 + i * 0.8), y = lerp(c.foot - 1, c.y - c.r - 8, f), rx = lerp(c.r * 0.5, c.r * 1.6, f) * size, ry = 2 + f * 2.4;
                for (let k = 0; k < 8; k++) {
                    const a = lerp(from, to, k / 8), b = lerp(from, to, (k + 1) / 8);
                    d.line(x + Math.cos(a) * rx, y + Math.sin(a) * ry, x + Math.cos(b) * rx, y + Math.sin(b) * ry, w, color);
                }
            };
            for (let i = 0; i < 5; i++) d.outlined(() => band(i, Math.PI, Math.PI * 2, 2, p.m));
            for (let i = 0; i < 5; i++) {
                const shine = (t * 2.6 * dir + i * 0.37 + 10) % 1 * 0.75;
                d.outlined(() => band(i, 0, Math.PI, 3, p.l));
                band(i, (1 - shine) * Math.PI, (0.75 - shine) * Math.PI, 2, p.w);
            }
            for (let i = 0; i < 3; i++) {
                const f = (i / 3 + t * 0.85) % 1, a = t * 12 * dir + i * 2.09;
                d.sprite(CHIP[c.type], Math.round(c.x + Math.cos(a) * lerp(c.r * 0.8, c.r * 1.7, f) * size), Math.round(lerp(c.foot - 3, c.y - c.r - 6, f) + Math.sin(a) * 3), { flip: Math.sin(a) < 0 });
            }
        },
    },

    // 큰 파도가 쓰는 쪽에서 밀려와 상대를 덮치고 지나감
    wave: {
        hit: 0.36, end: 0.8,
        draw(d, t, c) {
            const { p, dir } = c, u = t / 0.8, tall = u < 0.45 ? lerp(0.45, 1, u / 0.45) : 1 - ((u - 0.45) / 0.55) ** 1.6;
            const front = c.x + dir * lerp(-46, 30, u), base = c.foot + 4, h = c.r * 2.7 * tall;
            if (tall < 0.08) return;
            const at = ([x, y]) => [Math.round(front + dir * x), Math.round(base - h * y)], shape = (list, color) => d.poly(list.map(at), color);
            const foam = [[-22, 0.72], [-15, 0.85], [-8, 0.95], [-1, 1], [6, 0.96], [11, 0.84], [13, 0.7]];
            d.outlined(() => {
                shape([[-62, 0], [-54, 0.18], [-42, 0.38], [-30, 0.58], [-18, 0.8], [-6, 0.96], [4, 0.98], [11, 0.84], [13, 0.66], [8, 0.72], [2, 0.66], [-1, 0.46], [1, 0.2], [8, 0]], p.m);
                foam.forEach((q, i) => d.disc(...at(q), 3 + i % 2, p.w));
            });
            shape([[-50, 0.06], [-34, 0.34], [-20, 0.58], [-8, 0.78], [2, 0.82], [-4, 0.66], [-7, 0.42], [-6, 0.08]], p.l);
            shape([[-40, 0.06], [-26, 0.28], [-15, 0.46], [-14, 0.06]], p.m);
            foam.forEach((q, i) => d.disc(...at(q), 3 + i % 2, p.w));
            d.outlined(() => [[-4, 0.02], [4, 0.04], [11, 0]].forEach(([x, y], i) => d.disc(front + dir * x, base - h * y, 3 + i % 2, p.w)));
            const v = (t - 0.36) / 0.36;
            if (v > 0 && v < 0.85) for (let i = 0; i < 5; i++) d.outlined(() => d.disc(c.x + dir * (6 + i * 4 + v * (8 + i * 4)), c.y - 4 - i % 3 * 5 - Math.sin(v * Math.PI) * 9 + v * v * 18, (1 - v) * 3.4, i % 2 ? p.w : p.l));
        },
    },

    // 폭발: 번쩍 → 울퉁불퉁한 구름 → 가운데가 비고 → 덩어리로 갈라짐
    blast: {
        hit: 0.12, end: 0.74,
        draw(d, t, c) {
            const { p, dir } = c, lobe = i => [Math.cos(i * Math.PI / 3 + 0.18 * dir), Math.sin(i * Math.PI / 3 + 0.18 * dir)];
            if (t < 0.07) return d.outlined(() => d.poly(starPoints(c.x, c.y, lerp(5, 12, t / 0.07), 0.48, 8, 0.2), p.w));
            if (t < 0.3) {
                const s = t < 0.13 ? lerp(0.75, 1.2, (t - 0.07) / 0.06) : lerp(1.2, 1.05, (t - 0.13) / 0.17);
                const cloud = (size, color) => {
                    d.disc(c.x, c.y, c.r * 0.95 * s * size, color);
                    for (let i = 0; i < 6; i++) {
                        const [x, y] = lobe(i), far = c.r * (0.7 + i % 2 * 0.16) * s;
                        d.disc(c.x + x * far, c.y + y * far, c.r * (0.52 + i % 2 * 0.1) * s * size, color);
                    }
                };
                d.outlined(() => cloud(1, p.m));
                cloud(0.76, p.l);
                cloud(0.46, p.w);
                return;
            }
            const v = (t - 0.3) / 0.44, far = lerp(c.r * 0.92, c.r * 1.9, 1 - (1 - v) * (1 - v)), r = lerp(7, 1.2, v);
            const puff = i => {
                const [lx, ly] = lobe(i), x = Math.round(c.x + lx * far), y = Math.round(c.y + ly * far - v * 4);
                d.disc(x, y, r * (0.88 + i % 2 * 0.18), p.m);
                if (r >= 3) d.disc(x - 1, y - 1, r * 0.55, p.l);
            };
            if (r < 1.4) return;
            if (t < 0.4) d.outlined(() => { for (let i = 0; i < 6; i++) puff(i); });
            else for (let i = 0; i < 6; i++) d.outlined(() => puff(i));
        },
    },

    // 오버히트 같은 강한 불 기술: 꼬리가 이어진 불덩이가 날아가 크게 터지고, 발밑에서 불길 다섯 갈래가 솟았다가 떠오르며 꺼짐
    inferno: {
        hit: 0.32, end: 1.02,
        draw(d, t, c) {
            const { p } = c;
            if (t < 0.32) {
                const big = 0.5 + 0.5 * clamp(t / 0.1), parts = [];
                for (let i = 6; i >= 0; i--) {
                    const s = t - i * 0.02, u = (s / 0.32) ** 1.3;
                    if (s >= 0) parts.push([lerp(c.mx, c.x, u), lerp(c.my, c.y, u) - Math.sin(u * Math.PI) * 5 + Math.sin(s * 45 + i * 2) * i * 0.3, (6.2 - i * 0.8) * big, i]);
                }
                d.outlined(() => parts.forEach(([x, y, r]) => d.disc(x, y, r, p.m)));
                parts.forEach(([x, y, r, i]) => i < 5 && d.disc(x, y, r * 0.7, p.l));
                parts.forEach(([x, y, r, i]) => i < 3 && d.disc(x, y, r * 0.42, p.w));
                return;
            }
            const s = t - 0.32, near = c.dir < 0 ? 0.8 : 1, R = c.r * 1.05 * near; // 내 쪽은 점이 커서 조금 줄임
            const b = s / 0.24, puffs = [], tongues = [];
            // 터지는 불덩이: 한 번에 부풀었다가 빠르게 사그라듦
            if (b < 1) for (let i = 0; i < 9; i++) {
                const a = i / 9 * Math.PI * 2 + 0.3, out = 1 - (1 - b) ** 3;
                puffs.push([c.x + Math.cos(a) * R * 0.72 * out, c.y + Math.sin(a) * R * 0.55 * out - b * 3, R * (0.62 + rnd(i) * 0.2) * Math.min(1, 0.55 + b * 3) * (1 - b ** 2.5)]);
            }
            if (b < 1) puffs.push([c.x, c.y - b * 3, R * 0.62 * (1 - b ** 2.5)]); // 가운데가 비지 않게
            // 불길: 가운데가 먼저, 바깥이 늦게 솟음
            for (const [ox, size, late] of [[-1.05, 0.62, 0.1], [1.05, 0.58, 0.13], [-0.55, 0.9, 0.05], [0.58, 0.84, 0.07], [0, 1.15, 0.02]]) {
                const k = (s - 0.06 - late) / 0.46, h = k > 0 && k < 1 ? 27 * near * size * Math.sin(Math.PI * k ** 0.6) : 0;
                if (h > 3) tongues.push([c.x + ox * R, c.foot + 1 - k * k * 13, 11 * (0.55 + size * 0.45) * (1 - k * k * 0.8), h, s * 16 + ox * 3, k]);
            }
            // 밝은 색일수록 가운데로 모아 심지 하나로 보이게
            const core = (k, color) => puffs.forEach(([x, y, r]) => r * k > 1 && d.disc(lerp(c.x, x, k), lerp(c.y + 1, y, k), r * k, color));
            d.outlined(() => {
                puffs.forEach(([x, y, r]) => r > 1 && d.disc(x, y, r, p.m));
                tongues.forEach(([x, y, w, h, sway]) => flame(d, x, y, w, h, sway, p.m));
            });
            if (b < 0.9) core(0.78, p.l);
            tongues.forEach(([x, y, w, h, sway]) => h > 6 && flame(d, x, y - 1, w * 0.62, h * 0.68, sway, p.l));
            if (b < 0.7) core(0.56, p.w);
            tongues.forEach(([x, y, w, h, sway, k]) => h > 10 && k < 0.7 && flame(d, x, y - 1, w * 0.32, h * 0.38, sway, p.w));
            if (b < 0.35) core(0.4, WHITE);
            // 불똥 (불덩이 안에 있는 동안은 숨김)
            for (let i = 0; i < 9 && s >= 0.2; i++) {
                const k = s / (0.34 + rnd(i + 40) * 0.24), a = -Math.PI * (0.02 + 0.96 * (i + rnd(i)) / 9), far = (R + 9 + rnd(i + 9) * 9) * (1 - (1 - k) ** 2), n = k < 0.55 ? 2 : 1;
                if (k < 1) d.outlined(() => d.rect(Math.round(c.x + Math.cos(a) * far), Math.round(c.y + Math.sin(a) * far * 0.85 + k * k * 12), n, n, k < 0.4 ? p.w : p.l));
            }
        },
    },

    // 대폭발: 섬광 → 부푸는 불덩이 → 바깥부터 식어 뭉게뭉게 오르는 연기. 땅으로는 먼지가 번짐
    bigBlast: {
        hit: 0.07, end: 1.08,
        draw(d, t, c) {
            const own = c.type === "grass" || c.type === "steel", hot = c.type === "grass" ? c.p : c.colors("fire"), smoke = own ? c.p : c.colors("normal"), R = c.r * (c.dir < 0 ? 0.95 : 1.12);
            if (t < 0.07) {
                d.outlined(() => d.poly(starPoints(c.x, c.y, lerp(7, 19, t / 0.07), 0.5, 8, 0.2), hot.w), hot.o);
                d.disc(c.x, c.y, lerp(3, 9, t / 0.07), WHITE);
                return;
            }
            const s = t - 0.07, wide = s / 0.5, up = clamp((s - 0.16) / 0.85), size = s < 0.08 ? lerp(0.55, 1.12, s / 0.08) : lerp(1.12, 1, clamp((s - 0.08) / 0.1));
            // 땅을 타고 번지는 먼지
            if (wide < 1) for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
                const x = c.x + side * (R * 0.8 + (R * 2.1 - i * 6) * ease(wide)), y = c.foot - 1 - i % 2 * 2 - wide * 3, r = (5.4 - i * 0.8) * (1 - wide ** 2.5);
                if (r > 1) { d.outlined(() => d.disc(x, y, r, smoke.m), smoke.o); d.disc(x - 1, y - 1, r * 0.6, smoke.l); }
            }
            // 덩어리 [x, y, 크기(몸 크기의 배), 식는 차례]: 불덩이로 부풀고, 바깥부터 연기로 식어 위로 오름
            const lumps = [[0, 0.15, 0.95, 0], [-0.75, 0.3, 0.62, 1], [0.78, 0.28, 0.62, 1.1], [-0.5, -0.42, 0.66, 1.5], [0.55, -0.45, 0.64, 1.6], [0, -0.8, 0.68, 2], [-0.95, -0.12, 0.5, 2.1], [0.98, -0.16, 0.5, 2.2], [0, -0.2, 0.7, 0.4]].map(([x, y, r, turn], i) => ({
                x: c.x + x * R * size * (1 + up * 0.3) + Math.sin(up * 5 + i) * 1.5 * up,
                y: c.y + y * R * size - up * (13 + (1 - y) * 7),
                r: r * R * size * (1 - clamp((s - 0.42 - rnd(i + 2) * 0.16) / 0.42) ** 1.6),
                cool: clamp((s - 0.34 + turn * 0.09) / 0.12),
            })).filter(b => b.r > 1.2);
            const fire = lumps.filter(b => b.cool < 1);
            d.outlined(() => { for (const b of lumps) d.disc(b.x, b.y, b.r, smoke.m); }, smoke.o);
            for (const b of lumps) if (b.cool >= 1) {
                d.disc(b.x, b.y, b.r, smoke.o);
                d.disc(b.x, b.y, b.r - 1, smoke.m);
                d.disc(b.x - b.r * 0.16, b.y - b.r * 0.2, b.r * 0.66, smoke.l);
                if (b.r > 5) d.disc(b.x - b.r * 0.28, b.y - b.r * 0.34, b.r * 0.3, smoke.w);
            }
            if (fire.length) {
                d.outlined(() => { for (const b of fire) d.disc(b.x, b.y, b.r * (1 - b.cool * 0.35), hot.m); }, hot.o);
                for (const b of fire) d.disc(lerp(c.x, b.x, 0.86), b.y, b.r * 0.74 * (1 - b.cool * 0.5), hot.l);
                const q = R * (1 - ease(clamp((s - 0.1) / 0.24)) * 0.95); // 노란 심지는 빠르게 사그라듦
                if (s < 0.34) for (const [x, y, r] of [[0, 0, 0.62], [-0.45, 0.1, 0.38], [0.45, 0.08, 0.38], [0, -0.42, 0.38]]) d.disc(c.x + x * q, c.y - 1 + y * q, r * q, hot.w);
                if (s < 0.11) d.disc(c.x, c.y, R * 0.7, WHITE);
            }
            // 튀는 불똥
            for (let i = 0; i < 9 && s > 0.2; i++) {
                const k = (s - 0.08) / (0.4 + rnd(i + 40) * 0.2), a = -Math.PI * (i + rnd(i)) / 9, far = R * (1.25 + 0.95 * ease(k));
                if (k < 0.62) d.outlined(() => d.rect(Math.round(c.x + Math.cos(a) * far), Math.round(c.y + Math.sin(a) * far * 0.8 + k * k * 14), 2, 2, k < 0.5 ? hot.w : hot.l), hot.o);
            }
        },
    },

    // 빛(매지컬샤인, 플래시): 가운데 빛이 부풀어 빛살을 뿜고, 고리로 퍼지는 동안 둘레에서 별이 번갈아 반짝
    gleam: {
        hit: 0.18, end: 0.86,
        draw(d, t, c) {
            const { p } = c, fade = clamp((t - 0.28) / 0.13), r = c.r * 0.95 * ease(clamp(t / 0.18)) * (1 - fade), beat = Math.floor(t * 14) % 2, k = (t - 0.31) / 0.36;
            if (r > 2) {
                const ray = (from, to, w, color) => { for (let i = 0; i < 8; i++) { const a = TAU * i / 8 + 0.2, q = to * ((i + beat) % 2 ? 1 : 0.78); d.line(c.x + Math.cos(a) * from, c.y + Math.sin(a) * from, c.x + Math.cos(a) * q, c.y + Math.sin(a) * q, w, color); } };
                d.outlined(() => { d.disc(c.x, c.y, r, p.m); ray(r, r * 1.8, 4, p.m); });
                ray(r * 0.8, r * 1.72, 2, p.l);
                d.disc(c.x, c.y, r * 0.86, p.l);
                d.disc(c.x, c.y, r * 0.66, WHITE);
            }
            if (k > 0 && k < 1) tube(d, hoop(c.x, c.y, lerp(c.r * 0.95, c.r + 17, ease(k)), lerp(3.4, 1.2, k), { gap: clamp((k - 0.5) / 0.5), pieces: 8 }), p);
            for (let i = 0; i < 7; i++) {
                const u = (t - 0.2 - i * 0.05) / 0.32, a = i * 2.4 + 0.4, far = c.r * (0.7 + i % 3 * 0.35);
                if (u > 0 && u < 1) glint(d, c.x + Math.cos(a) * far, c.y + Math.sin(a) * far * 0.9, (5.5 + i % 2 * 3) * Math.sin(Math.PI * u), p);
            }
        },
    },

    // 순간 냉동(절대영도): 눈이 몰아치며 발밑부터 얼음이 층층이 자라 몸을 가두고, 빛이 스친 뒤 하얗게 번쩍이며 깨짐
    freeze: {
        hit: 0.52, end: 1.02,
        draw(d, t, c) {
            const { p } = c, high = (c.foot - c.y + c.r) * 1.1, v = (t - 0.52) / 0.46;
            if (v < 0.1) {
                for (let i = 0; i < 8; i++) { // 몰아치는 눈
                    const u = (t - i * 0.035) / 0.24, side = i % 2 ? 1 : -1;
                    if (u > 0 && u < 1) d.sprite(CHIP.ice, Math.round(c.x + side * lerp(c.r * 2.6, c.r * 0.4, u)), Math.round(c.foot - rnd(i) * high * 0.9 - (1 - u) * 6));
                }
                // 얼음 기둥 [자리, 높이, 폭, 자라는 차례]
                const ice = v < 0 ? p : { ...p, m: WHITE, l: WHITE };
                for (const [x, h, w, turn] of [[-0.58, 0.8, 0.85, 1], [0.6, 0.7, 0.85, 2], [0.02, 1.12, 1.05, 3], [-1.02, 0.42, 0.6, 0], [1.02, 0.36, 0.6, 0]]) {
                    const g = clamp((t - 0.1 - turn * 0.06) / 0.1);
                    if (g > 0) iceblock(d, c.x + x * c.r, c.foot + 2, high * h * ease(g), w * c.r, ice, (t - 0.38) / 0.13);
                }
                return;
            }
            for (let i = 0; i < 12 && v < 1; i++) { // 깨진 덩어리
                const a = TAU * i / 12 + rnd(i) * 0.5, far = c.r * lerp(0.5, 1.35 + rnd(i + 5) * 0.6, ease(v)), q = (3.6 + rnd(i + 9) * 3) * (1 - v * v), x = Math.round(c.x + Math.cos(a) * far), y = Math.round(c.y + Math.sin(a) * far * 0.85 + v * v * 15);
                if (q <= 1.2) continue;
                d.outlined(() => d.poly([[x - q, y - q * 0.3], [x - q * 0.2, y - q], [x + q, y - q * 0.4], [x + q * 0.7, y + q * 0.7], [x - q * 0.5, y + q]], p.m));
                d.poly([[x - q, y - q * 0.3], [x - q * 0.2, y - q], [x + q * 0.4, y - q * 0.5], [x - q * 0.3, y + q * 0.7]], i % 2 ? p.w : p.l);
            }
            trace(d, t - 0.6, c);
        },
    },

    // 불대문자: 불덩이가 맞는 순간 大 자로 타오르다가 가운데부터 끊어지며 꺼짐
    fireBlast: {
        hit: 0.32, end: 1.06,
        draw(d, t, c) {
            if (t < 0.32) return SCENES.inferno.draw(d, t, c);
            const { p } = c, s = t - 0.32, R = c.r * (c.dir < 0 ? 1.12 : 1.5), y = c.y - R * 0.3;
            if (s < 0.05) { d.outlined(() => d.disc(c.x, c.y, R * 0.55, p.l)); d.disc(c.x, c.y, R * 0.36, WHITE); return; }
            dai(d, c.x, y, R, s - 0.04, p, 0.7);
            for (let i = 0; i < 8; i++) { // 불똥
                const k = (s - 0.05) / (0.4 + rnd(i + 40) * 0.25), a = Math.PI * 2 * (i + rnd(i) * 0.6) / 8, far = R * (0.7 + 0.75 * (1 - (1 - k) ** 2)), n = k < 0.5 ? 2 : 1;
                if (k > 0.15 && k < 1) d.outlined(() => d.rect(Math.round(c.x + Math.cos(a) * far), Math.round(y + Math.sin(a) * far * 0.9 - k * 5), n, n, k < 0.5 ? p.w : p.l));
            }
        },
    },

    // ---------- 변화 기술과 그 밖 ----------
    up: { hit: 0.28, end: 0.66, draw: (d, t, c) => arrows(d, t, c, 1) },
    down: { hit: 0.28, end: 0.66, draw: (d, t, c) => arrows(d, t, c, -1) },
    notes: { hit: 0.4, end: 0.8, draw: (d, t, c) => floats(d, t, c, [NOTE, NOTE_PAIR, NOTE]) },
    hearts: { hit: 0.4, end: 0.92, draw: (d, t, c) => floats(d, t, c, [CHIP.fairy, CHIP.fairy, CHIP.fairy, CHIP.fairy]) },

    // 눈빛: 쓰는 쪽 얼굴에서 날카롭게 두 번 번쩍
    glint: {
        hit: 0.3, end: 0.56,
        draw(d, t, c) {
            for (const [at, size] of [[0, 9], [0.22, 14]]) {
                const u = (t - at) / 0.3;
                if (u > 0 && u < 1) star(d, c.mx, c.my, Math.sin(u * Math.PI) * size, c.p.w, 0.22);
            }
        },
    },

    // 향기: 쓰는 쪽 몸에서 하트가 살랑거리며 떠올라 반짝이고 사라짐
    aroma: {
        hit: 0.4, end: 1.05,
        draw(d, t, c) {
            [[-13, 9], [12, 6], [-4, -1], [6, 12]].forEach(([ox, oy], i) => {
                const u = (t - i * 0.12) / 0.5, x = c.x + ox, y = c.y + oy;
                if (u > 0 && u < 1) d.sprite(CHIP.fairy, Math.round(x + Math.sin(u * Math.PI * 2 + i) * 3), Math.round(y - u * 24));
                else if (u >= 1 && u < 1.35) star(d, x, y - 24, lerp(7, 2, (u - 1) / 0.35), c.p.w);
            });
        },
    },

    // 회복: 십자와 구슬이 떠오르며 커졌다 작아짐
    heal: {
        hit: 0.3, end: 0.76,
        draw(d, t, c) {
            const { p } = c;
            [[-11, 8], [10, 3], [-5, -1], [9, 10]].forEach(([ox, oy], i) => {
                const u = (t - i * 0.09) / 0.44, size = Math.sin(u * Math.PI);
                if (u < 0 || u > 1 || size < 0.2) return;
                const arm = Math.round(2 + size * 3), w = size > 0.6 ? 3 : 2, h = w >> 1, x = Math.round(c.x + ox + Math.sin(u * 5 + i) * 2), y = Math.round(c.y + oy - u * 16);
                d.outlined(() => { d.rect(x - arm, y - h, arm * 2 + 1, w, p.l); d.rect(x - h, y - arm, w, arm * 2 + 1, p.l); });
                if (arm > 2) { d.rect(x - arm + 1, y, arm * 2 - 1, 1, p.w); d.rect(x, y - arm + 1, 1, arm * 2 - 1, p.w); }
            });
            [[6, 10], [-10, 2], [12, 7], [-2, 12]].forEach(([ox, oy], i) => {
                const u = (t - 0.05 - i * 0.1) / 0.4;
                if (u > 0 && u < 1) ball(d, c.x + ox, c.y + oy - u * 14, Math.max(1, Math.sin(u * Math.PI) * 3.4), p);
            });
        },
    },

    // 방패: 육각형 벽이 펼쳐지고 빛이 한 번 지나간 뒤 조각남
    guard: {
        hit: 0.14, end: 0.74,
        draw(d, t, c) {
            const { p, dir } = c, x = Math.round(c.x + dir * c.r * 0.3), y = Math.round(c.y), W = c.r + 1, H = c.r + 6;
            const hex = (w, h) => [[x, y - h], [x + w, y - h / 2], [x + w, y + h / 2], [x, y + h], [x - w, y + h / 2], [x - w, y - h / 2]];
            if (t < 0.46) {
                const open = 1 - (1 - clamp(t / 0.12)) ** 2, w = W * open, h = H * lerp(0.3, 1, open), v = (t - 0.16) / 0.3, flash = t > 0.1 && t < 0.16;
                d.outlined(() => d.poly(hex(w, h), p.m));
                // 안쪽은 바둑판처럼 한 점씩 걸러 칠해서 뒤에 있는 포켓몬이 비쳐 보입니다.
                for (let j = Math.ceil(-h * 0.84); j <= h * 0.84; j++) {
                    const half = Math.floor(w * 0.84 * Math.min(1, 2 - 2 * Math.abs(j) / (h * 0.84))), shine = (lerp(-W * 1.9, W * 1.9, v) - j * 0.65) * dir;
                    for (let i = -half; i <= half; i++) d.px(x + i, y + j, flash || v > 0 && Math.abs(i - shine) < 2.5 ? p.w : i + j & 1 ? p.l : 0);
                }
                return;
            }
            const v = (t - 0.46) / 0.28, r = 5 * (1 - v);
            if (r > 1.2) for (let i = 0; i < 6; i++) {
                const a = Math.PI / 2 + i * Math.PI / 3;
                d.outlined(() => d.poly(starPoints(x + Math.cos(a) * lerp(W * 0.6, W * 1.5, v), y + Math.sin(a) * lerp(H * 0.55, H, v) + v * v * 6, r, 0.55, 3, a + v * 2), i % 2 ? p.w : p.l));
            }
        },
    },

    // 가루: 머리 위에 피어난 가루 구름에서 둥근 알갱이가 살랑이며 내려앉음
    powder: {
        hit: 0.36, end: 0.88,
        draw(d, t, c) {
            const { p } = c, k = t / 0.46;
            if (k < 1) {
                const q = k < 0.35 ? ease(k / 0.35) : 1 - ((k - 0.35) / 0.65) ** 2;
                puff(d, [-1.05, -0.45, 0.2, 0.75, 1.2].map((s, i) => [c.x + s * c.r + Math.sin(t * 9 + i) * 1.5, c.y - c.r - 6 - (i % 2) * 4, (6.2 - Math.abs(s) * 1.8) * q]), p);
            }
            for (let i = 0; i < 12; i++) {
                const u = (t - 0.14 - i % 5 * 0.045 - i % 3 * 0.03) / 0.46;
                if (u < 0 || u > 1) continue;
                const x = c.x + (i * 9 % 12 / 11 - 0.5) * (c.r * 2.5) + Math.sin(u * 8.5 + i * 1.9) * 3.5, y = lerp(c.y - c.r - 6, c.foot - 1 - i % 3 * 3, u * (1.3 - 0.3 * u));
                ball(d, x, y, (2 + i % 3 * 0.6) * (u < 0.12 ? u / 0.12 : u > 0.75 ? (1 - u) / 0.25 : 1), p);
            }
        },
    },

    // 사방 구슬 8개 모임 → 가운데 구슬 3단계 성장 → 번쩍
    charge: {
        hit: 0.48, end: 0.74,
        draw(d, t, c) {
            if (t < 0 || t >= 0.74) return;
            const { p, dir } = c;
            for (let i = 0; i < 8; i++) {
                const a = t - (i & 1) * 0.10;
                if (a < 0 || a >= 0.34) continue;
                const u = a / 0.34, dist = lerp(c.r + 18, 2, u * u), ang = i * Math.PI / 4 + 0.2 + (1 - u) * 0.35 * dir;
                ball(d, c.x + Math.cos(ang) * dist, c.y + Math.sin(ang) * dist, lerp(2.1, 3.1, Math.sin(u * Math.PI)), p);
            }
            if (t >= 0.08 && t < 0.48) {
                const step = t < 0.22 ? 0 : t < 0.36 ? 1 : 2, jx = step === 2 ? ((Math.floor(t * 30) & 1) * 2 - 1) : 0;
                ball(d, c.x + jx, c.y, [3.5, 6, 8.8][step] + (Math.floor(t * 24) & 1) * 0.5, p);
                if (step === 2) d.disc(c.x + jx, c.y, 4, p.w);
                return;
            }
            if (t >= 0.48) {
                const v = (t - 0.48) / 0.26, sr = Math.round(lerp(c.r + 11, 2, v));
                if (sr >= 3) {
                    d.outlined(() => d.poly(starPoints(c.x, c.y, sr, v < 0.4 ? 0.5 : 0.38, v < 0.45 ? 8 : 4, 0.2), v < 0.35 ? p.w : p.l));
                    if (v < 0.35) d.disc(c.x, c.y, sr * 0.45, p.w);
                }
                if (v < 0.72) d.outlined(() => d.ring(c.x, c.y, lerp(10, c.r + 15, 1 - Math.pow(1 - v / 0.72, 2)), v < 0.36 ? 3 : 2, p.l));
            }
        },
    },

    // 급소: 크게 갈라지는 별
    crit: {
        hit: 0, end: 0.4,
        draw(d, t, c) {
            const { p } = c, u = clamp(t / 0.22), r = lerp(c.r + 14, 4, u * u);
            if (t < 0.22) {
                star(d, c.x, c.y, r, p.l, 0.16);
                d.poly(starPoints(Math.round(c.x), Math.round(c.y), r * 0.7, 0.16, 4), p.w);
            }
            for (let i = 0; i < 4; i++) {
                const v = (t - 0.04) / 0.34, a = Math.PI / 4 + i * Math.PI / 2, q = lerp(8, c.r + 16, 1 - (1 - v) ** 2);
                if (v > 0 && v < 1) star(d, c.x + Math.cos(a) * q, c.y + Math.sin(a) * q, lerp(6, 1, v), p.w);
            }
        },
    },

    // 잡았을 때: 볼에서 별 세 개가 포물선으로 튀어나옴
    stars: {
        hit: 0.1, end: 0.8,
        draw(d, t, c) {
            for (const [i, vx] of [-15, 0, 15].entries()) {
                const u = (t - i * 0.04) / 0.7;
                if (u > 0 && u < 1) d.sprite(CHIP.normal, Math.round(c.x - 4 + vx * u), Math.round(c.y + 2 - Math.sin(Math.min(1, u * 1.15) * Math.PI) * (i === 1 ? 24 : 17)));
            }
        },
    },
};
