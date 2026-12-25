import sys
from PIL import Image
o=Image.new('RGB',(2400,1400),'#445')
for i,k in enumerate(sys.argv[1:]):
  a=Image.open(f'cut/{k}.png');a.thumbnail((795,460));o.paste(a,(800*(i%3),465*(i//3)))
o.save('c.png')
