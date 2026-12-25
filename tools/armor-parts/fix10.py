import sys,shutil;sys.path.insert(0,'../art9')
from pathlib import Path
from PIL import Image
from art import edit
F=dict(
 mole_fb='Put elegant violet velvet high heeled ankle boots with a small cyan crystal on both feet, in both views.',
 centipede_fb='Put purple ankle boots with golden trim on both feet, in both views, and black gloves on both hands in both views.',
 felgnas_m='Put heavy black iron armored boots and greaves with glowing orange cracks on both legs from the knee down, in both views.',
 felgnas_fb='Put black iron armored knee-high boots with thin glowing orange cracks on both legs, in both views.',
 crimson_serpent_fb='Put black heeled ankle boots with a red ribbon on both feet, in both views.',
 abyss_spider_fb='Make the whole bodice, the upper chest, the back and the sleeves solid opaque matte black fabric with the same silver web pattern on it, with no see-through material, and put black heeled shoes on the feet, in both views.')
Path('look1').mkdir(exist_ok=True)
for k,t in F.items():
  if not Path(f'look1/{k}.png').exists():shutil.copy(f'look/{k}.png',f'look1/{k}.png')
  edit(t+' Keep everything else exactly the same: the same person, outfit, pose, size, both views and the plain light grey background.',[Image.open(f'look1/{k}.png')],1248,1248,3).save(f'look/{k}.png');print(k,flush=True)
o=Image.new('RGB',(1950,1300))
for i,k in enumerate(F):o.paste(Image.open(f'look/{k}.png').resize((650,650)),(650*(i%3),650*(i//3)))
o.save('fix.png')
