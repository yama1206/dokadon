"""gen.py SET[/PART] ... [--slot left|right] [--seed N --force] : part views -> SET/PART/raw.glb with Hunyuan3D 2mv on the running ComfyUI"""
import sys,json,time,urllib.request,urllib.parse
from pathlib import Path
sys.path.insert(0,'../../tools');import importlib;R=importlib.import_module('rabbit-image-to-3d')
S='http://127.0.0.1:8188';slot='left'
a=sys.argv[1:];seed=42
if '--slot' in a:i=a.index('--slot');slot=a[i+1];del a[i:i+2]
views='front side back'.split()
if '--views' in a:i=a.index('--views');views=a[i+1].split(',');del a[i:i+2]
if '--seed' in a:i=a.index('--seed');seed=int(a[i+1]);del a[i:i+2]
a=[x for x in a if x[0]!='-'];todo=[]
for x in a:
  s,_,p=x.partition('/');todo+=[(s,q) for q in ([p] if p else 'head body upperArm arm waist leg'.split())]
for s,p in todo:
  d=Path(s)/p;out=d/('raw.glb' if slot=='left' else 'raw_right.glb')
  if out.exists() and '--force' not in sys.argv:continue
  t=time.time();rid=f'{s}_{p}_{int(t)}';im={k:R.upload(S,d/f'{v}.png',rid) for k,v in (('front','front'),(slot,'left'),('back','back')) if (k if k in('front','back') else 'side') in views}
  g=R.graph(im,f'kajutou_trial/{rid}/m',seed=seed,resolution=320,steps=30)
  pid=R.request(S+'/prompt',json.dumps({'prompt':g}).encode(),{'Content-Type':'application/json'})['prompt_id']
  while not (h:=R.request(S+'/history/'+pid).get(pid)):time.sleep(1)
  if h['status']['status_str']!='success':print(s,p,'FAILED',json.dumps(h['status'])[-600:],flush=True);continue
  f=[y for o in h['outputs'].values() for v in o.values() if isinstance(v,list) for y in v if isinstance(y,dict) and y.get('filename','').endswith('.glb')][0]
  out.write_bytes(urllib.request.urlopen(S+'/view?'+urllib.parse.urlencode(dict(filename=f['filename'],subfolder=f.get('subfolder',''),type=f.get('type','output')))).read());print(s,p,out.stat().st_size,round(time.time()-t,1),'s',flush=True)
