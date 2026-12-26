"""install.py SET ... : copy near models into the wardrobe, bake the distant ones, add catalog entries"""
import sys,json,shutil,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
R=Path('../..');W=R/'img/3d/wardrobe';BL='C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
LABEL=dict(mole='土竜',centipede='百足',crystal_king='地底王',felgnas='熔鉄の魔獣',crimson_serpent='紅蓮蛇',volcano_dragon='炎獄竜',ice_ape='氷嶺の剛猿',yomi_samurai='怨霊武者',abyss_spider='冥府蜘蛛',frost_wyvern='永冬竜',eternal_beast='巨象',giant_scorpion='砂蠍',sidewinder='砂蛇')
def slots():return dict(head=dict(parts=['head'],hide=['hair','face'],rigid='head'),
 body=dict(parts=['body'],hide=['chest','belly'],hideWith=dict(belly='waist'),shoulderPlates=1.1,armpit=True),
 arm=dict(parts=['upperArmL','upperArmR','armL','armR'],hide=['upperArm','forearm','hand'],hideWith=dict(upperArm='body'),armpit=True),
 waist=dict(parts=['waist'],hide=['hips'],spring='skirt'),leg=dict(parts=['legL','legR'],hide=['shin','foot']))
OPEN={'crimson_serpent','volcano_dragon','mole','crystal_king','eternal_beast','giant_scorpion','sidewinder'}   # the face and the hair stay visible
ALL={'handRoll':90}   # sets drawn as worn: the hand hangs with its edge to the front
TH=dict(hide=['thigh','shin','foot']);PLATE=dict(parts=['body','plateL','plateR']);BOTH={'giant_scorpion','eternal_beast','sidewinder'}
OPT={('felgnas','male'):dict(body=PLATE|dict(sideWall=1.36,crest=[1.74,.2]),arm=ALL|dict(sideWall=1.36),leg=TH),
 ('felgnas','female'):dict(head=dict(hide=[]),body=PLATE|dict(shoulderX=.137),arm=ALL,leg=TH),
 ('crimson_serpent','male'):dict(head=dict(hide=[]),body=PLATE|dict(sideWall=1.36),arm=ALL|dict(sideWall=1.36),leg=TH),
 ('crimson_serpent','female'):dict(head=dict(hide=[]),body=PLATE|dict(shoulderX=.137),arm=ALL,leg=TH),
 ('volcano_dragon','male'):dict(head=dict(hide=[]),body=PLATE|dict(sideWall=1.36),arm=ALL|dict(sideWall=1.36),leg=TH),
 ('volcano_dragon','female'):dict(head=dict(hide=[]),body=PLATE|dict(shoulderX=.137),arm=ALL,leg=TH),
 ('mole','male'):dict(head=dict(hide=[]),body=PLATE|dict(sideWall=1.36),arm=ALL,leg=TH),
 ('mole','female'):dict(head=dict(hide=[],hairFit='cloth-cap',faceOpening='none'),body=PLATE|dict(shoulderPlates=.35,shoulderX=.137),arm=ALL,leg=TH),
 ('centipede','male'):dict(head=dict(hide=[]),body=PLATE|dict(sideWall=1.36),arm=ALL|dict(sideWall=1.36),leg=TH),
 ('centipede','female'):dict(head=dict(hide=[]),body=PLATE|dict(shoulderX=.137),arm=ALL,leg=TH),
 ('crystal_king','male'):dict(body=PLATE|dict(crest=[1.69,.25]),arm=ALL,waist=dict(physics=dict(trail=.2,limit=.45,clearance=.17)),leg=TH),
 ('crystal_king','female'):dict(head=dict(hide=[]),body=PLATE|dict(shoulderPlates=.5,shoulderX=.137),arm=ALL,waist=dict(physics=dict(trail=.24,limit=.45,clearance=.17)),leg=TH),
 ('giant_scorpion','male'):dict(head=dict(hide=['hair']),body=dict(parts=['body','plateL','plateR']),arm=dict(ALL,fingerReach=.14),leg=dict(hide=['thigh','shin','foot'])),
 ('sidewinder','male'):dict(head=dict(hide=[],hairFit='cloth-band',faceOpening='none'),arm=ALL,leg=dict(hide=['thigh','shin','foot'])),
 ('sidewinder','female'):dict(body=dict(parts=['body','plateL','plateR']),arm=ALL,leg=dict(hide=['thigh','shin','foot'])),
 ('giant_scorpion','female'):dict(arm=ALL,waist=dict(hide=['hips','thigh']))}   # changes per set, sex and slot
for _k,_t in ((('felgnas','female'),.3),(('crimson_serpent','female'),.34),(('volcano_dragon','female'),.3),(('crimson_serpent','male'),.2),(('volcano_dragon','male'),.2)):OPT[_k].setdefault('waist',{})['physics']=dict(trail=_t,limit=.45,clearance=.17)   # a long hem: the back trails so that the heels stay under it
for _s in ['mole', 'centipede', 'crystal_king', 'felgnas', 'crimson_serpent', 'volcano_dragon', 'giant_scorpion', 'sidewinder']:OPT.setdefault((_s,'female'),{}).setdefault('waist',{})['armsClose']=True   # a narrow skirt: the arms hang beside it
def far(a):
  s,x=a;r=subprocess.run([BL,'-b','--factory-startup','--python-exit-code','1','-P',str(R/'tools/bake-far-lod.py'),'--',str(W/f'{s}-{x}-near.glb'),str(W/f'{s}-{x}-far.glb'),'far.json'],capture_output=True,text=True,encoding='utf8',errors='replace');return s,x,r.returncode,[l for l in (r.stdout+r.stderr).splitlines() if l.startswith('total') or 'rror' in l][-3:]
if __name__=='__main__':
  A=[a for a in sys.argv[1:] if a[0]!='-'];f=W/'catalog.json';raw=f.read_text('utf8');c=json.loads(raw)
  for s in A:
    e={x:dict(label=LABEL[s],near=f'{s}-{x}-near.glb',far=f'{s}-{x}-far.glb',slots=slots()|(dict(head=dict(parts=['head'],hide=[],rigid='head')) if s in OPEN else {})) for x in('female','male')}
    for x in e:
      for k,o in OPT.get((s,x),{}).items():e[x]['slots'][k]|=o
    for x in('female','male'):shutil.copy(f'{s}/near-{x}.glb',W/f'{s}-{x}-near.glb')
    if s in c['sets'] and s in BOTH:continue
    d=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'))   # keep the file's own layout: one line per slot
    body=',\n'.join(f'      "{x}": {{\n        "label": {d(v["label"])},\n        "near": {d(v["near"])},\n        "far": {d(v["far"])},\n        "slots": {{\n'+',\n'.join(f'          "{k}": {d(o)}' for k,o in v['slots'].items())+'\n        }\n      }' for x,v in e.items())
    if s in c['sets']:   # redone set: its block is replaced where it stands
      a=raw.index(f'    "{s}": {{\n');b=raw.index('\n    }',a)+6;raw=raw[:a]+f'    "{s}": {{\n{body}\n    }}'+raw[b:];c=json.loads(raw);continue
    i=raw.rstrip().rindex('}');i=raw.rindex('}',0,i);i=raw.rindex('}',0,i)+1;raw=raw[:i]+f',\n    "{s}": {{\n{body}\n    }}'+raw[i:];c=json.loads(raw)
  f.write_text(raw,'utf8',newline='\n')
  if '--nofar' in sys.argv:
    for s in A:
      for x in('female','male'):shutil.copy(W/f'{s}-{x}-near.glb',W/f'{s}-{x}-far.glb')
  else:
    with ThreadPoolExecutor(4) as ex:
      for r in ex.map(far,[(s,x) for s in A for x in('male','female')]):print(*r,flush=True)
