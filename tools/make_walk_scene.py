# 산책 화면(2.5D 풍경)의 먼 배경을 코드로 그립니다. 외부 라이브러리가 필요 없습니다.
#   wwwroot/walk/mountains.png, hills.png, cliff.png, clouds.png  가로로 이어지는 띠
#   나무, 꽃, 바위와 풀밭은 make_walk_art.mjs가 만듭니다.
# 실행: python tools/make_walk_scene.py
import math
import random
import struct
import zlib
from pathlib import Path

OUTPUT_DIR = Path(__file__).parent.parent / "TamaPoke.Web" / "wwwroot" / "walk"


class Canvas:
    def __init__(self, width, height):
        self.width, self.height = width, height
        self.pixels = [[(0, 0, 0, 0)] * width for _ in range(height)]

    def put(self, x, y, color, wrap_x=False):
        if wrap_x:
            x %= self.width
        if 0 <= x < self.width and 0 <= y < self.height:
            self.pixels[y][x] = tuple(color) + (255,) if len(color) == 3 else tuple(color)

    def save(self, name):
        def chunk(kind, data):
            return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

        raw = b"".join(b"\x00" + bytes(v for p in row for v in p) for row in self.pixels)
        path = OUTPUT_DIR / f"{name}.png"
        path.write_bytes(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", self.width, self.height, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b"")
        )
        print(f"{name}.png {self.width}x{self.height} {path.stat().st_size} bytes")


# 왼쪽 위에서 빛이 오는 공 하나. 겹쳐 그리면 먼 숲이나 구름이 됩니다.
def ball(canvas, cx, cy, radius, palette, grain=0.16, wrap_x=False):
    r = int(radius) + 1
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy + random.uniform(-radius, radius) * 0.6 > radius * radius:
                continue
            light = (-dx * 0.55 - dy * 0.85) / max(radius, 1) + random.uniform(-grain, grain)
            index = 0 if light > 0.45 else 1 if light > -0.05 else 2 if light > -0.55 else 3
            canvas.put(int(cx + dx), int(cy + dy), palette[index], wrap_x)


# 띠의 굴곡. 모두 sin의 정수 주기라 끝과 처음이 맞습니다.
def wave(x, width, *terms):
    return sum(amp * math.sin(math.tau * cycles * x / width + phase) for amp, cycles, phase in terms)


def mountains():
    width, height = 480, 90
    canvas = Canvas(width, height)
    light, mid, shade, snow = (150, 186, 214), (126, 164, 202), (104, 142, 184), (236, 244, 250)
    peaks = [(40, 62), (120, 42), (205, 70), (290, 48), (370, 74), (445, 40)]

    def ridge(x):
        best = height
        for px, h in peaks:
            d = min(abs(x - px), width - abs(x - px))
            best = min(best, height - h + d * 0.85)
        return best + wave(x, width, (2, 13, 0.4), (1.2, 29, 1.2))

    for x in range(width):
        top = ridge(x)
        slope = ridge(x + 2) - ridge(x - 2)
        for y in range(max(int(top), 0), height):
            color = light if slope > 0.5 else shade if slope < -0.5 else mid
            if y < top + 6 + wave(x, width, (2, 31, 0)) and top < height - 54:
                color = snow
            elif y > height - 22 and (x + y) % 2 == 0:
                color = shade
            canvas.put(x, y, color)
    canvas.save("mountains")


def hills():
    width, height = 480, 70
    canvas = Canvas(width, height)
    palette = [(120, 186, 104), (94, 164, 94), (74, 142, 88), (58, 120, 82)]

    def top(x):
        return 30 + wave(x, width, (11, 2, 0.8), (6, 3, 2.1), (2, 11, 0.2))

    for x in range(width):
        t = top(x)
        for y in range(int(t), height):
            depth = (y - t) / 40 + random.uniform(-0.08, 0.08)
            canvas.put(x, y, palette[min(int(depth * 4), 3)])
    # 멀리 보이는 나무 숲
    for _ in range(46):
        x = random.randrange(width)
        y = int(top(x)) + random.randint(-1, 6)
        ball(canvas, x, y, random.uniform(3.2, 6), [(96, 164, 92), (72, 142, 86), (56, 120, 80), (44, 100, 74)], 0.15, wrap_x=True)
    canvas.save("hills")


def cliff():
    width, height = 480, 64
    canvas = Canvas(width, height)
    stones = [(216, 192, 150), (200, 174, 132), (182, 154, 114), (160, 132, 96)]
    mortar = (128, 102, 76)
    grass = [(150, 216, 98), (126, 200, 80), (100, 176, 70)]
    ground = (126, 200, 80)

    def top(x):
        return 13 + wave(x, width, (6, 2, 0.5), (3, 5, 1.9), (1.2, 17, 0.7))

    def bottom(x):
        return 52 + wave(x, width, (4, 3, 2.4), (2, 7, 0.3), (1, 23, 1.1))

    row_height = 6
    brick_width = 40
    for x in range(width):
        t, b = top(x), bottom(x)
        for y in range(int(t), height):
            if y >= b:
                canvas.put(x, y, ground)
                continue
            # 절벽의 굴곡을 따라 벽돌 줄이 휘어집니다.
            row_y = y - t * 0.55
            row = int(row_y // row_height)
            brick = int((x + row * 17 + 480) // brick_width)
            random.seed(row * 1009 + brick % (width // brick_width))
            tone = random.choice([0, 1, 1, 2, 2, 3])
            random.seed(x * 7919 + y * 104729)
            in_row = row_y % row_height
            # 세로 틈은 줄의 일부에만 짧게 넣어 벽돌처럼 보이지 않게 합니다.
            at_edge = in_row < 1 or ((x + row * 8 + 480) % brick_width == 0 and in_row < 3)
            if at_edge:
                color = mortar
            else:
                color = stones[min(tone + (1 if in_row > row_height - 2 else 0), 3)]
            # 위쪽은 해가 비쳐 밝고, 밑동은 어둡습니다.
            if y > b - 6 and (x + y) % 2 == 0:
                color = stones[3] if not at_edge else mortar
            canvas.put(x, y, color)
        # 위쪽 잔디 턱 (들쭉날쭉 늘어짐)
        lip = 4 + (x * 13 % 7 == 0) * 3 + (x * 5 % 11 == 0) * 2
        for i in range(int(lip)):
            canvas.put(x, int(t) + i, grass[0] if i == 0 else grass[1] if i < lip - 1 else grass[2])
        # 땅과 만나는 곳의 풀
        grow = 2 + (x * 3 % 5 == 0) * 2 + (x * 7 % 13 == 0) * 2
        for i in range(int(grow)):
            canvas.put(x, int(b) - i, ground if i < grow - 1 else grass[2])
    random.seed(11)
    canvas.save("cliff")


def clouds():
    width, height = 640, 90
    canvas = Canvas(width, height)
    palette = [(255, 255, 255), (246, 251, 255), (226, 240, 250), (204, 226, 242)]
    for cx, cy, scale in [(70, 30, 1.0), (250, 52, 0.7), (400, 24, 1.2), (570, 58, 0.8)]:
        for dx, r in [(-26, 8), (-14, 12), (0, 15), (15, 12), (28, 8)]:
            ball(canvas, cx + dx * scale, cy, r * scale, palette, 0.08)
        for x in range(int(cx - 38 * scale), int(cx + 38 * scale)):  # 바닥은 납작하게
            for y in range(int(cy + 7 * scale), height):
                canvas.put(x, y, (0, 0, 0, 0))
    canvas.save("clouds")


OUTPUT_DIR.mkdir(exist_ok=True)
random.seed(11)
random.getrandbits(32 * 13856)  # 예전에 이 자리에서 그리던 나무와 꽃만큼 난수를 건너뜁니다. (지금과 똑같은 언덕이 나오게)
mountains()
hills()
cliff()
clouds()
