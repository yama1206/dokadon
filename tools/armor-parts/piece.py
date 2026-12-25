"""piece.py KEY[/PART] ... [--seed N] : isolates one worn part in the front | side | back views of view3/KEY.png -> cut/KEY/PART.png
C[KEY][PART]=(y0,y1,half width,centre x in the front, side and back panel, what stays)"""
import sys,time
from pathlib import Path
from PIL import Image
from art import edit
P='head body upperArm arm waist leg plate'.split()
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
  leg=(745,1210,(66,88,66),400,312,233,'ONE single boot with a dark tights leg, only one foot in the side view: dark navy tights leg, cream fur cuff with blue ribbons, brown leather boot')),
 scorpion_m=dict(head=(45,325,100,327,310,303,'black cloth hood with golden edge, black face mask covering nose and mouth, and the black scarf cowl around the neck, with an orange jewel ornament on the forehead inside the hood. The face opening is empty: pure white where the eyes and skin were'),
  body=(225,560,130,327,300,303,'sleeveless chest armor without shoulder plates, without arms and without scarf: black and cream-gold breast plates with golden edges and orange gems, cream segmented belly plate, cut off straight at the waist, empty neck hole and empty arm holes'),
  plate=(222,380,(66,70,66),453,344,176,'one single shoulder plate: black plate with golden edges and orange amber gems, nothing below it, no sleeve and no arm'),
  arm=(430,760,(54,76,54),496,346,139,'single forearm gauntlet: black plate with golden edges, big orange amber gem at the elbow, and a black clawed glove'),
  waist=(495,820,(156,110,156),327,310,303,'belt with hip armor plates: black and gold belt with orange gems, and black and cream-gold layered plates hanging on the left and right hips, open in the front and in the back, no trousers and no legs'),
  leg=(690,1210,(84,116,80),420,319,215,'ONE single leg (not a pair, only one foot in the side view): one black baggy trouser leg gathered below the knee, black shin guard with golden edge, black shoe with golden bands')),
 scorpion_fb=dict(head=(62,165,82,320,310,306,'golden circlet: a plain thin golden ring open at the top, with red gems and one red gem pendant in the front, nothing arching over it, pure white where the black hair and the face were'),
  body=(205,466,110,320,301,306,'sleeveless dress top without sleeves and arms: black bodice with golden trims, golden band with a red gem under the bust, black corset with golden lines; the bare chest, the neck and the back are covered with dark see-through black fabric with a high collar, no skin; cut off straight at the waist, empty arm holes'),
  upperArm=(250,470,(40,44,42),424,340,202,'one sleeve: a narrow straight tube of dark grey sheer fabric for one arm with one golden arm band with a red gem in the middle, open at both ends. It is not a dress and has no collar'),
  arm=(410,712,(48,58,48),453,335,175,'single forearm sleeve: dark grey sheer flared sleeve end with golden edge, and a hand in a thin black glove'),
  waist=(445,1145,(222,172,222),320,346,306,'long skirt: golden belt with red gems, long black skirt with golden trims and golden ornaments, pale gold sheer cloth in the side slits, an empty skirt shape, no legs and no boots'),
  leg=(900,1215,(52,96,50),402,318,230,'ONE single knee-high boot (not a pair, only one foot in the side view): black leather boot with golden band at the top and golden heel and sole trims')),
 sidewinder_m=dict(head=(42,365,(92,132,92),327,325,310,'dark brown cloth turban with a bone ornament on the forehead and two cloth tails hanging from the knot at the back. The head inside is gone: pure white where the black hair, the ears, the neck and the face were'),
  body=(222,500,(150,112,150),325,304,310,'sleeveless vest without arms: orange and brown diamond-pattern snake leather vest with a standing collar and dark brown edges, brown cloth shirt under it that closes the chest up to the neck, one dark brown diagonal chest belt with bone buckles; no bone on the shoulder, no skin, cut off straight at the waist, empty neck hole and empty arm holes'),
  upperArm=(270,500,(46,50,46),448,335,190,'one sleeve: a narrow straight tube of dark brown cloth for one arm with two leather bands around its middle, open at both ends, no skin. It is not a vest and has no collar'),
  arm=(482,752,(52,58,52),473,321,164,'single forearm guard: dark brown leather straps wrapped around the forearm, and a hand in a dark brown leather glove, no skin'),
  waist=(478,865,(166,126,166),325,316,310,'long coat skirt open in the front: brown cloth sash with two brown leather belts with bone buckles, and the orange and brown diamond-pattern snake leather coat skirt with dark brown edges, no pouch, no bone knife, no hands, no trousers and no legs'),
  leg=(690,1212,(80,108,80),420,310,222,'ONE single leg (not a pair, only one foot in the side view): one plain dark brown baggy trouser leg gathered below the knee, brown leather straps wrapped around the shin, soft brown shoe')),
 sidewinder_fa=dict(
  body=(205,525,(108,98,112),322,290,310,'sleeveless bodice without shoulder plates and without arms: orange snake leather bodice with golden edges and turquoise gems, high collar, dark red-brown scales at the sides; the chest opening is closed with dark brown cloth, no skin; the back shows the same orange snake leather with a line of turquoise gems, no veil over it; cut off straight at the waist, empty neck hole and empty arm holes'),
  plate=(240,365,(46,54,46),430,335,205,'one single shoulder plate: orange snake leather plate with golden edges and turquoise gems, nothing below it, no sleeve and no arm'),
  upperArm=(300,500,(44,46,44),436,332,200,'one sleeve: a narrow straight tube of dark brown cloth for one arm with one golden arm band with small hanging golden coins in the middle, open at both ends. It is not a dress and has no collar'),
  arm=(465,722,(44,54,44),458,312,176,'single forearm sleeve: dark brown tight sleeve with golden bangles at the wrist, and a hand in a thin dark brown glove, no skin'),
  waist=(490,1145,(196,152,196),322,356,308,'long skirt open in the front: pointed snake leather hip armor with golden edges, turquoise gems and hanging golden coins, a short pointed orange front cloth with golden edge, long orange skirt open in the front and falling to the ankles at the sides and in the back, an empty skirt shape, no legs, no tights and no boots'),
  leg=(600,1215,(64,84,64),385,300,222,'ONE single leg (not a pair, only one foot in the side view): one long leg in plain brown tights from the thigh down, with a red-brown snake leather ankle boot with golden edge; no skirt in any view')))
# Parts cut from the T-pose sheet tpose/KEY.png instead: (y0,y1,half widths,absolute centre x in the sheet for front, side, back). Arms and shoulder plates stay on view3 (their outer side is hidden in a T-pose).
T=dict(
 sidewinder_m=dict(head=(45,365,(92,130,92),634,1570,2496),body=(228,506,(150,104,150),634,1550,2494),waist=(478,865,(166,126,166),634,1562,2496),leg=(700,1222,(92,104,92),760,1550,2394)),
 sidewinder_fa=dict(body=(212,535,(112,102,112),632,1545,2494),waist=(494,1125,(206,160,206),632,1590,2494),leg=(600,1208,(70,92,70),740,1530,2418)))
NOARM=' The arms were stretched out sideways: erase them. In the side view the round arm with the hand pointing at the viewer is erased completely, and there is only an arm hole at the shoulder, closed with flat plain dark brown cloth, and below it the uninterrupted side of the garment.'
WH=lambda p,k='':(1536,512) if p in('head','body') or p=='waist' and k not in('scorpion_fb','sidewinder_fa') else (1152,768)
def ref(k,p):
  t=T.get(k,{}).get(p);y0,y1,hw,*c=t or C[k][p][:6];hw=hw if type(hw) is tuple else (hw,)*3;im=Image.open(f"{'tpose' if t else 'view3'}/{k}.png").convert('RGB');w,h=WH(p,k);W=w//3;s=min(W*.8/(2*max(hw)),h*.86/(y1-y0));o=Image.new('RGB',(w,h),'white')
  for i,(x,n) in enumerate(zip(c,hw)):
    a,x=(im.crop((x-n,0,x+n,1248)),n) if t else (im.crop((624*i,0,624*i+624,1248)),x);q=Image.new('RGB',(2*n,y1-y0),(224,224,224));q.paste(a,(n-x,-y0));q=q.resize((round(2*n*s),round((y1-y0)*s)),Image.LANCZOS);o.paste(q,(W*i+(W-q.width)//2+round((1-i)*W*.09),(h-q.height)//2))
  return o
def go(k,p,seed=1):
  r=ref(k,p);w,h=r.size;d=C[k][p][6]
  t=f'The picture shows the same place of one costume three times: left = front view, middle = side view, right = back view. Keep only this part of the costume: {d}.{NOARM if p=='body' and k in T else ''} Erase everything else in all three views: the person, skin, face, hair, the background and all other clothing. Keep the part itself exactly as drawn, in the same place and the same size, with the same design and colours, and complete any edges that were hidden behind other things. Nobody is wearing it. Pure white background, same drawing style.'
  t0=time.time();Path(f'cut/{k}').mkdir(parents=True,exist_ok=True);edit(t,[r],w,h,seed).save(f'cut/{k}/{p}'+('' if seed==1 else f'_s{seed}')+'.png');print(k,p,seed,round(time.time()-t0),'s',flush=True)
def board(k):
  o=Image.new('RGB',(2400,1700),(60,66,76));a=Image.open(f'view3/{k}.png');o.paste(a.resize((1200,800)),(600,0))
  for i,p in enumerate(P):
    f=Path(f'cut/{k}/{p}.png')
    if f.exists():b=Image.open(f);b.thumbnail((590,440));o.paste(b,(600*(i%4)+(600-b.width)//2,810+445*(i//4)+(440-b.height)//2))
  o.save(f'cut/{k}.png')
if __name__=='__main__':
  a=sys.argv[1:];sd=1
  if '--seed' in a:i=a.index('--seed');sd=int(a[i+1]);del a[i:i+2]
  for x in a:
    k,_,p=x.partition('/')
    for q in ([p] if p else [q for q in P if q in C[k]]):go(k,q,sd)
    board(k)
