"""Run from the repo root with the path to Kaggle BGG Data Full v3 game.csv.
Keep the source CSV outside the site. Only emit the selected BGG IDs and
averageweight in hundredths. Do not import ratings, artwork or descriptions.
"""
import csv
import json
import subprocess
import sys
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

# The original local IDs are also the keys of existing shared covers.
# Match editions by hand rather than changing those keys or guessing by title.
# The separate 破曉 expansion has no verified standalone weight.
BASE = dict(row.split() for row in """
avalon 128882
azul 230802
mars 167791
spy 67919
werewolf 25821
mansions 205059
betrayal 358504
architects 236457
mascarade 356907
chalice 128425
catan 13
carcassonne 822
splendor 148228
ticket 9209
wingspan 266192
ark 342942
dixit 39856
citadels 205398
wonders 316377
agricola 200680
loveletter 277085
saboteur 9220
camel 260605
unlock 213460
rummikub 811
nimmt 432
uno 2223
codenames 178900
codenames-duet 224037
codenames-pictures 198773
lost-ruins-of-arnak 312484
galaxy-trucker 336794
through-the-ages-a-new-story-of-civilization 182028
seti-search-for-extraterrestrial-intelligence 418059
puerto-rico 3076
puerto-rico-1897 367272
stone 34635
tokyo 70323
hanabi 98778
burgundy 84876
root 237182
crew 284083
heat 366013
patchwork 163412
quacks 244521
dominion 209418
mysterium 181304
pandemic 30549
duel 173346
mind 244992
bohnanza 11
cascade 295947
justone 254640
dune 316554
everdell 199792
brass 224517
""".strip().splitlines())

def build(source):
    raw = subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {rankedGames} from './meetings/bgg-games.mjs';"
        "import {additions} from './meetings/community-games.mjs';"
        "import {taiwanGames} from './meetings/taiwan-games.mjs';"
        "const extras=[...additions.map(g=>g[2]),...taiwanGames.map(g=>g.bgg)];"
        "console.log(JSON.stringify([rankedGames.map(g=>g.bgg),extras.filter(Boolean)]))"
    ], encoding='utf-8')
    ranked, supplemental = json.loads(raw)
    numbers = [int(i) for i in BASE.values()] + ranked + supplemental
    wanted = set(numbers)
    if len(numbers) != len(wanted):
        raise ValueError("Duplicate BGG game ID")
    weights = {}
    unrated = set()
    csv.field_size_limit(2000000)
    with open(source, 'r', newline='', encoding='utf-8-sig') as file:
        for row in csv.DictReader(file):
            gid = int(row['id_bgg'])
            if gid not in wanted:
                continue
            if gid in supplemental and not int(row['numweights'] or 0):
                unrated.add(gid)
                continue
            if gid in weights or not row['averageweight'] or int(row['numweights'] or 0) < 1:
                raise ValueError(f'Bad or duplicate weight for BGG {gid}')
            value = Decimal(row['averageweight'])
            if not Decimal(1) <= value <= Decimal(5):
                raise ValueError(f'Weight outside BGG scale for {gid}')
            weights[gid] = int((value * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    missing = wanted - weights.keys() - unrated
    if missing:
        raise ValueError(f'Missing BGG records: {missing}')
    entries = [f'{key}:{weights[key]}' for key in sorted(weights)]
    lines = [
        '// Extracted BGG community averageweight (hundredths), selected and rounded.',
        '// BoardGameGeek contributors, via Sylvain Ballerini, BGG Data Full v3, 2026-09-22.',
        '// https://www.kaggle.com/datasets/sylvainballerini/bgg-data-full/versions/3',
        '// This data subset is CC BY-NC-SA 4.0 https://creativecommons.org/licenses/by-nc-sa/4.0/',
        '// Rebuild with tests/meetings/build-weights.py',
        'const editions=Object.freeze({',
        *[f" '{name}':{number}," for name, number in BASE.items()],
        '});',
        'const ratings=Object.freeze({',
        *[' '+','.join(entries[i:i+10])+',' for i in range(0,len(entries),10)],
        '});',
        'export const edition=id=>Object.hasOwn(editions,id)?editions[id]:null;',
        'export const weightFor=bgg=>Object.hasOwn(ratings,bgg)?ratings[bgg]:null;',
    ]
    return '\n'.join(lines)+'\n'

if __name__ == '__main__':
    target = Path('meetings/bgg-weights.mjs')
    generated = build(sys.argv[1])
    if '--check' in sys.argv:
        if generated != target.read_text(encoding='utf-8'):
            raise ValueError('The weight index is out of date.')
    else:
        target.write_text(generated, encoding='utf-8', newline='\n')
