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
CL=' cut off straight at the waist, empty neck hole and empty arm holes'
ONE='ONE single leg (not a pair, only one foot in the side view): '
SL=', open at both ends, no skin. It is not a vest and has no collar'
C.update(
 mole_m=dict(head=(0,0,0,0,0,0,'pair of golden round miner goggles on a brown leather headband: only the two goggles and the thin strap ring around the head, nothing on top. The head inside is gone: pure white where the black hair, the ears, the neck and the face were'),
  body=(0,0,0,0,0,0,'sleeveless vest without shoulder plates and without arms: shaggy black and purple fur vest with a big standing fur collar, dark leather chest armor in the middle, two crossed brown leather belts with pink buckles, one cyan crystal, plain dark cloth closing the neck;'+CL),
  plate=(190,390,(82,80,80),500,356,156,'one single shoulder plate: dark leather plate with brown edges and many cyan crystals, nothing below it, no sleeve and no arm'),
  upperArm=(230,520,(66,66,66),505,356,138,'one sleeve: a straight tube of dark grey cloth for one arm whose upper half is covered with shaggy black and purple fur'+SL),
  arm=(465,775,(68,80,60),533,332,88,'single forearm gauntlet: dark leather plate with brown edges and cyan crystals on the outer side, brown straps, and a brown leather glove with pale blue crystal claws, no skin'),
  waist=(0,0,0,0,0,0,'short armored skirt: brown leather belt with pink buckles, dark leather hip plates on the left and right, and shaggy black and purple fur skirt below, an empty skirt shape, no trousers and no legs'),
  leg=(0,0,0,0,0,0,ONE+'one plain dark grey trouser leg down to the knee, brown fur cuff below the knee, brown leather boot with one pink buckle')),
 mole_fa=dict(head=(0,0,0,0,0,0,'dark purple velvet beret with a small white and blue crystal brooch, empty inside. The head is gone: pure white where the black hair, the ears, the neck and the face were'),
  body=(196,498,(170,106,170),332,320,300,'top without arms and sleeves: purple shaggy fur shoulder cape with a big cyan crystal brooch, black velvet bodice below it with cyan buttons, high black collar closing the neck;'+CL),
  plate=(196,400,(86,104,86),440,320,192,'one half of a short shoulder cape: one single shoulder cover of long shaggy purple fur, that covers the shoulder and the upper arm like a bell, no brooch, no bodice, no collar and no arm'),
  upperArm=(300,520,(44,38,44),446,340,170,'one sleeve: a narrow straight tube of plain dark violet cloth for one arm'+SL),
  arm=(500,745,(42,42,40),478,310,150,'single forearm sleeve of plain dark violet cloth with a small purple fur cuff at the wrist, and the hand is in a black velvet glove, no skin'),
  waist=(0,0,0,0,0,0,'short skirt: pink ribbon belt with a bow, black and dark purple velvet skirt with three ruffled layers, an empty skirt shape, no legs'),
  leg=(0,0,0,0,0,0,ONE+'one long leg in purple striped tights from the thigh down, with a dark purple velvet ankle boot with a purple fur cuff; no skirt in any view')),
 centipede_m=dict(head=(0,0,0,0,0,0,'closed knight helmet of polished purple metal with orange edges, dark visor slit, and two curved black horns, no neck'),
  body=(0,0,0,0,0,0,'sleeveless armor vest without shoulder plates and without arms: polished purple plates with orange edges and a standing collar, open in the front over a black ribbed cloth shirt that is completely flat and closed up to the neck, one cyan gem, a line of cyan gems down the back;'+CL),
  plate=(250,472,(62,66,62),456,326,180,'one single shoulder plate: layered polished purple plates with orange edges, nothing below it, no sleeve and no arm'),
  upperArm=(270,520,(48,50,48),464,332,172,'one sleeve: a narrow straight tube of plain black cloth for one arm'+SL),
  arm=(455,745,(56,64,54),498,318,134,'single forearm guard: polished purple plates with orange edges, and a hand in a black glove, no skin'),
  waist=(0,0,0,0,0,0,'long armored coat skirt open in the front and with a slit in the back: layered polished purple plates with orange edges like a centipede shell, falling from the waist to the shins, an empty skirt shape, no trousers and no legs'),
  leg=(0,0,0,0,0,0,ONE+'one plain black trouser leg from the thigh down to the knee, and a knee-high polished purple armored boot with orange edges; no coat in any view')),
 centipede_fb=dict(
  body=(0,0,0,0,0,0,'sleeveless purple chinese dress top without shoulder plates and without arms: standing collar with golden edge, golden trims; the diamond-shaped chest opening is closed with plain black cloth, no skin;'+CL),
  plate=(235,440,(58,64,60),456,336,188,'one single shoulder plate: golden layered plate with a swirl ornament and one short orange ribbon tied under it, no sleeve and no arm'),
  upperArm=(270,480,(40,42,40),450,332,176,'one sleeve: a narrow straight tube of plain dark purple cloth for one arm'+SL),
  arm=(450,735,(42,48,40),476,304,166,'single forearm sleeve: dark purple tight sleeve with a purple cuff with golden edges, and a hand in a thin black glove, no skin'),
  waist=(0,0,0,0,0,0,'long chinese dress skirt with high side slits: golden segmented belt with orange ribbon bow, one narrow purple front panel and one wide purple back panel with golden edges and golden swirl ornaments, an empty skirt shape, no legs, no tights and no boots'),
  leg=(0,0,0,0,0,0,ONE+'one long leg in plain opaque black tights from the thigh down, with a purple ankle boot with golden ornaments; no skirt in any view')),
 crystal_king_m=dict(head=(0,0,0,0,0,0,'black iron crown with cyan crystals: a ring open at the top, nothing arching over it. The head inside is gone: pure white where the black hair, the ears, the neck and the face were'),
  body=(0,0,0,0,0,0,'chest armor without shoulder plates and without arms: black stone plates with glowing cyan cracks, a dark blue cloth collar with one cyan crystal around the neck, and in the back the upper part of a dark blue cape with silver lines;'+CL),
  plate=(145,430,(90,74,90),508,368,160,'one single shoulder plate: layered black stone plates with glowing cyan cracks and a cluster of big cyan crystals on top, nothing below it, no sleeve and no arm'),
  upperArm=(250,520,(58,60,58),524,354,124,'one sleeve: a straight tube of plain black cloth for one arm with one brown leather band'+SL),
  arm=(460,772,(66,66,58),540,348,92,'single forearm gauntlet: black stone plate with glowing cyan cracks and one cyan crystal, brown straps and a black armored glove, no skin'),
  waist=(0,0,0,0,0,0,'armored skirt with cape: brown belt with a black stone buckle, black stone hip plates with glowing cyan cracks left and right, one dark blue front cloth with silver edge, and in the back the long lower part of a dark blue cape with silver lines, an empty skirt shape, no legs'),
  leg=(0,0,0,0,0,0,ONE+'one armored leg from the thigh down: black stone plates with glowing cyan cracks, knee plate, black armored boot; no cape in any view')),
 crystal_king_fa=dict(head=(0,0,0,0,0,0,'silver tiara ring with many upright cyan crystals, the biggest one in the front: open at the top, nothing arching over it. The head inside is gone: pure white where the black hair, the ears, the neck and the face were'),
  body=(0,0,0,0,0,0,'sleeveless dark navy bodice without shoulder plates and without arms: high collar, silver lines, cyan crystals; the shoulders and the chest are completely closed with navy cloth, no skin;'+CL),
  plate=(236,370,(54,54,54),430,332,194,'one single shoulder plate: dark navy plate with silver edges and cyan crystals, nothing below it, no sleeve and no arm'),
  upperArm=(290,500,(62,60,66),450,326,152,'one sleeve: a short white puffed cloth sleeve for one arm with a silver band with a cyan crystal in the middle'+SL),
  arm=(450,728,(64,60,64),476,316,142,'single forearm sleeve: white puffed cloth sleeve gathered into a dark navy cuff with a cyan crystal, and the hand is in a dark navy glove, no skin'),
  waist=(0,0,0,0,0,0,'long skirt open in the front: overlapping dark navy pointed cloth layers with silver edges and cyan crystals, and below them long pale cyan pointed crystal layers falling to the ankles at the sides and in the back, an empty skirt shape, no legs, no tights and no shoes'),
  leg=(0,0,0,0,0,0,ONE+'one long leg in plain opaque dark navy tights from the thigh down, with a cyan crystal high heeled shoe; no skirt in any view')))
T.update(
 mole_m=dict(head=(55,150,(80,80,80),636,1564,2494),body=(165,535,(142,114,142),636,1564,2494),waist=(505,850,(168,132,168),636,1567,2494),leg=(713,1232,(76,110,74),745,1557,2395)),
 mole_fa=dict(head=(42,182,(84,84,90),620,1581,2496),waist=(476,702,(168,140,172),635,1567,2494),leg=(690,1228,(80,86,64),726,1548,2425)),
 centipede_m=dict(head=(18,266,(100,88,98),638,1551,2489),body=(216,555,(128,90,128),638,1551,2489),waist=(530,1098,(204,138,196),640,1607,2493),leg=(640,1232,(68,90,66),722,1537,2377)),
 centipede_fb=dict(body=(226,500,(102,94,102),644,1542,2487),waist=(465,1112,(178,142,164),642,1589,2491),leg=(620,1218,(76,80,54),742,1542,2402)),
 crystal_king_m=dict(head=(42,188,(84,94,82),637,1539,2489),body=(188,558,(138,130,146),637,1562,2493),waist=(515,1118,(258,184,258),637,1614,2493),leg=(690,1232,(78,100,70),743,1530,2379)),
 crystal_king_fa=dict(head=(22,212,(100,86,96),629,1537,2482),body=(232,556,(102,84,102),633,1521,2482),waist=(498,1154,(300,208,286),629,1635,2482),leg=(620,1226,(66,76,52),710,1521,2405)))
import glob,importlib
for _f in sorted(glob.glob('parts[0-9]*.py')):
  _m=importlib.import_module(_f[:-3]);C.update(_m.C);T.update(_m.T)
NOARM=' The arms were stretched out sideways: erase them. In the side view the round arm with the hand pointing at the viewer is erased completely, and there is only an arm hole at the shoulder, closed with flat plain dark brown cloth, and below it the uninterrupted side of the garment.'
WH=lambda p,k='':(1152,768) if p=='waist' and (lambda q:q[1]-q[0])(T.get(k,{}).get('waist') or C[k]['waist'])>450 else (1536,512) if p in('head','body') or p=='waist' and k not in('scorpion_fb','sidewinder_fa','centipede_m','centipede_fb','crystal_king_m','crystal_king_fa') else (1152,768)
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
