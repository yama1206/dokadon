"""again.py KEY/PART ... [--seed N] : second pass over cut/KEY/PART.png, erasing what the first pass left (first version kept as old/KEY_PART_1.png). R[key]=(text, blank everything above this y or 0)"""
import sys,shutil
from pathlib import Path
from PIL import Image
from art import edit
B='Erase the arms, the sleeves, the neck and the head completely. The arm holes at the shoulders are simply the edge of the vest.'
R={
 'mole_m/head':('Erase all the black hair, the ears and the face. Only the two golden goggles on the brown leather strap are left: a thin leather ring, open and empty, pure white above and below the strap. In the back view only the strap is left.',0),
 'mole_m/body':(B+' The brown short sleeves are gone. Erase the belt with the pink buckle at the very bottom.',0),
 'mole_m/upperArm':('Erase the leather shoulder armor plate, its edges and all the cyan crystals. Only one sleeve is left: the upper half is shaggy black and purple fur, a bit wider, the lower half is a plain dark grey cloth tube.',0),
 'mole_m/leg':('Erase the purple and black fur skirt at the top. The plain dark grey trouser leg goes straight up to the top edge instead.',0),
 'mole_m/plate':('Erase the pink rings and the loose brown straps. Only the leather shoulder plate with its cyan crystals is left.',0),
 'mole_fa/head':('Complete the beret: a full round soft velvet beret as it looks when nobody wears it, with a closed, almost straight lower rim in the front and side views, no notch.',0),
 'mole_fa/body':(B+' The brown sleeve stumps are gone. The back below the fur cape is black velvet like the front, not brown.',0),
 'centipede_m/body':(B+' The brown and black arm stumps are gone.',0),
 'centipede_m/plate':('Erase the chest armor, the collar and the back armor. In all three views only the one layered shoulder plate that sits on the shoulder is left: the round top plate and the two smaller plates under it.',0),
 'centipede_m/waist':('Erase the boots and feet under the coat skirt. Only the coat skirt is left.',0),
 'centipede_fb/body':(B+' No skin, no earrings.',0),
 'centipede_fb/leg':('Erase the purple dress skirt with the golden edges and the orange ribbon completely. Only the one leg in black tights and the purple ankle boot are left.',0),
 'centipede_fb/plate':('Erase the loose orange ribbons. Only the golden shoulder plate is left, with one flat short orange cloth band directly under its lower edge.',0),
 'crystal_king_m/body':(B+' No skin and no black sleeves. The blue cape in the back stays.',0),
 'crystal_king_m/waist':('Erase the legs, knees, shin armor and boots completely. Only the belt, the hip plates on the left and right, the dark blue front cloth and the long dark blue cape in the back are left.',232),
 'crystal_king_fa/head':('Erase all the black hair, the ears and the face. Only the thin silver tiara ring with its cyan crystals is left, open and empty: pure white inside and below the ring.',0),
 'crystal_king_fa/body':(B+' No skin. The back is completely closed with dark navy cloth with silver lines and one cyan crystal, no brown.',0),
 'crystal_king_fa/upperArm':('Erase the navy shoulder plate, the navy bodice and the bare arm. Only the one short puffed white cloth sleeve with the silver band and its cyan crystal and the short white frill below it is left.',0),
 'crystal_king_fa/arm':('Erase the dark navy and cyan skirt at the sides, and the silver band at the very top. Only the one white puffed sleeve with the navy cuff and the navy glove is left in each view.',0),
 'crystal_king_fa/waist':('Erase the rest of the bodice at the top. In the back view the skirt is one closed skirt without any opening or slit: overlapping dark navy layers above, pale cyan crystal layers below.',200),
 'crystal_king_fa/leg':('Erase the skirt with the navy and pale cyan crystal layers completely. Only the one leg in opaque dark navy tights and the cyan crystal high heeled shoe are left.',0)}
if __name__=='__main__':
  a=sys.argv[1:];sd=1
  if '--seed' in a:i=a.index('--seed');sd=int(a[i+1]);del a[i:i+2]
  for k in a:
    f=Path(f'cut/{k}.png');o=Path('old/'+k.replace('/','_')+'_1.png')
    if not o.exists():shutil.copy(f,o)
    im=Image.open(o).convert('RGB');t,y=R[k]
    if y:im.paste('white',(0,0,im.width,y))
    try:edit('The picture shows one part of a costume three times on white: front view, side view, back view. '+t+' Everything that is left stays exactly the same, in the same place and size, with the same colours. Pure white background, same drawing style.',[im],*im.size,sd).save(f);print(k,'ok',flush=True)
    except Exception as e:print(k,'ERR',repr(e)[:200],flush=True)
