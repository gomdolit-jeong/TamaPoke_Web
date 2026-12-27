// 서바이벌 도트 효과의 그림. 모아 두고 화면에 찍는 일은 survival-dots.js가 합니다.
// 효과 = { n: 장면 수, r: 기본 크기(점), s: 한 번 재생하는 시간(초), turns: 방향이 있는 그림인지, type: 늘 이 타입 색으로, head: 머리 위에 띄우는 표시인지,
//          stay: 땅에 붙어 나를 따라오지 않는지, under: 함께 발밑에 깔 그림, draw(d, k, c) }
//   d: 점 찍는 판, k: 진행 0~1 (장면 i의 k = (i + 0.5) / n. 반복하는 것은 끝이 처음으로 이어짐)
//   c: { x, y 가운데, r 크기, a 방향(라디안), ux, uy 방향 단위 벡터, type 타입 이름, p 타입 4색 { o 테두리, m 진한 색, l 밝은 색, w 흰색 }, colors(타입) 다른 타입의 4색 }
// 그림은 덩어리를 크고 둥글게, 테두리는 어두운 1점. 사라질 때는 흐려지지 않고 작아지거나 끊어집니다.
const { lerp, clamp, rnd, ease, starPoints, path, hoop, tube, puff, crescent, glint, zig, crystal, slab, ball, dai, ARROW, CHIP, FANGS, ROCK_BIG, ROCK_MID, ROCK_SMALL } = await import(`./battle-scenes.js${new URL(import.meta.url).search}`);

export { zig };

const TAU = Math.PI * 2;

// --- 글자로 그린 그림 (o 테두리, m 진한 색, l 밝은 색, w 흰색) ---
const ROCKS = [ROCK_SMALL, ROCK_MID, ROCK_MID, ROCK_BIG].map(rows => rows.map(row => row.replace(/(?<=[wlm]o*)o(?=o*[wlm])/g, "m"))); // 작게 보이므로 금은 지움
const FEATHER = [
    ".........oooo.",
    ".......oowwwwo",
    ".....oowwwwwlo",
    "....owwwwwwllo",
    "...owwwwwwlmo.",
    "..owwwwwllmo..",
    "..owwwwlllmo..",
    ".owwwllllmo...",
    ".owwlllmmo....",
    ".owlllmoo.....",
    ".ollmoo.......",
    ".omoo.........",
    "oloo..........",
    "oo............",
];
const EYE = [
    ".....ooooooo.....",
    "...oowwwwwwwoo...",
    ".oowwwwooowwwwoo.",
    "owwwwwowwoowwwwwo",
    "owwwwwowooowwwwwo",
    ".oowwwwooowwwwoo.",
    "...oowwwwwwwoo...",
    ".....ooooooo.....",
];
const EYE_SHUT = [
    ".................",
    ".................",
    "...ooooooooooo...",
    ".oolllllllllllo..",
    "ommmmmmmmmmmmmmmo",
    ".ooooooooooooooo.",
    "...o..o.o..o.o...",
    ".................",
];
const CLOUD = [
    "........ooooo..........",
    "......oolllllo.oooo....",
    ".....olwwwllllollllo...",
    "....olwwwlllllllwwllo..",
    "..ooolwwllllllllwlllo..",
    ".olllllllllllllllllllo.",
    "olwwlllllllllmllllllllo",
    "olwlllllmlllmmmllllwllo",
    "olllllmmmmmmmmmmlllllmo",
    "ommmmmmmmmmmmmmmmmmmmmo",
    ".oommmmooommmmmoommmoo.",
    "...oooo...ooooo..ooo...",
];
const CLOUD_SMALL = [
    ".....oooo......",
    "...oolllloo....",
    "..olwwlllllo...",
    ".oolwlllllllo..",
    "olllllllllwllo.",
    "olwllllmlllllmo",
    "ommlllmmmmllmmo",
    ".oommmmooommoo.",
    "...oooo...oo...",
];
const ANGER = [
    "....ooo.ooo....",
    "...olmo.omlo...",
    "...olmo.omlo...",
    ".ooolmo.omlooo.",
    "ollllmo.omllllo",
    "ommmmoo.oommmmo",
    ".oooo.....oooo.",
    "...............",
    ".oooo.....oooo.",
    "ollllmo.omllllo",
    "ommmmmo.ommmmmo",
    ".ooolmo.omlooo.",
    "...olmo.omlo...",
    "...olmo.omlo...",
    "....ooo.ooo....",
];
const CHEVRON = [
    "......o......",
    ".....owo.....",
    "....owwlo....",
    "...owwlllo...",
    "..owwlollmo..",
    ".owwlo.ollmo.",
    ".owlo...olmo.",
    "..oo.....oo..",
];
const DOWN = [ // 능력치가 내려감
    "..oooo..",
    "..owlo..",
    "..owlo..",
    "ooowlooo",
    "owwlllmo",
    ".owllmo.",
    "..olmo..",
    "...oo...",
];
const SNORE = [
    "oooooooooo",
    "owwwwwwwlo",
    "owwwwwwllo",
    "ooooowlloo",
    "...owlloo.",
    "..owlloo..",
    ".owllooooo",
    "owwllllllo",
    "owlllllllo",
    "oooooooooo",
];
const SNORE_SMALL = [
    "ooooooo",
    "owwwwlo",
    "ooowloo",
    "..owlo.",
    ".owlooo",
    "owllllo",
    "ooooooo",
];
const HEART = [
    "..oooo.oooo..",
    ".owwlloollmo.",
    "owwlllllllmmo",
    "owlllllllllmo",
    "owlllllllllmo",
    ".olllllllmmo.",
    "..olllllmmo..",
    "...olllmmo...",
    "....olmmo....",
    ".....omo.....",
    "......o......",
];

// 기술 효과 이름(SurvivalRules.FxFor) → 그림 이름. 공격 모양마다 첫 번째가 기본 그림
export const PICTURES = {
    bolt: { w_bolt: "shot", b_fireball: "fireball", b_ice: "icicle", b_disc: "disc", b_laser: "laser", b_arrow: "needle", b_void: "voidOrb", b_blizzard: "snowOrb", b_twister: "twister", o_arcane: "seed", w_orbit: "bubble" },
    spray: { w_spray: "spread", s_flame: "flame", s_jet: "jet", s_frost: "frostJet", s_wave: "surf", s_fireblast: "fireBlast" },
    slash: { w_slash: "claw", sl_sword: "sword", sl_double: "bite", sl_punch: "punch", sl_whip: "whip", sl_vine: "vine", sl_thrust: "thrust", sl_hammer: "hammer", sl_scythe: "scythe", sl_flurry: "flurry", sl_spin: "spin", sl_cleave: "cleave" },
    nova: { nova: "wave", n_slam: "quake", n_frost: "frost", n_thunder: "thunder", n_fire: "fireRing", n_dark: "darkBlast", n_plasma: "explode", n_splash: "splash", n_psy: "psy", n_feather: "feather", n_acid: "acid" },
    orbit: { w_orbit: "orbBall", o_ice: "orbIce", o_leaf: "orbLeaf", o_flame: "orbFlame", o_arcane: "orbMagic" },
    chain: { w_chain: "zap", c_strike: "strike" },
    aura: {
        w_aura: "rune", a_puddle: "puddle", a_sun: "sun", a_whirl: "whirl", a_heal: "heal", a_field: "field", a_shield: "field", a_hex: "hex", a_spore: "spore", a_poison: "gas",
        st_rage: "stRage", st_haste: "stHaste", st_sleep: "stSleep", st_confused: "stConfused", st_charmed: "stCharmed", st_burning: "stBurning", st_stunned: "stStunned", st_bloom: "stBloom",
    },
};

export const FX = {
    // --- 맞을 때, 쓰러질 때, 레벨 업 ---
    burst: { n: 5, r: 9, s: 0.22, draw(d, k, c) { burst(d, k, c.x, c.y, c.r, c.p); } },
    // 불똥: 별에서 덩어리 세 개가 때린 방향으로 튐
    hitSpark: { n: 5, r: 9, s: 0.22, turns: true, draw(d, k, c) {
        const { x, y, r, a, p } = c, w = lerp(3, 1.2, k);
        for (const off of [-0.65, 0.65, 0]) { const b = a + off, q = r * lerp(0.4, off ? 1 : 1.25, ease(k)); tube(d, path(u => [x + Math.cos(b) * (q - 5 + u * 5), y + Math.sin(b) * (q - 5 + u * 5)], u => w * lerp(0.4, 1, u), 5), p); }
        if (k < 0.6) burst(d, k < 0.2 ? 0.1 : 0.3, x, y, r * (k < 0.4 ? 0.62 : 0.4), p);
    } },
    // 쾅: 별이 터지고 먼지가 납작하게 퍼짐
    hitBlunt: { n: 5, r: 9, s: 0.25, draw(d, k, c) {
        const { x, y, r, p } = c, u = (k - 0.4) / 0.6;
        if (u < 0) burst(d, k, x, y, r, p);
        else puff(d, Array.from({ length: 7 }, (_, i) => { const b = TAU * i / 7 + 0.2, q = r * lerp(0.65, 1.05, u); return [x + Math.cos(b) * q, y + Math.sin(b) * q * 0.6, r * lerp(0.3, 0.13, u) * (0.8 + rnd(i) * 0.4)]; }), p);
    } },
    // 튕김: 고리가 한 번 퍼지고 가운데가 반짝
    hitRing: { n: 5, r: 9, s: 0.22, draw(d, k, c) {
        const { x, y, r, p } = c;
        tube(d, hoop(x, y, r * lerp(0.5, 1.1, ease(k)), lerp(1.9, 1, k), { gap: clamp((k - 0.5) / 0.6), pieces: 4, turn: 0.8 }), p);
        if (k < 0.8) glint(d, x, y, r * (k < 0.4 ? 0.85 : 0.55), p);
    } },
    // 쓰러짐: 흰 구름이 뭉쳤다가 갈라지며 사라짐
    poof: { n: 6, r: 10, s: 0.34, type: "flying", draw(d, k, c) {
        const { x, y, r, p } = c, far = r * lerp(0.25, 1.05, ease(k)), q = r * (k < 0.25 ? 0.44 : lerp(0.42, 0.1, (k - 0.25) / 0.75));
        const list = Array.from({ length: 6 }, (_, i) => { const b = TAU * i / 6 + rnd(i + 11) * 0.4; return [x + Math.cos(b) * far, y + Math.sin(b) * far * 0.9 - k * 3, q * (0.8 + rnd(i + 21) * 0.4)]; });
        if (k < 0.2) list.push([x, y, r * 0.45]);
        puff(d, list, p);
    } },
    // 급소: 큰 별이 번쩍하고 작은 별 넷이 튐
    crit: { n: 6, r: 15, s: 0.32, type: "electric", draw(d, k, c) {
        const { x, y, r, p } = c;
        if (k < 0.55) {
            const q = r * (k < 0.18 ? 0.6 : k < 0.4 ? 1.1 : 0.85);
            d.outlined(() => d.poly(starPoints(x, y, q, 0.4, 4), p.m));
            d.poly(starPoints(x, y, q * 0.74, 0.42, 4), p.l);
            d.poly(starPoints(x, y, q * 0.45, 0.5, 4), p.w);
        } else for (let i = 0; i < 4; i++) { const b = TAU * i / 4, q = r * lerp(0.6, 1.1, (k - 0.55) / 0.45), s = k < 0.8 ? 3.2 : 1.8; core(d, x + Math.cos(b) * q, y + Math.sin(b) * q, s, p); }
        if (k > 0.16) for (let i = 0; i < 4; i++) { const b = TAU * (i + 0.5) / 4, q = r * lerp(0.55, 1, ease(k)); glint(d, x + Math.cos(b) * q, y + Math.sin(b) * q, k < 0.6 ? 5 : 3, p); }
    } },
    // 레벨 업: 발밑에서 고리가 두 번 퍼지고 화살표와 별이 솟음
    levelup: { n: 14, r: 18, s: 0.85, type: "electric", draw(d, k, c) {
        const { x, y, r, p } = c, foot = y + r * 0.5, n = r > 21 ? 4 : 2;
        for (const late of [0, 0.3]) { const u = (k - late) / 0.7; if (u > 0 && u < 1) tube(d, hoop(x, foot, r * lerp(0.35, 1.15, ease(u)), lerp(2.2, 1, u), { flat: 0.42, gap: clamp((u - 0.55) / 0.5), pieces: 7 }), p); }
        for (let i = 0; i < n; i++) { const u = (k - 0.08 - (i >> 1) * 0.16) / 0.72, side = i % 2 ? 1 : -1; if (u > 0 && u < 1) d.sprite(ARROW, x + side * r * (i < 2 ? 0.72 : 0.34), foot - ease(u) * r * 1.9); }
        for (let i = 0; i < 5; i++) { const u = (k - 0.12 - i * 0.1) / 0.5; if (u > 0 && u < 1) glint(d, x + [-0.4, 0.45, 0, -0.95, 0.95][i] * r, foot - r * lerp(0.3, 1.7, u), 5.5 * Math.sin(u * Math.PI), p); }
    } },
    // 쏘는 순간 입 앞에서 번쩍
    cast: { n: 3, r: 6, s: 0.14, turns: true, draw(d, k, c) { burst(d, k, c.x + c.ux * c.r * 0.5, c.y + c.uy * c.r * 0.5, c.r * 1.1, c.p); } },

    // --- 날아가는 탄 (반복) ---
    // 빛 구슬과 꼬리 구슬
    shot: { n: 4, r: 6, s: 0.3, turns: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c, q = r / 6;
        for (let i = 2; i >= 0; i--) { const far = (5.5 + (i + k) * 3.6) * q; core(d, x - ux * far, y - uy * far, lerp(2.4, 0.8, (i + k) / 3) * q, p); }
        core(d, x, y, 4.8 * q, p);
    } },
    // 불덩이: 꼬리가 일렁임
    fireball: { n: 4, r: 6, s: 0.3, turns: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c, q = r / 6;
        const at = (f, s) => [x - ux * f * q - uy * s * q, y - uy * f * q + ux * s * q], w = i => Math.sin(k * TAU - i * 1.7) * i * 0.6;
        d.outlined(() => d.disc(...at(12.5 + k * 2, w(3)), lerp(1.6, 0.9, k) * q, p.l));
        tube(d, [[-1, 0, 5], [2, w(0.5), 4.6], [5, w(1.2), 3.9], [7.6, w(2) + 1.4, 2.4], [7.6, w(2) - 1.6, 2.2], [10, w(2.6) + 1.2, 1.3]].map(([f, s, b]) => [...at(f, s), b * q]), p);
    } },
    // 고드름과 떨어지는 조각
    icicle: { n: 4, r: 6, s: 0.32, turns: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c, q = r / 6, at = (f, s) => [x + (ux * f - uy * s) * q, y + (uy * f + ux * s) * q];
        for (const i of [0, 1]) { const u = (k + i * 0.5) % 1; d.outlined(() => d.disc(...at(-7 - u * 5, (i ? 1 : -1) * (2 + u * 2)), lerp(2, 0.9, u) * q, i ? p.w : p.l)); }
        d.outlined(() => d.poly([at(7, 0), at(1, 4), at(-8, 1.6), at(-8, -1.6), at(1, -4)], p.m));
        d.poly([at(7, 0), at(1, 4), at(-8, 1.6), at(-8, 0)], p.l);
        d.line(...at(3.5, 0), ...at(-4, 0), 1.6, p.w);
    } },
    // 빙글빙글 도는 원반
    disc: { n: 4, r: 6, s: 0.24, draw(d, k, c) {
        const { x, y, r, p } = c, R = r * 1.15;
        d.outlined(() => d.disc(x, y, R, p.m));
        d.disc(x, y, R * 0.76, p.l);
        for (const off of [0, Math.PI]) d.ring(x, y, R * 0.92, R * 0.34, p.w, k * Math.PI + off, k * Math.PI + off + 1);
        d.outlined(() => d.disc(x, y, R * 0.24, p.w));
    } },
    // 굵은 광선 토막
    laser: { n: 4, r: 6, s: 0.24, turns: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c, q = r / 6, at = f => [x + ux * f * q, y + uy * f * q];
        tube(d, path(u => at(lerp(-11, 5, u)), () => 3.4 * q, 16 * q), p);
        d.disc(...at(lerp(-8, 3, k)), 2.1 * q, p.w);
    } },
    // 통통한 가시
    needle: { n: 4, r: 6, s: 0.24, turns: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c, q = r / 6;
        for (const i of [0, 1]) { const u = (k + i * 0.5) % 1, s = i ? 3 : -3, at = f => [x - ux * f * q - uy * s * q, y - uy * f * q + ux * s * q]; d.outlined(() => d.line(...at(6 + u * 3), ...at(9.5 + u * 2), 2, p.l)); }
        tube(d, path(u => [x + ux * lerp(-8, 8, u) * q, y + uy * lerp(-8, 8, u) * q], u => (u < 0.5 ? lerp(1.2, 3.3, u / 0.5) : lerp(3.3, 1, (u - 0.5) / 0.5)) * q, 16 * q), p);
    } },
    // 속이 검은 구슬과 뒤로 흐르는 연기
    voidOrb: { n: 4, r: 6, s: 0.36, turns: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c;
        d.outlined(() => {
            for (let i = 0; i < 3; i++) { const far = r * (0.9 + (i + k) * 0.55), w = Math.sin(k * TAU + i * 2) * r * 0.25; d.disc(x - ux * far - uy * w, y - uy * far + ux * w, r * lerp(0.6, 0.14, (i + k) / 3), p.m); }
            for (let i = 0; i < 4; i++) { const b = TAU * (i + k) / 4; d.disc(x + Math.cos(b) * r * 0.55, y + Math.sin(b) * r * 0.55, r * 0.55, p.m); }
        });
        d.disc(x, y, r * 0.74, p.o);
        d.disc(x - r * 0.3, y - r * 0.35, r * 0.24, p.l);
    } },
    // 눈보라 뭉치
    snowOrb: { n: 4, r: 6, s: 0.4, draw(d, k, c) {
        const { x, y, r, p } = c;
        puff(d, Array.from({ length: 5 }, (_, i) => { const b = TAU * (i + k) / 5; return [x + Math.cos(b) * r * 0.75, y + Math.sin(b) * r * 0.7, r * 0.62]; }), p);
        chip(d, x, y, { type: "ice", p });
    } },
    // 작은 회오리
    twister: { n: 4, r: 6, s: 0.32, draw(d, k, c) {
        const { x, y, r, p } = c, q = r / 6;
        for (let i = 0; i < 5; i++) pool(d, x + Math.sin(k * TAU + i * 1.3) * (0.6 + i * 0.3) * q, y + (7 - i * 3.2) * q, (2.6 + i * 1.4) * q, (1.9 + i * 0.3) * q, p);
    } },
    // 톱니처럼 꿈틀대는 기운 덩어리 (에너지볼, 오물폭탄)
    seed: { n: 4, r: 6, s: 0.36, turns: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c, R = r * (1.1 + 0.08 * Math.sin(k * TAU));
        core(d, x - ux * r * (1.4 + k * 0.6), y - uy * r * (1.4 + k * 0.6), r * lerp(0.4, 0.15, k), p);
        d.outlined(() => d.poly(starPoints(x, y, R, 0.72, 6, k * TAU / 6), p.m));
        d.disc(x, y, R * 0.66, p.l);
        d.disc(x - R * 0.12, y - R * 0.15, R * 0.36, p.w);
    } },
    // 거품 세 개
    bubble: { n: 4, r: 6, s: 0.6, draw(d, k, c) {
        const { x, y, r, p } = c, b = Math.sin(k * TAU) * 0.9;
        ball(d, x + r * 0.72, y - r * 0.5 - b, r * 0.42, p);
        ball(d, x - r * 0.8, y - r * 0.55 + b, r * 0.3, p);
        ball(d, x - r * 0.1, y + r * 0.2 + b, r * 0.78, p);
    } },

    // --- 몸 둘레를 도는 구슬 (반복) ---
    orbBall: { n: 6, r: 8, s: 0.6, draw(d, k, c) { ball(d, c.x, c.y, c.r * (0.84 + 0.06 * Math.sin(k * TAU)), c.p); } },
    orbIce: { n: 6, r: 8, s: 0.9, draw(d, k, c) {
        const { x, y, r, p } = c;
        crystal(d, x, y + r, r * 2, r * 1.3, p);
        const u = Math.sin(k * Math.PI);
        if (u > 0.4) glint(d, x + r * 0.45, y - r * 0.4, u * 4.5, p);
    } },
    // 팔랑이는 잎 두 장
    orbLeaf: { n: 6, r: 8, s: 0.6, draw(d, k, c) {
        const { x, y, r, p } = c, q = r / 6.6, t = k * TAU;
        for (const side of [1, -1]) {
            const b = (side > 0 ? 0.62 : -2.4) + side * Math.sin(t) * 0.28, X = x + side * 0.4 * q, Y = y - side * (0.8 - Math.sin(t) * 0.6) * q, w = (3.1 + 0.5 * Math.cos(t + side)) * q;
            const at = (u, v) => [X + Math.cos(b) * 8 * q * u - Math.sin(b) * w * v, Y + Math.sin(b) * 8 * q * u + Math.cos(b) * w * v];
            d.outlined(() => d.poly([at(0, 0), at(0.3, -1), at(0.72, -0.72), at(1.05, 0), at(0.72, 0.72), at(0.3, 1)], p.m));
            d.poly([at(0.08, 0), at(0.32, -0.8), at(0.72, -0.5), at(0.98, 0), at(0.42, 0.25)], p.l);
            d.line(...at(0.15, 0), ...at(0.75, 0), 1, p.w);
        }
    } },
    // 도깨비불: 가운데 큰 불꽃과 양옆 작은 불꽃
    orbFlame: { n: 6, r: 8, s: 0.6, draw(d, k, c) {
        const { x, y, r, p } = c, step = Math.floor(k * 6), w = Math.sin(k * TAU) * r * 0.08;
        blaze(d, [[x - r * 0.42, y + r * 0.42 + w, r * 0.36, step + 9], [x + r * 0.42, y + r * 0.42 - w, r * 0.36, step + 4], [x, y + r * 0.28, r * 0.62, step]], p);
    } },
    // 별이 든 마법 구슬
    orbMagic: { n: 6, r: 8, s: 0.8, draw(d, k, c) {
        const { x, y, r, p } = c;
        d.outlined(() => d.disc(x, y, r * 0.92, p.m));
        d.disc(x, y, r * 0.78, p.l);
        d.disc(x, y, r * 0.64, p.m);
        d.poly(starPoints(x, y, r * (0.62 + 0.05 * Math.sin(k * TAU)), 0.5, 5, -Math.PI / 2 + k * TAU / 5), p.w);
        d.disc(x - r * 0.48, y - r * 0.5, r * 0.17, p.w);
    } },

    // --- 이어지는 번개 ---
    // 감전: 가운데 별과 사방으로 튀는 짧은 번개
    zap: { n: 4, r: 11, s: 0.22, draw(d, k, c) {
        const { x, y, r, p } = c, step = Math.floor(k * 4);
        for (let i = 0; i < 4; i++) { const b = TAU * i / 4 + 0.4 + step * 0.36, q = step < 3 ? 0.25 : 0.55; zig(d, x + Math.cos(b) * r * q, y + Math.sin(b) * r * q, x + Math.cos(b) * r * 1.05, y + Math.sin(b) * r * 1.05, step < 3 ? 3 : 2, p, step * 9 + i * 3); }
        if (step < 3) burst(d, step ? 0.3 : 0.1, x, y, r * (step < 2 ? 0.62 : 0.4), p);
    } },
    // 벼락: 하늘에서 굵은 번개가 떨어짐
    strike: { n: 6, r: 12, s: 0.3, draw(d, k, c) {
        const { x, y, r, p } = c, step = Math.floor(k * 6);
        if (step < 4) zig(d, x, y - 48, x, y, [4, 6, 4, 2][step], p, step < 2 ? 1 : 8);
        else if (step === 4) zig(d, x, y - 40, x, y - 24, 2, p, 5);
        burst(d, clamp(k * 1.08 - 0.04), x, y, r, p);
    } },

    // --- 휘두르기: r은 실제로 닿는 거리. 앞쪽 부채꼴(±60도)을 쓸고 지나감 ---
    // 발톱: 나란한 굵은 자국 세 줄
    claw: { n: 7, r: 70, s: 0.3, turns: true, draw(d, k, c) {
        for (let i = 2; i >= 0; i--) swing(d, k * 1.1 - (i === 1 ? 0 : 0.09), { ...c, r: c.r - i * (6 + c.r * 0.1) }, 2.6 + c.r * 0.028, 0.9);
    } },
    // 칼: 굵은 자국 하나가 훑고 지나간 끝에서 반짝
    sword: { n: 7, r: 70, s: 0.3, turns: true, draw(d, k, c) {
        swing(d, k, c, 4 + c.r * 0.075);
        const u = (k - 0.4) / 0.6, b = c.a + 0.98;
        if (u > 0) glint(d, c.x + Math.cos(b) * (c.r - 8), c.y + Math.sin(b) * (c.r - 8), u < 0.4 ? 11 : lerp(9, 2, u), c.p);
    } },
    // 물기: 위아래 이빨이 앞쪽 세 곳을 차례로 콱
    bite: { n: 8, r: 70, s: 0.36, turns: true, draw(d, k, c) {
        for (const i of c.r < 45 ? [0] : [-1, 1, 0]) { // 좁은 범위에서는 겹치지 않게 하나만
            const u = (k - 0.1 * (i + 1)) / 0.8, b = c.a + i * 0.68, x = c.x + Math.cos(b) * c.r * 0.66, y = c.y + Math.sin(b) * c.r * 0.66;
            if (u < 0 || u > 1) continue;
            if (u > 0.36) burst(d, (u - 0.36) / 0.64, x, y, 14, c.p);
            if (u > 0.72) continue;
            const gap = u < 0.36 ? lerp(15, 4, (u / 0.36) ** 2) : 4;
            d.sprite(FANGS, x, y - gap);
            d.sprite(FANGS, x, y + gap, { flipY: true });
        }
    } },
    // 주먹·발차기: 굵은 선이 뻗고 앞에서 뭉툭한 별이 터짐
    punch: { n: 7, r: 70, s: 0.3, turns: true, draw(d, k, c) {
        const { ux, uy, r, p } = c;
        if (k < 0.45) for (const i of [-1, 1, 0]) {
            const from = lerp(14, r * 0.5, k / 0.45), to = lerp(r * 0.4, r * 0.62, Math.min(1, k / 0.25)) - Math.abs(i) * 4, w = (i ? 2.4 : 3.4) * (1 - k);
            if (to > from) tube(d, path(u => [c.x + ux * lerp(from, to, u) - uy * i * 10, c.y + uy * lerp(from, to, u) + ux * i * 10], u => w * (0.5 + 0.5 * u), to - from), p);
        }
        if (k > 0.12) burst(d, (k - 0.12) / 0.88, c.x + ux * r * 0.68, c.y + uy * r * 0.68, r * 0.34, p);
    } },
    // 채찍: 물결치며 뻗었다가 끝에서 딱
    whip: { n: 7, r: 70, s: 0.32, turns: true, draw(d, k, c) {
        const { x, y, ux, uy, r, p } = c, head = ease(clamp(k / 0.4)), tail = clamp((k - 0.4) / 0.6) * 0.9;
        const at = u => { const q = lerp(12, r - 4, u), s = Math.sin(u * 5.2 - k * 5) * r * 0.17 * (1 - u * 0.5); return [x + ux * q - uy * s, y + uy * q + ux * s]; };
        tube(d, path(u => at(lerp(tail, head, u)), u => lerp(4.6, 3, u) * (1 - tail * 0.45), (head - tail) * r * 1.2), p);
        if (k > 0.28) burst(d, (k - 0.28) / 0.72, ...at(1), 6 + r * 0.12, p);
    } },
    // 덩굴: 잎 달린 덩굴 두 줄이 양쪽에서 휘감아 옴
    vine: { n: 8, r: 70, s: 0.36, turns: true, draw(d, k, c) {
        const { x, y, ux, uy, r, p } = c, head = ease(clamp(k / 0.45)), tail = clamp((k - 0.45) / 0.55);
        for (const side of [-1, 1]) {
            const at = u => { const q = lerp(10, r - 4, u), s = side * (Math.sin(u * Math.PI) * r * 0.36 + Math.sin(u * 9) * 2.5); return [x + ux * q - uy * s, y + uy * q + ux * s]; };
            if (head > tail) tube(d, path(u => at(lerp(tail, head, u)), u => lerp(3.4, 2.2, u), (head - tail) * r * 1.3), p, false);
            for (let i = 0; i < 4; i++) { const u = 0.22 + i * 0.2; if (u > tail && u < head) { const [X, Y] = at(u); chip(d, X - uy * side * 5, Y + ux * side * 5 - 2, { type: "grass", p }, { flip: i % 2 > 0 }); } }
        }
        if (k > 0.36) burst(d, (k - 0.36) / 0.64, x + ux * (r - 6), y + uy * (r - 6), 5 + r * 0.1, p);
    } },
    // 뿔: 끝이 둥근 굵은 뿔이 쭉 찌름
    thrust: { n: 7, r: 70, s: 0.3, turns: true, draw(d, k, c) {
        const { x, y, ux, uy, r, p } = c, head = r - 5 - (1 - ease(clamp(k / 0.35))) * r * 0.45, tail = lerp(10, r - 12, clamp((k - 0.3) / 0.6)), w = (5 + r * 0.06) * (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55 * 0.7);
        if (head > tail) tube(d, path(u => [x + ux * lerp(tail, head, u), y + uy * lerp(tail, head, u)], u => u < 0.22 ? w * Math.sqrt(u / 0.22) : lerp(w, 1.6, (u - 0.22) / 0.78), head - tail), p);
        if (k > 0.3) burst(d, (k - 0.3) / 0.7, x + ux * (r - 5), y + uy * (r - 5), 6 + r * 0.12, p);
    } },
    // 내리찍기: 앞 땅에서 납작한 충격 고리가 퍼지고 돌이 튐
    hammer: { n: 9, r: 70, s: 0.42, turns: true, stay: true, draw(d, k, c) {
        const { ux, uy, r, p } = c, x = c.x + ux * r * 0.56, y = c.y + uy * r * 0.56, R = r * lerp(0.16, 0.46, ease(k));
        tube(d, hoop(x, y, R, lerp(3.6, 1, k), { flat: 0.7, gap: clamp((k - 0.45) / 0.5), pieces: 7 }), p);
        if (k < 0.35) burst(d, k / 0.35 * 0.7, x, y, r * 0.26, p);
        rocks(d, k, x, y, R * 1.05, 7, 13, 3);
    } },
    // 낫: 두꺼운 초승달이 앞으로 날아가며 벰
    scythe: { n: 7, r: 70, s: 0.32, turns: true, draw(d, k, c) {
        const { a, ux, uy, r, p } = c, R = r * 0.62, far = r * lerp(0.62, 1, ease(k)) - R, w = r * 0.26 * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5 * 0.85), half = lerp(1.35, 1, k);
        const moon = (q, t, h, color) => d.poly(crescent(c.x + ux * far, c.y + uy * far, q, t, a - h, a + h), color);
        d.outlined(() => moon(R, w, half, p.m));
        if (w > 4) moon(R - 1.5, w * 0.7, half * 0.8, p.l);
        if (w > 7) moon(R - 2.5, w * 0.36, half * 0.6, p.w);
    } },
    // 마구 치기: 뭉툭한 별이 앞쪽 다섯 곳에서 다다닥
    flurry: { n: 9, r: 70, s: 0.4, turns: true, draw(d, k, c) {
        for (let i = 0; i < 5; i++) {
            const u = (k - i * 0.14) / 0.42, b = c.a + [-0.62, 0.35, -0.12, 0.78, 0.1][i], q = c.r * [0.62, 0.5, 0.86, 0.72, 0.6][i];
            if (u >= 0 && u <= 1) burst(d, u, c.x + Math.cos(b) * q, c.y + Math.sin(b) * q, 7 + c.r * 0.12, c.p);
        }
    } },
    // 회전: 굵은 자국 두 줄이 몸을 한 바퀴 돎
    spin: { n: 9, r: 70, s: 0.4, turns: true, draw(d, k, c) {
        const w = (3.5 + c.r * 0.065) * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4 * 0.8), len = 2.5 * Math.min(1, k / 0.25) * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4 * 0.7), head = c.a - 0.6 + ease(k) * TAU * 1.1;
        for (const off of [0, Math.PI]) arc(d, c.x, c.y, c.r, head + off - len, head + off, w, c.p);
    } },
    // 크게 베기: 아주 굵은 자국이 앞을 쓸고 돌이 튐
    cleave: { n: 8, r: 70, s: 0.36, turns: true, draw(d, k, c) {
        const { x, y, ux, uy, r } = c;
        swing(d, k, c, 5 + r * 0.14);
        if (k > 0.22) rocks(d, (k - 0.22) / 0.78, x + ux * r * 0.7, y + uy * r * 0.7, r * lerp(0.2, 0.5, k), 6, 14, 5);
    } },

    // --- 부채꼴로 뿜기: r은 실제로 닿는 거리, 입 앞 14점에서 시작 ---
    // 불대문자: 불덩이가 앞으로 날아가 터지며 大 자로 타오름 (글자는 방향과 상관없이 바로 섬)
    fireBlast: { n: 20, r: 90, s: 0.9, turns: true, stay: true, draw(d, k, c) {
        const { x, y, r, ux, uy, p } = c, HIT = 0.22, far = r * 0.58, bx = x + ux * far, by = y + uy * far, R = r * 0.38;
        if (k < HIT) { // 꼬리가 이어진 불덩이
            const list = [];
            for (let i = 4; i >= 0; i--) { const q = lerp(12, far, k / HIT) - i * 4.5; if (q > 6) list.push([x + ux * q, y + uy * q, 7 - i * 1.2]); }
            d.outlined(() => list.forEach(([X, Y, q]) => d.disc(X, Y, q, p.m)));
            list.forEach(([X, Y, q]) => d.disc(X, Y, q * 0.68, p.l));
            list.slice(-3).forEach(([X, Y, q]) => d.disc(X, Y, q * 0.4, p.w));
            return;
        }
        const s = (k - HIT) * 0.9;
        if (s < 0.05) { d.outlined(() => d.disc(bx, by, R * 0.5, p.l)); d.disc(bx, by, R * 0.32, 0xffffffff); return; }
        dai(d, bx, by - R * 0.25, R, s - 0.04, p, 0.64);
    } },
    // 불길: 불덩이들이 하나로 이어져 뿜어 나감
    flame: { n: 12, r: 90, s: 0.66, turns: true, draw(d, k, c) { blaze(d, stream(k, c, 16, 0.24, 9), c.p); } },
    // 세 갈래 불길: 넓게 갈라짐
    spread: { n: 12, r: 90, s: 0.66, turns: true, draw(d, k, c) {
        const all = [];
        for (const off of [-0.4, 0, 0.4]) all.push(...stream(k, { ...c, a: c.a + off, r: c.r * (off ? 0.92 : 1) }, 8, 0.07, 8.5, off * 10));
        if (c.type === "fire") blaze(d, all, c.p);
        else { puff(d, all, c.p); for (const [x, y, q, i] of all) if (q > 5 && i % 2) chip(d, x, y, c); }
    } },
    // 물줄기: 곧고 굵게 뻗고, 끝에서 물방울이 튐
    jet: { n: 12, r: 90, s: 0.66, turns: true, draw(d, k, c) {
        const { p } = c, u = (k - 0.45) / 0.55, x = c.x + c.ux * (c.r - 8), y = c.y + c.uy * (c.r - 8);
        puff(d, stream(k, c, 26, 0.05, 6.5), p);
        if (u > 0) for (let i = 0; i < 6; i++) { const b = c.a + (i - 2.5) * 0.62, q = lerp(3, 17, ease(u)); ball(d, x + Math.cos(b) * q, y + Math.sin(b) * q - Math.sin(u * Math.PI) * 5, lerp(3.6, 0.8, u), p); }
    } },
    // 냉기: 하얀 입김 덩어리에 눈 결정이 섞여 나감
    frostJet: { n: 12, r: 90, s: 0.66, turns: true, draw(d, k, c) {
        const list = stream(k, c, 15, 0.3, 8);
        puff(d, list, c.p);
        for (const [x, y, q, i] of list) if (q > 4.5 && i % 3 === 0) chip(d, x, y, c);
    } },
    // 파도: 위에서 본 물마루가 거품을 앞세우고 밀려가다 끝에서 부서짐
    surf: { n: 12, r: 90, s: 0.66, turns: true, draw(d, k, c) {
        const { x, y, a, p } = c, u = Math.min(1, k / 0.72), R = lerp(20, c.r - 7, lerp(u, ease(u), 0.4)), half = lerp(0.42, 0.6, u);
        const roll = (n, far, big, seed) => Array.from({ length: n }, (_, i) => {
            const s = (i + (rnd(i + seed + 9) - 0.5) * 0.5) / (n - 1) * 2 - 1, b = a + half * s, q = big * (1 - 0.5 * s * s) * (0.82 + 0.36 * rnd(i + seed)), f = far + (rnd(i + seed + 4) - 0.5) * 3;
            return [x + Math.cos(b) * f, y + Math.sin(b) * f, q];
        });
        const w = lerp(5, 8.5, u) * (k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
        if (w > 1.2) {
            if (R > 38) { const back = roll(9, R - 15, w * 0.45, 20); d.outlined(() => { for (const [X, Y, q] of back) d.disc(X, Y, q, p.l); }); }
            const crest = roll(13, R, w, 0), foam = roll(13, R + w * 0.35, w * 0.62, 0);
            d.outlined(() => { for (const [X, Y, q] of crest) d.disc(X, Y, q, p.m); for (const [X, Y, q] of foam) d.disc(X, Y, q + 0.6, p.l); });
            for (const [X, Y, q] of foam) d.disc(X, Y, q * 0.72, p.w);
        }
        const v = (k - 0.62) / 0.38;
        if (v > 0) for (let i = 0; i < 7; i++) {
            const b = a + half * (i - 3) / 3.2, q = c.r - 6 + ease(v) * 10;
            ball(d, x + Math.cos(b) * q, y + Math.sin(b) * q - Math.sin(v * Math.PI) * (5 + rnd(i) * 7), lerp(4, 0.8, v) * (0.7 + rnd(i + 5) * 0.6), p);
        }
    } },

    // --- 사방으로 퍼지기: r은 실제로 닿는 거리 ---
    // 물결: 굵은 고리와 안쪽 가는 고리
    wave: { n: 9, r: 80, s: 0.48, draw(d, k, c) {
        const R = c.r * lerp(0.24, 1, ease(clamp(k / 0.75))), gap = clamp((k - 0.55) / 0.45), w = lerp(4.6, 1.6, clamp((k - 0.4) / 0.6));
        if (R > 34 && k < 0.8) tube(d, hoop(c.x, c.y, R - 15, w * 0.55, { gap: gap && gap + 0.2, pieces: 6, turn: 0.5 }), c.p);
        tube(d, hoop(c.x, c.y, R, w, { gap, pieces: 8 }), c.p);
    } },
    // 땅울림: 땅이 갈라진 틈을 따라 바위 기둥이 안쪽부터 차례로 솟았다 꺼지고 잔돌이 튐. 갈라진 땅(crack)은 포켓몬 아래에 깔림
    quake: { n: 12, r: 80, s: 0.66, stay: true, under: "crack", draw(d, k, c) {
        const { x, y, r, p } = c, list = [], small = r < 70; // 디펜스처럼 범위가 좁으면 적과 옆자리가 보이게 기둥을 작고 적게
        for (let i = 0; i < cracksOf(r); i++) for (const q of small ? [i % 2 ? 0.66 : 0.93] : i % 2 ? [0.72] : [0.5, 0.94]) { // 내 포켓몬을 가리지 않게 가운데는 비워 둠
            const u = (k - (q - 0.45) * 0.55) / 0.68;
            if (u > 0 && u < 1) list.push([...crackAt(c, i, q), u, i * 3 + Math.round(q * 5)]);
        }
        for (const [X, Y, u, i] of list.sort((a, b) => a[1] - b[1])) {
            const up = u < 0.22 ? ease(u / 0.22) : 1 - clamp((u - 0.55) / 0.45) ** 1.6, w = (small ? 4.5 + r * 0.06 : 7 + r * 0.075) * (0.8 + rnd(i) * 0.45);
            if (up > 0.12) slab(d, X, Y, w * Math.min(1, 0.5 + up), w * (0.85 + rnd(i + 3) * 0.5) * up, p, (X - x) / r);
        }
        rocks(d, k, x, y, r * 0.8, small ? 5 : 9, 12 + r * 0.1, 4, 0.92);
    } },
    // 갈라진 땅: 들뜬 흙 사이로 어두운 틈이 가운데부터 벌어졌다가 닫힘. 처음에는 흙먼지가 둘레로 번짐
    crack: { n: 12, r: 80, s: 0.66, draw(d, k, c) {
        const { x, y, r, p } = c, to = ease(clamp(k / 0.4)), shut = clamp((k - 0.6) / 0.4), lines = [], dust = clamp(k / 0.45);
        for (let i = 0; i < cracksOf(r); i++) {
            for (let q = 0; q < to; q += 1 / 12) lines.push([crackAt(c, i, q), crackAt(c, i, Math.min(to, q + 1 / 12)), lerp(3.4, 1.3, q) * (1 - shut * (0.55 + q * 0.6))]);
            if (to > 0.55) { // 곁가지
                const from = crackAt(c, i, 0.5), b = Math.atan2(from[1] - y, from[0] - x) + (i % 2 ? 0.75 : -0.75), far = r * 0.24 * (to - 0.55) / 0.45;
                lines.push([from, [from[0] + Math.cos(b) * far, from[1] + Math.sin(b) * far], 1.6 * (1 - shut * 1.1)]);
            }
        }
        const all = (more, color, down) => { for (const [a, b, w] of lines) if (w > 0.5) d.line(a[0], a[1] + down, b[0], b[1] + down, w * 2 + more, color); };
        all(3, p.m, 0);
        all(1, p.l, 1);
        all(0, p.o, 0);
        if (dust < 1) puff(d, Array.from({ length: 12 }, (_, i) => { const b = TAU * (i + rnd(i) * 0.5) / 12, q = r * lerp(0.2, 0.62, ease(dust)); return [x + Math.cos(b) * q, y + Math.sin(b) * q * 0.92, (3 + r * 0.045) * (0.8 + rnd(i + 5) * 0.5) * (1 - dust ** 2)]; }), p);
    } },
    // 얼음: 얼음 기둥이 땅에서 솟았다가 깨짐
    frost: { n: 10, r: 80, s: 0.55, stay: true, draw(d, k, c) {
        const { x, y, r, p } = c, all = [];
        for (const [q, n, late, tall] of [[0.46, 5, 0, 17], [0.88, 11, 0.16, 23]]) for (let i = 0; i < n; i++) {
            const b = TAU * (i + rnd(i + n) * 0.35) / n;
            all.push([x + Math.cos(b) * r * q, y + Math.sin(b) * r * q * 0.95, tall * (0.8 + rnd(i + n + 3) * 0.35) * (0.7 + r / 270), (k - late) / 0.84, i]);
        }
        for (const [X, Y, h, u, i] of all.sort((a, b) => a[1] - b[1])) {
            if (u <= 0 || u >= 1) continue;
            if (u < 0.68) { crystal(d, X + (i % 2 ? 6 : -6), Y + 3, h * (u < 0.15 ? 0.3 : 0.58), 8, p); crystal(d, X, Y + 4, h * (u < 0.15 ? 0.5 : 1), 11, p); }
            else for (let j = 0; j < 4; j++) { const b = TAU * (j + rnd(i * 4 + j) * 0.8) / 4, q = lerp(3, 12, (u - 0.68) / 0.32) * (0.6 + rnd(i + j * 7) * 0.6); d.outlined(() => d.disc(X + Math.cos(b) * q, Y - 6 + Math.sin(b) * q * 0.8, (u < 0.86 ? 2.8 : 1.5) * (0.7 + rnd(i * 3 + j) * 0.5), j % 2 ? p.l : p.w)); }
        }
    } },
    // 방전: 굵은 번개가 사방으로 튐
    thunder: { n: 8, r: 80, s: 0.42, draw(d, k, c) {
        const { x, y, r, p } = c, step = Math.floor(k * 4), to = lerp(0.35, 1, ease(clamp(k / 0.35))), from = lerp(0.14, 0.9, clamp((k - 0.5) / 0.5));
        for (let i = 0; i < 9; i++) {
            const b = TAU * i / 9 + (step % 2) * 0.22, far = r * (i % 2 ? 0.98 : 0.8), at = q => [x + Math.cos(b) * far * q, y + Math.sin(b) * far * q];
            if ((to - from) * far > 8) zig(d, ...at(from), ...at(to), lerp(5.4, 3, k), p, i * 7 + step);
            if (k > 0.25 && k < 0.8) core(d, ...at(to), k < 0.55 ? 3.6 : 2.2, p);
        }
    } },
    // 불 고리: 불길이 둥글게 번지다가 낱낱의 불꽃으로 꺼짐
    fireRing: { n: 10, r: 80, s: 0.55, draw(d, k, c) {
        const { x, y, r } = c, R = r * lerp(0.26, 0.93, ease(clamp(k / 0.75))), n = Math.round(12 + r / 5), q = (4.5 + r * 0.03) * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5 * 0.85), flick = Math.floor(k * 10) % 2 * 3;
        blaze(d, Array.from({ length: n }, (_, i) => { const b = TAU * (i + k * 0.8) / n; return [x + Math.cos(b) * R, y + Math.sin(b) * R, q * (0.75 + 0.5 * rnd(i + flick)), i]; }).sort((a, b) => a[1] - b[1]), c.p);
    } },
    // 어둠: 속이 검은 연기 덩어리가 울퉁불퉁한 고리로 퍼짐
    darkBlast: { n: 9, r: 80, s: 0.52, draw(d, k, c) {
        const { x, y, r, p } = c, R = r * lerp(0.2, 0.86, ease(clamp(k / 0.75))), fade = clamp((k - 0.42) / 0.58), n = Math.round(20 + r / 3), list = [];
        for (let i = 0; i < n; i++) {
            const b = TAU * (i + rnd(i) * 0.7) / n + k * 0.5, far = R + (rnd(i + 20) - 0.5) * r * 0.14, q = (4 + rnd(i + 40) * 6) * (0.75 + r * 0.003) * (1 - fade * (0.6 + rnd(i + 60) * 0.6));
            if (q > 0.8) list.push([x + Math.cos(b) * far, y + Math.sin(b) * far, q]);
        }
        d.outlined(() => { for (const [X, Y, q] of list) d.disc(X, Y, q, p.m); });
        for (const [X, Y, q] of list) if (q > 3) d.disc(X + 0.5, Y + 0.8, q - 2, p.o);
        for (const [X, Y, q] of list) if (q > 7) d.disc(X - q * 0.4, Y - q * 0.5, 1.4, p.l);
    } },
    // 대폭발: 가운데서 불덩이가 부풀고 둘레로 잇따라 터진 뒤, 식어서 연기로 흩어짐
    explode: { n: 12, r: 80, s: 0.66, draw(d, k, c) {
        const { x, y, r } = c, hot = c.colors("fire"), one = (u, X, Y, R, seed) => bang(d, u, X, Y, R, u < 0.45 ? hot : c.p, seed);
        for (let i = 0; i < 9; i++) { const b = TAU * i / 9 + 0.3, q = r * (i % 2 ? 0.74 : 0.62); one((k - 0.12 - rnd(i) * 0.16) / 0.7, x + Math.cos(b) * q, y + Math.sin(b) * q, r * 0.26, i * 5); }
        one(k / 0.78, x, y, r * 0.52, 3);
    } },
    // 물벼락: 물 고리가 퍼지며 물방울이 튐
    splash: { n: 10, r: 80, s: 0.55, draw(d, k, c) {
        const { x, y, r, p } = c, R = r * lerp(0.22, 0.95, ease(clamp(k / 0.8))), n = 14;
        tube(d, hoop(x, y, R, lerp(5.4, 1.4, clamp((k - 0.3) / 0.7)), { gap: clamp((k - 0.6) / 0.4), pieces: 7, wave: [9, 2, k * 6] }), p);
        for (let i = 0; i < n; i++) { const b = TAU * (i + rnd(i) * 0.5) / n, q = R * (0.86 + rnd(i + 4) * 0.2), up = Math.sin(clamp(k / 0.9) * Math.PI) * (8 + rnd(i + 8) * 12); ball(d, x + Math.cos(b) * q, y + Math.sin(b) * q - up, lerp(4.6, 1, clamp((k - 0.4) / 0.6)) * (0.7 + rnd(i + 2) * 0.5), p); }
    } },
    // 염력: 꿀렁이는 고리 세 겹
    psy: { n: 10, r: 80, s: 0.55, draw(d, k, c) {
        for (const late of [0.36, 0.18, 0]) {
            const u = (k - late) / 0.64, R = c.r * lerp(0.22, 0.97, ease(u));
            if (u > 0 && u < 1) tube(d, hoop(c.x, c.y, R, lerp(3.8, 1.3, u), { gap: clamp((u - 0.65) / 0.4), pieces: 6, wave: [6, 2 + R * 0.045, late * 20 + k * 5] }), c.p);
        }
    } },
    // 깃털: 바람 줄기가 감아 돌며 깃털이 흩날림
    feather: { n: 11, r: 80, s: 0.62, draw(d, k, c) {
        const { x, y, r, p } = c, R = r * lerp(0.3, 0.92, ease(clamp(k / 0.8))), w = (3 + r * 0.03) * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.4);
        if (w > 0.8) for (let i = 0; i < 3; i++) { const b = TAU * i / 3 + k * 4.2; arc(d, x, y, R * 0.8, b - 1.4, b, w, p); }
        for (let i = 0; i < 11; i++) {
            const b = TAU * (i + rnd(i) * 0.6) / 11 + k * 2.2, q = R * (0.7 + rnd(i + 5) * 0.34), sway = Math.sin(k * 11 + i * 2) * 3;
            if (k < 0.75 + rnd(i + 9) * 0.25) d.sprite(FEATHER, x + Math.cos(b) * q + sway, y + Math.sin(b) * q, { flip: Math.cos(b) < 0, flipY: Math.sin(b) > 0.3 });
        }
    } },
    // 산성: 걸쭉한 방울이 튀어 바닥에 고였다가 마름
    acid: { n: 11, r: 80, s: 0.62, stay: true, draw(d, k, c) {
        const { x, y, r, p } = c;
        for (let i = 0, n = r < 55 ? 8 : 12; i < n; i++) {
            const b = TAU * (i + rnd(i) * 0.5) / n, q = r * (i % 2 ? 0.86 : 0.52), land = i % 2 ? 0.5 : 0.36, X = x + Math.cos(b) * q, Y = y + Math.sin(b) * q, big = (4.5 + r * 0.03) * (0.8 + rnd(i + 3) * 0.4);
            if (k < land) { const u = k / land; ball(d, lerp(x, X, u), lerp(y, Y, u) - Math.sin(u * Math.PI) * 18, big, p); continue; }
            const u = (k - land) / (1 - land), s = big * (u < 0.2 ? 1.7 : u < 0.55 ? 2 : lerp(2, 0.5, (u - 0.55) / 0.45));
            pool(d, X, Y, s, s * 0.52, p);
            const side = i % 4 < 2 ? 1 : -1;
            if (u < 0.4) ball(d, X + side * (s * 0.3 + u * 30), Y - 3 - Math.sin(u / 0.4 * Math.PI) * 9, 2.8, p);
            if (u < 0.28) ball(d, X - side * (s * 0.6 + u * 26), Y - 1 - Math.sin(u / 0.28 * Math.PI) * 4, 1.8, p);
        }
    } },

    // 마법진: 굵은 고리 안에서 여섯모별이 돌고, 꼭짓점의 보석이 차례로 번쩍임
    rune: { n: 12, r: 50, s: 1.8, draw(d, k, c) {
        const { x, y, r, p } = c, turn = k * TAU / 6, at = (i, q) => { const b = turn + i * TAU / 6; return [x + Math.cos(b) * q, y + Math.sin(b) * q * 0.8]; };
        const star = (w, color) => { for (let i = 0; i < 6; i++) d.line(...at(i, r * 0.84), ...at(i + 2, r * 0.84), w, color); };
        d.outlined(() => star(3, p.m));
        star(1, p.l);
        tube(d, hoop(x, y, r, r < 32 ? 2 : 2.8, { flat: 0.8 }), p);
        for (let i = 0; i < 6; i++) {
            const [X, Y] = at(i, r - 2).map(Math.round), on = i === Math.floor(k * 6), q = (r < 32 ? 3.4 : 4.6) + (on ? 1.6 : 0);
            d.outlined(() => d.poly([[X - q, Y], [X, Y - q], [X + q, Y], [X, Y + q]], on ? p.w : p.l));
            d.disc(X, Y, on ? 1 : q * 0.42, on ? p.l : p.w);
        }
    } },
    // 독 웅덩이: 가장자리가 출렁이고 거품이 볼록 솟았다 터짐
    puddle: { n: 12, r: 50, s: 1.8, draw(d, k, c) {
        const { x, y, r, p } = c, edge = b => r * (0.93 + 0.05 * Math.sin(b * 5) + 0.03 * Math.cos(b * 3 + k * TAU)) - 2;
        mesh(d, x, y, r, p.m, edge);
        tube(d, path(u => [x + Math.cos(u * TAU) * edge(u * TAU), y + Math.sin(u * TAU) * edge(u * TAU) * 0.8], () => 1.9, r * 6), p);
        for (let i = 0; i < 6; i++) {
            const u = (k + i / 6) % 1, b = i * 2.4 + 0.5, q = r * (0.42 + (i % 3) * 0.2), X = x + Math.cos(b) * q, Y = y + Math.sin(b) * q * 0.8;
            if (u < 0.6) ball(d, X, Y, lerp(1.5, 5, u / 0.6), p);
            else if (u < 0.8) for (let j = 0; j < 4; j++) { const t = TAU * (j + 0.5) / 4, e = lerp(4, 8, (u - 0.6) / 0.2); d.outlined(() => d.disc(X + Math.cos(t) * e, Y + Math.sin(t) * e, 1.4, p.l)); }
        }
    } },
    // 햇살: 굵은 고리 둘레로 통통한 햇살이 번갈아 길어졌다 짧아지고, 고리 안에서 빛 알갱이가 번갈아 커짐
    sun: { n: 12, r: 50, s: 1.6, draw(d, k, c) {
        const { x, y, r, p } = c, n = r < 34 ? 8 : 12, w = Math.min(5, r * 0.085);
        for (let i = 0; i < 6; i++) {
            const b = TAU * (i + 0.5) / 6, q = w * lerp(0.35, 0.75, 0.5 + 0.5 * Math.sin(k * TAU + i * Math.PI));
            d.outlined(() => d.disc(x + Math.cos(b) * r * 0.42, y + Math.sin(b) * r * 0.42 * 0.8, q, p.l));
            if (q > 2) d.disc(x + Math.cos(b) * r * 0.42, y + Math.sin(b) * r * 0.42 * 0.8, q * 0.5, p.w);
        }
        for (let i = 0; i < n; i++) {
            const b = TAU * i / n, from = r * 0.76, to = r * lerp(0.86, 1, 0.5 + 0.5 * Math.sin(k * TAU + (i % 2) * Math.PI));
            tube(d, path(u => [x + Math.cos(b) * lerp(from, to, u), y + Math.sin(b) * lerp(from, to, u) * 0.8], u => lerp(w, w * 0.5, u), to - from), p);
        }
        tube(d, hoop(x, y, r * 0.67, w * 0.8, { flat: 0.8 }), p);
    } },
    // 소용돌이: 굵은 물살 세 줄이 안으로 감김
    whirl: { n: 12, r: 50, s: 1.2, draw(d, k, c) {
        const { x, y, r, p } = c;
        for (let i = 0; i < 3; i++) tube(d, path(u => { const b = TAU * (i + k) / 3 - u * 2.3, q = r * lerp(0.95, 0.36, u); return [x + Math.cos(b) * q, y + Math.sin(b) * q * 0.8]; }, u => (2.2 + r * 0.03) * Math.sin(Math.PI * (0.08 + u * 0.86)), r * 1.6), p);
    } },
    // 회복: 고리 안에서 십자가 둥실 떠오름
    heal: { n: 12, r: 50, s: 1.6, draw(d, k, c) {
        const { x, y, r, p } = c;
        tube(d, hoop(x, y, r, 1.9, { flat: 0.8 }), p);
        for (let i = 0; i < 5; i++) {
            const u = (k + i * 0.2) % 1, X = Math.round(x + [-0.58, 0.55, -0.25, 0.28, 0.72][i] * r), Y = Math.round(y + lerp(0.45, -0.35, u) * r * 0.8), q = u < 0.14 || u > 0.8 ? 2 : 4;
            if (u > 0.92) continue;
            d.outlined(() => { d.rect(X - 1, Y - q, 3, q * 2 + 1, p.l); d.rect(X - q, Y - 1, q * 2 + 1, 3, p.l); });
            d.rect(X, Y - q + 1, 1, q * 2 - 1, p.w);
            d.rect(X - q + 1, Y, q * 2 - 1, 1, p.w);
        }
    } },
    // 방어막: 육각형 테두리를 빛이 돎
    field: { n: 12, r: 50, s: 1.6, draw(d, k, c) {
        const { x, y, r, p } = c, at = u => { const v = (u * 6 + 6) % 6, i = Math.floor(v), a = TAU * i / 6, b = TAU * (i + 1) / 6, q = r - 2; return [x + lerp(Math.cos(a), Math.cos(b), v - i) * q, y + lerp(Math.sin(a), Math.sin(b), v - i) * q * 0.8]; };
        tube(d, path(at, () => 2, r * 6), p);
        for (const off of [0, 0.5]) { for (let i = 8; i > 0; i--) d.disc(...at(k / 2 + off - i * 0.012), 1.3, p.w); core(d, ...at(k / 2 + off), 5, p); }
        for (let i = 0; i < 6; i++) core(d, ...at(i / 6), 3.4, p);
    } },
    // 저주: 끊긴 고리 안에서 눈 네 개가 노려봄
    hex: { n: 12, r: 50, s: 2, draw(d, k, c) {
        const { x, y, r, p } = c;
        tube(d, hoop(x, y, r, 1.9, { flat: 0.8, gap: 0.35, pieces: 12, turn: k * TAU / 12 }), p);
        for (let i = 0, n = r < 30 ? 2 : 4; i < n; i++) { const b = TAU * (n < 4 ? i / 2 + 0.25 : (i + 0.5) / 4); d.sprite(Math.floor(k * 12) === i * 3 ? EYE_SHUT : EYE, x + Math.cos(b) * r * 0.66, y + Math.sin(b) * r * 0.58); }
    } },
    // 포자: 둥근 포자가 둘레를 떠다님
    spore: { n: 12, r: 50, s: 2, draw(d, k, c) {
        const { x, y, r, p } = c;
        for (let i = 0, n = r < 30 ? 8 : 12; i < n; i++) { const b = TAU * (i + k * 2) / n, t = k * TAU + i * Math.PI, q = r - 7 + Math.cos(t) * 3; ball(d, x + Math.cos(b) * q, y + Math.sin(b) * q * 0.8 + Math.sin(t) * 2.5, i % 2 ? (n < 12 ? 4 : 5) : (n < 12 ? 2.6 : 3.2), p); }
    } },
    // 독가스: 크고 작은 구름이 번갈아 둘레를 천천히 돎 (두 칸씩 돌아 끝이 처음과 이어짐)
    gas: { n: 20, r: 50, s: 4, draw(d, k, c) {
        const { x, y, r } = c;
        const n = r < 30 ? 4 : 6;
        for (let i = 0; i < n; i++) {
            const b = TAU * (i + k * 2) / n, t = k * TAU * 2 + i * 2.1;
            d.sprite(i % 2 || n < 6 ? CLOUD_SMALL : CLOUD, x + Math.cos(b) * (r - 10), y + Math.sin(b) * (r - 10) * 0.8 + Math.sin(t) * 2, { flip: i % 4 > 1 });
        }
    } },
    // 오라가 때릴 때 바깥으로 퍼지는 납작한 고리. 끝에서 토막 나 사라짐
    pulse: { n: 6, r: 44, s: 0.42, draw(d, k, c) { tube(d, hoop(c.x, c.y, c.r * lerp(0.45, 1, ease(k)), lerp(2.2, 0.9, k), { flat: 0.8, gap: clamp((k - 0.5) / 0.5), pieces: 8 }), c.p); } },
    // 오라에서 떠오르는 알갱이: 작은 마름모가 반짝이며 작아짐
    mote: { n: 5, r: 3, s: 0.8, draw(d, k, c) {
        const { x, y, p } = c, q = k < 0.2 ? 1.5 : k < 0.65 ? 2.5 : k < 0.85 ? 1.5 : 0;
        if (!q) { d.rect(x, y, 1, 1, p.l); return; }
        d.outlined(() => d.poly([[x - q, y], [x, y - q * 1.3], [x + q, y], [x, y + q * 1.3]], p.l));
        if (q > 2) d.rect(x - 1, y - 1, 2, 2, p.w);
    } },
    // 폭탄 한 방: 흰 공 → 불꽃 구름 → 갈라지는 연기
    boom: { n: 8, r: 16, s: 0.5, type: "fire", draw(d, k, c) { bang(d, k, c.x, c.y, c.r, c.p, 0); } },

    // --- 머리 위 표시 (반복. 색은 늘 같음) ---
    stRage: { n: 4, r: 9, s: 0.5, type: "fire", head: true, draw(d, k, c) { d.sprite(ANGER, c.x, c.y - (k < 0.5 ? 0 : 1), { pal: k < 0.5 ? c.p : { ...c.p, m: c.p.l, l: c.p.w } }); } },
    stHaste: { n: 4, r: 9, s: 0.4, type: "electric", head: true, draw(d, k, c) { const up = Math.floor(k * 4) % 4; d.sprite(CHEVRON, c.x, c.y + 5 - up); d.sprite(CHEVRON, c.x, c.y - 2 - up); } },
    stSleep: { n: 8, r: 9, s: 1.6, type: "water", head: true, draw(d, k, c) {
        const sway = Math.round(Math.sin(k * TAU) * 1.5);
        d.sprite(SNORE_SMALL, c.x - 5 - sway, c.y + 5);
        d.sprite(SNORE, c.x + 3 + sway, c.y - 3 - Math.round(Math.sin(k * TAU + 1)));
    } },
    stConfused: { n: 9, r: 9, s: 0.9, type: "electric", head: true, draw(d, k, c) {
        for (const b of [0, 1, 2].map(i => TAU * (i + k) / 3).sort((a, b) => Math.sin(a) - Math.sin(b))) d.sprite(CHIP.normal, c.x + Math.cos(b) * 10, c.y + 2 + Math.sin(b) * 4);
    } },
    stCharmed: { n: 6, r: 9, s: 0.8, type: "fairy", head: true, draw(d, k, c) { const beat = Math.floor(k * 6); d.sprite(beat === 1 || beat === 3 ? HEART : CHIP.fairy, c.x, c.y); } },
    stBurning: { n: 4, r: 9, s: 0.4, type: "fire", head: true, draw(d, k, c) {
        const w = i => Math.sin(k * TAU - i * 1.4) * i * 0.7;
        blaze(d, [[c.x - 5, c.y + 5 + w(1), 3.2, 1], [c.x + 5, c.y + 5 - w(1), 3.2, 2], [c.x + w(1), c.y + 2, 5.2, Math.floor(k * 4)]], c.p);
    } },
    stStunned: { n: 4, r: 9, s: 0.4, type: "electric", head: true, draw(d, k, c) { const step = Math.floor(k * 4); for (const side of [-1, 1]) if (step !== (side > 0 ? 1 : 3)) d.sprite(CHIP.electric, c.x + side * 6, c.y + side + (step % 2), { flip: side > 0 }); } },
    // 꽃이 피었다 오므라듦
    stBloom: { n: 8, r: 9, s: 1.2, type: "fairy", head: true, draw(d, k, c) {
        const { x, y, p } = c, b = (1 - Math.cos(k * TAU)) / 2, petals = q => Array.from({ length: 5 }, (_, i) => { const t = TAU * i / 5 - Math.PI / 2 + b * 0.35; return [x + Math.cos(t) * lerp(1.8, 5, b), y + Math.sin(t) * lerp(1.8, 5, b), lerp(2, 3.4, b) * q]; });
        d.outlined(() => { for (const [X, Y, q] of petals(1)) d.disc(X, Y, q, p.m); });
        for (const [X, Y, q] of petals(0.7)) d.disc(X, Y, q, p.l);
        d.outlined(() => d.disc(x, y, lerp(1.4, 2.4, b), p.w));
    } },

    // --- 변화 기술에 걸리거나 공격에 맞아 느려진 적 머리 위의 작은 표시 (반복, 통통 튐. 적이 많아서 작게) ---
    markSleep: { n: 2, r: 5, s: 1, type: "water", draw(d, k, c) { d.sprite(SNORE_SMALL, c.x, c.y - (k < 0.5 ? 0 : 1)); } },
    markPara: { n: 2, r: 5, s: 0.3, type: "electric", draw(d, k, c) { d.sprite(CHIP.electric, c.x, c.y, { flip: k > 0.5 }); } },
    markBurn: { n: 2, r: 5, s: 0.4, type: "fire", draw(d, k, c) { d.sprite(CHIP.fire, c.x, c.y, { flip: k > 0.5 }); } },
    markPoison: { n: 2, r: 5, s: 0.8, type: "poison", draw(d, k, c) { d.sprite(CHIP.poison, c.x, c.y - (k < 0.5 ? 0 : 1)); } },
    markCharm: { n: 2, r: 5, s: 0.7, type: "fairy", draw(d, k, c) { d.sprite(CHIP.fairy, c.x, c.y - (k < 0.5 ? 0 : 1)); } },
    markDown: { n: 2, r: 5, s: 0.6, type: "ghost", draw(d, k, c) { d.sprite(DOWN, c.x, c.y + (k < 0.5 ? 0 : 1)); } },
    markSlow: { n: 2, r: 5, s: 0.6, type: "ice", draw(d, k, c) { d.sprite(DOWN, c.x, c.y + (k < 0.5 ? 0 : 1)); } }, // 느려짐: 같은 화살표를 하늘색으로
};

// --- 여러 효과가 함께 쓰는 붓 ---

// 바깥이 반지름 r에 닿는 휜 자국. 머리(to 쪽)는 둥글고 굵고, 꼬리로 갈수록 가늘어짐. w: 가장 굵은 곳의 반지름
function arc(d, x, y, r, from, to, w, p) {
    const thick = u => w * (u < 0.78 ? (u / 0.78) ** 0.85 : Math.sqrt(Math.max(0, 1 - ((u - 0.78) / 0.24) ** 2)));
    tube(d, path(u => { const b = lerp(from, to, u), q = r - thick(u); return [x + Math.cos(b) * q, y + Math.sin(b) * q]; }, thick, Math.abs(to - from) * r), p);
}

// 휘두른 자국: 머리가 먼저 훑고 지나가고 꼬리가 뒤따라오며 가늘어짐
function swing(d, k, c, w, half = 1.05) {
    if (k <= 0 || k >= 1) return;
    const head = ease(clamp(k / 0.4)), tail = clamp((k - 0.28) / 0.72) ** 1.4;
    arc(d, c.x, c.y, c.r, lerp(c.a - half, c.a + half, tail), lerp(c.a - half, c.a + half, head), w * (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55 * 0.7), c.p);
}

// 흰 가운데 → 밝은 색 → 진한 가장자리인 빛 덩어리
function core(d, x, y, r, p) {
    x = Math.round(x);
    y = Math.round(y);
    d.outlined(() => d.disc(x, y, r, p.m));
    if (r >= 1.5) d.disc(x, y, r * 0.74, p.l);
    if (r >= 2.5) d.disc(x, y, r * 0.45, p.w);
}

// 맞은 별: 작은 별 → 뭉툭한 큰 별 → 조각
function burst(d, k, x, y, r, p) {
    x = Math.round(x);
    y = Math.round(y);
    if (k < 0.62) {
        const q = r * (k < 0.18 ? 0.6 : k < 0.45 ? 1 : 0.8), inner = r > 12 ? 0.68 : 0.58;
        d.outlined(() => d.poly(starPoints(x, y, q, inner, 8, 0.2), p.m));
        d.poly(starPoints(x, y, q * 0.78, inner, 8, 0.2), p.l);
        d.disc(x, y, q * (k < 0.45 ? 0.42 : 0.25), p.w);
    } else for (let i = 0; i < 6; i++) {
        const b = TAU * i / 6 + 0.3, q = r * lerp(0.75, 1.1, (k - 0.62) / 0.38);
        d.outlined(() => d.disc(x + Math.cos(b) * q, y + Math.sin(b) * q, k < 0.82 ? 2.4 : 1.4, i % 2 ? p.l : p.w));
    }
}

// 폭발: 흰 가운데 → 불꽃 구름 → 고리로 갈라지며 작아지는 덩어리
function bang(d, k, x, y, r, p, seed) {
    if (k < 0 || k > 1) return;
    if (k < 0.16) { core(d, x, y, r * 0.55, p); return; }
    const u = (k - 0.16) / 0.84, n = 7, far = r * lerp(0.3, 0.82, ease(u)), q = r * (u < 0.45 ? lerp(0.5, 0.42, u / 0.45) : lerp(0.42, 0.06, (u - 0.45) / 0.55));
    const list = Array.from({ length: n }, (_, i) => { const b = TAU * (i + rnd(i + seed) * 0.5) / n; return [x + Math.cos(b) * far, y + Math.sin(b) * far * 0.9 - u * r * 0.2, q * (0.75 + rnd(i + seed + 7) * 0.5)]; });
    if (u < 0.4) list.push([x, y, r * 0.5]);
    puff(d, list, p);
}

// 하나로 이어진 불길: 위로 솟는 불꽃 끝, 가운데로 갈수록 밝게
function blaze(d, list, p) {
    list = list.filter(b => b[2] >= 0.8);
    d.outlined(() => { for (const [x, y, q, i] of list) { d.disc(x, y, q, p.m); if (q > 2.4) d.poly([[x - q * 0.85, y - q * 0.3], [x + (rnd(i + 3) - 0.5) * q * 1.4, y - q * 1.85], [x + q * 0.85, y - q * 0.3]], p.m); } });
    for (const [x, y, q, i] of list) if (q > 1.8) { d.disc(x, y + q * 0.1, q * 0.72, p.l); if (q > 4) d.poly([[x - q * 0.5, y - q * 0.3], [x + (rnd(i + 3) - 0.5) * q * 1.1, y - q * 1.2], [x + q * 0.5, y - q * 0.3]], p.l); }
    for (const [x, y, q] of list) if (q > 3) d.disc(x, y + q * 0.24, q * 0.42, p.w);
}

// 부채꼴로 뿜는 덩어리 [x, y, 반지름, 번호]: n개가 입에서 차례로 나와 r까지 날아가며 커졌다가 끝에서 작아집니다. wide: 벌어지는 정도(라디안)
function stream(k, c, n, wide, big, seed = 0) {
    const list = [], t = k * 1.6;
    for (let i = 0; i < n; i++) {
        const u = t - 0.6 * i / (n - 1);
        if (u <= 0 || u >= 1) continue;
        const b = c.a + ((i * 0.618 + 0.3 + seed) % 1 - 0.5) * 2 * wide, q = big * Math.min(1, 0.32 + u * 1.3) * (u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3 * 0.85), far = lerp(14, c.r - q, u);
        list.push([c.x + Math.cos(b) * far, c.y + Math.sin(b) * far, q, i]);
    }
    return list;
}

// 반지름 R인 고리를 따라 튀어 오르는 돌 n개. hop: 튀는 높이, flat: 고리가 세로로 눌린 정도
function rocks(d, k, x, y, R, n, hop, seed, flat = 0.75) {
    const list = Array.from({ length: n }, (_, i) => { const b = TAU * (i + rnd(i + seed) * 0.6) / n, q = R * (0.8 + rnd(i + seed + 9) * 0.25); return [x + Math.cos(b) * q, y + Math.sin(b) * q * flat, i]; });
    for (const [X, Y, i] of list.sort((a, b) => a[1] - b[1])) {
        const up = Math.sin(clamp(k / 0.85) * Math.PI) * hop * (0.7 + rnd(i + seed + 5) * 0.6);
        if (k < 0.72) d.sprite(ROCKS[Math.floor(rnd(i + seed) * 4)], X, Y - up, { flip: i % 2 > 0 });
        else ball(d, X, Y - up, lerp(3, 0.8, (k - 0.72) / 0.28), d.pal);
    }
}

// 땅이 갈라진 금: 몇 줄인지, 그리고 i번째 금을 따라 가운데에서 q(0~1)만큼 간 자리
const cracksOf = r => r < 55 ? 5 : 7;
function crackAt({ x, y, r }, i, q) {
    const knot = j => { const b = TAU * (i + rnd(i) * 0.4) / cracksOf(r) + (rnd(i * 9 + j) - 0.5) * 0.55, far = r * 0.95 * j / 6; return [x + Math.cos(b) * far, y + Math.sin(b) * far * 0.92]; };
    const j = Math.min(5, Math.floor(q * 6)), a = knot(j), b = knot(j + 1);
    return [lerp(a[0], b[0], q * 6 - j), lerp(a[1], b[1], q * 6 - j)];
}

// 납작한 웅덩이
function pool(d, x, y, rx, ry, p) {
    const oval = (a, b, up = 0) => Array.from({ length: 16 }, (_, i) => [x - up + Math.cos(TAU * i / 16) * a, y - up * 0.5 + Math.sin(TAU * i / 16) * b]);
    d.outlined(() => d.poly(oval(rx, ry), p.m));
    if (rx > 3) d.poly(oval(rx * 0.68, ry * 0.6, 1), p.l);
    if (rx > 7) d.rect(Math.round(x - rx * 0.45), Math.round(y - ry * 0.45), 3, 1, p.w);
}

// 바둑판처럼 한 칸씩 건너 칠한 바닥 (반투명 대신 쓰는 도트 방식). edge(각도): 그쪽 가장자리까지의 거리
function mesh(d, x, y, r, color, edge) {
    for (let j = -Math.ceil(r * 0.8); j <= r * 0.8; j++) for (let i = -Math.ceil(r); i <= r; i++)
        if (!((i + j) & 1) && Math.hypot(i, j / 0.8) < edge(Math.atan2(j / 0.8, i))) d.px(x + i, y + j, color);
}

// 타입 조각 9x9 (불꽃, 물방울, 번개, 잎, 눈 결정, 돌, 깃털 등)
function chip(d, x, y, c, o = {}) { d.sprite(CHIP[c.type] ?? CHIP.normal, Math.round(x), Math.round(y), { ...o, pal: c.p }); }
