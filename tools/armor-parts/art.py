"""art.py : Qwen-Image-Edit 2511 (+4 step lora) on the running ComfyUI. edit(prompt,[images],w,h,seed) -> PIL image"""
import io,json,time,uuid,urllib.request as u,urllib.parse
from PIL import Image
S='http://127.0.0.1:8188'
def up(im):
  b=io.BytesIO();im.convert('RGB').save(b,'PNG');n=f'art9_{uuid.uuid4().hex[:8]}.png';B=uuid.uuid4().hex
  d=(f'--{B}\r\nContent-Disposition: form-data; name="image"; filename="{n}"\r\nContent-Type: image/png\r\n\r\n').encode()+b.getvalue()+f'\r\n--{B}--\r\n'.encode()
  return json.load(u.urlopen(u.Request(S+'/upload/image',d,{'Content-Type':f'multipart/form-data; boundary={B}'})))['name']
def edit(prompt,imgs,w,h,seed=1,steps=6,denoise=1.,start=None):
  N=lambda c,**k:{'class_type':c,'inputs':k};g={'1':N('UNETLoader',unet_name='qwen_image_edit_2511_fp8mixed.safetensors',weight_dtype='default'),'2':N('LoraLoaderModelOnly',model=['1',0],lora_name='Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors',strength_model=1.),
   '3':N('ModelSamplingAuraFlow',model=['2',0],shift=3.1),'4':N('CLIPLoader',clip_name='qwen_2.5_vl_7b_fp8_scaled.safetensors',type='qwen_image'),'5':N('VAELoader',vae_name='qwen_image_vae.safetensors')}
  im={}
  for i,x in enumerate(imgs):g[f'i{i}']=N('LoadImage',image=up(x));im[f'image{i+1}']=[f'i{i}',0]
  g['6']=N('TextEncodeQwenImageEditPlus',clip=['4',0],vae=['5',0],prompt=prompt,**im);g['7']=N('FluxKontextMultiReferenceLatentMethod',conditioning=['6',0],reference_latents_method='index_timestep_zero');g['8']=N('ConditioningZeroOut',conditioning=['7',0])
  g['9']=N('EmptySD3LatentImage',width=w,height=h,batch_size=1)
  if start is not None:g['s']=N('LoadImage',image=up(start.resize((w,h))));g['9']=N('VAEEncode',pixels=['s',0],vae=['5',0])
  g['10']=N('KSampler',model=['3',0],positive=['7',0],negative=['8',0],latent_image=['9',0],seed=seed,steps=steps,cfg=1.,sampler_name='euler',scheduler='simple',denoise=denoise)
  g['11']=N('VAEDecode',samples=['10',0],vae=['5',0]);g['12']=N('SaveImage',images=['11',0],filename_prefix='kajutou/art9')
  try:pid=json.load(u.urlopen(u.Request(S+'/prompt',json.dumps({'prompt':g}).encode(),{'Content-Type':'application/json'})))['prompt_id']
  except u.HTTPError as e:raise SystemExit(e.read().decode()[:1500])
  while not (r:=json.load(u.urlopen(S+'/history/'+pid)).get(pid)):time.sleep(1)
  if r['status']['status_str']!='success':raise RuntimeError(json.dumps(r['status'])[-800:])
  o=r['outputs']['12']['images'][0];return Image.open(io.BytesIO(u.urlopen(S+'/view?'+urllib.parse.urlencode(dict(filename=o['filename'],subfolder=o['subfolder'],type=o['type']))).read())).convert('RGB')
