"""again.py KEY/PART ... : second pass on cut/KEY/PART.png, clears what the first one left (first version kept in old/)"""
import sys,shutil,time
from pathlib import Path
from PIL import Image
from art import edit
D={
'scorpion_m/head':'Erase the shoulder armour, the orange gems beside the scarf and the cream-gold chest armour below the scarf. What remains is only the black hood with golden edge, the forehead jewel ornament, the black face mask and the black scarf around the neck, whose lower edge is a soft cloth hem on white. The eye opening stays pure white',
'scorpion_m/arm':'Erase the black sleeve and the golden lines above the elbow, everything higher than the elbow plate with the big orange gem. What remains is only the forearm gauntlet with its elbow plate and the clawed glove',
'scorpion_m/leg':'Erase the hands, the claws and the cream-gold and black hanging armour plates at the top; where they covered the trousers, draw plain black trouser cloth. In the middle side view erase the second foot behind. What remains is only one plain black baggy trouser leg with boot in each view',
'scorpion_fb/head':'Erase all black hair, the face, the ear and the skin and make them pure white. What remains is only the thin golden circlet with red gems, in the front view a curved golden band with a red gem pendant, in the side view a band, in the back view a plain curved golden band, with nothing but white above and below it',
'scorpion_fb/body':'Replace every bit of skin: the round arm hole in the side view becomes flat black, the neck stump becomes white. Erase the lowest golden belt with red gems. Everything else stays',
'scorpion_fb/leg':'In the right (back) view erase the long skirt with golden ornaments completely and draw there the back of the same knee-high black boot with the golden band at its top. The other two views stay'}
for a in sys.argv[1:]:
  f=Path(f'cut/{a}.png');o=Path('old')/(a.replace('/','_')+'_1.png');shutil.copy(f,o);im=Image.open(f).convert('RGB');t=time.time()
  edit(f'The picture shows the same costume part three times: left = front view, middle = side view, right = back view. {D[a]}. Everything that remains keeps its exact place, size, design and colours. Pure white background, same drawing style.',[im],im.width,im.height,1).save(f);print('again',a,round(time.time()-t),'s',flush=True)
