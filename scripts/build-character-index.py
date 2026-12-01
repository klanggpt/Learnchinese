"""Build the optional graph lookup from Make Me a Hanzi dictionary.txt."""
import json
import sys
from pathlib import Path

arity = {op: 2 for op in "⿰⿱⿴⿵⿶⿷⿸⿹⿺⿻"} | {"⿲": 3, "⿳": 3}

def split_ids(ids):
    def end(i):
        children = arity.get(ids[i], 0)
        i += 1
        for _ in range(children):
            i = end(i)
        return i
    parts = []
    i = 1
    for _ in range(arity.get(ids[0], 0)):
        stop = end(i)
        part = ids[i:stop]
        parts.append(part if len(part) == 1 and part != "？" else "?")
        i = stop
    return "".join(parts)

index = {}
for line in Path(sys.argv[1]).read_text().splitlines():
    entry = json.loads(line)
    index[entry["character"]] = ["/".join(entry["pinyin"]), split_ids(entry["decomposition"])]
Path("dist/reference/characters.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n")
