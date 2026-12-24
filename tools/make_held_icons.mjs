// 지닌 물건 아이콘(wwwroot/ui/held_items.png)을 만듭니다. 원작 그림을 쓰지 않고 직접 찍은 도트입니다.
// 한 칸은 12x12점이고 그림은 가운데 10x10점입니다. 칸 순서는 Game/HeldItems.cs의 Ids와 같아야 합니다.
// 쓰는 법: node tools/make_held_icons.mjs
import zlib from "node:zlib";
import fs from "node:fs";

const COLORS = {
    k: "#2b2b36", w: "#ffffff", g: "#b0bec5", G: "#607d8b", D: "#455a64",
    r: "#e53935", R: "#a51f1f", p: "#f48fb1", y: "#ffd54f", Y: "#e09a1a", o: "#f57c00", O: "#bf5600",
    c: "#c9f0f7", C: "#4fb6d3", n: "#66a85a", N: "#3f7a3a", m: "#795548", t: "#ead2a8", T: "#b08a5a",
};

const ICONS = {
    leftovers: `
....mnn...
..r.mn.r..
.rrrrrrrr.
rrwwwwwwrR
..wwkkwt..
...wkkt...
...wwwt...
..wwwwwt..
.rrrrrrRR.
..RRRRRR..`,
    focusSash: `
..........
.rrr..rrr.
rrwrkkrrrr
rrrkrrkrRR
.rrkrrkRR.
...krRk...
..rrkkrr..
.rrr..rrr.
.rR....rR.
.R......R.`,
    assaultVest: `
.kk....kk.
knnk..knnk
knnnkknnnk
.knnnnnnk.
.kNnnnnNk.
.knyynyyk.
.knyynyyk.
.kNnnnnNk.
.knnnnNNk.
..kkkkkk..`,
    rockyHelmet: `
...k..k...
..kTkkTk..
k.kTTTTk.k
TkTtttTTkT
kTtwttTTTk
kTtttTTTTk
kTTTTTTTTk
kkkkkkkkkk
kGgGGGGGDk
.kkkkkkkk.`,
    muscleBand: `
..........
..oooooo..
.owwooooO.
ooookkkoOO
oOk....kOO
.oOkkkkOO.
..ooooOOk.
....kkoOok
.....oOkoO
.....O..kO`,
    wiseGlasses: `
..........
k........k
k........k
kkkkkkkkkk
kwcckkwcck
kwcckkwcck
kccCkkccCk
.kkk..kkk.
..........
..........`,
    expertBelt: `
..........
..........
kkkkkkkkkk
kGGGkkGGGk
kkkkGGkkkk
...kGGk...
..kkkkkk..
.kGk..kGk.
.kyk..kyk.
..kk..kk..`,
    scopeLens: `
...kkkk...
..kcrrck..
.kwcrrcck.
kwccrrccCk
krrrkkrrrk
krrrkkrrrk
kccCrrCCCk
.kccrrCCk.
..kcrrCk..
...kkkk...`,
    quickClaw: `
.......kkk
.....kkwwk
....kwwwk.
...kwwwgk.
..kwwwgk..
..kwwggk..
.kwwggk...
.krrrk....
krrRRk....
kkkkk.....`,
    wideLens: `
..kkkkk...
.kccccck..
kcwwccCCk.
kcwccccCk.
kccccccCk.
kcccccCCk.
.kCCCCCk..
..kkkkkkk.
.......kmk
........kk`,
    ironBall: `
......ggg.
.....g..g.
...kkkk.g.
..kDDDkk..
.kDwGDDkk.
.kDGDDDDk.
.kDDDDDkk.
.kDDDDkkk.
..kkkkkk..
...kkkk...`,
    luckyEgg: `
...TTTT...
..TwwwwT..
.TwwwwwtT.
.TwpwpwtT.
TwpppppwtT
TwwpppwwtT
TwwwpwwttT
.TwwwwttT.
..TttttT..
...TTTT...`,
    kingsRock: `
..........
.y..yy..y.
.yy.yy.yy.
.yyyyyyYY.
.kkkkkkkk.
kGgwggGGDk
kGgggGGGDk
kGGGGGGDDk
.kGGGDDDk.
..kkkkkk..`,
    lightClay: `
....y.....
.y......y.
...kkkk...
..kwyyyk..
.kwyyyyYk.
.kyyyyYYk.
kyyyyyyYYk
.kYYYYYYk.
y.kkkkkk.y
..........`,
};

const CELL = 12, names = Object.keys(ICONS), w = CELL * names.length, h = CELL, px = Buffer.alloc(w * h * 4);
names.forEach((name, i) => {
    const rows = ICONS[name].trim().split("\n");
    if (rows.length !== 10 || rows.some(r => r.length !== 10)) throw new Error(`${name}: 10x10이 아님 (${rows.map(r => r.length)})`);
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === ".") return;
        const c = COLORS[ch];
        if (!c) throw new Error(`${name}: 없는 색 ${ch}`);
        px.set([1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)).concat(255), ((y + 1) * w + i * CELL + x + 1) * 4);
    }));
});

// PNG로 저장 (RGBA, 줄 필터 없음)
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    data.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
};
const raw = Buffer.alloc((w * 4 + 1) * h), head = Buffer.alloc(13);
for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
head.writeUInt32BE(w, 0);
head.writeUInt32BE(h, 4);
head.set([8, 6], 8);
const file = new URL("../TamaPoke.Web/wwwroot/ui/held_items.png", import.meta.url);
fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
console.log(`${names.length}개: ${names.join(", ")} (${w}x${h}점)`);
