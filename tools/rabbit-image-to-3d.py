#!/usr/bin/env python3
"""Standalone DOKADON shape-only A/B trial; never writes game assets."""
import argparse
import json
import time
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError

VIEWS = ("front", "left", "back", "right")
MODEL = "hunyuan3d-dit-v2-mv_fp16.safetensors"

def graph(images, prefix, model=MODEL, seed=42, resolution=256, steps=20):
    if "front" not in images or set(images) - set(VIEWS):
        raise ValueError("front is required; unknown view")
    g = {}
    def add(kind, **inputs):
        key = str(len(g) + 1)
        g[key] = {"class_type": kind, "inputs": inputs}
        return key
    ck = add("ImageOnlyCheckpointLoader", ckpt_name=model)
    flow = add("ModelSamplingAuraFlow", model=[ck, 0], shift=1.0)
    cond_inputs = {}
    for v in VIEWS:
        if v in images:
            im = add("LoadImage", image=images[v])
            enc = add("CLIPVisionEncode", clip_vision=[ck, 1], image=[im, 0], crop="none")
            cond_inputs[v] = [enc, 0]
    cond = add("Hunyuan3Dv2ConditioningMultiView", **cond_inputs)
    latent = add("EmptyLatentHunyuan3Dv2", resolution=3072, batch_size=1)
    sample = add("KSampler", model=[flow,0], positive=[cond,0], negative=[cond,1],
                 latent_image=[latent,0], seed=seed, steps=steps, cfg=7.5,
                 sampler_name="euler", scheduler="normal", denoise=1.0)
    vox = add("VAEDecodeHunyuan3D", samples=[sample,0], vae=[ck,2],
              num_chunks=8000, octree_resolution=resolution)
    mesh = add("VoxelToMesh", voxel=[vox,0], algorithm="surface net", threshold=0.6)
    add("SaveGLB", mesh=[mesh,0], filename_prefix=prefix)
    return g

def request(url, data=None, headers=None):
    req = Request(url, data=data, headers=headers or {})
    try:
        with urlopen(req, timeout=60) as resp:
            return json.load(resp)
    except HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode(errors='replace')}") from e

def upload(base, path, run_id):
    boundary = uuid.uuid4().hex
    name = path.name
    if '"' in name or '\r' in name or '\n' in name:
        raise ValueError("Invalid filename")
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\n'
            'Content-Type: image/png\r\n\r\n').encode() + path.read_bytes()
    body += (f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="subfolder"\r\n\r\n'
             f'dokadon_trial/{run_id}\r\n--{boundary}--\r\n').encode()
    res = request(base + "/upload/image", body, {"Content-Type": "multipart/form-data; boundary=" + boundary})
    return "/".join(x for x in (res.get("subfolder"), res["name"]) if x)

def validate(g, info):
    for n in g.values():
        kind, inputs = n["class_type"], n["inputs"]
        if kind not in info:
            raise RuntimeError("Missing ComfyUI node: " + kind)
        schema = info[kind]["input"]
        required, optional = schema.get("required", {}), schema.get("optional", {})
        missing = set(required) - set(inputs)
        extra = set(inputs) - set(required) - set(optional)
        # Hidden framework inputs are not included in the prompt.
        if missing or extra:
            raise RuntimeError(f"{kind}: missing={sorted(missing)}, extra={sorted(extra)}")
        for key, val in inputs.items():
            spec = (required.get(key) or optional.get(key))[0]
            if isinstance(spec, list) and isinstance(val, str) and val not in spec and kind != "LoadImage":
                raise RuntimeError(f"{kind}.{key}: not available: {val}")

def prepare_atlas(source, out, cols, rows):
    from PIL import Image
    im = Image.open(source).convert("RGBA")
    if im.width % cols or im.height % rows:
        raise ValueError("Atlas dimensions not divisible by grid")
    count = cols * rows
    if count not in (8,16,32):
        raise ValueError("Only 8, 16, 32 direction grids supported")
    w, h = im.width // cols, im.height // rows
    out.mkdir(parents=True, exist_ok=True)
    for v, angle in (("front",0),("right",90),("back",180),("left",270)):
        i = count * angle // 360
        x, y = (i % cols)*w, (i // cols)*h
        im.crop((x,y,x+w,y+h)).save(out / (v + ".png"))

def prepare_images(folder, out):
    from PIL import Image
    out.mkdir(parents=True, exist_ok=True)
    result = {}
    for v in VIEWS:
        p = folder / (v + ".png")
        if not p.is_file():
            raise FileNotFoundError(p)
        im = Image.open(p).convert("RGBA")
        # Preserve all views' scale and pad to a common square; composite on neutral light grey.
        result[v] = im
    size = max(max(im.size) for im in result.values())
    for v, im in result.items():
        canvas = Image.new("RGBA",(size,size),(230,230,230,255))
        canvas.alpha_composite(im,((size-im.width)//2,(size-im.height)//2))
        p = out / (v + ".png")
        canvas.convert("RGB").save(p)
        result[v] = p
    return result

def run(args):
    run_id = uuid.uuid4().hex[:12]
    output = args.output / run_id
    output.mkdir(parents=True)
    sources = args.input
    if args.atlas:
        sources = output / "atlas_views"
        prepare_atlas(args.atlas, sources, args.cols, args.rows)
    jobs = [("whole", sources)]
    if args.parts:
        jobs += [("part_" + part.name, part) for part in sorted(args.parts.iterdir()) if part.is_dir()]
        if len(jobs) == 1:
            raise ValueError("No part directories")
    report = []
    info = request(args.server + "/object_info") if args.execute else None
    for name, folder in jobs:
        views = prepare_images(folder, output / name)
        prefix = f"dokadon_trial/{run_id}/{name}"
        images = {v: f"dokadon_trial/{run_id}/{name}/{p.name}" for v,p in views.items()}
        g = graph(images,prefix,args.model,args.seed,args.resolution,args.steps)
        if args.execute:
            images = {v:upload(args.server,p,run_id+"/"+name) for v,p in views.items()}
            g = graph(images,prefix,args.model,args.seed,args.resolution,args.steps)
            validate(g,info)
        (output / (name+"_prompt.json")).write_text(json.dumps(g,indent=2),encoding="utf-8")
        entry = {"job":name,"status":"prepared","prefix":prefix}
        report.append(entry)
        if args.execute:
            start = time.monotonic()
            res = request(args.server+"/prompt",json.dumps({"prompt":g}).encode(),{"Content-Type":"application/json"})
            pid = res["prompt_id"]
            entry.update(prompt_id=pid,status="queued")
            (output/"report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
            while time.monotonic()-start < args.timeout:
                hist = request(args.server+"/history/"+pid).get(pid)
                if hist:
                    entry.update(status=hist.get("status",{}).get("status_str","unknown"),
                                 seconds=round(time.monotonic()-start,2), history=hist)
                    break
                time.sleep(2)
            else:
                entry["status"]="timeout_job_may_still_be_running"
            (output/"report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
            if entry["status"] != "success":
                raise RuntimeError(f"Job {name}: {entry['status']}; see {output}")
    (output/"report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(output)

def self_test():
    g=graph({v:v+".png" for v in VIEWS},"test")
    assert len(g)==16
    cond=next(n for n in g.values() if n["class_type"]=="Hunyuan3Dv2ConditioningMultiView")
    assert set(cond["inputs"])==set(VIEWS)
    assert all(link[0] in g for n in g.values() for link in n["inputs"].values() if isinstance(link,list))
    assert len(graph({"front":"front.png"},"test"))==10
    try:
        graph({"back":"back.png"},"test")
    except ValueError:
        pass
    else:
        raise AssertionError("Accepted missing front")
    print("Graph self-test passed")

if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    src=p.add_mutually_exclusive_group()
    src.add_argument("--input",type=Path)
    src.add_argument("--atlas",type=Path)
    p.add_argument("--cols",type=int,default=4)
    p.add_argument("--rows",type=int,default=2)
    p.add_argument("--parts",type=Path)
    p.add_argument("--output",type=Path,default=Path("rabbit-3d-trials"))
    p.add_argument("--server",default="http://127.0.0.1:8188")
    p.add_argument("--model",default=MODEL)
    p.add_argument("--seed",type=int,default=42)
    p.add_argument("--resolution",type=int,default=256)
    p.add_argument("--steps",type=int,default=20)
    p.add_argument("--timeout",type=int,default=1800)
    p.add_argument("--execute",action="store_true")
    p.add_argument("--self-test",action="store_true")
    a=p.parse_args()
    if a.self_test:
        self_test()
    elif a.input or a.atlas:
        run(a)
    else:
        p.error("Specify --input or --atlas or --self-test")
