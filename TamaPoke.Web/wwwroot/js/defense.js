// 디펜스: 고정 경로를 따라 오는 야생 포켓몬을, 경로 옆 칸에 배치한 포켓몬(타워)으로 막는 게임. 캔버스 한 장에 모두 그립니다.
// C#(Components/DefenseLayer.razor)이 타워·적 포켓몬을 넘겨 주고, 웨이브 시작·배속·일시정지·결과 화면은 C#이 그 위에 보여 줍니다.
// 설계: docs/defense-design.md
// 웨이브를 넘기면 포켓몬 카드 3장 중 1장을 고르고(C#이 카드를 보여 줌), 같은 포켓몬이 같은 단계로 3마리 모이면 하나로 합쳐 진화합니다.
// 좌표: 게임 안에서는 칸 단위(1 = 한 칸)로 계산하고, 그릴 때만 화면 픽셀로 바꿉니다.

import { PFX, rampHex, rampOf, fxOf, HIT_FX, HIT_SIZE, CAST_FX, PFX_CUT, PFX_TALL, SLASH_TURN, SLASH_FLAT, ROUND_BOLT, LIVE_FX_BUDGET_MS } from "./survival.js";

// --- 맵 (가로 16칸 × 세로 9칸 기준. 세로 화면에서는 x와 y를 바꿔 9 × 16으로 씁니다) ---
const MAP_COLS = 16, MAP_ROWS = 9;
// 길 모양: 꺾이는 칸 목록 (칸 번호, 그릴 때는 칸 가운데). 첫 칸은 맵 밖(들어오는 곳), 마지막 칸이 기지입니다.
// 판마다 하나를 무작위로 고릅니다. 길이는 모두 34~38칸 안팎으로 맞추고, 나란한 길 사이에는 풀밭을 2칸 이상 둡니다.
const PATHS = [
    [[-1, 1], [11, 1], [11, 4], [4, 4], [4, 7], [15, 7]],                    // S자 (36칸)
    [[2, -1], [2, 7], [13, 7], [13, 1], [6, 1], [6, 4], [9, 4]],              // 위에서 내려와 한 바퀴, 가운데 기지 (38칸, 34칸일 때 다른 길보다 많이 어려워 늘림)
    [[-1, 1], [12, 1], [12, 7], [3, 7], [3, 4], [8, 4]],                      // 소용돌이 (36칸)
    [[1, -1], [1, 7], [5, 7], [5, 1], [9, 1], [9, 7], [13, 7], [13, 1]],      // 세로 지그재그 (38칸)
    [[16, 7], [10, 7], [10, 4], [14, 4], [14, 1], [2, 1], [2, 6], [6, 6]],    // 오른쪽에서 들어와 왼쪽 기지 (37칸)
];
// 타워는 길이 아닌 풀밭 칸이면 어디든 놓을 수 있습니다. (배치 칸을 정해 두지 않음)

// --- 웨이브 (n = 1부터) ---
const WAVE = {
    count: (n) => 6 + Math.round(n * 0.5),                               // 적 수
    // 적 체력 배수 (웨이브 25에서 약 34배, 20에서 약 22배). 25웨이브로 늘리며 2차 항 0.07 → 0.055. 포켓몬이 레벨·합체로 빨리 강해져서, 예전(0.008, 20에서 약 5.8배)에는
    // 일반 웨이브가 한 마리도 못 지나가고 보스만 기지를 깎았음. 봇 클리어율 약 40%로 맞춤 (시너지·다시 뽑기를 안 쓰는 봇, 상태이상을 거는 포켓몬 30%, 메가폼이 있는 계열 25% 가정) (2026-12-17, docs/research.md)
    hp: (n) => 1 + 0.1 * (n - 1) + 0.055 * (n - 1) * (n - 1),
    gap: (n) => Math.max(0.45, 1.1 - n * 0.03),                          // 나오는 간격 (초)
    rosterWindow: (n, size) => Math.min(size, 4 + Math.floor(n / 2)),    // 적 목록(약한 순)에서 앞쪽 몇 종까지 나오는지
};
// 메가진화 (5·10·15웨이브 보스를 잡으면 보상에 메가스톤 카드). 메가폼 종족값에 더해 데미지 ×MEGA_POWER, 사거리 +MEGA_RANGE칸
const MEGA_POWER = 1.25, MEGA_RANGE = 0.3, MEGA_CARDS = 3, MEGA_SIZE = 1.2;
const BOSS_SIZE = 3.1;       // 보스 그림 크기 (칸, 일반 적은 1.25)
const BOSS_HP = 5;           // 보스 체력 배수 (그 웨이브 체력 배수에 더 곱함, 일반 적이 세진 만큼 12 → 6 → 5(25웨이브)로 낮춤)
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
// 걸린 적 머리 위에 그리는 상태 그림 (pfx/st_*.png, 원래 색 그대로). 독·얼음은 몸 색을 바꿔 보여 줍니다.
const AILMENT_MARK = { burn: "st_burning", sleep: "st_sleep", paralysis: "st_stunned" };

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
// 기술 효과(pixelfx 시트, 서바이벌과 같은 그림): 서바이벌 화면의 크기(px)를 칸 크기로 바꾸는 비율. 포켓몬 한 마리 ≈ 서바이벌 36px ≈ 1.25칸
const FX_UNIT = 1 / 29;
const MAX_PFX = { cast: 10, hit: 30, poof: 30, nova: 10, spray: 14, slash: 12, chain: 30 };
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
const REROLLS = 1;           // 보상 화면마다 다시 뽑기 횟수
// 다음 웨이브 상성 표시: 이 포켓몬 기술의 평균 상성이 이 값 이상이면 ▲, 이하이면 ▼ (보스는 3마리 몫으로 셈)
const PREVIEW_GOOD = 1.3, PREVIEW_BAD = 0.8, PREVIEW_BOSS_WEIGHT = 3;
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
        let sum = 0, count = 0;
        for (let f = 0; f < fTop.length; f++) if (fBottom[f] >= 0) { sum += fBottom[f] - fTop[f] + 1; count++; }
        return { cx: (left + right + 1) / 2, cy: (top + bottom + 1) / 2, h: sum / count };
    } catch {
        return null; // 읽을 수 없으면 예전처럼 틀 높이 기준
    }
}

// 실제 그림 높이가 drawSprite height의 이 비율이 되게 합니다. (틀 기준일 때 보통 포켓몬과 비슷한 크기)
const SPRITE_CONTENT = 0.65;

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

class Game {
    constructor(canvas, setup, dotnet) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.setup = setup;
        this.dotnet = dotnet;
        this.texts = setup.texts || {};
        this.running = false;
        this.finished = false;
        this.raf = 0;
        this.listeners = [];
        this.route = PATHS[Math.floor(Math.random() * PATHS.length)]; // 이번 판의 길 (판마다 무작위)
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
        await this.loadEffects();
    }

    // --- 기술 효과 (서바이벌과 같은 pixelfx 시트. 효과 이름·크기 기준은 survival.js에서 가져옴) ---

    fxName(w) {
        const name = fxOf(w);
        return name === "s_wave" ? "s_surf" : name?.startsWith("st_") ? "w_aura" : name;
    }

    async loadEffects() {
        this.images = {};
        this.tints = {};
        this.liveSheets = {};
        this.pfx = [];
        const names = new Set(["poof"]);
        // 상태이상 머리 위 표시 (서바이벌의 상태 그림)
        if (this.setup.lines.some(l => l.ailment)) for (const n of Object.values(AILMENT_MARK)) names.add(n);
        if (this.setup.lines.some(l => l.megas?.length)) names.add("levelup"); // 메가진화 효과
        for (const line of this.setup.lines) {
            const w = line.weapon;
            names.add(this.fxName(w));
            names.add(HIT_FX[w.kind] ?? "h_spark");
            if (CAST_FX[w.kind]) names.add(CAST_FX[w.kind]);
        }
        await Promise.all([...names].filter(n => PFX[n]).map(async (n) => { this.images[`pfx/${n}.png`] = await loadImage(`pfx/${n}.png`); }));

        // 이번 판 기술의 효과만 pixelfx로 타입 색에 맞춰 그립니다. 실패하거나 오래 걸리면 회색 시트에 색을 입혀 씁니다. (survival.js와 같은 방식)
        let rt;
        try { rt = await import("./pfx-runtime.js"); } catch { return; }
        const started = performance.now();
        for (const line of this.setup.lines) {
            const w = line.weapon;
            for (const name of [this.fxName(w), HIT_FX[w.kind] ?? "h_spark", CAST_FX[w.kind]]) {
                if (!name || !rt.SPECS[name] || !PFX[name] || this.liveSheets[`${name}|${w.type}`]) continue;
                if (performance.now() - started > LIVE_FX_BUDGET_MS) return;
                try {
                    const sheet = await rt.renderSheet(name, PFX[name], rt.paletteFor(rampHex(w.type, w.color)));
                    if (sheet) this.liveSheets[`${name}|${w.type}`] = sheet;
                } catch { /* 회색 시트에 색을 입혀 씁니다 */ }
            }
        }
    }

    // 회색 효과 시트에 기술 타입 색을 입힌 그림 (효과·타입마다 한 번만 만듦, survival.js tinted와 같은 방식)
    tinted(name, w) {
        const base = this.images[`pfx/${name}.png`];
        if (!w || name.startsWith("st_") || name === "poof") return base;
        const key = `${name}|${w.type}`;
        if (this.liveSheets[key]) return this.liveSheets[key];
        if (!base) return base;
        if (this.tints[key]) return this.tints[key];
        const canvas = document.createElement("canvas");
        canvas.width = base.width;
        canvas.height = base.height;
        const g = canvas.getContext("2d", { willReadFrequently: true });
        g.drawImage(base, 0, 0);
        const ramp = rampOf(w.type, w.color);
        try {
            const data = g.getImageData(0, 0, canvas.width, canvas.height);
            const px = data.data;
            for (let i = 0; i < px.length; i += 4) {
                if (px[i + 3] === 0) continue;
                const lum = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
                const t = Math.pow(Math.max(0, Math.min(1, (lum - 40) / 215)), 1.5) * 5.4;
                const k = Math.min(6, Math.floor(t)), f = t - k;
                const a = ramp[k], b = ramp[k + 1];
                px[i] = a[0] + (b[0] - a[0]) * f;
                px[i + 1] = a[1] + (b[1] - a[1]) * f;
                px[i + 2] = a[2] + (b[2] - a[2]) * f;
            }
            g.putImageData(data, 0, 0);
        } catch { /* 읽을 수 없으면 회색 그대로 */ }
        return (this.tints[key] = canvas);
    }

    // 효과 그림이 기준점에서 실제로 닿는 거리 (원래 그림 px): fwd 앞쪽, half 좌우 반폭, rad 어느 방향이든
    fxExtent(name) {
        this.extents ??= {};
        if (this.extents[name]) return this.extents[name];
        const info = PFX[name], image = this.images[`pfx/${name}.png`];
        let ext = { fwd: info.fw - info.ox, half: info.fw / 2, rad: Math.max(info.fw, info.fh) / 2 };
        try {
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            const g = canvas.getContext("2d", { willReadFrequently: true });
            g.drawImage(image, 0, 0);
            const px = g.getImageData(0, 0, canvas.width, canvas.height).data, tall = PFX_TALL[name] ?? 1;
            let fwd = 0, half = 0, rad = 0;
            for (let y = 0; y < canvas.height; y++) {
                for (let x = 0; x < canvas.width; x++) {
                    if (px[(y * canvas.width + x) * 4 + 3] < 40) continue;
                    const dx = (x % info.fw) + 0.5 - info.ox, dy = (y + 0.5 - info.oy) * tall;
                    fwd = Math.max(fwd, dx);
                    half = Math.max(half, Math.abs(dx));
                    rad = Math.max(rad, Math.hypot(dx, dy));
                }
            }
            if (fwd > 4 && half > 4) ext = { fwd, half, rad };
        } catch { /* 칸 크기로 어림한 값 */ }
        return (this.extents[name] = ext);
    }

    // 효과 하나를 띄웁니다. (x, y는 칸 좌표, size는 칸 크기에 곱할 배율 → 그릴 때 화면 크기로 바꿈) 그림이 없으면 false
    addPfx(name, group, x, y, w, o = {}) {
        if (!PFX[name] || !this.images?.[`pfx/${name}.png`]) return false;
        if (this.pfx.filter(fx => fx.group === group).length >= (MAX_PFX[group] ?? 20)) return true;
        this.pfx.push({ name, group, x, y, w, t: 0, angle: o.angle ?? 0, size: o.size ?? FX_UNIT, speed: o.speed ?? 1, flip: !!o.flip, tall: PFX_TALL[name] ?? 1 });
        return true;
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
        this.effects = [];
        this.pfx = [];
        this.numbers = [];
        this.wave = 0;          // 다 막아 낸 웨이브 수
        this.phase = "build";   // build(배치) → wave(전투) → build … → over
        this.buildLeft = BUILD_TIME.first;
        this.syn = { type: new Map(), kind: new Map() };
        this.rerolls = 0;
        this.nextQueue = this.rollQueue(1);
        this.baseHp = s.baseHp;
        this.kills = 0;
        this.time = 0;
        this.speed = 1;
        this.paused = false;
        this.selected = null;   // 고른 타워
        this.banner = null;
        this.spawnQueue = [];
        this.spawnTimer = 0;

        this.resize();
        this.listen(window, "resize", () => this.resize());
        this.listen(document, "visibilitychange", () => { if (document.hidden) this.setPaused(true, true); });
        this.listen(this.canvas, "pointerdown", (e) => this.onPointerDown(e));
        this.listen(this.canvas, "pointermove", (e) => this.onPointerMove(e));
        this.listen(this.canvas, "pointerup", (e) => this.onPointerUp(e));
        this.listen(this.canvas, "pointercancel", () => { this.drag = null; });
        this.listen(this.canvas, "pointerleave", () => { if (!this.drag) this.hover = null; });
        this.listen(this.canvas, "contextmenu", (e) => e.preventDefault());
        this.listen(window, "keydown", (e) => {
            if (e.key === "Escape" || e.key.toLowerCase() === "p") this.setPaused(!this.paused, true);
            else if (e.key === " " || e.key === "Enter") { if (this.startWave()) this.notifyPhase(); }
        });

        this.notifyPhase();
        this.running = true;
        this.last = performance.now();
        const loop = (now) => {
            if (!this.running) return;
            const dt = Math.min(now - this.last, 50) / 1000;
            this.last = now;
            if (!this.paused && this.phase !== "over") {
                // 2배속은 한 프레임을 두 번 진행합니다. (한 번에 크게 움직이면 탄이 적을 지나칠 수 있어서)
                for (let i = 0; i < this.speed; i++) this.update(dt);
            }
            this.render(dt);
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
        if (this.phase === "over" || this.paused === paused) return;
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
            this.effects = [];
            this.zones = [];
        }
        this.cols = portrait ? MAP_ROWS : MAP_COLS;
        this.rows = portrait ? MAP_COLS : MAP_ROWS;

        // 대기석(아래)과 상태 줄(위)을 빼고 남은 곳에 맵을 가운데 맞춥니다.
        this.benchH = Math.round(Math.min(92, Math.max(64, this.viewH * 0.13)));
        const areaH = this.viewH - TOP_BAR - this.benchH - 8;
        this.tile = Math.max(8, Math.floor(Math.min(this.viewW / this.cols, areaH / this.rows)));
        this.mapX = Math.round((this.viewW - this.tile * this.cols) / 2);
        this.mapY = Math.round(TOP_BAR + (areaH - this.tile * this.rows) / 2);
    }

    buildMap() {
        const flip = ([x, y]) => this.portrait ? [y, x] : [x, y];
        this.path = this.route.map(c => flip(c)).map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
        this.segments = [];
        let total = 0;
        for (let i = 1; i < this.path.length; i++) {
            const a = this.path[i - 1], b = this.path[i];
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            this.segments.push({ a, b, from: total, length });
            total += length;
        }
        this.pathLength = total;
        this.pathCells = new Set();
        for (const { a, b, length } of this.segments) {
            for (let d = 0; d <= length; d += 0.5) {
                const x = Math.floor(a.x + (b.x - a.x) * d / length), y = Math.floor(a.y + (b.y - a.y) * d / length);
                this.pathCells.add(`${x},${y}`);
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

    // 경로 시작에서 d칸 간 곳 (위치와 진행 방향)
    pointAt(d) {
        for (const s of this.segments) {
            if (d <= s.from + s.length) {
                const k = Math.max(0, d - s.from) / s.length;
                return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k, dx: s.b.x - s.a.x, dy: s.b.y - s.a.y };
            }
        }
        const last = this.segments[this.segments.length - 1];
        return { x: last.b.x, y: last.b.y, dx: last.b.x - last.a.x, dy: last.b.y - last.a.y };
    }

    toScreen(x, y) { return [this.mapX + x * this.tile, this.mapY + y * this.tile]; }

    // --- 입력 (배치) ---

    benchTowers() { return this.towers.filter(t => t.slot < 0); }

    // --- 포켓몬 (타워) ---

    // rank: 합쳐서 오른 단계 (0 = 처음 모습). 진화 단계가 모자라면 남는 만큼 ★가 됩니다.
    makeTower(line, rank, level) {
        const t = { id: this.nextId++, line, rank, level, slot: -1, cd: 0, row: 0, animMs: Math.random() * 1000, spin: 0, dealt: 0, ko: 0 };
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
        t.range = line.range > 0 ? line.range : KIND[t.kind].range; // 기술별 사거리 (C# DefenseRules.RangeFor)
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
        if (!this.setup.bossWaves.includes(this.wave)) return [];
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
                const before = keep.stage;
                keep.rank++;
                this.applyRank(keep);
                const evolved = keep.stage > before;
                this.showBanner(`${evolved ? this.texts.evolve || "" : this.texts.star || ""} ${keep.def.name}${evolved ? "" : " ★" + keep.stars}`, 2);
                if (keep.slot >= 0) {
                    const slot = this.slots[keep.slot];
                    this.effects.push({ type: "evolve", x: slot.x, y: slot.y, life: 0.9, max: 0.9 });
                }
                this.sound([[523, 80], [659, 80], [784, 80], [1047, 80], [1319, 220]]);
                again = true;
                break;
            }
        }
    }

    // 보상 카드 3장: 서로 다른 포켓몬. 이미 가진 포켓몬은 2배 잘 나와서 3마리를 모을 수 있습니다.
    rollOptions() {
        const lines = this.setup.lines.map((_, i) => i);
        const options = [];
        while (options.length < 3 && lines.length > 0) {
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
            this.towers.push(this.makeTower(option.line, 0, this.wave + 1));
            this.merge();
        }
        this.phase = "build";
        this.buildLeft = BUILD_TIME.next;
        this.notifyPhase();
    }

    megaEvolve(t, mega) {
        if (!t || !this.canMega(t)) return;
        t.mega = mega;
        this.applyRank(t);
        this.showBanner(`${this.texts.mega || ""} ${t.def.name}`, 2.5);
        if (t.slot >= 0) {
            const slot = this.slots[t.slot];
            this.effects.push({ type: "evolve", x: slot.x, y: slot.y, life: 1.2, max: 1.2 });
            this.addPfx("levelup", "levelup", slot.x, slot.y + 0.3, null, { size: 1.2 * FX_UNIT, speed: 1 });
        }
        this.sound([[392, 90], [523, 90], [659, 90], [784, 90], [1047, 120], [1319, 120], [1568, 300]]);
    }

    // 대기석 카드 위치 (가운데 정렬)
    benchLayout() {
        const list = this.benchTowers();
        const size = Math.min(this.benchH - 16, Math.floor((this.viewW - 16) / Math.max(4, list.length)) - 8);
        const gap = 8;
        const width = list.length * size + (list.length - 1) * gap;
        const x0 = (this.viewW - width) / 2, y0 = this.viewH - this.benchH + (this.benchH - size) / 2;
        return list.map((tower, i) => ({ tower, x: x0 + i * (size + gap), y: y0, size }));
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
            return this.benchLayout().find(c => px >= c.x && px <= c.x + c.size && py >= c.y && py <= c.y + c.size)?.tower ?? null;
        }
        const slot = this.slotUnder(px, py);
        return slot >= 0 ? this.towers.find(t => t.slot === slot) ?? null : null;
    }

    // 누르기: 배치 시간이면 누른 포켓몬을 끌 준비를 합니다. (조금 움직이면 끌기, 그대로 떼면 누르기)
    onPointerDown(e) {
        if (this.paused || this.phase === "over") return;
        const [px, py] = this.pointerXY(e);
        const tower = this.phase === "build" ? this.towerUnder(px, py) : null;
        if (tower) {
            this.drag = { tower, x0: px, y0: py, moved: false };
            this.canvas.setPointerCapture?.(e.pointerId);
            return;
        }
        this.tapAt(px, py);
    }

    // 움직이기: 끌고 있는 포켓몬이 손가락을 따라오고, 마우스를 올린 칸에 사거리를 미리 보여 줍니다.
    onPointerMove(e) {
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
        if (!d) return;
        this.drag = null;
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
            const card = this.benchLayout().find(c => px >= c.x && px <= c.x + c.size && py >= c.y && py <= c.y + c.size);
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

    // n번째 웨이브에 나올 적 목록을 뽑습니다. (약한 적부터 조금씩 강한 적이 섞이고, 보스 웨이브면 끝에 보스)
    rollQueue(n) {
        const s = this.setup;
        const kinds = WAVE.rosterWindow(n, s.enemies.length);
        const queue = [];
        for (let i = 0; i < WAVE.count(n); i++) queue.push({ index: Math.floor(Math.random() * kinds), boss: false });
        const bossAt = s.bossWaves.indexOf(n);
        if (bossAt >= 0) queue.push({ index: Math.min(bossAt, s.bosses.length - 1), boss: true });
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
        const type = new Map(), kind = new Map(), seen = new Set();
        for (const t of this.towers) {
            if (t.slot < 0 || seen.has(t.line)) continue;
            seen.add(t.line);
            type.set(t.weapon.type, (type.get(t.weapon.type) ?? 0) + 1);
            kind.set(t.kind, (kind.get(t.kind) ?? 0) + 1);
        }
        this.syn = { type, kind };
    }

    typeTier(t) { return SYN_TIER(this.syn.type.get(t.weapon.type) ?? 0); }
    kindTier(t) { return SYN_TIER(this.syn.kind.get(t.kind) ?? 0); }
    kindSyn(t, key, fallback) { return KIND_SYN[t.kind]?.[key]?.[this.kindTier(t)] ?? fallback; }

    spawn(entry) {
        const n = this.wave + 1;
        const def = entry.boss ? this.setup.bosses[entry.index] : this.setup.enemies[entry.index];
        const sprite = entry.boss ? this.bossSprites[entry.index] : this.enemySprites[entry.index];
        const hp = def.hp * WAVE.hp(n) * (entry.boss ? BOSS_HP : 1);
        const p = this.pointAt(0);
        this.enemies.push({
            def, sprite, boss: entry.boss, hp, maxHp: hp, speed: def.speed, d: 0, x: p.x, y: p.y,
            row: rowFor(p.dx, p.dy), animMs: Math.random() * 1000, slowUntil: 0, hitFlash: 0,
        });
    }

    waveCleared() {
        this.wave++;
        // 웨이브를 넘길 때마다 모든 포켓몬(대기석 포함)이 1레벨 오릅니다.
        for (const t of this.towers) t.level++;
        if (this.wave >= this.setup.waves) {
            this.finish(true);
            return;
        }
        // 보상 고르기: 카드는 C#(DefenseLayer)이 보여 주고, 고르면 choose()가 불립니다.
        this.phase = "reward";
        this.options = [...this.rollOptions(), ...this.megaOptions()];
        this.rerolls = REROLLS;
        this.nextQueue = this.rollQueue(this.wave + 1);
        this.showBanner(this.texts.clear || "", 1.2);
        this.sound([[523, 90], [659, 90], [784, 180]]);
        this.notifyPhase();
        this.dotnet.invokeMethodAsync("OnReward", JSON.stringify(this.options), this.rerolls);
    }

    finish(cleared) {
        if (this.finished) return;
        this.finished = true;
        this.phase = "over";
        this.sound(cleared ? [[523, 90], [659, 90], [784, 90], [1047, 260]] : [[330, 140], [262, 140], [196, 300]]);
        this.dotnet.invokeMethodAsync("OnGameOver", JSON.stringify({
            wave: this.wave, kills: this.kills, cleared, baseHp: Math.max(0, this.baseHp),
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

        // 준비 시간: 다 되면 웨이브를 저절로 시작하고 C# 버튼도 바꿉니다.
        if (this.phase === "build" && this.towers.some(t => t.slot >= 0)) {
            this.buildLeft -= dt;
            if (this.buildLeft <= 0 && this.startWave()) this.notifyPhase();
        }

        if (this.phase === "wave") {
            this.spawnTimer -= dt;
            if (this.spawnQueue.length > 0 && this.spawnTimer <= 0) {
                this.spawn(this.spawnQueue.shift());
                this.spawnTimer = WAVE.gap(this.wave + 1);
            }
            this.moveEnemies(dt);
            this.updateAilments(dt);
            this.updateTowers(dt);
            this.updateProjectiles(dt);
            this.updateZones(dt);
            if (this.baseHp <= 0) {
                this.finish(false);
                return;
            }
            if (this.spawnQueue.length === 0 && this.enemies.length === 0) this.waveCleared();
        }

        for (const fx of this.effects) fx.life -= dt;
        this.effects = this.effects.filter(fx => fx.life > 0);
        for (const fx of this.pfx) fx.t += dt * fx.speed;
        this.pfx = this.pfx.filter(fx => fx.t * PFX[fx.name].fps < PFX[fx.name].frames * (PFX_CUT[fx.name] ?? 1));
        for (const n of this.numbers) { n.life -= dt; n.y -= dt * 0.6; }
        this.numbers = this.numbers.filter(n => n.life > 0);
    }

    moveEnemies(dt) {
        for (const e of this.enemies) {
            // 얼음·잠듦·마비 멈칫이면 서고, 마비는 절반, 얼음 기술은 느려짐
            const now = this.time;
            const stopped = e.freezeUntil > now || e.sleepUntil > now || e.stopUntil > now;
            const slow = stopped ? 0 : Math.min(e.slowUntil > now ? SLOW_FACTOR : 1, e.paraUntil > now ? AILMENT.paralysis.speed : 1);
            e.d += e.speed * slow * dt;
            e.animMs += dt * 1000 * slow;
            e.hitFlash = Math.max(0, e.hitFlash - dt);
            const p = this.pointAt(e.d);
            e.x = p.x; e.y = p.y; e.row = rowFor(p.dx, p.dy);
            if (e.d >= this.pathLength) {
                e.leaked = true;
                this.baseHp -= e.boss ? BOSS_LEAK_DAMAGE : LEAK_DAMAGE;
                this.effects.push({ type: "leak", x: e.x, y: e.y, life: 0.5, max: 0.5 });
                this.sound([[196, 120]]);
            }
        }
        this.enemies = this.enemies.filter(e => !e.leaked && e.hp > 0);
    }

    // 사거리 안에서 기지에 가장 가까운(가장 멀리 온) 적
    targetFor(t, range) {
        const s = this.slots[t.slot];
        let best = null;
        for (const e of this.enemies) {
            if (e.hp <= 0 || dist2(s.x, s.y, e.x, e.y) > range * range) continue;
            if (!best || e.d > best.d) best = e;
        }
        return best;
    }

    damageOf(t, e, mul) {
        const w = t.weapon;
        const eff = e.def.eff?.[t.line] ?? 1;
        const hits = 1 + (w.extra || 0) * 0.6;
        const stars = Math.pow(this.setup.starPower || 1, t.stars);
        const syn = (1 + TYPE_SYN[this.typeTier(t)]) * (1 + this.kindSyn(t, "dmg", 0));
        return w.power / 4 * t.def.power * stars * (1 + LEVEL_POWER * (t.level - 1)) * KIND[t.kind].power * syn * mul * hits * eff * (0.9 + Math.random() * 0.2);
    }

    hit(t, e, mul) {
        if (e.hp <= 0) return;
        const amount = this.damageOf(t, e, mul);
        e.hp -= amount;
        e.hitFlash = 0.12;
        t.dealt += amount;
        this.hitFx(t, e);
        if (t.weapon.slow) e.slowUntil = this.time + SLOW_SECONDS;
        if (e.sleepUntil > this.time) e.sleepUntil = 0; // 맞으면 깸
        if (t.ailment && e.hp > 0 && Math.random() < t.ailmentChance) this.inflict(t, e, amount);
        const eff = e.def.eff?.[t.line] ?? 1;
        if (this.numbers.length < MAX_NUMBERS) {
            this.numbers.push({ x: e.x + (Math.random() - 0.5) * 0.3, y: e.y - 0.4, text: Math.round(amount).toString(), eff, life: 0.6, max: 0.6 });
        }
        if (e.hp <= 0) {
            this.kills++;
            t.ko++;
            if (!this.addPfx("poof", "poof", e.x, e.y + ROAD_DEPTH + 0.2, null, { size: 0.45 * FX_UNIT * (e.boss ? 1.5 : 1), speed: 1.8 }))
                this.effects.push({ type: "poof", x: e.x, y: e.y, life: 0.35, max: 0.35 });
        }
    }

    // 상태이상 걸기. amount: 이번에 준 데미지 (계속 데미지의 기준)
    inflict(t, e, amount) {
        const a = AILMENT[t.ailment], now = this.time, stop = e.boss ? BOSS_STOP : 1;
        // 멈춤: 멈춰 있거나 막 풀린 적에게는 다시 걸지 않습니다.
        const stopFor = (seconds) => {
            if (now < (e.stopImmune ?? 0)) return 0;
            e.stopImmune = now + seconds + STOP_IMMUNE;
            return now + seconds;
        };
        switch (t.ailment) {
            case "burn":
                e.burn = { t, until: now + a.seconds, dps: Math.max(e.burn?.until > now ? e.burn.dps : 0, amount * a.dps), tick: e.burn?.tick ?? AILMENT_TICK };
                break;
            case "poison": {
                const stacks = Math.min(a.stacks, (e.poison?.until > now ? e.poison.stacks : 0) + 1);
                e.poison = { t, until: now + a.seconds, stacks, dps: amount * a.dps, tick: e.poison?.tick ?? AILMENT_TICK };
                break;
            }
            case "paralysis":
                e.paraUntil = now + a.seconds;
                e.stopUntil = Math.max(e.stopUntil ?? 0, stopFor(a.stun * stop));
                break;
            case "freeze":
                e.freezeUntil = Math.max(e.freezeUntil ?? 0, stopFor(a.seconds * stop));
                break;
            case "sleep":
                e.sleepUntil = Math.max(e.sleepUntil ?? 0, stopFor(a.seconds * stop));
                break;
        }
    }

    // 화상·독의 계속 데미지 (0.5초마다). 걸어 준 포켓몬의 처치로 칩니다.
    updateAilments(dt) {
        for (const e of this.enemies) {
            for (const key of ["burn", "poison"]) {
                const d = e[key];
                if (!d || e.hp <= 0) continue;
                if (d.until <= this.time) { e[key] = null; continue; }
                d.tick -= dt;
                if (d.tick > 0) continue;
                d.tick += AILMENT_TICK;
                const amount = d.dps * AILMENT_TICK * (key === "poison" ? d.stacks : 1);
                e.hp -= amount;
                d.t.dealt += amount;
                if (this.numbers.length < MAX_NUMBERS) {
                    this.numbers.push({ x: e.x + (Math.random() - 0.5) * 0.3, y: e.y - 0.3, text: Math.max(1, Math.round(amount)).toString(), color: key === "burn" ? "#ff9a3c" : "#c77dff", life: 0.5, max: 0.5 });
                }
                if (e.hp <= 0) {
                    this.kills++;
                    d.t.ko++;
                    if (!this.addPfx("poof", "poof", e.x, e.y + ROAD_DEPTH + 0.2, null, { size: 0.45 * FX_UNIT * (e.boss ? 1.5 : 1), speed: 1.8 }))
                        this.effects.push({ type: "poof", x: e.x, y: e.y, life: 0.35, max: 0.35 });
                }
            }
        }
    }

    // 맞은 적 위에 기술 타입 색의 타격 효과 (한 적에 0.15초에 한 번만)
    hitFx(t, e) {
        if (e.sparkUntil > this.time) return;
        e.sparkUntil = this.time + 0.15;
        const w = t.weapon, s = this.slots[t.slot];
        const hit = PFX[HIT_FX[t.kind]] ? HIT_FX[t.kind] : "h_spark";
        if (!PFX[hit]) return;
        const big = e.boss ? 1.4 : 1;
        this.addPfx(hit, "hit", e.x, e.y + ROAD_DEPTH - 0.1, w, {
            angle: hit === "h_spark" && s ? Math.atan2(e.y - s.y, e.x - s.x) : 0,
            size: HIT_SIZE[hit] * FX_UNIT / PFX[hit].fw * big, speed: hit === "h_burst" ? 1.8 : 1.2,
        });
    }

    // 쏠 때마다 모양이 조금씩 달라지게: 번갈아 뒤집고(mirror) 재생 속도를 ±10% 흔듭니다. (survival.js shotVariant와 같음)
    variant(t) {
        t.shotNo = (t.shotNo ?? 0) + 1;
        return { mirror: t.shotNo % 2 === 0, pace: 0.9 + Math.random() * 0.2 };
    }

    // 공격 모양마다 기술 효과 그림을 띄웁니다. 그림이 없으면 false (예전 도형 효과로 그림)
    castFx(t, target, k) {
        const w = t.weapon, s = this.slots[t.slot], name = this.fxName(w);
        if (!PFX[name] || !this.images?.[`pfx/${name}.png`]) return false;
        const angle = Math.atan2(target.y - s.y, target.x - s.x), v = this.variant(t);
        switch (t.kind) {
            case "bolt": {
                const c = CAST_FX.bolt;
                if (c && PFX[c]) {
                    const left = Math.cos(angle) < 0;
                    this.addPfx(c, "cast", s.x + Math.cos(angle) * 0.4, s.y + Math.sin(angle) * 0.4 + 0.1, w,
                        { angle: left ? angle - Math.PI : angle, flip: left, size: 26 * FX_UNIT / PFX[c].fw, speed: 1.6 });
                }
                return true;
            }
            case "spray": {
                const mouth = 0.45, reach = t.range;
                const turn = (o) => (v.mirror ? { ...o, angle: o.angle + Math.PI, flip: !o.flip } : o);
                const len = this.fxExtent(name).fwd;
                const offs = name === "w_spray" ? [-0.34, 0, 0.34] : [0];
                for (const off of offs) {
                    const a = angle + off;
                    this.addPfx(name, "spray", s.x + Math.cos(a) * mouth, s.y + Math.sin(a) * mouth, w,
                        turn({ angle: a, size: (reach - mouth) * (off ? 0.92 : 1) / len, speed: (name === "s_surf" ? 1.1 : 2) * v.pace }));
                }
                return true;
            }
            case "slash": {
                // 내 포켓몬 자리에서 적 쪽으로 휘두르고, 칼끝이 맞은 적 너머까지 닿게 합니다.
                const radius = Math.min(t.range, Math.hypot(target.x - s.x, target.y - s.y) + k.splash);
                const left = Math.cos(angle) < 0;
                const flat = SLASH_FLAT.has(name), turnBy = SLASH_TURN[name] ?? 0;
                const mirrored = flat ? left : left !== v.mirror;
                const drawAngle = flat ? 0 : mirrored ? angle - Math.PI + turnBy : angle - turnBy;
                const ext = this.fxExtent(name);
                this.addPfx(name, "slash", s.x, s.y + 0.1, w, { angle: drawAngle, flip: mirrored, size: radius / (flat ? ext.half : ext.rad), speed: 1.4 * v.pace });
                return true;
            }
            case "nova":
                this.addPfx(name, "nova", s.x, s.y + 0.25, w, { size: t.range / this.fxExtent(name).half, speed: 2 * v.pace, flip: v.mirror });
                return true;
        }
        return false;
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
            t.cd = k.cd * (t.weapon.cooldown || 1) / (t.def.rate || 1) * this.kindSyn(t, "cd", 1);
            t.row = rowFor(target.x - s.x, target.y - s.y);
            const color = t.weapon.color;
            const inRange = (r) => this.enemies.filter(e => e.hp > 0 && dist2(s.x, s.y, e.x, e.y) <= r * r);

            switch (t.kind) {
                case "bolt":
                    this.projectiles.push({ t, target, x: s.x, y: s.y, color });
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
                    this.effects.push({ type: "chain", points, color, life: 0.16, max: 0.16 });
                    {
                        const name = this.fxName(t.weapon);
                        if (PFX[name]) for (const p of points.slice(1)) this.addPfx(name, "chain", p.x, p.y + ROAD_DEPTH, t.weapon, { size: 51 * FX_UNIT / PFX[name].fw, speed: 1.5 });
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
                    if (!this.castFx(t, target, k)) this.effects.push({ type: "spray", x: s.x, y: s.y, angle, range: t.range, arc: k.arc, color, life: 0.22, max: 0.22 });
                    break;
                }
                case "aura":
                    // 적이 지나갈 앞쪽(조금 앞) 경로 위에 장판을 깝니다.
                    {
                        const ahead = this.pointAt(Math.min(this.pathLength, target.d + target.speed * 0.6));
                        this.zones.push({ t, x: ahead.x, y: ahead.y, radius: k.radius, life: k.life * this.kindSyn(t, "life", 1), max: k.life * this.kindSyn(t, "life", 1), tick: 0, color });
                    }
                    break;
                case "slash":
                    for (const e of this.enemies) {
                        if (e === target || (e.hp > 0 && dist2(target.x, target.y, e.x, e.y) <= (k.splash + this.kindSyn(t, "splash", 0)) ** 2)) this.hit(t, e, 1);
                    }
                    if (!this.castFx(t, target, k)) this.effects.push({ type: "slash", x: target.x, y: target.y, angle: Math.atan2(target.y - s.y, target.x - s.x), color, life: 0.18, max: 0.18 });
                    break;
                case "nova":
                    for (const e of inRange(t.range)) this.hit(t, e, 1);
                    if (!this.castFx(t, target, k)) this.effects.push({ type: "nova", x: s.x, y: s.y, range: t.range, color, life: 0.3, max: 0.3 });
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
                if (!PFX[HIT_FX.bolt] || !this.images?.[`pfx/${HIT_FX.bolt}.png`]) this.effects.push({ type: "spark", x: e.x, y: e.y, color: p.color, life: 0.15, max: 0.15 });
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
        ctx.fillStyle = "#5fa548";
        ctx.fillRect(0, 0, this.viewW, this.viewH);

        this.drawGround();
        this.drawSlots();
        for (const z of this.zones) this.drawZone(z);
        for (const e of [...this.enemies].sort((a, b) => a.y - b.y)) this.drawEnemy(e);
        for (const t of this.towers.filter(t => t.slot >= 0).sort((a, b) => this.slots[a.slot].y - this.slots[b.slot].y)) this.drawTower(t);
        for (const fx of this.pfx) if (fx.group === "nova" || fx.group === "slash") this.drawPfx(fx); // 땅·몸 뒤쪽 효과
        for (const p of this.projectiles) {
            const [x, y] = this.toScreen(p.x, p.y);
            if (this.drawBolt(p, x, y)) continue;
            ctx.fillStyle = p.color;
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(x, y, Math.max(3, T * 0.12), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
        for (const fx of this.pfx) if (fx.group !== "nova" && fx.group !== "slash") this.drawPfx(fx);
        for (const fx of this.effects) this.drawEffect(fx);
        this.drawNumbers();
        this.drawHud();
        this.drawBench();
        this.drawDrag();
        if (this.banner) this.drawBanner();
    }

    // 바닥(풀밭·길·기지)은 움직이지 않으므로 한 번 그려 두고 매 프레임 그대로 붙입니다. (화면 크기가 바뀌면 다시 그림)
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

    // 경로 선을 그립니다. (dx, dy만큼 옮겨서: 입체감을 낼 때 길 바닥을 아래로 내려 그리는 데 씀)
    tracePath(ctx, dx, dy) {
        ctx.beginPath();
        this.path.forEach((p, i) => {
            const [x, y] = this.toScreen(p.x, p.y);
            if (i === 0) ctx.moveTo(x + dx, y + dy); else ctx.lineTo(x + dx, y + dy);
        });
    }

    renderGround() {
        const T = this.tile;
        const canvas = document.createElement("canvas");
        canvas.width = this.canvas.width;
        canvas.height = this.canvas.height;
        const ctx = canvas.getContext("2d");
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.fillStyle = "#5fa548";
        ctx.fillRect(0, 0, this.viewW, this.viewH);

        // 풀밭 체크무늬와 작은 꽃
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                const [sx, sy] = this.toScreen(x, y);
                ctx.fillStyle = (x + y) % 2 === 0 ? "#7fc65e" : "#78bf57";
                ctx.fillRect(sx, sy, T, T);
                if (hash(x, y, 3) < 0.18 && !this.pathCells.has(`${x},${y}`)) {
                    ctx.fillStyle = hash(x, y, 5) < 0.5 ? "#f6e27a" : "#f4a6c0";
                    ctx.fillRect(sx + T * hash(x, y, 7) * 0.7 + T * 0.1, sy + T * hash(x, y, 9) * 0.7 + T * 0.1, Math.max(2, T * 0.08), Math.max(2, T * 0.08));
                }
            }
        }

        // 길: 풀밭보다 움푹 들어간 흙길처럼 그립니다.
        // 위에서 비스듬히 내려다본다고 치고, 길 위쪽 가장자리에는 흙벽(옆면)이 보이고 바닥은 그만큼 아래로 내려가 보입니다.
        const W = T * 0.86, D = T * ROAD_DEPTH;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        // 풀밭 가장자리 (길 테두리의 진한 풀)
        ctx.strokeStyle = "#4f8f3a";
        ctx.lineWidth = W + T * 0.1;
        this.tracePath(ctx, 0, 0);
        ctx.stroke();

        // 길 모양 안에만 칠하도록 따로 그린 뒤 붙입니다. (source-atop: 이미 칠한 길 모양 안에만 그려짐)
        const road = document.createElement("canvas");
        road.width = canvas.width;
        road.height = canvas.height;
        const r = road.getContext("2d");
        r.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        r.lineCap = "round";
        r.lineJoin = "round";
        r.lineWidth = W;
        r.strokeStyle = "#8b6a3f";              // 흙벽 (옆면)
        this.tracePath(r, 0, 0);
        r.stroke();
        r.globalCompositeOperation = "source-atop";
        r.strokeStyle = "#a9824f";              // 흙벽 아래쪽 (조금 밝게, 층이 보이도록)
        this.tracePath(r, 0, D * 0.5);
        r.stroke();
        r.strokeStyle = "#c9a26a";              // 벽 바로 아래 그늘
        this.tracePath(r, 0, D);
        r.stroke();
        r.strokeStyle = "#e3c38b";              // 길 바닥
        this.tracePath(r, 0, D * 1.6);
        r.stroke();
        // 바닥의 작은 돌과 바퀴 자국 (같은 자리에 늘 같은 모양)
        for (let d = 0, i = 0; d < this.pathLength; d += 0.3, i++) {
            const p = this.pointAt(d);
            const len = Math.hypot(p.dx, p.dy) || 1, nx = -p.dy / len, ny = p.dx / len;
            const side = (hash(i, 1, 11) - 0.5) * 0.6;
            const [x, y] = this.toScreen(p.x + nx * side, p.y + ny * side);
            const size = T * (0.03 + hash(i, 2, 13) * 0.04);
            r.fillStyle = hash(i, 3, 17) < 0.5 ? "#c7a571" : "#f1dcae";
            r.beginPath();
            r.ellipse(x, y + D * 1.3, size * 1.4, size, 0, 0, Math.PI * 2);
            r.fill();
        }
        r.globalCompositeOperation = "source-over";
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(road, 0, 0);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        // 기지 (경로 끝): 몬스터볼 모양
        const end = this.path[this.path.length - 1];
        const [bx, by0] = this.toScreen(end.x, end.y);
        const by = by0 - T * 0.05;
        const rad = T * 0.42;
        ctx.fillStyle = "rgb(0 0 0 / 25%)";
        ctx.beginPath(); ctx.ellipse(bx, by + rad * 0.95, rad * 0.9, rad * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e53935";
        ctx.beginPath(); ctx.arc(bx, by, rad, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#fafafa";
        ctx.beginPath(); ctx.arc(bx, by, rad, 0, Math.PI); ctx.fill();
        ctx.strokeStyle = "#2b2b2b";
        ctx.lineWidth = Math.max(2, T * 0.07);
        ctx.beginPath(); ctx.arc(bx, by, rad, 0, Math.PI * 2); ctx.moveTo(bx - rad, by); ctx.lineTo(bx + rad, by); ctx.stroke();
        ctx.fillStyle = "#fafafa";
        ctx.beginPath(); ctx.arc(bx, by, rad * 0.28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        return canvas;
    }

    drawSlots() {
        const ctx = this.ctx, T = this.tile;
        const placing = this.phase === "build" && this.selected;
        // 놓을 포켓몬을 골랐으면 놓을 수 있는 빈 칸을 밝게 보여 줍니다.
        if (placing) {
            const used = new Set(this.towers.filter(t => t.slot >= 0).map(t => t.slot));
            ctx.fillStyle = "rgb(255 255 255 / 22%)";
            this.slots.forEach((s, i) => {
                if (used.has(i)) return;
                const [x, y] = this.toScreen(s.x - 0.5, s.y - 0.5);
                ctx.beginPath();
                ctx.roundRect(x + T * 0.08, y + T * 0.08, T * 0.84, T * 0.84, T * 0.12);
                ctx.fill();
            });
        }
        // 포켓몬을 놓은 칸에만 돌 받침대를 그립니다.
        for (const tower of this.towers) {
            if (tower.slot < 0) continue;
            const s = this.slots[tower.slot];
            const [x, y] = this.toScreen(s.x, s.y);
            // 돌 받침대: 옆면(아래)을 먼저 그리고 윗면을 그 위에 그려 살짝 솟아 보이게 합니다.
            const r = T * 0.4, h = T * 0.14, top = y - r - h * 0.5;
            ctx.fillStyle = "rgb(0 0 0 / 18%)";
            ctx.beginPath();
            ctx.roundRect(x - r, top + h + T * 0.04, r * 2, r * 2, T * 0.12);
            ctx.fill();
            ctx.fillStyle = "#857c69";
            ctx.beginPath();
            ctx.roundRect(x - r, top + h, r * 2, r * 2, T * 0.12);
            ctx.fill();
            ctx.fillStyle = "#bdb49e";
            ctx.strokeStyle = tower === this.selected ? "#fff" : "#a49a82";
            ctx.lineWidth = tower === this.selected ? 2 : 1;
            ctx.beginPath();
            ctx.roundRect(x - r, top, r * 2, r * 2, T * 0.12);
            ctx.fill();
            ctx.stroke();
        }
        // 고른 포켓몬의 사거리: 배치 중이면 손가락·마우스가 있는 칸에 미리, 아니면 지금 있는 칸에 그립니다.
        const t = this.selected;
        if (!t) return;
        const aim = placing && this.hover?.slot >= 0 ? this.hover.slot : t.slot;
        if (aim < 0) return;
        const s = this.slots[aim];
        const [x, y] = this.toScreen(s.x, s.y);
        const range = t.range * T;
        ctx.fillStyle = t.weapon.color || "#ffffff";
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.arc(x, y, range, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        // 놓을 칸 테두리 (이미 다른 포켓몬이 있으면 자리를 바꾼다는 뜻으로 노란색)
        if (aim !== t.slot) {
            const swap = this.towers.some(o => o.slot === aim);
            ctx.strokeStyle = swap ? "#ffd84a" : "#fff";
            ctx.beginPath();
            ctx.roundRect(x - T * 0.46, y - T * 0.46, T * 0.92, T * 0.92, T * 0.12);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    // 끌고 있는 포켓몬: 손가락 위에 반투명하게 그립니다.
    drawDrag() {
        const d = this.drag;
        if (!d?.moved || !this.hover || !d.tower.sprite) return;
        this.ctx.globalAlpha = 0.75;
        this.drawSprite(d.tower.sprite, this.hover.x, this.hover.y - this.tile * 0.3, 0, d.tower.animMs, this.tile * 1.5);
        this.ctx.globalAlpha = 1;
    }

    drawSprite(sprite, x, y, row, ms, height) {
        // 그림 크기는 칸 크기에 맞춥니다. (포켓몬마다 그림 틀 크기가 달라서 높이 기준)
        // 실제 그려진 부분(contentBox)의 가운데를 (x, y - height*0.12)에 맞춥니다. (틀 기준일 때 틀 가운데 자리)
        const frame = frameAt(sprite, ms);
        const r = sprite.rows > row ? row : 0;
        const box = sprite.box;
        const scale = box ? height * SPRITE_CONTENT / Math.max(12, box.h) : height / Math.max(24, sprite.fh);
        const w = sprite.fw * scale, h = sprite.fh * scale;
        const left = box ? x - box.cx * scale : x - w / 2;
        const top = box ? y - height * 0.12 - box.cy * scale : y - h * 0.62;
        this.ctx.drawImage(sprite.image, frame * sprite.fw, r * sprite.fh, sprite.fw, sprite.fh, Math.round(left), Math.round(top), Math.round(w), Math.round(h));
    }

    drawShadow(x, y, w) {
        const ctx = this.ctx;
        ctx.fillStyle = "rgb(0 0 0 / 22%)";
        ctx.beginPath();
        ctx.ellipse(x, y, w, w * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    drawTower(t) {
        const ctx = this.ctx, T = this.tile, s = this.slots[t.slot];
        const [x, y] = this.toScreen(s.x, s.y);
        ctx.strokeStyle = t.weapon.color;
        ctx.lineWidth = Math.max(2, T * 0.08);
        ctx.beginPath();
        ctx.ellipse(x, y + T * 0.22, T * 0.36, T * 0.15, 0, 0, Math.PI * 2);
        ctx.stroke();
        this.drawShadow(x, y + T * 0.22, T * 0.28);
        if (t.sprite) this.drawSprite(t.sprite, x, y, t.row, t.animMs, T * 1.5 * (t.isMega ? MEGA_SIZE : 1));
        if (t.kind === "orbit") {
            // 회전형: 주위를 도는 작은 구슬
            const name = this.fxName(t.weapon), info = PFX[name], image = info ? this.tinted(name, t.weapon) : null;
            const frame = info ? Math.floor(this.time * info.fps) % info.frames : 0;
            // 구슬 그림의 가운데가 궤도 위에 오도록 (물 구슬은 기준점에서 52px 위가 가운데, survival.js와 같음)
            const s = image ? 30 * FX_UNIT * T / Math.max(info.fw, info.fh) : 0;
            const cx = name === "w_orbit" ? info?.ox : info?.fw / 2, cy = name === "w_orbit" ? info?.oy - 52 : info?.fh / 2;
            ctx.fillStyle = t.weapon.color;
            for (let i = 0; i < 3; i++) {
                const a = t.spin + i * Math.PI * 2 / 3, r = t.range * T * 0.75;
                const ox = x + Math.cos(a) * r, oy = y + Math.sin(a) * r * 0.8;
                if (image) ctx.drawImage(image, frame * info.fw, 0, info.fw, info.fh, ox - cx * s, oy - cy * s, info.fw * s, info.fh * s);
                else { ctx.beginPath(); ctx.arc(ox, oy, Math.max(3, T * 0.1), 0, Math.PI * 2); ctx.fill(); }
            }
        }
        if (t === this.selected) {
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 2;
            ctx.strokeRect(x - T * 0.45, y - T * 0.45, T * 0.9, T * 0.9);
        }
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
        ctx.font = `bold ${Math.round(size)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgb(0 0 0 / 75%)";
        ctx.strokeText(mark, x, y);
        ctx.fillStyle = mark === "▲" ? "#5bea6b" : "#ff6a5a";
        ctx.fillText(mark, x, y);
    }

    // 레벨 숫자는 보이지 않고(모두 같은 레벨로 오름), 최종 진화 뒤에 합친 ★만 그립니다.
    drawLevel(x, y, level, stars = 0) {
        if (stars <= 0) return;
        const ctx = this.ctx;
        const size = Math.max(9, Math.round(this.tile * 0.26));
        ctx.font = `bold ${size}px system-ui, sans-serif`;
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
        if (e.sprite) {
            // 얼음: 푸르게, 독: 보랏빛 (맞은 순간 번쩍임이 우선)
            if (e.hitFlash > 0) ctx.filter = "brightness(1.8)";
            else if (e.freezeUntil > now) ctx.filter = "grayscale(0.6) sepia(1) hue-rotate(160deg) saturate(2.5) brightness(1.15)";
            else if (e.poison?.until > now) ctx.filter = "grayscale(1) sepia(1) hue-rotate(225deg) saturate(4) brightness(0.85)";
            else if (e.burn?.until > now) ctx.filter = "sepia(0.7) saturate(3) hue-rotate(-25deg) brightness(1.05)"; // 화상: 붉게
            this.drawSprite(e.sprite, x, y, e.row, e.animMs, height);
            ctx.filter = "none";
        } else {
            ctx.fillStyle = "#7a5";
            ctx.beginPath(); ctx.arc(x, y, T * 0.3, 0, Math.PI * 2); ctx.fill();
        }
        if (e.slowUntil > this.time) {
            ctx.fillStyle = "rgb(140 200 255 / 35%)";
            ctx.beginPath(); ctx.arc(x, y, T * 0.32, 0, Math.PI * 2); ctx.fill();
        }
        // 머리 위 상태 그림: 화상·잠듦·마비 (여럿이면 하나만, 잠듦 > 마비 > 화상)
        const mark = e.sleepUntil > now ? AILMENT_MARK.sleep : e.paraUntil > now ? AILMENT_MARK.paralysis : e.burn?.until > now ? AILMENT_MARK.burn : null;
        const info = mark ? PFX[mark] : null, image = info ? this.images?.[`pfx/${mark}.png`] : null;
        if (image) {
            // 그림의 아랫변을 기준으로 놓습니다: 불꽃은 발밑에서 몸 위로 타오르게, 나머지는 머리 바로 위에
            const burning = mark === "st_burning";
            const h = T * (burning ? 0.9 : 0.5) * (e.boss ? 1.4 : 1);
            const k = h / info.fh;
            // 머리 위 그림은 체력 막대(머리 위 height*0.62)보다 위에
            const bottom = burning ? y + T * 0.12 : y - height * 0.62 - T * 0.12;
            const frame = Math.floor(now * info.fps) % info.frames;
            if (burning) ctx.globalCompositeOperation = "lighter"; // 불꽃을 밝게 겹쳐 잘 보이게
            ctx.drawImage(image, frame * info.fw, 0, info.fw, info.fh, x - info.fw * k / 2, bottom - h, info.fw * k, h);
            ctx.globalCompositeOperation = "source-over";
        }
        // 체력 막대 (맞았을 때만)
        if (e.hp < e.maxHp) {
            const w = T * (e.boss ? 1.6 : 0.7), h = Math.max(3, T * (e.boss ? 0.12 : 0.08));
            const bx = x - w / 2, by = y - height * 0.62 - h - 2;
            ctx.fillStyle = "rgb(0 0 0 / 55%)";
            ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
            ctx.fillStyle = e.hp / e.maxHp > 0.5 ? "#5bd45b" : e.hp / e.maxHp > 0.2 ? "#ffc83d" : "#ff5a4a";
            ctx.fillRect(bx, by, w * Math.max(0, e.hp / e.maxHp), h);
        }
    }

    // 기술 효과 한 장면 (칸 좌표 → 화면)
    drawPfx(fx) {
        const ctx = this.ctx, info = PFX[fx.name];
        const image = this.tinted(fx.name, fx.w);
        if (!image) return;
        const frame = Math.min(info.frames - 1, Math.floor(fx.t * info.fps));
        const [x, y] = this.toScreen(fx.x, fx.y);
        const k = fx.size * this.tile;
        ctx.save();
        ctx.translate(x, y);
        if (fx.angle) ctx.rotate(fx.angle);
        ctx.scale(fx.flip ? -k : k, k * fx.tall);
        ctx.drawImage(image, frame * info.fw, 0, info.fw, info.fh, -info.ox, -info.oy, info.fw, info.fh);
        ctx.restore();
    }

    // 탄환(bolt): 기술마다 고른 탄 그림을 날아가는 방향으로 돌려 그립니다. (survival.js drawShots와 같은 기준)
    drawBolt(p, x, y) {
        const w = p.t.weapon, name = this.fxName(w), bolt = PFX[name];
        const image = bolt ? this.tinted(name, w) : null;
        if (!image) return false;
        const ctx = this.ctx, T = this.tile, f = Math.floor(this.time * bolt.fps) % bolt.frames;
        const e = p.target, angle = Math.atan2(e.y - p.y, e.x - p.x);
        ctx.save();
        ctx.translate(x, y);
        if (name === "w_orbit") {
            const k = 0.3 * FX_UNIT * T;
            ctx.drawImage(image, f * bolt.fw, 0, bolt.fw, bolt.fh, -bolt.ox * k, -(bolt.oy - 52) * k, bolt.fw * k, bolt.fh * k);
        } else if (ROUND_BOLT[name]) {
            const k = ROUND_BOLT[name] * FX_UNIT * T / Math.max(bolt.fw, bolt.fh);
            ctx.drawImage(image, f * bolt.fw, 0, bolt.fw, bolt.fh, -bolt.fw / 2 * k, -bolt.fh / 2 * k, bolt.fw * k, bolt.fh * k);
        } else {
            const k = 48 * FX_UNIT * T / bolt.fw;
            ctx.rotate(angle);
            ctx.drawImage(image, f * bolt.fw, 0, bolt.fw, bolt.fh, -bolt.ox * k, -bolt.oy * k, bolt.fw * k, bolt.fh * k);
        }
        ctx.restore();
        return true;
    }

    drawZone(z) {
        const ctx = this.ctx, T = this.tile;
        const [x, y0] = this.toScreen(z.x, z.y);
        const y = y0 + T * ROAD_DEPTH;
        const fade = Math.min(1, z.life / 0.4, (z.max - z.life) / 0.2);
        ctx.globalAlpha = fade * 0.25;
        ctx.fillStyle = z.color;
        ctx.beginPath();
        ctx.ellipse(x, y, z.radius * T, z.radius * T * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        const w = z.t.weapon, name = this.fxName(w), info = PFX[name];
        const image = info ? this.tinted(name, w) : null;
        if (image) {
            // 장판 그림(마법진·웅덩이 등)을 장판 범위에 맞춰 계속 돌립니다.
            const frame = Math.floor((z.max - z.life) * info.fps) % info.frames;
            const k = z.radius * T / (info.fw / 2);
            ctx.globalAlpha = fade;
            ctx.drawImage(image, frame * info.fw, 0, info.fw, info.fh, x - info.ox * k, y - info.oy * k * (PFX_TALL[name] ?? 1) + T * 0.1, info.fw * k, info.fh * k * (PFX_TALL[name] ?? 1));
        }
        ctx.globalAlpha = 1;
    }

    drawEffect(fx) {
        const ctx = this.ctx, T = this.tile;
        const k = fx.life / fx.max; // 1 → 0
        const [x, y] = this.toScreen(fx.x ?? 0, fx.y ?? 0);
        ctx.globalAlpha = Math.max(0, k);
        switch (fx.type) {
            case "chain":
                ctx.strokeStyle = fx.color;
                ctx.lineWidth = Math.max(2, T * 0.08);
                ctx.beginPath();
                fx.points.forEach((p, i) => {
                    const [px, py] = this.toScreen(p.x + (i > 0 ? (Math.random() - 0.5) * 0.1 : 0), p.y);
                    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                });
                ctx.stroke();
                break;
            case "spray":
                ctx.fillStyle = fx.color;
                ctx.globalAlpha = k * 0.45;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.arc(x, y, fx.range * T * (1.1 - k * 0.3), fx.angle - fx.arc, fx.angle + fx.arc);
                ctx.closePath();
                ctx.fill();
                break;
            case "slash":
                ctx.strokeStyle = "#fff";
                ctx.lineWidth = Math.max(2, T * 0.1);
                ctx.beginPath();
                ctx.arc(x, y, T * 0.45, fx.angle - 1.2 + (1 - k), fx.angle + 0.2 + (1 - k));
                ctx.stroke();
                ctx.strokeStyle = fx.color;
                ctx.lineWidth = Math.max(1, T * 0.05);
                ctx.stroke();
                break;
            case "nova":
                ctx.strokeStyle = fx.color;
                ctx.lineWidth = Math.max(3, T * 0.18 * k);
                ctx.beginPath();
                ctx.arc(x, y, fx.range * T * (1 - k * 0.7), 0, Math.PI * 2);
                ctx.stroke();
                break;
            case "spark":
                ctx.fillStyle = fx.color;
                ctx.beginPath();
                ctx.arc(x, y, T * (0.35 - k * 0.2), 0, Math.PI * 2);
                ctx.fill();
                break;
            case "poof":
                ctx.fillStyle = "#fff";
                for (let i = 0; i < 5; i++) {
                    const a = i * 1.26, r = T * 0.45 * (1 - k);
                    ctx.beginPath();
                    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, T * 0.1 * k + 1, 0, Math.PI * 2);
                    ctx.fill();
                }
                break;
            case "evolve":
                // 진화: 빛 기둥과 퍼지는 고리
                ctx.fillStyle = "#fff";
                ctx.globalAlpha = k * 0.55;
                ctx.fillRect(x - T * 0.35 * k, y - T * 1.6, T * 0.7 * k, T * 1.9);
                ctx.globalAlpha = k;
                ctx.strokeStyle = "#ffe082";
                ctx.lineWidth = Math.max(2, T * 0.1);
                ctx.beginPath();
                ctx.arc(x, y, T * (1.2 - k * 0.9), 0, Math.PI * 2);
                ctx.stroke();
                break;
            case "leak":
                ctx.strokeStyle = "#ff3b30";
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(x, y, T * (0.9 - k * 0.5), 0, Math.PI * 2);
                ctx.stroke();
                break;
        }
        ctx.globalAlpha = 1;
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
            ctx.font = `bold ${size}px system-ui, sans-serif`;
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgb(0 0 0 / 65%)";
            ctx.strokeText(n.text, x, y);
            ctx.fillStyle = n.color ?? (n.eff > 1 ? "#ffd84a" : n.eff < 1 ? "#c8c8c8" : "#fff");
            ctx.fillText(n.text, x, y);
        }
        ctx.globalAlpha = 1;
    }

    drawHud() {
        const ctx = this.ctx;
        const waveNow = Math.min(this.setup.waves, this.wave + (this.phase === "wave" ? 1 : 0));
        const text = `${this.texts.wave || "Wave"} ${waveNow}/${this.setup.waves}   ❤ ${Math.max(0, this.baseHp)}/${this.setup.baseHp}   KO ${this.kills}`;
        ctx.font = "bold 14px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const w = ctx.measureText(text).width + 20;
        ctx.fillStyle = "rgb(20 24 40 / 72%)";
        ctx.beginPath();
        ctx.roundRect(10, 16, w, 30, 8);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillText(text, 20, 31);

        this.drawHudRow2();

        // 다음 웨이브까지 남은 준비 시간 (포켓몬을 놓아야 줄어듦)
        if (this.phase === "build") {
            const left = Math.max(0, Math.ceil(this.buildLeft));
            const ticking = this.towers.some(t => t.slot >= 0);
            const timer = `⏱ ${left}`;
            const tw = ctx.measureText(timer).width + 20;
            ctx.fillStyle = ticking && left <= 3 ? "rgb(200 40 40 / 85%)" : "rgb(20 24 40 / 72%)";
            ctx.beginPath();
            ctx.roundRect(10 + w + 8, 16, tw, 30, 8);
            ctx.fill();
            ctx.fillStyle = ticking ? "#fff" : "#9aa3b5";
            ctx.fillText(timer, 20 + w + 8, 31);
        }
    }

    // 상태 줄 둘째 줄: 다음 웨이브 예고(준비 시간에만)와 켜진 시너지
    drawHudRow2() {
        const ctx = this.ctx, top = 52, h = 28;
        let x = 10;
        const chip = (width, fill) => {
            ctx.fillStyle = fill;
            ctx.beginPath();
            ctx.roundRect(x, top, width, h, 8);
            ctx.fill();
        };
        ctx.font = "bold 12px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";

        // 다음 웨이브: 나올 적 그림(종류별 한 번)과 마릿수, 보스면 👑
        if (this.phase === "build" && this.nextQueue?.length) {
            const kinds = [...new Map(this.nextQueue.map(q => [`${q.boss}|${q.index}`, q])).values()].slice(0, 5);
            const label = this.texts.next || "Next";
            const lw = ctx.measureText(label).width;
            const icon = 26; // 적 그림 칸 (그림 틀이 커서 높이를 넉넉히 줌)
            const tail = `×${this.nextQueue.length}${this.nextQueue.some(q => q.boss) ? " 👑" : ""}`;
            const tw = ctx.measureText(tail).width;
            const width = 12 + lw + 6 + kinds.length * (icon + 2) + 4 + tw + 10;
            chip(width, "rgb(20 24 40 / 72%)");
            ctx.fillStyle = "#ffd84a";
            ctx.fillText(label, x + 10, top + h / 2);
            let ix = x + 12 + lw + 6;
            for (const q of kinds) {
                const sprite = q.boss ? this.bossSprites[q.index] : this.enemySprites[q.index];
                if (sprite) this.drawSprite(sprite, ix + icon / 2, top + h / 2 + 4, 0, 0, icon * 1.5);
                ix += icon + 2;
            }
            ctx.fillStyle = "#fff";
            ctx.fillText(tail, ix + 4, top + h / 2);
            x += width + 6;
        }

        // 켜진 시너지: 타입(타입 색)과 공격 모양(회색)
        const chips = [];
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
            if (x + width > this.viewW - 8) break;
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
            ctx.font = "13px system-ui, sans-serif";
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
            ctx.roundRect(c.x, c.y, c.size, c.size, 8);
            ctx.fill();
            ctx.stroke();
            if (t.sprite) this.drawSprite(t.sprite, c.x + c.size / 2, c.y + c.size * 0.6, 0, t.animMs, c.size * 0.8);
            if (t.owned) {
                ctx.font = `${Math.max(9, Math.round(c.size * 0.2))}px system-ui, sans-serif`;
                ctx.textAlign = "left";
                ctx.textBaseline = "top";
                ctx.fillText("📘", c.x + 3, c.y + 2);
            }
            const prevTile = this.tile;
            this.tile = c.size / 1.4; // 레벨 글씨 크기를 카드에 맞춤
            this.drawLevel(c.x + c.size - 14, c.y + c.size - 9, t.level, t.stars);
            this.tile = prevTile;
            this.drawMatchup(c.x + c.size - 9, c.y + 9, t.line, Math.max(10, c.size * 0.2));
        }
        if (this.phase === "build" && !this.towers.some(t => t.slot >= 0)) {
            ctx.font = "bold 13px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillStyle = "#fff";
            ctx.strokeStyle = "rgb(0 0 0 / 70%)";
            ctx.lineWidth = 3;
            ctx.strokeText(this.texts.place || "", this.viewW / 2, top - 6);
            ctx.fillText(this.texts.place || "", this.viewW / 2, top - 6);
        }
    }

    drawBanner() {
        const ctx = this.ctx, b = this.banner;
        const k = Math.min(1, b.life / 0.3, (b.max - b.life) / 0.2 + 0.2);
        ctx.globalAlpha = Math.max(0, k);
        ctx.font = "bold 20px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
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
