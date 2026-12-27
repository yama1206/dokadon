"""ステージとモンスターの表（data/world.json など）の点検。まちがいがあれば場所を表示し、終了コード 1 で終わる。

  python tools/check-world.py

新しいステージ・モンスターを足した後、画面で試す前に必ず動かす。足し方は docs/hunter-3d/ADD_CONTENT.md。
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]; bad = []
read = lambda p: json.loads((ROOT/p).read_text(encoding='utf-8'))
W, KITS, MONDAN, WARDROBE = read('data/world.json'), read('data/move-kits.json'), read('data/mondan-materials.json'), read('img/3d/wardrobe/catalog.json')
moves_js, wild, hazards, kit = ((ROOT/p).read_text(encoding='utf-8') for p in ('boss-moves.js', 'wild-stages.js', 'field-hazards.js', 'field-map.js'))
materials = {**MONDAN['materials'], **W['materials']}; enemies = MONDAN['enemies']


def need(ok, text):
    if not ok: bad.append(text)


def model(kind, id, clips):
    name = 'boss' if kind == 'bosses' else 'mob'; path = ROOT/f'img/3d/{kind}/{id}/{name}.json'
    if not path.exists(): need(False, f'{id}：モデルがない（img/3d/{kind}/{id}/{name}.json）'); return
    doc = json.loads(path.read_text(encoding='utf-8')); need((path.parent/doc['skin']).exists(), f'{id}：{doc["skin"]} がない'); lost = set(clips)-set(doc['clips'])
    need(not lost, f'{id}：動きが足りない {sorted(lost)}（python tools/bosses/make.py --clips {id} で作り直せる）'); parts = {p['id'] for p in doc['parts']}
    for part in doc['parts']: need(not part['parent'] or part['parent'] in parts, f'{id}：骨 {part["id"]} の親 {part["parent"]} がない')


seen, wilds = {}, [s for s in W['stages'] if s['scene'] == 'field-wild.js']
for n, stage in enumerate(W['stages'], 1):
    key = stage['key']; need((ROOT/stage['scene']).exists(), f'ステージ{n} {key}：景色 {stage["scene"]} がない'); need(stage['bosses'] and stage['mobs'], f'ステージ{n} {key}：大型獣か小型獣が空')
    for id in stage['bosses']+stage['mobs']: need(id not in seen, f'{id} がステージ {seen.get(id)} と {key} の両方にいる'); seen[id] = key
    if stage in wilds:
        maps, looks = (re.split(rf'export const {name}\b', wild)[1].split('export const')[0] for name in ('WILD_MAPS', 'WILD_LOOKS'))
        for text, what in ((maps, '地図 WILD_MAPS'), (looks, '見た目 WILD_LOOKS')): need(re.search(rf'^\s*{key}:', text, re.M), f'ステージ{n} {key}：wild-stages.js に{what}がない')
        for pic in ('grass', 'dirt', 'cliff', 'stone', 'far'): need((ROOT/f'img/3d/stages/{key}/{pic}.webp').exists(), f'ステージ{n} {key}：絵 {pic}.webp がない')
        for id in stage['bosses']: need(id in W['bosses'], f'{id}：bosses に書かれていない')
        for id in stage['mobs']: need(id in W['mobs'], f'{id}：mobs に書かれていない')
for kind in set(re.findall(r"\{kind:'(\w+)', (?:at|areas|every)", wild)): need(re.search(rf'^\s+{kind}[(:]', hazards, re.M), f'仕掛け {kind} が field-hazards.js にない')

for id, b in W['bosses'].items():
    need(id in seen, f'大型獣 {id}：どのステージにもいない')
    for key in ('name', 'height', 'hp', 'windup', 'dashSpeed', 'damage', 'money'): need(key in b, f'大型獣 {id}：{key} がない')
    own = [m[0] for m in b.get('moves', [])]
    if own: need(len(own) == len(set(own)), f'大型獣 {id}：同じ技のひな形が2回ある'); [need(k in KITS, f'大型獣 {id}：技のひな形 {k} がない') for k in own]
    else: need(f'\n  {id}:[' in moves_js.replace('\r', ''), f'大型獣 {id}：moves がなく、boss-moves.js にも技がない')
    model('bosses', id, ['idle', 'walk', 'turn', 'run', 'cprep', 'brake', 'stomp', 'butt', 'roar', 'flinch', 'fall', 'defeat', *own])
    need(id in enemies or id in W['drops'], f'大型獣 {id}：落とす素材（drops）がない')
for id, m in W['mobs'].items():
    need(id in seen, f'小型獣 {id}：どのステージにもいない'); model('mobs', m['look'], ['idle', 'walk', 'wind', 'strike', 'dash', 'hit', 'die'])
    for key in ('hp', 'atk', 'def', 'ai', 'spd', 'r', 'h', 'wind', 'packSize', 'reward'): need(key in m, f'小型獣 {id}：{key} がない')
    need(m['packSize'][1] <= 3, f'小型獣 {id}：群れは3体まで（りょうさんの指定）'); need(m['ai'] in ('melee', 'dash', 'archer', 'hop', 'spore'), f'小型獣 {id}：動き方 {m["ai"]} は使えない')
    for mat in m['reward']: need(mat in materials, f'小型獣 {id}：素材 {mat} がない')
for n, stage in enumerate(W['stages'], 1): # どの狩場にも、小型2・中型2・大型3種以上（りょうさんの決定）
    here = stage['bosses']+stage['mobs']; medium = sum(id in W['medium'] for id in here); large = sum(id not in W['medium'] for id in stage['bosses'])
    for name, has, least in (('小型獣', len(here)-medium-large, 2), ('中型獣', medium, 2), ('大型獣', large, 3)): need(has >= least, f'ステージ{n} {stage["key"]}：{name}が{has}種（{least}種以上）')
for id in W['medium']: need(id in seen, f'中型獣 {id}：どのステージにもいない')
for id, g in W['guests'].items():
    need(id in W['medium'], f'途中で現れる中型獣 {id}：medium に書かれていない'); [need(key in g, f'途中で現れる中型獣 {id}：{key} がない') for key in ('atk', 'def', 'ai', 'spd', 'r', 'h', 'dash', 'reach', 'wind')]
for id, table in W['drops'].items(): [need(mat in materials, f'drops {id}：素材 {mat} がない') for mat in table]
for id, g in W['gear'].items():
    need(id in W['bosses'] and id in W['drops'], f'装備 {id}：bosses か drops にない'); need(len(W['drops'].get(id, {})) >= 3, f'装備 {id}：素材は3つ以上いる'); need(g['mobMaterial'] in materials, f'装備 {id}：素材 {g["mobMaterial"]} がない')
    [need(t in ('sword', 'greatsword', 'tachi', 'dual', 'hammer', 'lance', 'bow'), f'装備 {id}：武器の種類 {t} は使えない（空白で区切って書く）') for t in g['weapons'].split(' ')]
    look = g['look']; need(look in WARDROBE['sets'] or W['standIn'].get(look) in WARDROBE['sets'], f'装備 {id}：防具の3D {look} も代わり（standIn）もない')

print('\n'.join('NG '+b for b in bad) or f'OK：ステージ {len(W["stages"])}、表の大型獣 {len(W["bosses"])}、表の小型獣 {len(W["mobs"])}、技のひな形 {len(KITS)}')
sys.exit(bool(bad))
