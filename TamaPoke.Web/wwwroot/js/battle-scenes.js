// 배틀 도트 효과의 장면 그림. 그리는 판(Dots)과 재생은 battle-dots.js에 있습니다.
// 장면 = { hit: 맞는 순간(초), end: 끝(초), touch: 몸이 닿는 순간에 맞추는지 (없으면 쏘는 순간에 시작), draw(d, t, c) }
//   d: 점 찍는 판, t: 시작하고 지난 시간(초)
//   c: { x, y 맞는 쪽 몸 가운데, foot 발밑 높이, r 몸 크기(반지름), mx, my 쓰는 쪽 입, dir 공격 방향(+1 오른쪽, -1 왼쪽),
//        ax, ay, ar, afoot 쓰는 쪽 몸, type 타입 이름, p 타입 4색 { o 테두리, m 중간, l 밝은 색, w 흰색 } } (모두 점 단위)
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

export const SCENES = {
    // ---------- 닿는 기술 ----------
    hit: { touch: true, hit: 0, end: 0.36, draw: (d, t, c) => impact(d, t, c) },

    // 발톱 자국 세 줄: 위에서 아래로 차례로 그어지고, 시작한 쪽부터 사라짐
    claw: {
        touch: true, hit: 0.14, end: 0.42,
        draw(d, t, c) {
            const { p, dir } = c;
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
        touch: true, hit: 0.1, end: 0.34,
        draw(d, t, c) {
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
        touch: true, hit: 0.14, end: 0.4,
        draw(d, t, c) {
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
        touch: true, hit: 0.16, end: 0.44,
        draw(d, t, c) {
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
    punch: { touch: true, hit: 0.12, end: 0.48, draw: (d, t, c) => strike(d, t, c, FIST, ...aim(c)) },
    kick: { touch: true, hit: 0.12, end: 0.48, draw: (d, t, c) => strike(d, t, c, FOOT, c.dir * 0.64, 0.77) },

    // 찌르기: 나사 홈이 있는 굵은 뿔이 쑥 들어왔다 빠짐
    horn: {
        touch: true, hit: 0.12, end: 0.48,
        draw(d, t, c) {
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
        touch: true, hit: 0.13, end: 0.49,
        draw(d, t, c) {
            const { p, dir } = c;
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

    // 지진: 발밑이 갈라지고 흙덩이가 두 번 튐
    quake: {
        hit: 0.2, end: 0.72,
        draw(d, t, c) {
            const { p, foot } = c, open = t < 0.12 ? t / 0.12 : 1 - clamp((t - 0.56) / 0.14), crack = [[0, 1], [9, 4], [18, 0], [27, 4], [37, 1]];
            for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
                const g = clamp(open * 4 - i);
                if (g <= 0) continue;
                const [x0, y0] = crack[i], [x1, y1] = crack[i + 1], w = i < 2 ? 3 : 2, ex = lerp(x0, x1, g), ey = lerp(y0, y1, g);
                d.line(c.x + s * x0, foot + y0 + 1, c.x + s * ex, foot + ey + 1, w, p.l);
                d.line(c.x + s * x0, foot + y0, c.x + s * ex, foot + ey, w, p.o);
            }
            dust(d, (t - 0.14) / 0.24, c, 1.5);
            dust(d, (t - 0.4) / 0.24, c, 1.2);
            for (let i = 0; i < 6; i++) {
                const at = t - 0.05 - rnd(i + 20) * 0.05, second = at > 0.26, k = second ? (at - 0.26) / 0.24 : at / 0.26;
                if (at < 0 || k > 1) continue;
                const x = Math.round(c.x + [-27, -16, -6, 7, 17, 28][i]), y = Math.round(foot - Math.sin(Math.PI * k) * (second ? 8 + rnd(i) * 5 : 13 + rnd(i) * 9));
                d.sprite(i % 2 ? ROCK_SMALL : ROCK_MID, x, y, { flip: i % 3 === 0 });
            }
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
        hit: 0.24, end: 0.84,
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
                else d.outlined(() => d.disc(x, y, Math.max(1, (1 - v) * 6.5), i % 2 ? p.l : p.m));
            }
            impact(d, t - 0.24, c);
        },
    },

    // 조각 세 개가 곧장 날아가 꽂힘 (씨앗, 바늘, 고드름)
    shots: {
        hit: 0.18, end: 0.6,
        draw(d, t, c) {
            const { p } = c, [ux, uy] = aim(c);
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

    // 큰 구슬이 작은 구슬을 끌고 날아가 터짐
    orb: {
        hit: 0.32, end: 0.7,
        draw(d, t, c) {
            const { p } = c, at = u => [lerp(c.mx, c.x, u), lerp(c.my, c.y, u) - Math.sin(u * Math.PI) * 5], k = (t - 0.32) / 0.34;
            if (k < 0) {
                for (const i of [3, 2, 1]) if (t > i * 0.045) ball(d, ...at((t - i * 0.045) / 0.32), 4.4 - i * 0.8, p);
                ball(d, ...at(t / 0.32), 6.5, p);
                return;
            }
            if (k < 1) d.outlined(() => d.ring(c.x, c.y, lerp(8, c.r + 13, 1 - (1 - k) * (1 - k)), k < 0.5 ? 3 : 2, p.l));
            impact(d, t - 0.32, c, 1.15, c.x, c.y);
        },
    },

    // 굵은 광선: 입 앞에 구슬이 모였다가 상대까지 쭉 뻗고, 가늘어지며 사라짐
    beam: {
        hit: 0.18, end: 0.72,
        draw(d, t, c) {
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

    // 소리: 입에서 굵은 물결이 퍼져 나가 상대를 지나감
    voice: {
        hit: 0.28, end: 0.66,
        draw(d, t, c) {
            const { p } = c, turn = Math.atan2(c.y - c.my, c.x - c.mx), far = Math.hypot(c.x - c.mx, c.y - c.my) + c.r;
            for (let i = 0; i < 4; i++) {
                const u = (t - i * 0.08) / 0.38, half = u > 0.85 ? (1 - u) / 0.15 : 1;
                if (u < 0 || half < 0.2) continue;
                // 멀리 가도 ")" 모양이 펴지지 않게, 고리를 크게 키우지 않고 통째로 앞으로 보냅니다.
                const r = 7 + u * 14, ahead = lerp(9, far, u) - r, x = c.mx + Math.cos(turn) * ahead, y = c.my + Math.sin(turn) * ahead;
                d.outlined(() => d.ring(x, y, r, 3, i % 2 ? p.l : p.m, turn - half, turn + half));
                d.ring(x, y, r - 1, 1, p.w, turn - half * 0.8, turn + half * 0.8);
            }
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
        hit: 0.22, end: 0.62,
        draw(d, t, c) {
            const { p, dir } = c;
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
            const u = (t - 0.24) / 0.36;
            if (u > 0 && u < 0.9) for (const s of [-1, 1]) for (const k of [0, 1])
                d.sprite(CHIP.electric, Math.round(c.x + s * lerp(7, 17 + k * 10, u)), Math.round(c.foot - 3 - Math.sin(u * Math.PI) * (6 + k * 7)), { flip: s < 0 });
        },
    },

    // 염력: 고리가 조여들다가 한꺼번에 터져 나감
    rings: {
        hit: 0.32, end: 0.66,
        draw(d, t, c) {
            const { p } = c, colors = [p.w, p.l, p.m], v = (t - 0.32) / 0.34, e = 1 - (1 - v) * (1 - v);
            if (v < 0) {
                for (let i = 0; i < 3; i++) if (t > i * 0.04) d.outlined(() => d.ring(c.x, c.y, lerp(c.r + 17, 5 + i * 3, ((t - i * 0.04) / (0.32 - i * 0.04)) ** 2), 3, colors[i]));
                return;
            }
            if (v < 0.25) d.outlined(() => d.poly(starPoints(c.x, c.y, lerp(c.r + 7, 5, v / 0.25), 0.48, 8, 0.2), p.w));
            for (let i = 0; i < 3; i++) {
                const r = lerp(5 + i * 3, c.r + 8 + i * 8, e), w = v < 0.35 ? 4 : v < 0.7 ? 3 : 2, arc = 0.95 * (1 - (v - 0.6) / 0.4);
                if (v < 0.6) d.outlined(() => d.ring(c.x, c.y, r, w, colors[i]));
                else if (arc > 0.12) for (let k = 0; k < 4; k++) d.outlined(() => d.ring(c.x, c.y, r, w, colors[i], k * 1.57 + i * 0.5, k * 1.57 + i * 0.5 + arc));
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

    // 가루: 둥근 가루 덩어리가 살랑이며 내려앉음
    powder: {
        hit: 0.36, end: 0.86,
        draw(d, t, c) {
            const { p } = c;
            for (let i = 0; i < 14; i++) {
                const u = (t - i % 5 * 0.06 - i % 3 * 0.04) / 0.52;
                if (u < 0 || u > 1) continue;
                const x = Math.round(c.x + (i * 9 % 14 / 13 - 0.5) * (c.r * 2.4 + 4) + Math.sin(u * 8.5 + i * 1.9) * (4 + i % 2 * 1.5)), y = Math.round(lerp(c.y - c.r - 11 - i % 3 * 3, c.foot - 2 - i % 3 * 3, u * (1.35 - 0.35 * u)));
                const r = (1.5 + i % 3 * 0.5) * (u < 0.12 ? u / 0.12 : u > 0.78 ? (1 - u) / 0.22 : 1);
                if (r < 1) continue;
                d.outlined(() => d.disc(x, y, r, i % 2 ? p.l : p.m));
                if (r > 1.6) d.px(x - 1, y - 1, p.w);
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
