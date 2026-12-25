from PIL import Image
from art import edit
im=Image.open('look/n2_crystal_king_fa.png').convert('RGB')
r=edit('Keep this picture exactly as it is: the same woman twice (left front view, right back view), the same dress, cape, crown, pose and size. Change only the feet: the bare feet below the hem become closed dark navy leather ankle boots with a silver toe cap and a cyan crystal, standing flat on the floor. No bare skin on the feet.',[im],1248,1248,1)
r.save('look2/crystal_king_fb.png');print('ok')
