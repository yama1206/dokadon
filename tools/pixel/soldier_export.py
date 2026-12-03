import sys, json, math, os
import os
R=os.path.dirname(os.path.abspath(__file__))+'/../../'
sys.path.insert(0,R+'tools/pixel')
import re,types
from PIL import Image
PU=json.loads(re.search(r"const PUPPET=(\{.*?\});\n",open(R+'index.html').read()).group(1))['1b']
P=types.ModuleType('puppet');P.PARTS={k:(None,tuple(v['a']),tuple(v['b'])) for k,v in PU['p'].items()};P.SC=1/4;P.SHOULDER=tuple(PU['sh']);P.IMG={};P.DK={};P.L={};P.WPN={}
H=types.ModuleType('hybrid');H.darken=lambda m,k:m;H.S=4
sys.modules['puppet']=P;sys.modules['hybrid']=H
import puppet_batch as B
OUT=R+'img/puppet'; PX=4; DATA={}
def export(set_id):
    d={"p":{}}
    for k,(box,a,c) in P.PARTS.items():
        k2=PX*P.L[k]/math.dist(a,c); img=P.IMG[k].crop(box); bb=img.getbbox(); img=img.crop(bb); ox,oy=box[0]+bb[0],box[1]+bb[1]
        img.resize((max(1,round(img.width*k2)),max(1,round(img.height*k2))),Image.LANCZOS).save(f"{OUT}/{set_id}_{k}.png",optimize=True)
        d["p"][k]={"a":[round((a[0]-ox)*k2,1),round((a[1]-oy)*k2,1)],"b":[round((c[0]-ox)*k2,1),round((c[1]-oy)*k2,1)]}
        if k=="torso": d["sh"]=[round((P.SHOULDER[0]-ox)*k2,1),round((P.SHOULDER[1]-oy)*k2,1)]
    DATA[set_id]=d
SRC,MID,FID=sys.argv[1],sys.argv[2],sys.argv[3]
im,rows=B.split(SRC)
print([ {k:v for k,v in r.items()} for r in rows],file=sys.stderr)
B.use(im,rows[0]); export(MID); m=(im,rows[0])
B.use(im,rows[1],ref=m,head_k=1.0); export(FID)
print(json.dumps(DATA,separators=(',',':')))
