"""crop areas and texts for the two redrawn outfits of hunting ground 5, merged into piece.C / piece.T"""
from parts6 import CL,ONE,PL,GO,O,SK
HAND='the hand is in a plain thin light beige glove without lines'
C=dict(
 centipede_mc=dict(head=(*O,'golden forehead crown with four long pointed golden horns, a thin golden ring open at the top.'+GO),
  body=(*O,'sleeveless purple oriental robe top without shoulder plates and without arms: crossed front with a gold-embroidered lapel, standing collar with golden edge, the small V neckline is closed with a plain white inner shirt;'+CL),
  plate=(240,408,(62,62,62),460,350,184,'one single shoulder plate: golden scale armor plate with a smooth golden rim'+PL),
  upperArm=(270,505,(56,56,56),472,360,164,'one sleeve: a plain straight tube of purple satin cloth for one arm, the same width everywhere, open at both ends, no shoulder plate, no robe, no skin'),
  arm=(478,742,(54,60,54),490,344,156,'single forearm sleeve: purple satin sleeve with a tight purple bracer with golden edges, and '+HAND),
  waist=(*O,'knee-long purple robe skirt: golden segmented belt with an orange sash knotted on the front with two hanging ends, purple satin skirt with golden swirl ornaments at the hem and one long open slit in the front,'+SK+', no trousers'),
  leg=(*O,ONE+'plain black baggy trouser leg from the thigh down, gathered below the knee, black boot with golden bands and golden toe cap; no robe in any view')),
 crystal_king_fb=dict(head=(*O,'silver tiara ring with many upright cyan crystals, the biggest one in the front, open at the top.'+GO),
  body=(225,500,(166,106,170),330,312,302,'top without arms and sleeves: short dark navy shoulder cape with a silver border and a high standing collar with silver edge, worn over a dark navy bodice with cyan swirl ornaments and one cyan crystal at the neck, the small chest opening is closed with plain light beige cloth;'+CL),
  upperArm=(385,590,(44,44,42),452,325,190,'one sleeve: a plain narrow straight tube of dark navy cloth for one arm, the same width everywhere, open at both ends, no cape, no skin'),
  arm=(500,752,(46,46,44),470,308,168,'single forearm sleeve: dark navy tight sleeve with a wide silver bangle at the wrist, and '+HAND),
  waist=(*O,'long dark navy A-line gown skirt: silver belt with one cyan crystal in the front, closed front panel between two silver lines, cyan vine ornaments along the lines and cyan crystal ornaments at the hem,'+SK+', no shoes')),
 crystal_king_fbL=dict(leg=(*O,ONE+'one long leg in plain opaque dark navy tights from the thigh down, with a dark navy ankle boot with a silver toe cap; no skirt in any view')))
T=dict(
 centipede_mc=dict(head=(20,152,(132,92,130),632,1560,2490),body=(205,505,(112,98,112),632,1565,2490),waist=(480,948,(178,136,178),634,1578,2490),leg=(640,1232,(78,98,76),724,1556,2405)),
 crystal_king_fb=dict(head=(22,152,(108,86,102),632,1552,2490),waist=(478,1196,(258,200,240),638,1584,2490)),
 crystal_king_fbL=dict(leg=(640,1240,(72,86,66),722,1530,2408)))
