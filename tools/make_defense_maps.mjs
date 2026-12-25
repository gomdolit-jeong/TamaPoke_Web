// 디펜스 맵(적이 걷는 길) 후보 자동 생성기.
// 16x9 칸 맵 위에 "격자점"을 3~4칸 간격으로 깔고, 격자점끼리만 길을 이어서 나란한 길 사이에 풀밭이 항상 2칸 이상 남게 합니다.
// 만든 후보는 봇 시뮬레이션으로 난이도를 걸러서 defense.js 의 PATHS 에 붙여 넣습니다. (게임 실행 중에 만들지 않음)
//
// 사용: node tools/make_defense_maps.mjs <개수> <시드> [종류,종류...] > candidates.json
// 출력: [{ kind, lanes: [[[x,y],...], ...], order?: [...], gates?: true, lengths: [...] }, ...]
//   kind: single(한 길) · split(갈라졌다 합쳐짐) · shortcut(지름길, 5마리 중 1마리) · entrances(입구 2개) · exits(출구 2개)
//   종류를 적어야만 만드는 것: triple(입구 3개) · both(입구 2개·출구 2개) · gates(웨이브마다 번갈아 열리는 입구 2개) · detour(짧게 질러가는 지름길)

const COLS = 16, ROWS = 9;
const START_D = 1;                 // defense.js 와 같음: 맵 밖 첫 칸은 걷지 않음
const LEN_MIN = 33, LEN_MAX = 39;  // 기존 손으로 만든 맵(36~38칸)에 맞춘 갈래 길이 (칸)

function mulberry(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// 격자점 x·y 후보: 간격 3~4칸, 맵 안 (x 0~15, y 0~8)
const XSETS = [[1, 4, 7, 10, 13], [0, 3, 6, 9, 12, 15], [2, 5, 8, 11, 14], [1, 4, 8, 11, 14], [0, 3, 7, 10, 13], [1, 5, 8, 12, 15], [2, 5, 9, 12, 15]];
const YSETS = [[1, 4, 7], [0, 4, 8], [1, 4, 8], [0, 4, 7]];

function shuffle(rng, a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

class Lattice {
    constructor(xs, ys) { this.xs = xs; this.ys = ys; }
    key(n) { return `${n[0]},${n[1]}`; }
    pos(n) { return [this.xs[n[0]], this.ys[n[1]]]; }
    neighbors(n) {
        const out = [];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const i = n[0] + dx, j = n[1] + dy;
            if (i >= 0 && i < this.xs.length && j >= 0 && j < this.ys.length) out.push([i, j]);
        }
        return out;
    }
    // 맵 가장자리 격자점이면 맵 밖 입구 좌표 (아니면 null)
    entrances(n) {
        const [x, y] = this.pos(n), out = [];
        if (n[0] === 0) out.push([-1, y]);
        if (n[0] === this.xs.length - 1) out.push([COLS, y]);
        if (n[1] === 0) out.push([x, -1]);
        if (n[1] === this.ys.length - 1) out.push([x, ROWS]);
        return out;
    }
    dist(a, b) { const [ax, ay] = this.pos(a), [bx, by] = this.pos(b); return Math.abs(ax - bx) + Math.abs(ay - by); }
    walkLength(nodes) { let s = 0; for (let i = 1; i < nodes.length; i++) s += this.dist(nodes[i - 1], nodes[i]); return s; }
}

// 무작위 깊이 우선으로 from 에서 시작하는 자기 회피 경로를 찾습니다. accept(경로, 길이)가 true 면 그 경로를 돌려줌
function randomWalk(rng, L, from, used, accept, maxLen, budget = { n: 4000 }) {
    const path = [from];
    const seen = new Set([...used, L.key(from)]);
    let found = null;
    const dfs = (len) => {
        if (found || --budget.n < 0) return;
        if (accept(path, len)) { found = path.slice(); return; }
        if (len >= maxLen) return;
        for (const nb of shuffle(rng, L.neighbors(path[path.length - 1]))) {
            const k = L.key(nb);
            if (seen.has(k)) continue;
            seen.add(k); path.push(nb);
            dfs(len + L.dist(path[path.length - 2], nb));
            path.pop(); seen.delete(k);
            if (found) return;
        }
    };
    dfs(0);
    return found;
}

// 꺾은선으로: 입구(맵 밖) + 격자점 좌표, 같은 방향으로 이어지는 점은 합침
function polyline(L, entrance, nodes) {
    const pts = [...(entrance ? [entrance] : []), ...nodes.map(n => L.pos(n))];
    const out = [];
    for (const p of pts) {
        if (out.length >= 2) {
            const a = out[out.length - 2], b = out[out.length - 1];
            if ((a[0] === b[0] && b[0] === p[0]) || (a[1] === b[1] && b[1] === p[1])) { out[out.length - 1] = p; continue; }
        }
        out.push(p);
    }
    return out;
}
const laneLength = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]); return s - START_D; };
const turns = (pts) => Math.max(0, pts.length - 2);

// 한 길: 가장자리 격자점에서 들어와 맵 안 격자점에서 끝남
function mainWalk(rng, L, minLen = LEN_MIN, maxLen = LEN_MAX) {
    const starts = [];
    for (let i = 0; i < L.xs.length; i++) for (let j = 0; j < L.ys.length; j++) for (const e of L.entrances([i, j])) starts.push({ n: [i, j], e });
    const { n, e } = starts[Math.floor(rng() * starts.length)];
    const stub = Math.abs(e[0] - L.pos(n)[0]) + Math.abs(e[1] - L.pos(n)[1]);
    const walk = randomWalk(rng, L, n, [], (p, len) => {
        const total = len + stub - START_D;
        return total >= minLen && total <= maxLen && p.length >= 6 && turns(polyline(L, e, p)) >= 4;
    }, maxLen);
    return walk ? { entrance: e, nodes: walk } : null;
}

function makeSingle(rng, L) {
    const m = mainWalk(rng, L);
    return m && { kind: "single", lanes: [polyline(L, m.entrance, m.nodes)] };
}

// 갈라졌다 합쳐짐: 본 길의 i번 점에서 갈라져, 안 쓴 격자점으로 돌아 j번 점에서 합류
//   shortcut: 지름길이 줄여 주는 칸 수의 최솟값 (0이면 두 갈래의 길이를 비슷하게)
function makeSplit(rng, L, shortcut = 0) {
    const m = mainWalk(rng, L, shortcut ? 34 : LEN_MIN, shortcut ? 42 : LEN_MAX);
    if (!m) return null;
    const used = m.nodes.map(n => L.key(n));
    for (let tries = 0; tries < 30; tries++) {
        const i = Math.floor(rng() * (m.nodes.length - 2)), j = i + 2 + Math.floor(rng() * (m.nodes.length - i - 2));
        if (j >= m.nodes.length) continue;
        const sub = L.walkLength(m.nodes.slice(i, j + 1));
        const target = m.nodes[j], targetKey = L.key(target);
        const usedHere = used.filter(k => k !== targetKey);
        const alt = randomWalk(rng, L, m.nodes[i], usedHere, (p, len) => {
            if (L.key(p[p.length - 1]) !== targetKey || p.length < 3) return false;
            return shortcut ? len <= sub - shortcut : Math.abs(len - sub) <= Math.max(3, sub * 0.35);
        }, shortcut ? sub - shortcut : sub * 1.4, { n: 3000 });
        if (!alt) continue;
        const a = polyline(L, m.entrance, m.nodes);
        const b = polyline(L, m.entrance, [...m.nodes.slice(0, i), ...alt, ...m.nodes.slice(j + 1)]);
        const lb = laneLength(b);
        if (!shortcut && (lb < LEN_MIN - 2 || lb > LEN_MAX + 3)) continue;
        if (shortcut && lb < 18) continue;
        return shortcut ? { kind: "shortcut", lanes: [a, b], order: [0, 0, 0, 0, 1] } : { kind: "split", lanes: [a, b] };
    }
    return null;
}

// 입구 2개: 다른 가장자리 격자점에서 들어와 본 길의 k번 점에 합류
function makeEntrances(rng, L) {
    const m = mainWalk(rng, L);
    if (!m) return null;
    const used = m.nodes.map(n => L.key(n));
    const mainLen = laneLength(polyline(L, m.entrance, m.nodes));
    for (let tries = 0; tries < 30; tries++) {
        const k = 2 + Math.floor(rng() * (m.nodes.length - 3));
        const rest = mainLen + START_D - (L.walkLength(m.nodes.slice(0, k + 1)) + Math.abs(m.entrance[0] - L.pos(m.nodes[0])[0]) + Math.abs(m.entrance[1] - L.pos(m.nodes[0])[1]));
        const starts = [];
        for (let i = 0; i < L.xs.length; i++) for (let j = 0; j < L.ys.length; j++) {
            if (used.includes(L.key([i, j]))) continue;
            for (const e of L.entrances([i, j])) starts.push({ n: [i, j], e });
        }
        if (!starts.length) return null;
        const { n, e } = starts[Math.floor(rng() * starts.length)];
        const stub = Math.abs(e[0] - L.pos(n)[0]) + Math.abs(e[1] - L.pos(n)[1]);
        const joinKey = L.key(m.nodes[k]);
        const walk = randomWalk(rng, L, n, used.filter(x => x !== joinKey), (p, len) => {
            if (L.key(p[p.length - 1]) !== joinKey) return false;
            const total = stub + len + rest - START_D;
            return total >= LEN_MIN - 2 && total <= LEN_MAX + 2;
        }, LEN_MAX, { n: 3000 });
        if (!walk) continue;
        const a = polyline(L, m.entrance, m.nodes);
        const b = polyline(L, e, [...walk, ...m.nodes.slice(k + 1)]);
        return { kind: "entrances", lanes: [a, b] };
    }
    return null;
}

// 출구 2개: 본 길의 k번 점에서 갈라져 안 쓴 격자점(다른 포탈)에서 끝남
function makeExits(rng, L) {
    const m = mainWalk(rng, L);
    if (!m) return null;
    const used = m.nodes.map(n => L.key(n));
    for (let tries = 0; tries < 30; tries++) {
        const k = 2 + Math.floor(rng() * (m.nodes.length - 3));
        const head = polyline(L, m.entrance, m.nodes.slice(0, k + 1));
        const headLen = laneLength(head);
        const walk = randomWalk(rng, L, m.nodes[k], used.filter(x => x !== L.key(m.nodes[k])), (p, len) => {
            const total = headLen + len;
            return p.length >= 2 && total >= LEN_MIN - 2 && total <= LEN_MAX + 2;
        }, LEN_MAX, { n: 3000 });
        if (!walk) continue;
        const a = polyline(L, m.entrance, m.nodes);
        const b = polyline(L, m.entrance, [...m.nodes.slice(0, k), ...walk]);
        return { kind: "exits", lanes: [a, b] };
    }
    return null;
}

// 본 길 m의 from~to번 점 가운데 하나로 합류하는 다른 입구. blocked: 지날 수 없는 격자점, tail(k): k번 점부터 기지까지의 칸 수
function sideEntrance(rng, L, blocked, m, from, to, tail, min, max) {
    const k = from + Math.floor(rng() * (to - from + 1)), join = L.key(m.nodes[k]), starts = [];
    for (let i = 0; i < L.xs.length; i++) for (let j = 0; j < L.ys.length; j++) {
        if (blocked.includes(L.key([i, j]))) continue;
        for (const e of L.entrances([i, j])) starts.push({ n: [i, j], e });
    }
    if (!starts.length) return null;
    const { n, e } = starts[Math.floor(rng() * starts.length)];
    const stub = Math.abs(e[0] - L.pos(n)[0]) + Math.abs(e[1] - L.pos(n)[1]);
    const walk = randomWalk(rng, L, n, blocked.filter(x => x !== join), (p, len) => {
        const total = stub + len + tail(k) - START_D;
        return L.key(p[p.length - 1]) === join && total >= min && total <= max;
    }, max, { n: 2000 });
    return walk && { k, e, walk };
}

// 입구 3개: 본 길에 입구 두 개가 더 합류. 합류할수록 같은 자리를 많이 지나 쉬워지므로 본 길을 조금 짧게 잡습니다.
function makeTriple(rng, L) {
    const m = mainWalk(rng, L, 28, 35);
    if (!m) return null;
    const blocked = m.nodes.map(n => L.key(n)), lanes = [polyline(L, m.entrance, m.nodes)];
    const tail = (k) => L.walkLength(m.nodes.slice(k));
    for (let tries = 0; tries < 40 && lanes.length < 3; tries++) {
        const s = sideEntrance(rng, L, blocked, m, 1, m.nodes.length - 4, tail, 25, 36);
        if (!s) continue;
        lanes.push(polyline(L, s.e, [...s.walk, ...m.nodes.slice(s.k + 1)]));
        blocked.push(...s.walk.map(n => L.key(n)));
    }
    return lanes.length === 3 ? { kind: "triple", lanes } : null;
}

// 입구 2개·출구 2개: 두 입구가 합쳐져 같은 길을 걷다가 서로 다른 포탈로 갈라짐
function makeBoth(rng, L) {
    const m = mainWalk(rng, L, 28, 37);
    if (!m || m.nodes.length < 6) return null;
    const used = m.nodes.map(n => L.key(n));
    for (let tries = 0; tries < 30; tries++) {
        const out = 3 + Math.floor(rng() * (m.nodes.length - 4));
        const branch = randomWalk(rng, L, m.nodes[out], used.filter(x => x !== L.key(m.nodes[out])), (p, len) => p.length >= 2 && Math.abs(len - L.walkLength(m.nodes.slice(out))) <= 4, 16, { n: 2000 });
        if (!branch) continue;
        const rest = L.walkLength(branch), tail = (k) => L.walkLength(m.nodes.slice(k, out + 1)) + rest;
        const s = sideEntrance(rng, L, [...used, ...branch.map(n => L.key(n))], m, 1, out - 1, tail, 27, 38);
        if (!s) continue;
        return { kind: "both", lanes: [polyline(L, m.entrance, m.nodes), polyline(L, s.e, [...s.walk, ...m.nodes.slice(s.k + 1, out), ...branch])] };
    }
    return null;
}

// 같은 모양(뒤집기 포함) 판별용 문자열
function signature(map) {
    return map.lanes.map(l => JSON.stringify(l)).sort().join("|");
}

const count = Number(process.argv[2] || 100), seed = Number(process.argv[3] || 1);
const rng = mulberry(seed);
const only = process.argv[4]?.split(",");
const kinds = only ? only.map(k => [k, 1 / only.length]) : [["single", 0.3], ["split", 0.25], ["shortcut", 0.1], ["entrances", 0.18], ["exits", 0.17]];
const seen = new Set();
const out = [];
for (let guard = 0; out.length < count && guard < count * 200; guard++) {
    const L = new Lattice(XSETS[Math.floor(rng() * XSETS.length)], YSETS[Math.floor(rng() * YSETS.length)]);
    let r = rng(), kind = kinds[0][0];
    for (const [k, w] of kinds) { if ((r -= w) < 0) { kind = k; break; } }
    const map = kind === "single" ? makeSingle(rng, L) : kind === "split" ? makeSplit(rng, L) : kind === "shortcut" ? makeSplit(rng, L, 9) : kind === "detour" ? makeSplit(rng, L, 6)
        : kind === "triple" ? makeTriple(rng, L) : kind === "both" ? makeBoth(rng, L) : kind === "exits" ? makeExits(rng, L) : makeEntrances(rng, L);
    if (!map) continue;
    const sig = signature(map);
    if (seen.has(sig)) continue;
    seen.add(sig);
    if (kind === "gates") Object.assign(map, { kind, gates: true });
    map.lengths = map.lanes.map(laneLength);
    out.push(map);
}
console.log(JSON.stringify(out));
