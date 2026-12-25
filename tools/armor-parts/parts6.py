"""crop areas and texts for hunting ground 6, merged into piece.C / piece.T"""
CL=' cut off straight at the waist; no arms, no sleeves, no hands, no skin, no neck and no head: the neck hole and the arm holes are empty'
ONE='ONE single leg (not a pair, only one foot in the side view): '
PL=', nothing else: no chest, no collar, no sleeve and no arm'
GO=' Everything inside is gone: pure white where the black hair, the ears, the neck and the face were'
O=(0,)*6
SK=' an empty skirt shape: no legs, no boots, no bodice above the belt'
C=dict(
 felgnas_m=dict(head=(*O,'closed helmet of black iron with glowing orange cracks, glowing visor and two short orange horns, no neck'),
  body=(*O,'sleeveless chest armor without shoulder plates: black iron plates with glowing orange cracks and a standing iron collar;'+CL),
  plate=(150,405,(82,68,82),490,360,145,'one single shoulder plate: layered black iron plate with glowing orange cracks and one orange horn on top'+PL),
  arm=(455,765,(62,66,56),535,345,105,'single forearm gauntlet: black iron plates with glowing orange cracks, dark straps and a black armored glove, no skin'),
  waist=(*O,'long black leather smith apron skirt with rivets: black belt with an iron buckle, one pointed front flap and one wide back flap,'+SK),
  leg=(*O,ONE+'plain black trouser top, black iron knee plate, greave and boot with glowing orange cracks; no apron in any view')),
 felgnas_fb=dict(head=(*O,'thin dark bronze headband with two curved brown ram horns at the sides, open at the top.'+GO),
  body=(*O,'sleeveless chest armor without shoulder plates: black iron bodice with thin glowing orange cracks and a high collar closing the neck;'+CL),
  plate=(236,412,(62,62,62),425,335,215,'one single shoulder plate: layered black iron plates with thin glowing orange cracks'+PL),
  arm=(465,745,(54,52,52),480,320,165,'single forearm gauntlet: black iron plate with thin glowing orange cracks over a dark sleeve, and a black glove, no skin'),
  waist=(*O,'long skirt open in the front: black iron hip plates with glowing orange cracks, one pointed iron front plate, and a long dark violet skirt with a burning orange flame pattern at the hem falling at the sides and in the back,'+SK),
  leg=(*O,ONE+'plain opaque black trouser leg, black iron knee plate, greave and boot with thin glowing orange cracks; no skirt in any view')),
 crimson_serpent_m=dict(head=(*O,'golden forehead crown with golden horns, a thin golden ring open at the top.'+GO),
  body=(*O,'sleeveless vest without shoulder plates: dark red snake scale coat top with orange edges, open over a black shirt that is closed up to the neck, a thick red scarf around the neck, wide golden scale belt in the front;'+CL),
  plate=(228,370,(68,66,68),460,335,165,'one single shoulder plate: dark red and black snake scale plate with an orange edge'+PL),
  upperArm=(240,500,(54,56,54),460,340,160,'one sleeve: a straight tube of dark red snake scale leather for one arm, the same width everywhere, open at both ends, no shoulder plate, no coat, no skin'),
  arm=(450,735,(52,58,50),495,340,140,'single forearm guard: black snake scale leather bracer with straps and a black glove, no skin'),
  waist=(*O,'long coat skirt open in the front and with a slit in the back: golden scale belt in the front, dark red snake scale coat skirt with orange edges down to the shins,'+SK),
  leg=(*O,ONE+'plain black trouser leg and a knee-high black snake scale boot; no coat in any view')),
 crimson_serpent_fa=dict(
  body=(*O,'sleeveless red chinese dress top without shoulder plates: standing collar, diagonal closing, golden flame ornament, golden trims;'+CL),
  plate=(232,405,(68,64,60),412,320,232,'one single shoulder cap: black snake scale leather with golden edges in two layers'+PL),
  arm=(470,738,(50,48,48),470,315,160,'single forearm sleeve: black tight sleeve with a wide red cuff with golden edge, and the hand is in a thin black glove, no skin'),
  waist=(*O,'long chinese dress skirt with high side slits: golden belt with a buckle, one narrow red front panel and one wide red back panel with golden flame ornaments at the hem,'+SK+', no tights'),
  leg=(*O,ONE+'one long leg in plain opaque black tights from the thigh down, with a black heeled ankle boot; no skirt in any view')),
 volcano_dragon_fa=dict(head=(*O,'thin dark red scaled headband with two dark red dragon horns at the sides and a small flame-shaped ornament at the front of each horn, open at the top.'+GO),
  body=(*O,'sleeveless bodice without shoulder plates: corset of glowing red-orange dragon scales with flame-shaped cups, the upper chest, the neck and the upper back are completely closed with plain opaque black cloth with a high collar;'+CL),
  plate=(242,380,(60,54,58),415,330,205,'one single shoulder plate: layered dark red dragon scales'+PL),
  arm=(465,730,(50,52,48),480,320,155,'single forearm gauntlet: dark red dragon scales over a black sleeve, and a black glove, no skin'),
  waist=(*O,'skirt open in the front: dark red dragon scale hip plates, a short pointed red-orange flame front cloth, and a long dark red skirt with a flame pattern and pointed burning hem at the sides and in the back,'+SK),
  leg=(*O,ONE+'one long leg in plain opaque black tights from the thigh down, with a knee-high dark red dragon scale boot; no skirt in any view')))
T=dict(
 felgnas_m=dict(head=(48,238,(118,86,118),631,1545,2492),body=(222,535,(124,118,124),631,1555,2492),waist=(505,918,(172,124,168),636,1572,2492),leg=(800,1220,(82,108,62),740,1550,2380)),
 felgnas_fb=dict(head=(38,172,(108,84,108),645,1550,2490),body=(232,562,(98,92,98),640,1545,2490),waist=(492,1122,(200,146,184),643,1605,2490),leg=(640,1238,(74,84,54),735,1545,2395)),
 crimson_serpent_m=dict(head=(20,192,(122,92,114),638,1540,2490),body=(172,562,(124,98,124),640,1550,2490),waist=(482,1086,(214,148,200),640,1600,2490),leg=(590,1238,(86,94,58),730,1545,2385)),
 crimson_serpent_fa=dict(body=(202,480,(96,86,96),635,1545,2490),waist=(442,1094,(172,136,172),632,1585,2495),leg=(520,1228,(64,74,46),735,1548,2420)),
 volcano_dragon_fa=dict(head=(16,170,(92,82,92),630,1553,2490),body=(212,562,(100,94,100),630,1545,2490),waist=(498,1140,(204,152,192),630,1605,2490),leg=(660,1238,(66,84,56),735,1535,2400)))
