"""piece.py KEY[/PART] ... [--seed N] : isolates one worn part in the front | side | back views of view3/KEY.png -> cut/KEY/PART.png
C[KEY][PART]=(y0,y1,half width,centre x in the front, side and back panel, what stays)"""
import sys,time
from pathlib import Path
from PIL import Image
from art import edit
P='head body upperArm arm waist leg'.split()
C=dict(
 mammoth_m=dict(head=(35,150,110,336,279,292,'brown leather headband with two curved ivory horns: a plain low ring open at the top like a crown, nothing arching over it, pure white where the black hair was'),
  body=(140,560,142,338,335,295,'sleeveless vest without shoulder plates, without shoulder horns and without arms: big dark brown fur collar and fur coat front and back, grey chest plates, brown straps, blue crystals and two ivory fangs, cut off straight at the waist, empty neck hole and empty arm holes'),
  upperArm=(165,500,(54,76,54),497,346,132,'single shoulder and upper-arm armor: grey layered shoulder plates with blue crystals, one ivory horn, and a dark grey sleeve down to the elbow, nothing beside the sleeve'),
  arm=(480,765,80,536,329,100,'single forearm gauntlet: grey plate with blue crystals, brown fur cuff, brown straps and a black glove'),
  waist=(515,970,225,338,335,295,'lower half of the coat: brown leather belt with buckle, grey layered front plate, long dark brown fur coat tails open at the front, an empty skirt shape. In the back view the coat tail is one closed sheet of brown fur with no opening'),
  leg=(860,1210,(74,92,72),444,307,193,'ONE single boot (not a pair, only one foot in the side view): a dark grey trouser knee at the top, brown fur cuff below the knee, grey shin plate, dark brown shoe')),
 mammoth_fa=dict(head=(45,300,120,327,315,300,'fur hat with ear flaps: brown dome, cream fur brim, cream ear flaps ending in pom-poms, empty inside'),
  body=(200,490,140,327,335,300,'sleeveless jacket without sleeves and arms: cream and brown fluffy fur collar cape with pom-pom and blue ribbon, cream jacket with brown fur front edge and buttons, cut off straight at the waist, empty neck hole and empty arm holes'),
  upperArm=(268,500,(42,44,42),485,335,155,'one arm warmer: a narrow straight cream cloth tube for one arm, with a brown fur stripe down its outer side and one blue ribbon bow on the stripe, open at both ends. It is not a jacket and has no collar'),
  arm=(472,705,(54,58,56),510,320,125,'single forearm sleeve: cream sleeve end with brown fur band, big cream fur cuff and a brown glove'),
  waist=(445,725,205,327,318,303,'short skirt: brown belt, cream pleated skirt with blue ribbon bows, brown fur band and brown pleated hem, an empty skirt shape'),
  leg=(745,1210,(66,88,66),400,312,233,'ONE single boot with a dark tights leg, only one foot in the side view: dark navy tights leg, cream fur cuff with blue ribbons, brown leather boot')))
WH=lambda p:(1536,512) if p in('head','body','waist') else (1152,768)
def ref(k,p):
  y0,y1,hw,*c=C[k][p][:6];hw=hw if type(hw) is tuple else (hw,)*3;im=Image.open(f'view3/{k}.png').convert('RGB');w,h=WH(p);W=w//3;s=min(W*.8/(2*max(hw)),h*.86/(y1-y0));o=Image.new('RGB',(w,h),'white')
  for i,(x,n) in enumerate(zip(c,hw)):
    a=im.crop((624*i,0,624*i+624,1248));q=Image.new('RGB',(2*n,y1-y0),(224,224,224));q.paste(a,(n-x,-y0));q=q.resize((round(2*n*s),round((y1-y0)*s)),Image.LANCZOS);o.paste(q,(W*i+(W-q.width)//2+round((1-i)*W*.09),(h-q.height)//2))
  return o
def go(k,p,seed=1):
  r=ref(k,p);w,h=r.size;d=C[k][p][6]
  t=f'The picture shows the same place of one costume three times: left = front view, middle = side view, right = back view. Keep only this part of the costume: {d}. Erase everything else in all three views: the person, skin, face, hair, the background and all other clothing. Keep the part itself exactly as drawn, in the same place and the same size, with the same design and colours, and complete any edges that were hidden behind other things. Nobody is wearing it. Pure white background, same drawing style.'
  t0=time.time();Path(f'cut/{k}').mkdir(parents=True,exist_ok=True);edit(t,[r],w,h,seed).save(f'cut/{k}/{p}'+('' if seed==1 else f'_s{seed}')+'.png');print(k,p,seed,round(time.time()-t0),'s',flush=True)
def board(k):
  o=Image.new('RGB',(2400,1700),(60,66,76));a=Image.open(f'view3/{k}.png');o.paste(a.resize((1200,800)),(600,0))
  for i,p in enumerate(P):
    f=Path(f'cut/{k}/{p}.png')
    if f.exists():b=Image.open(f);b.thumbnail((790,440));o.paste(b,(800*(i%3)+(800-b.width)//2,810+445*(i//3)+(440-b.height)//2))
  o.save(f'cut/{k}.png')
if __name__=='__main__':
  a=sys.argv[1:];sd=1
  if '--seed' in a:i=a.index('--seed');sd=int(a[i+1]);del a[i:i+2]
  for x in a:
    k,_,p=x.partition('/')
    for q in ([p] if p else P):go(k,q,sd)
    board(k)
