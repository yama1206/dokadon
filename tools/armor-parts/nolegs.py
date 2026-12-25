from PIL import Image
from art import edit
a=Image.open('tpose/crystal_king_fb.png').convert('RGB');o=a.copy()
for x,w,v in((0,1248,'front'),(1248,624,'side'),(1872,1248,'back')):
  r=edit(f'Remove the long skirt of this woman, seen from the {v}. Below the silver belt she now wears only plain opaque dark navy leggings on both slim straight legs, down to the same dark navy ankle boots with silver toe caps, which stay in the same place on the floor. Pose, size, everything above the belt and the background stay exactly the same.',[a.crop((x,0,x+w,1248))],w,1248,1);o.paste(r,(x,0));print(v,flush=True)
o.save('tpose/crystal_king_fbL.png');o.save('view3/crystal_king_fbL.png')
