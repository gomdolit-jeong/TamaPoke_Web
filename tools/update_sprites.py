"""SpriteCollab에 새로 올라온 포켓몬 그림을 검사해서 게임에 넣습니다.

게임은 스프라이트 저장소의 특정 커밋에 고정되어 있습니다. 이 스크립트는 그 커밋과 최신 커밋의 파일 목록을 비교해서,
새 포켓몬이나 새 모습, 고쳐진 그림이 있으면 검사한 뒤 고정 커밋과 게임 데이터를 고칩니다.

- 지금 쓰는 그림이 사라졌거나 깨졌거나 움직임이 줄었으면, 아무것도 바꾸지 않고 이유를 알립니다.
- 새로 넣을 그림에 문제가 있으면 그것만 빼고 넣습니다.
- 모습 목록은 더하기만 합니다. 이미 그 모습을 가진 사람이 있어서, 원본이 잠시 미완성으로 표시해도 빼지 않습니다.

사용법:
    python tools/update_sprites.py                   (비교와 검사만 하고 아무것도 바꾸지 않음)
    python tools/update_sprites.py --apply           (고정 커밋과 게임 데이터까지 고침)
    python tools/update_sprites.py --commit <커밋>   (최신 대신 이 커밋과 비교)
    python tools/update_sprites.py --out <폴더>      (커밋 메시지와 알림 글을 이 폴더에 저장)

매주 GitHub Actions(.github/workflows/check-sprites.yml)가 --apply --out으로 실행하고, 결과를 GITHUB_OUTPUT으로 넘깁니다.
    status=updated (넣음), blocked (문제가 있어 멈춤), none (바뀐 것 없음)
    later=true     (게임이 아직 모르는 번호의 포켓몬 그림이 나옴)
"""

import argparse
import http.client
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from make_form_data import collect

ROOT = Path(__file__).resolve().parent.parent
LOADER = ROOT / "TamaPoke.Web" / "Sprites" / "SpriteLoader.cs"
PINNED_FILES = [LOADER, ROOT / "tools" / "make_pokemon_data.py"]  # 고정 커밋이 적힌 파일
POKEMON = ROOT / "TamaPoke.Web" / "wwwroot" / "data" / "pokemon.json"
FORMS = ROOT / "TamaPoke.Web" / "wwwroot" / "data" / "forms.json"
REPO = "PMDCollab/SpriteCollab"
GIT_URL = f"https://github.com/{REPO}.git"
LAST_ID = 1025  # 게임에 이름, 능력치, 기술이 있는 마지막 번호
IDLE = 7  # 서 있는 움직임의 번호 (PokemonAnim.IDLE)
MAX_LISTED = 100  # 알림 글이 너무 길어지지 않게 합니다.

FORM_WORDS = {"Shiny": "이로치", "Female": "암컷", "Male": "수컷", "Alola": "알로라", "Galar": "가라르",
              "Hisui": "히스이", "Paldea": "팔데아", "Mega": "메가", "Primal": "원시", "Gigantamax": "거다이맥스"}

Files = dict[str, dict[str, str]]  # {"sprite/0025": {"Idle-Anim.png": 내용 번호}}


# --- 원본 저장소 읽기 ---

def pinned_commit() -> str:
    match = re.search(rf"{REPO}/([0-9a-f]{{40}})", LOADER.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit("SpriteLoader.cs에서 고정 커밋을 찾지 못했습니다.")
    return match.group(1)


def git(*args: str) -> str:
    done = subprocess.run(["git", *args], capture_output=True, encoding="utf-8")
    if done.returncode != 0:
        raise SystemExit(f"git {' '.join(args)} 실패: {done.stderr.strip()}")
    return done.stdout


def latest_commit() -> str:
    return git("ls-remote", GIT_URL, "refs/heads/master").split()[0]


# 그림은 받지 않고 커밋별 파일 목록만 받습니다. (6 MB쯤)
def list_files(commits: list[str]) -> list[Files]:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        git("init", "-q", folder)
        git("-C", folder, "remote", "add", "origin", GIT_URL)
        git("-C", folder, "fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", *commits)
        result = []
        for commit in commits:
            files: Files = {}
            for line in git("-C", folder, "ls-tree", "-r", commit, "sprite", "portrait").splitlines():
                info, path = line.split("\t")
                parent, name = path.rsplit("/", 1)
                if name.endswith((".png", ".xml")):  # 제작자 명단(credits.txt)만 바뀐 것은 고쳐진 그림이 아닙니다.
                    files.setdefault(parent, {})[name] = info.split()[2]
            result.append(files)
        return result


def read(commit: str, path: str, head_only: bool = False) -> bytes:
    headers = {"User-Agent": "sprite-update-check"}
    if head_only:
        headers["Range"] = "bytes=0-32"  # PNG의 크기는 앞 33바이트 안에 있습니다.
    request = urllib.request.Request(f"https://raw.githubusercontent.com/{REPO}/{commit}/{path}", headers=headers)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except (OSError, http.client.HTTPException):
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)
    raise AssertionError


# --- 검사 ---

# AnimData.xml에서 게임이 쓰는 움직임을 읽습니다. (SpriteLoader.LoadAnimDataAsync와 같은 규칙)
# {번호: (그림 이름, 칸 너비, 칸 높이, 장면 수)}
def read_motions(commit: str, path: str) -> dict[int, tuple[str, int, int, int]]:
    anims = ET.fromstring(read(commit, f"sprite/{path}/AnimData.xml")).findall(".//Anim")
    by_name = {anim.findtext("Name"): anim for anim in reversed(anims)}
    motions = {}
    for anim in anims:
        index = (anim.findtext("Index") or "").strip()
        if not index.isdigit():
            continue
        name = anim.findtext("CopyOf") or anim.findtext("Name") or ""  # CopyOf는 다른 움직임의 그림을 그대로 씁니다.
        source = by_name.get(name)
        if source is None or not re.fullmatch(r"\w+", name, re.ASCII):  # 이름은 주소와 알림 글에 들어가므로 정해진 글자만 받습니다.
            raise ValueError(name)
        motions[int(index)] = (name, int(source.findtext("FrameWidth") or 0), int(source.findtext("FrameHeight") or 0),
                               len(source.findall("Durations/Duration")))
    return motions


# 그림 하나를 검사해서 문제가 있으면 이유를, 없으면 빈 글을 돌려줍니다.
# before: 지금 쓰는 그림이면 고정 커밋. 그때 있던 움직임이 빠졌는지도 봅니다.
def find_problem(commit: str, files: Files, path: str, before: str | None = None) -> str:
    names = files.get(f"sprite/{path}", {})
    if "AnimData.xml" not in names:
        return "그림이 사라짐" if before else "그림이 없음"
    try:
        motions = read_motions(commit, path)
        lost = read_motions(before, path).keys() - motions.keys() if before else []
    except (ET.ParseError, ValueError):
        return "AnimData.xml을 읽을 수 없음"
    if lost:
        return f"움직임 {len(lost)}개가 빠짐"
    if IDLE not in motions:
        return "서 있는 움직임이 없음"

    # 가로는 장면 수, 세로는 한 방향이나 여덟 방향이어야 합니다.
    for name, width, height, frames in sorted(set(motions.values())):
        image = f"{name}-Anim.png"
        if image not in names:
            return f"{image} 없음"
        head = read(commit, f"sprite/{path}/{image}", head_only=True)
        size = struct.unpack(">II", head[16:24]) if head.startswith(b"\x89PNG\r\n\x1a\n") else None
        if min(width, height, frames) <= 0 or size not in ((width * frames, height), (width * frames, height * 8)):
            return f"{image} 크기가 칸과 맞지 않음"
    return ""


# 쓰는 그림에서 달라진 점을 말로 씁니다. 같으면 빈 글입니다.
def describe_change(old: Files, new: Files, path: str) -> str:
    def count(kind: str, ending: str) -> tuple[int, int]:
        before, after = old.get(f"{kind}/{path}", {}), new.get(f"{kind}/{path}", {})
        names = [name for name in after if name.endswith(ending)]
        return sum(name not in before for name in names), sum(name in before and before[name] != after[name] for name in names)

    parts = []
    for label, kind, ending, other in (("움직임", "sprite", "-Anim.png", "시간이나 위치 고침"), ("얼굴 그림", "portrait", ".png", "정리")):
        if old.get(f"{kind}/{path}", {}) == new.get(f"{kind}/{path}", {}):
            continue
        added, redrawn = count(kind, ending)
        texts = [f"{number}개 {verb}" for number, verb in ((added, "추가"), (redrawn, "고침")) if number]
        parts.append(f"{label} {', '.join(texts) or other}")
    return ", ".join(parts)


# --- 비교 ---

class Update:
    def __init__(self, pinned: str, latest: str):
        self.pinned, self.latest = pinned, latest
        self.pokemon = json.loads(POKEMON.read_text(encoding="utf-8"))
        self.forms = json.loads(FORMS.read_text(encoding="utf-8"))
        self.names = {p["Id"]: p.get("DisplayName") or p.get("NameEn") or "" for p in self.pokemon}
        self.new_species: list[int] = []
        self.new_forms: list[tuple[int, str, str]] = []  # (번호, 모습, 폴더)
        self.changed: list[str] = []   # 고쳐진 그림
        self.problems: list[str] = []  # 지금 쓰는 그림의 문제 (있으면 아무것도 넣지 않음)
        self.skipped: list[str] = []   # 문제가 있어서 뺀 새 그림
        self.later: list[int] = []     # 게임이 아직 모르는 번호
        if pinned != latest:
            self.compare()

    def label(self, species: int, form: str = "") -> str:
        words = " ".join(FORM_WORDS.get(word, word) for word in re.sub(r"[^A-Za-z0-9_-]", "?", form).split("_"))
        return f"{species} {self.names.get(species, '')}" + (f" ({words})" if words else "")

    def compare(self) -> None:
        old, new = list_files([self.pinned, self.latest])
        tracker = {int(key): node for key, node in json.loads(read(self.latest, "tracker.json")).items() if key.isdigit()}
        self.later = sorted(key for key, node in tracker.items() if key > LAST_ID and "Idle" in node.get("sprite_files", {}))

        # 지금 쓰는 그림: 파일이 달라진 것만 검사합니다.
        used = [(p["Id"], "", f"{p['Id']:04d}") for p in self.pokemon if p.get("HasSprite")]
        used += [(int(species), form, path) for species, forms in self.forms.items() for form, path in forms.items()]
        latest_forms: dict[int, dict[str, str]] = {}
        for species, node in tracker.items():
            collect(node, [f"{species:04d}"], [], latest_forms.setdefault(species, {}))
        touched = []
        for species, form, path in used:
            change = describe_change(old, new, path)
            if change and self.form_at(tracker, path) != form:
                self.problems.append(f"{self.label(species, form)}: 원본에서 폴더({path})가 다른 모습으로 바뀜")
            elif change:
                touched.append((self.label(species, form), path, change))

        # 새 포켓몬과 새 모습: 원본이 다 그렸다고 표시한 것만 넣습니다.
        fresh = [(p["Id"], "", f"{p['Id']:04d}") for p in self.pokemon
                 if not p.get("HasSprite") and tracker.get(p["Id"], {}).get("sprite_complete", 0) > 0]
        used_paths = {path for _, _, path in used}
        fresh += [(species, form, path) for species, forms in latest_forms.items() if 1 <= species <= LAST_ID
                  for form, path in forms.items() if form not in self.forms.get(str(species), {}) and path not in used_paths]

        # 새 모습의 이름과 폴더는 게임 데이터에 들어가므로 정해진 글자만 받습니다.
        def check_fresh(item: tuple[int, str, str]) -> str:
            if not re.fullmatch(r"[A-Za-z0-9_-]*", item[1]) or not re.fullmatch(r"\d{4}(/\d{4})*", item[2]):
                return "모습 이름에 쓸 수 없는 글자가 있음"
            return find_problem(self.latest, new, item[2])

        with ThreadPoolExecutor(16) as pool:
            for (label, path, change), problem in zip(touched, pool.map(lambda item: find_problem(self.latest, new, item[1], self.pinned), touched)):
                if not problem and "Normal.png" in old.get(f"portrait/{path}", {}) and "Normal.png" not in new.get(f"portrait/{path}", {}):
                    problem = "기본 얼굴 그림이 사라짐"
                (self.problems if problem else self.changed).append(f"{label}: {problem or change}")
            for (species, form, path), problem in zip(fresh, pool.map(check_fresh, fresh)):
                if problem:
                    self.skipped.append(f"{self.label(species, form)}: {problem}")
                elif form:
                    self.new_forms.append((species, form, path))
                else:
                    self.new_species.append(species)

    # 원본에서 이 폴더에 붙은 모습 이름 (폴더가 없으면 None)
    @staticmethod
    def form_at(tracker: dict[int, dict], path: str) -> str | None:
        key, *children = path.split("/")
        node, names = tracker.get(int(key)), []
        for child in children:
            node = (node or {}).get("subgroups", {}).get(child)
            names.append(((node or {}).get("name") or "").replace(" ", "_"))
        return None if node is None else "_".join(name for name in names if name)

    @property
    def status(self) -> str:
        if self.problems:
            return "blocked"
        return "updated" if self.new_species or self.new_forms or self.changed else "none"

    # --- 게임에 넣기 ---

    def apply(self) -> None:
        for file in PINNED_FILES:
            data = file.read_bytes()
            assert self.pinned.encode() in data, file
            file.write_bytes(data.replace(self.pinned.encode(), self.latest.encode()))
        for entry in self.pokemon:
            if entry["Id"] in self.new_species:
                entry["HasSprite"] = True
        for species, form, path in self.new_forms:
            self.forms.setdefault(str(species), {})[form] = path
        self.forms = dict(sorted(self.forms.items(), key=lambda item: int(item[0])))
        for file, data in ((POKEMON, self.pokemon), (FORMS, self.forms)):
            file.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # --- 알림 글 ---

    def sections(self) -> list[tuple[str, list[str]]]:
        return [("새 포켓몬", [self.label(species) for species in self.new_species]),
                ("새 모습", [self.label(species, form) for species, form, _ in self.new_forms]),
                ("고쳐진 그림", self.changed),
                ("문제가 있어서 뺀 그림", self.skipped)]

    def report(self) -> str:
        parts = {
            "updated": ["새로 올라온 포켓몬 그림을 검사해서 게임에 넣었어요. 게임을 켜 둔 사람은 새로고침해야 보여요."],
            "blocked": ["새로 올라온 그림을 넣으려다 멈췄어요. 지금 쓰는 그림에 문제가 생겨서, 게임은 예전 그림 그대로예요.",
                        "다음 주에 다시 확인해서 원본이 고쳐져 있으면 저절로 들어가요.",
                        "## 문제가 생긴 그림", listed(self.problems), "아래 그림은 넣지 않고 기다리는 중이에요."],
            "none": ["새로 넣을 그림이 없어요."],
        }[self.status]
        for title, items in self.sections():
            if items:
                parts += [f"## {title}", listed(items)]
        parts.append(f"원본: [{self.pinned[:7]} → {self.latest[:7]}](https://github.com/{REPO}/compare/{self.pinned}...{self.latest})")
        return "\n\n".join(parts) + "\n"

    # 새로 넣은 것의 이름. 새로 넣은 것이 없으면 고쳐진 것의 이름입니다.
    def headline(self) -> tuple[str, str]:
        added = [self.label(species) for species in self.new_species] + [self.label(species, form) for species, form, _ in self.new_forms]
        names = [label.split(" ", 1)[1] for label in added or [line.split(": ")[0] for line in self.changed]]
        return ", ".join(names[:3]) + (f" 외 {len(names) - 3}개" if len(names) > 3 else ""), "추가" if added else "그림 고침"

    def commit_message(self) -> str:
        names, verb = self.headline()
        parts = [f"스프라이트: {names} {verb}, SpriteCollab 최신 커밋({self.latest[:7]})으로 올림"]
        parts += [f"{title}\n{listed(items)}" for title, items in self.sections() if items]
        parts.append("매주 도는 GitHub Actions가 검사하고 넣은 커밋입니다. (tools/update_sprites.py)")
        return "\n\n".join(parts) + "\n"


def listed(items: list[str]) -> str:
    more = [f"- 외 {len(items) - MAX_LISTED}개"] if len(items) > MAX_LISTED else []
    return "\n".join([f"- {item}" for item in items[:MAX_LISTED]] + more)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="고정 커밋과 게임 데이터를 고칩니다")
    parser.add_argument("--commit", help="최신 대신 비교할 원본 커밋 (40자리)")
    parser.add_argument("--out", type=Path, help="커밋 메시지와 알림 글을 저장할 폴더")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    update = Update(pinned_commit(), args.commit or latest_commit())
    print(f"고정 커밋 {update.pinned}\n비교 커밋 {update.latest}\n결과 {update.status}\n")
    print(update.report())

    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
        (args.out / "report.md").write_text(update.report(), encoding="utf-8")
        (args.out / "later.md").write_text(
            f"원본 저장소에 {LAST_ID}번 뒤의 포켓몬 그림이 올라왔어요: {', '.join(map(str, update.later[:MAX_LISTED]))}\n\n"
            "게임에 넣으려면 이름, 능력치, 기술 데이터와 저장 규칙(firestore.rules)도 함께 늘려야 해서 자동으로 넣지 않았어요.\n", encoding="utf-8")
        if update.status == "updated":
            names, verb = update.headline()
            (args.out / "title.txt").write_text(f"포켓몬 그림을 {'새로 넣었어요' if verb == '추가' else '고쳤어요'}: {names}\n", encoding="utf-8")
            (args.out / "commit.txt").write_text(update.commit_message(), encoding="utf-8")

    if args.apply and update.status == "updated":
        update.apply()

    for name, text in (("GITHUB_OUTPUT", f"status={update.status}\nlater={'true' if update.later else 'false'}\n"),
                       ("GITHUB_STEP_SUMMARY", update.report())):
        if output := os.environ.get(name):
            with open(output, "a", encoding="utf-8") as file:
                file.write(text)


if __name__ == "__main__":
    main()
