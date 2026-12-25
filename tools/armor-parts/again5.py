import again
again.R.update({
 'centipede_mc/head':('Erase the black hair, the ears, the eyebrows and the skin completely, so that only the golden crown is left: the thin golden ring around an empty middle and its long pointed golden horns. Pure white inside the ring.',0),
 'crystal_king_fb/head':('Erase the black hair completely, so that only the silver tiara ring with the cyan crystals is left. Pure white inside the ring and below it.',0),
 'centipede_mc/plate':('Only one single golden scale shoulder plate with its golden rim is left in each view. Erase the purple robe in the left picture and the second golden plate behind it in the right picture.',0),
 'centipede_mc/leg':('In the middle picture erase the second boot behind the first one, so that only one leg with one boot is left. The left and right pictures stay as they are.',0),
 'crystal_king_fbL/leg':('In the middle picture erase the second leg and the second shoe behind the first one, so that only one single leg with one shoe is left. The left and right pictures stay as they are.',0)})
if __name__=='__main__':
  a=again.sys.argv[1:];sd=1
  if '--seed' in a:i=a.index('--seed');sd=int(a[i+1]);del a[i:i+2]
  for k in a:
    f=again.Path(f'cut/{k}.png');o=again.Path('old/'+k.replace('/','_')+'_1.png')
    if not o.exists():again.shutil.copy(f,o)
    im=again.Image.open(o).convert('RGB');t,y=again.R[k]
    if y:im.paste('white',(0,0,im.width,y))
    try:again.edit('The picture shows one part of a costume three times on white: front view, side view, back view. '+t+' Everything that is left stays exactly the same, in the same place and size, with the same colours. Pure white background, same drawing style.',[im],*im.size,sd).save(f);print(k,'ok',flush=True)
    except Exception as e:print(k,'ERR',repr(e)[:200],flush=True)
