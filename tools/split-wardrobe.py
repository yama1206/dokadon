"""Split a single textured, Y-up T pose into nine parts using the rabbit template.

The 1200-unit guide runs from ear tip to sole. Pass measured crown,
waist and leg landmarks in JSON to adapt other silhouettes. Review every cut.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import trimesh

PARTS = ['head','body','waist','upperArmL','upperArmR','armL','armR','legL','legR']
# Fitted coordinates, in metres. Runtime splits crossing triangles exactly
# (wardrobe-sleeves.js); the source pass preserves every original UV triangle.
SHOULDER, ELBOW = .275, .432
GUIDE = dict(neck=222, belt=425, thigh=695,
             leg_width=130, skirt_back=-19, crown=0)

def fit(points, male):
    x,y,z = points.T
    a = abs(x)
    def ramp(t,low,high):
        return np.clip((t-low)/(high-low),0,1)
    arm = ramp(a,95,195)*ramp(y,225,280)*(1-ramp(y,410,435))
    leg = ramp(y,675,820)*(1-ramp(a,120,150))
    height = np.interp(y,[0,100,220,285,340,420,480,630,710,800,950,1070,1200],
                       [-39,-4,58,77,92,133,158,190,221,279,326,373,414])
    height = height*(1-arm)+(92+(y-340)*.40)*arm
    width = x*np.interp(y,[0,200,310,420,495,700,920,1200],
                       [.42,.44,.43 if male else .38,.55 if male else .46,.43,.387,.36,.37])
    width = width*(1-arm)+arm*x*(.38 if male else .37)
    width += np.sign(x)*leg*np.interp(y,[690,800,1070,1200],
                                       [0,6 if male else 4,14 if male else 9,16 if male else 10])
    depth = z*.374+np.interp(y,[0,200,310,410,490,620,750,950,1200],[0,0,-4,-17,-5,-3,-15,-20,-18])
    depth = depth*(1-arm)+arm*(z*.42-(18 if male else 16))
    return np.column_stack([width/210.6+.004,.9865-height/210.6,depth/210.6])

def split(path, dest, sex, guide):
    source = trimesh.load(path, force='scene', process=False)
    if len(source.graph.nodes_geometry)!=1:
        raise ValueError('入力は分割前の単一メッシュを使用してください')
    node=source.graph.nodes_geometry[0]
    matrix,key=source.graph[node]
    m=source.geometry[key].copy().apply_transform(matrix)
    if getattr(m.visual,'uv',None) is None:
        raise ValueError('UV付きGLBが必要です')
    low,high=m.bounds
    factor=(1200-guide['crown'])/(high[1]-low[1])
    points=(m.vertices-[(low[0]+high[0])/2,high[1],0])*[factor,-factor,factor]
    points[:,1]+=guide['crown']
    x,y,z=points[m.faces].mean(axis=1).T
    a=abs(x)
    labels=np.where(y<guide['belt'],1,2)
    labels[y<guide['neck']+np.clip((z-30)*.16,-10,14)]=0
    labels[(a>145)&(y<guide['neck']+8)]=0
    vertices=fit(points,sex=='male')
    fitted_x=vertices[m.faces,0].mean(axis=1)-.004
    arm=(labels==1)&(abs(fitted_x)>SHOULDER)
    labels[arm]=3+2*(abs(fitted_x[arm])>ELBOW).astype(int)+(fitted_x[arm]<0)
    leg=(y>guide['thigh']+np.interp(a,[0,20,55],[57,15,0]))&(a<guide['leg_width'])&((z>guide['skirt_back'])|(y>900))
    labels[leg]=7+(x[leg]<0)
    result=trimesh.Scene()
    for i,name in enumerate(PARTS):
        faces=m.faces[labels==i]
        if not len(faces):
            raise ValueError(f'{name} に面がありません。ガイド位置を確認してください')
        indices,remap=np.unique(faces,return_inverse=True)
        visual=trimesh.visual.TextureVisuals(uv=m.visual.uv[indices],material=m.visual.material)
        part=trimesh.Trimesh(vertices[indices],remap.reshape(-1,3),visual=visual,process=False)
        result.add_geometry(part,geom_name=name,node_name=name)
    data=result.export(file_type='glb')
    import io
    check=trimesh.load(io.BytesIO(data),file_type='glb',force='scene',process=False)
    for i,name in enumerate(PARTS):
        part=check.geometry[name]
        before=m.faces[labels==i]
        assert np.allclose(part.triangles,vertices[before],atol=1e-6)
        assert np.allclose(part.visual.uv[part.faces],m.visual.uv[before],atol=1e-6)
    dest.parent.mkdir(exist_ok=True,parents=True)
    dest.write_bytes(data)
    print(path.name, len(m.faces), 'triangles, nine verified parts')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('sources',type=Path,nargs='+')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--sex',choices=['female','male'],required=True)
    parser.add_argument('--guide',type=Path)
    args=parser.parse_args()
    guide=GUIDE | (json.loads(args.guide.read_text('utf8')) if args.guide else {})
    for source in args.sources:
        target=args.out/(source.stem+'-'+args.sex+'.glb')
        if target.exists():
            raise FileExistsError(target)
        split(source,target,args.sex,guide)
