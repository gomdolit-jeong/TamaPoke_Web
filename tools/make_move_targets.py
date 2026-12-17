"""PokéAPI 기술 대상(target) 데이터로 웹판 wwwroot/data/move_targets.json을 만듭니다.

디펜스 모드가 기술마다 사거리를 정할 때 씁니다. (DefenseRules.RangeFor)
공격 기술 중 '상대 하나(selected-pokemon)'가 아닌 것만 남깁니다. 없는 기술은 상대 하나로 봅니다.

출처: PokeAPI/pokeapi data/v2/csv/moves.csv, move_targets.csv (BSD-3-Clause)

사용법:
    python tools/make_move_targets.py <moves.csv> <move_targets.csv>
"""

import csv
import json
import sys
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent.parent / "TamaPoke.Web" / "wwwroot" / "data"

# PokéAPI 대상 이름 → 게임에서 쓰는 짧은 이름
TARGETS = {
    "all-opponents": "spread",        # 상대 전체 (열풍·눈보라·스톤샤워)
    "all-other-pokemon": "field",     # 자신 말고 모두 (지진·파도타기·방전·대폭발)
    "random-opponent": "rampage",     # 무작위 상대 (역린·난동·꽃잎댄스)
    "specific-move": "counter",       # 받은 기술에 반격 (카운터·미러코트)
    "user": "self",                   # 자기 자신 (참기 등)
}


def main() -> None:
    moves_csv, targets_csv = Path(sys.argv[1]), Path(sys.argv[2])
    target_names = {row["id"]: row["identifier"] for row in csv.DictReader(targets_csv.open(encoding="utf-8"))}
    ours = {m["Id"] for m in json.loads((OUTPUT / "moves.json").read_text(encoding="utf-8")) if m["Category"] != "Status"}

    result = {}
    for row in csv.DictReader(moves_csv.open(encoding="utf-8")):
        move_id = int(row["id"])
        name = TARGETS.get(target_names.get(row["target_id"], ""))
        if move_id in ours and name:
            result[str(move_id)] = name

    (OUTPUT / "move_targets.json").write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
    counts = {name: list(result.values()).count(name) for name in TARGETS.values()}
    print(f"move_targets {len(result)} {counts}")


if __name__ == "__main__":
    main()
