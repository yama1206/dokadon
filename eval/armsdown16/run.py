import sys, json, time, uuid, urllib.request, urllib.parse, os
S='http://127.0.0.1:8188'
indir, outdir = sys.argv[1], sys.argv[2]
dirs=[int(x) for x in sys.argv[3].split(',')]
prompt_text = open(sys.argv[4], encoding="utf-8").read().strip()
VIEWS=["front view"]+["three-quarter front view, turned toward the left side of the picture"]*3+["side profile view, facing the left side of the picture"]+["three-quarter back view, facing away toward the left side of the picture"]*3+["back view"]+["three-quarter back view, facing away toward the right side of the picture"]*3+["side profile view, facing the right side of the picture"]+["three-quarter front view, turned toward the right side of the picture"]*3
seed=int(sys.argv[5]) if len(sys.argv)>5 else 1234
os.makedirs(outdir, exist_ok=True)
def req(path, data=None, ctype=None):
    r=urllib.request.Request(S+path, data=data)
    if ctype: r.add_header('Content-Type', ctype)
    return urllib.request.urlopen(r, timeout=600).read()
def upload(fn):
    b='----qw'+uuid.uuid4().hex
    body=(f'--{b}\r\nContent-Disposition: form-data; name="image"; filename="{os.path.basename(fn)}"\r\nContent-Type: image/png\r\n\r\n').encode()+open(fn,'rb').read()+f'\r\n--{b}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{b}--\r\n'.encode()
    return json.loads(req('/upload/image', body, 'multipart/form-data; boundary='+b))['name']
ref=upload(f'{indir}/ref.png')
log={}
lp=f'{outdir}/log.json'
if os.path.exists(lp): log=json.load(open(lp))
for i in dirs:
    img=upload(f'{indir}/t{i:02d}.png')
    g={
     '1':{'class_type':'UNETLoader','inputs':{'unet_name':'qwen_image_edit_2511_fp8mixed.safetensors','weight_dtype':'default'}},
     '2':{'class_type':'LoraLoaderModelOnly','inputs':{'model':['1',0],'lora_name':'Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors','strength_model':1.0}},
     '3':{'class_type':'ModelSamplingAuraFlow','inputs':{'model':['2',0],'shift':3.0}},
     '4':{'class_type':'CLIPLoader','inputs':{'clip_name':'qwen_2.5_vl_7b_fp8_scaled.safetensors','type':'qwen_image','device':'default'}},
     '5':{'class_type':'VAELoader','inputs':{'vae_name':'qwen_image_vae.safetensors'}},
     '6':{'class_type':'LoadImage','inputs':{'image':img}},
     '7':{'class_type':'LoadImage','inputs':{'image':ref}},
     '8':{'class_type':'TextEncodeQwenImageEditPlus','inputs':{'clip':['4',0],'prompt':prompt_text.replace('{VIEW}',VIEWS[i]),'vae':['5',0],'image1':['6',0],'image2':['7',0]}},
     '9':{'class_type':'TextEncodeQwenImageEditPlus','inputs':{'clip':['4',0],'prompt':'','vae':['5',0],'image1':['6',0],'image2':['7',0]}},
     '10':{'class_type':'VAEEncode','inputs':{'pixels':['6',0],'vae':['5',0]}},
     '11':{'class_type':'KSampler','inputs':{'model':['3',0],'positive':['8',0],'negative':['9',0],'latent_image':['10',0],'seed':seed,'steps':4,'cfg':1.0,'sampler_name':'euler','scheduler':'simple','denoise':1.0}},
     '12':{'class_type':'VAEDecode','inputs':{'samples':['11',0],'vae':['5',0]}},
     '13':{'class_type':'SaveImage','inputs':{'images':['12',0],'filename_prefix':f'armsdown/d{i:02d}'}},
    }
    t0=time.time()
    pid=json.loads(req('/prompt', json.dumps({'prompt':g}).encode(), 'application/json'))['prompt_id']
    while True:
        h=json.loads(req('/history/'+pid))
        if pid in h:
            st=h[pid].get('status',{})
            if st.get('status_str')=='error': print('ERR',json.dumps(st)[:2000]); sys.exit(1)
            outs=h[pid]['outputs']
            if outs: break
        time.sleep(1)
    dt=time.time()-t0
    im=outs['13']['images'][0]
    data=req('/view?'+urllib.parse.urlencode({'filename':im['filename'],'subfolder':im['subfolder'],'type':im['type']}))
    open(f'{outdir}/{i:02d}.png','wb').write(data)
    log[f'{i:02d}']={'seconds':round(dt,1),'seed':seed}
    json.dump(log,open(lp,'w'),indent=1)
    print(i, round(dt,1), flush=True)
