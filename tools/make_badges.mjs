// 체육관 배지(wwwroot/badges/지방_번호.png)를 tools/badges.txt에 적은 도형에서 만듭니다.
// 원작 그림 파일을 쓰지 않고, 공식 디자인을 보며 모양과 색을 재서 직접 그린 32x32점 도트입니다.
// 도형은 30x30점 안에 그리고, 바깥에 어두운 선 1점을 자동으로 두릅니다.
// 한 점을 8x8로 잘게 나눠 그린 뒤 섞어서(안티에일리어싱) 곡선과 빗선이 계단처럼 깨지지 않습니다.
// 화면에는 32px로 그리지만 파일은 4배(128px)로 저장합니다. 화면 배율이 125%, 150%여도 점 크기가 고르게 줄어듭니다.
// 쓰는 법: node tools/make_badges.mjs [저장할 폴더]
//
// badges.txt 쓰는 법 (좌표는 0~30, 소수도 됨)
//   @Kanto_1 1=#eeeeee h=#ffffff80   새 배지와 색 (글자 하나에 색 하나, 여덟 자리면 반투명, k는 외곽선 색, w는 흰색)
//                                    line=0.6을 붙이면 그 배지만 외곽선이 0.6점
//   P 1 0,0 10,0 5,8                 여러 점을 이은 면
//   B 1 0,0 10,0 5,8                 여러 점을 부드럽게 이은 면
//   E 1 15,15 6,4 30                 타원: 가운데, 반지름, 기울기(도)
//   L 1 0.8 3,3 9,3 9,9              굵기 0.8점의 꺾은선
//   C 1 0.8 3,3 9,3 9,9              굵기 0.8점의 부드러운 곡선
//   O 1~23 0.8                       색이 2나 3인 곳의 둘레 0.8점
//   D 1 3,3 4,4                      또렷한 점 하나씩 (칸 번호 0~29)
//   + medal                          @@medal로 적어 둔 바탕을 그대로 가져옴 (바탕은 그림으로 만들지 않음)
//   대문자는 새로 칠하고, 소문자는 이미 칠한 곳 위에만 칠합니다. 색 자리에 .을 쓰면 지웁니다.
//   색 뒤에 ~12를 붙이면 지금 색이 1이나 2인 곳에만 칠하고, 도형 글자 뒤에 |를 붙이면 좌우를 뒤집은 것도 함께 그립니다.
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUTLINE = "#2b2b36", LINE = .95, SHARP = 2, SCALE = 4, N = 30, S = 8, W = (N + 2) * S;

export function parse(text) {
    const list = [], bases = {};
    let badge;
    text.split(/\r?\n/).forEach((line, n) => {
        line = line.trim();
        if (!line || line.startsWith("#")) return;
        const fail = (why) => { throw new Error(`badges.txt ${n + 1}줄: ${why} (${line})`); };
        if (line.startsWith("@")) {
            const [name, ...defs] = line.slice(1).split(/\s+/), colors = { w: "#ffffff", k: OUTLINE };
            let edge = LINE;
            for (const d of defs) { const [key, hex] = d.split("="); if (key === "line") { edge = Number(hex); continue; } if (key.length !== 1 || !/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) fail(`색이 이상함 ${d}`); colors[key] = hex; }
            badge = { name, colors, shapes: [], edge };
            if (name.startsWith("@")) bases[name.slice(1)] = badge; else list.push(badge);
            return;
        }
        if (line.startsWith("+")) {
            const base = bases[line.slice(1).trim()] ?? fail("없는 바탕");
            badge.colors = { ...base.colors, ...badge.colors };
            badge.shapes.push(...base.shapes);
            return;
        }
        const [op, paint, ...nums] = line.split(/\s+/), [color, only] = paint.split("~");
        if (!/^[PBELCOD]\|?$/i.test(op)) fail("모르는 도형");
        for (const key of color + (only ?? "")) if (key !== "." && !badge.colors[key]) fail(`색을 정하지 않은 글자 ${key}`);
        const width = nums[0] && !nums[0].includes(",") ? Number(nums.shift()) : 1, points = nums.map(v => v.split(",").map(Number));
        if (points.flat().concat(width).some(Number.isNaN)) fail("숫자가 이상함");
        badge.shapes.push({ op: op[0], twin: op[1] === "|", color, only, width, points });
    });
    return list;
}

// 점들을 부드럽게 이은 곡선 (closed면 끝과 처음도 이음)
function smooth(points, closed) {
    const out = [], n = points.length, at = (i) => closed ? points[(i + n) % n] : points[Math.min(n - 1, Math.max(0, i))];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        for (let s = 0; s < 8; s++) { const t = s / 8; out.push([0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
    }
    return closed ? out : [...out, points[n - 1]];
}

const oval = ([cx, cy], [rx, ry], deg = 0) => Array.from({ length: 64 }, (_, i) => {
    const a = i * Math.PI / 32, t = deg * Math.PI / 180, u = rx * Math.cos(a), v = ry * Math.sin(a);
    return [cx + u * Math.cos(t) - v * Math.sin(t), cy + u * Math.sin(t) + v * Math.cos(t)];
});

// 다각형 안쪽의 잘게 나눈 칸들을 켭니다.
function fill(mask, points) {
    for (let j = 0; j < W; j++) {
        const y = (j + .5) / S - 1, xs = [];
        for (let i = 0, k = points.length - 1; i < points.length; k = i++) {
            const [ax, ay] = points[i], [bx, by] = points[k];
            if (ay > y !== by > y) xs.push((bx - ax) * (y - ay) / (by - ay) + ax);
        }
        xs.sort((a, b) => a - b);
        for (let n = 0; n + 1 < xs.length; n += 2) for (let i = Math.max(0, Math.ceil((xs[n] + 1) * S - .5)); i < W && (i + .5) / S - 1 < xs[n + 1]; i++) mask[j * W + i] = 1;
    }
}

// from이 켜진 곳에서 r점 안쪽을 켭니다. (from 자신은 빼고)
function around(from, r) {
    const out = new Uint8Array(W * W), near = [], R = Math.round(r * S);
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) if (u * u + v * v <= r * r * S * S) near.push([u, v]);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const at = j * W + i;
        if (!from[at] || (from[at - 1] && from[at + 1] && from[at - W] && from[at + W])) continue;
        for (const [u, v] of near) if (i + u >= 0 && i + u < W && j + v >= 0 && j + v < W && !from[(j + v) * W + i + u]) out[(j + v) * W + i + u] = 1;
    }
    return out;
}

function cover({ op, twin, only, width, points }, keys) {
    const kind = op.toUpperCase(), mask = kind === "O" ? around(Uint8Array.from(keys, k => k && only.includes(String.fromCharCode(k)) ? 1 : 0), width) : new Uint8Array(W * W);
    if (kind === "P") fill(mask, points);
    if (kind === "B") fill(mask, smooth(points, true));
    if (kind === "E") fill(mask, oval(points[0], points[1], points[2]?.[0]));
    if (kind === "D") for (const [x, y] of points) for (let v = 0; v < S; v++) mask.fill(1, ((y + 1) * S + v) * W + (x + 1) * S, ((y + 1) * S + v) * W + (x + 2) * S);
    if (kind === "L" || kind === "C") {
        const path = kind === "C" ? smooth(points, false) : points;
        path.forEach(([x, y], i) => {
            fill(mask, oval([x, y], [width / 2, width / 2]));
            if (!i) return;
            const [a, b] = path[i - 1], len = Math.hypot(x - a, y - b) || 1, u = (y - b) / len * width / 2, v = (a - x) / len * width / 2;
            fill(mask, [[a + u, b + v], [x + u, y + v], [x - u, y - v], [a - u, b - v]]);
        });
    }
    if (twin) for (let j = 0; j < W; j++) for (let i = 0; i < W / 2; i++) { const a = j * W + i, b = j * W + W - 1 - i; mask[a] = mask[b] = mask[a] | mask[b]; }
    return mask;
}

const rgb = (hex) => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));

// 32x32 RGBA
export function render({ colors, shapes, edge }) {
    const keys = new Uint16Array(W * W), tint = new Uint32Array(W * W), outline = rgb(OUTLINE);
    for (const shape of shapes) {
        const { op, color, only } = shape, over = op === op.toLowerCase(), mask = cover(shape, keys), code = color === "." ? 0 : color.charCodeAt(0);
        const [r, g, b] = code ? rgb(colors[color]) : [0, 0, 0], alpha = code && colors[color].length === 9 ? parseInt(colors[color].slice(7), 16) / 255 : 1;
        for (let i = 0; i < mask.length; i++) {
            if (!mask[i] || ((over || alpha < 1) && !keys[i]) || (only && op.toUpperCase() !== "O" && !only.includes(String.fromCharCode(keys[i])))) continue;
            if (alpha === 1) { keys[i] = code; tint[i] = r << 16 | g << 8 | b; continue; }
            const now = tint[i], mix = (a, c) => Math.round(a + (c - a) * alpha);
            tint[i] = mix(now >> 16, r) << 16 | mix(now >> 8 & 255, g) << 8 | mix(now & 255, b);
        }
    }
    const rim = around(Uint8Array.from(keys, k => k ? 1 : 0), edge), size = N + 2, px = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const share = new Map();
        for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
            const at = (y * S + v) * W + x * S + u, c = keys[at] ? tint[at] : rim[at] ? outline[0] << 16 | outline[1] << 8 | outline[2] : -1;
            share.set(c, (share.get(c) ?? 0) + 1);
        }
        // 넓게 차지한 색에 무게를 더 줘서, 부드러우면서도 흐려지지 않게 섞습니다.
        const empty = (share.get(-1) ?? 0) / (S * S), sum = [0, 0, 0];
        let total = 0;
        for (const [c, n] of share) { if (c < 0) continue; const w = n ** SHARP; total += w; sum[0] += (c >> 16) * w; sum[1] += (c >> 8 & 255) * w; sum[2] += (c & 255) * w; }
        const alpha = Math.min(1, Math.max(0, (1 - empty - .1) / .8));
        if (total && alpha) px.set([...sum.map(v => Math.round(v / total)), Math.round(alpha * 255)], (y * size + x) * 4);
    }
    return { w: size, h: size, px };
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, "latin1"); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
export function png({ w, h, px }) {
    const head = Buffer.alloc(13), raw = Buffer.alloc((w * 4 + 1) * h);
    head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
    for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// 점 하나를 k칸으로 키웁니다.
const enlarge = ({ w, h, px }, k) => {
    const big = Buffer.alloc(w * k * h * k * 4);
    for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) { const at = (Math.floor(y / k) * w + Math.floor(x / k)) * 4; px.copy(big, (y * w * k + x) * 4, at, at + 4); }
    return { w: w * k, h: h * k, px: big };
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const out = process.argv[2] ?? path.join(here, "../TamaPoke.Web/wwwroot/badges"), list = parse(fs.readFileSync(path.join(here, "badges.txt"), "utf8"));
    for (const b of list) fs.writeFileSync(path.join(out, `${b.name}.png`), png(enlarge(render(b), SCALE)));
    console.log(`배지 ${list.length}개를 만들었습니다.`);
}
