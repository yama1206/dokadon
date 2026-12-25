"""crop areas and texts for the two male dragon sets"""
from parts6 import CL,ONE,PL,GO,O,SK
C=dict(
 volcano_dragon_m=dict(head=(*O,'thin black headband with two curved black dragon horns at the sides, open at the top.'+GO),
  body=(*O,'sleeveless coat top without shoulder plates: black coat with orange edges and buttons, standing collar, black shirt closed up to the neck; in the back the upper end of a dark red cape on one side;'+CL),
  plate=(222,415,(66,68,62),470,346,164,'one single shoulder plate: layered dark red dragon scales with a black edge'+PL),
  arm=(475,740,(50,60,46),512,320,126,'single forearm guard: dark red dragon scales and black leather with orange lines over a black sleeve, and a black leather glove that covers all fingers, no skin'),
  waist=(*O,'long black coat skirt with orange edges, open in the front and with a slit in the back: black belt with a golden buckle, and in the back on one side a long dark red cape with an orange flame pattern at the hem,'+SK),
  leg=(*O,ONE+'plain black trouser leg and a black scale-patterned leather boot; no coat in any view')),
 frost_wyvern_m=dict(head=(*O,'silver crown ring with pale blue ice crystals, open at the top, nothing arching over it.'+GO),
  body=(*O,'sleeveless royal coat top without shoulder plates: big white fur collar, silver scale mail chest with pale blue gems and a silver collar closing the neck, white coat with pale blue embroidery left and right; in the back the upper part of a pale blue cape under the white fur collar;'+CL),
  plate=(236,435,(70,66,66),470,324,168,'one single shoulder plate: rounded silver plate with a simple wave engraving, one blue gem in the middle of the side view, and scale mail under it, no dragon head, no eyes and no face'+PL),
  arm=(490,740,(50,56,46),500,298,130,'single forearm guard: silver engraved bracer over a white sleeve, and a white glove, no skin'),
  waist=(484,1194,(292,202,288),340,344,294,'royal coat skirt with cape open in the front: silver belt with a pale blue gem, pointed silver scale mail front, long white coat skirt with pale blue embroidery, and a long pale blue cape with white fur hem at the sides and in the back,'+SK),
  leg=(*O,ONE+'plain dark navy trouser leg and a knee-high silver armored boot; no coat in any view')))
T=dict(
 volcano_dragon_m=dict(head=(12,176,(96,86,96),640,1545,2480),body=(196,562,(122,104,122),638,1555,2480),waist=(492,1066,(210,154,218),640,1605,2500),leg=(660,1234,(74,94,54),740,1532,2370)),
 frost_wyvern_m=dict(head=(36,142,(72,78,70),637,1540,2488),body=(182,562,(128,108,128),637,1555,2485),leg=(690,1236,(72,88,54),745,1530,2375)))
