"""太刀の動きと、大剣を前に構えて歩く動きを、NVIDIA Kimodo（本物の人の動きから学んだ道具）で作る。

刀の通り道（右手が握る所・刀の向き・刃の向き）と腰の高さ、踏み込む足の位置をコマごとに決め、
その間の体の動きを Kimodo に作らせる。出どころと条件は docs/hunter-3d/MOTIONS.md。

  準備：https://github.com/nv-tlabs/kimodo を入れ、Kimodo-SOMA-RP-v1.2 を取っておく。
  作る：python tools/tachi-from-kimodo.py make 出力先 案の数 段の数 種 [名前 ...]
  選ぶ：python tools/tachi-from-kimodo.py pack 出力先 名前=案の番号 ...   → tools/motions-tachi.npz

今の動き：太刀は「make 出力先 6 40 51」、gwalk と gstand は「make 出力先 4 40 61 gwalk gstand」、
選んだ案は down=4 kesa=0 thrust=5 rise=1 cross=4 back=1 spin=3 gwalk=1 gstand=1。
計算する機械が違うと同じ種でも少し違う動きになるので、選びなおすこと。
言葉の読み取りに大きなモデルが要る。読み取った結果を {文: 値} で torch.save した物があれば、環境変数 KIMODO_TEXTS で渡せる。
"""
import os
import sys
import time
from pathlib import Path

import numpy as np

# 1つの形：コマ, (右手が握る所, 刀の向き, 刃の向きのめやす), 腰の高さ, 腰の前後, 腰の向き（度、左が正）
CH=((-.02,1.06,.42),(.02,.45,.89),(0,-.89,.45))       # 中段の構え
def K(f,p,hy=.89,z=0,head=-6): return (f,*p,hy,z,head)
def turned(p,deg):
    c,s=np.cos(np.radians(deg)),np.sin(np.radians(deg)); return tuple(tuple((x*c+z*s,y,-x*s+z*c)) for x,y,z in p)
HI=((-.22,1.46,.04),(-.25,.72,-.65),(.1,.65,.75))      # 右肩の上に振りかぶる
IN=((-.02,1.20,.52),(-.05,.25,.96),(.65,-.72,.2))      # 斜めに斬りこむ
LO=((.20,.92,.36),(.66,-.38,.65),(.4,-.8,-.4))         # 左の腰まで振りぬく
WL={
'down':("A person holding a katana with both hands raises it above the head and cuts straight down while stepping forward.",44,[
 K(0,CH),K(5,((-.02,1.44,.28),(0,.95,.3),(0,-.3,.95)),.91),K(9,((-.03,1.68,.10),(0,.55,-.83),(0,.83,.55)),.93,.05),
 K(13,((-.02,1.60,.32),(0,.95,.3),(0,-.3,.95)),.89,.14),K(15,((0,1.32,.54),(0,.42,.9),(0,-.9,.42)),.85,.22,0),K(18,((0,.98,.46),(0,-.2,.97),(0,-.97,-.2)),.81,.26,0),
 K(27,((0,.97,.44),(0,-.15,.98),(0,-.98,-.15)),.81,.25,0),K(43,CH,.89,.06)]),
'kesa':("A person holding a katana with both hands performs a powerful diagonal slash from the right shoulder down to the left hip, lunging forward.",44,[
 K(0,CH),K(9,HI,.91,.03,-24),K(13,((-.16,1.46,.32),(-.55,.75,.36),(.5,-.2,.8)),.87,.14,-10),K(15,IN,.84,.22,5),K(18,LO,.80,.27,18),K(27,LO,.80,.27,20),K(43,CH,.89,.06)]),
'thrust':("A person holding a katana with both hands pulls it back to the side and lunges forward with a straight thrust.",42,[
 K(0,CH),K(7,((-.20,1.24,.08),(.05,.03,1),(0,-1,0)),.87,-.06,-28),K(10,((-.18,1.24,.14),(.05,.02,1),(0,-1,0)),.85,.02,-22),K(13,((0,1.28,.60),(0,.03,1),(0,-1,0)),.80,.26,5),
 K(16,((0,1.28,.63),(0,.03,1),(0,-1,0)),.79,.30,6),K(23,((0,1.26,.60),(0,.04,1),(0,-1,0)),.80,.29,5),K(30,((-.02,1.14,.46),(0,.3,.95),(0,-.95,.3)),.85,.18),K(41,CH,.89,.06)]),
'rise':("A person holding a katana with both hands slashes upward diagonally from the low right to the high left, stepping forward.",44,[
 K(0,CH),K(8,((-.26,.90,.04),(-.35,-.42,-.84),(-.2,-.85,.45)),.81,-.02,-32),K(11,((-.24,.90,.20),(-.55,-.72,.40),(.3,.3,.9)),.82,.08,-20),K(14,((-.02,1.14,.52),(-.05,.0,1),(.5,.85,0)),.86,.18,0),
 K(17,((.14,1.52,.34),(.45,.80,.40),(.3,.5,-.8)),.92,.22,16),K(26,((.14,1.54,.28),(.40,.86,.30),(.3,.4,-.8)),.92,.22,16),K(43,CH,.89,.06)]),
'cross':("A person holding a katana with both hands performs two quick diagonal slashes, first down to the left and then back up to the right, stepping forward.",50,[
 K(0,CH),K(7,HI,.91,.03,-24),K(11,IN,.84,.20,5),K(13,LO,.81,.24,18),K(15,((.21,.92,.36),(.76,-.36,.54),(.65,.1,-.76)),.81,.25,20),K(17,((.18,.98,.42),(.70,-.14,.70),(.3,.85,-.3)),.82,.26,14),
 K(20,((0,1.20,.52),(.05,.15,1),(-.75,.62,0)),.85,.28,0),K(23,((-.20,1.44,.34),(-.62,.60,.5),(-.72,.2,-.66)),.90,.30,-18),K(31,((-.24,1.46,.28),(-.66,.66,.36),(-.65,.2,-.73)),.90,.29,-20),K(49,CH,.89,.08)]),
'back':("A person holding a katana with both hands leaps backward while slashing down in front.",44,[
 K(0,CH),K(6,((-.10,1.54,.14),(-.1,.72,-.68),(0,.7,.7)),.90,0,-12),K(10,((-.04,1.48,.40),(-.1,.85,.5),(.1,-.5,.85)),.87,-.12),K(12,((0,1.16,.52),(0,.1,1),(.2,-1,.1)),.83,-.24,0),
 K(16,((.06,.95,.42),(.25,-.25,.93),(.1,-.95,-.3)),.80,-.48,6),K(26,((.04,.96,.42),(.12,-.1,.99),(0,-1,-.1)),.81,-.62,4),K(43,CH,.89,-.62)]),
'spin':("A person holding a katana with both hands spins around in a full circle and delivers a sweeping horizontal slash.",62,[K(0,CH)]+[
 K(f,turned(((x,y,z),u,e),h),hy,.12*min(1,f/28),h) for f,h,(x,y,z),u,e,hy in(
  (7,-28,(-.22,1.10,.16),(-.62,.10,-.78),(-.78,0,.62),.86),(11,32,(-.24,1.08,.24),(-.92,.05,.1),(0,0,1),.85),(15,105,(-.22,1.08,.30),(-.92,.02,.3),(.3,0,.92),.84),(19,185,(-.20,1.08,.36),(-.82,.02,.55),(.55,0,.82),.84),
  (23,265,(-.13,1.10,.44),(-.55,0,.83),(.83,0,.55),.83),(27,342,(-.02,1.10,.52),(0,0,1),(1,0,0),.82),(31,376,(.19,1.06,.38),(.85,-.05,.5),(.5,0,-.85),.82),
  (39,382,(.22,1.05,.34),(.90,-.08,.4),(.4,0,-.9),.82))]+[K(61,CH,.89,.08,354)]),
'stance':("A person stands ready in a samurai stance with knees slightly bent, holding a katana with both hands in front.",60,[K(f,CH,.89,0,-14) for f in(0,15,30,45,59)]),
}

def fill(keys):
    """間が7コマより長い所に、間の形を足す（刀がぶれないように）。"""
    out=[keys[0]]
    for a,b in zip(keys,keys[1:]):
        n=int(np.ceil((b[0]-a[0])/7))
        for i in range(1,n):
            w=i/n; w=w*w*(3-2*w); m=[np.array(x,float)*(1-w)+np.array(y,float)*w for x,y in zip(a[1:],b[1:])]
            out.append((round(a[0]+(b[0]-a[0])*i/n),*m[:3],float(m[3]),float(m[4]),float(m[5])))
        out.append(b)
    return out
WL={k:(p,n,fill(v)) for k,(p,n,v) in WL.items()}
# 踏み込み：コマ, 腰から見た左足 (横, 前後), 右足 (横, 前後)。前の足をしっかり曲げ、後ろの足を伸ばす
WIDE=((.17,.44),(-.17,-.52))
STEP={'down':[(16,*WIDE),(27,*WIDE)],'kesa':[(16,*WIDE),(27,*WIDE)],'thrust':[(13,(.14,.50),(-.16,-.56)),(23,(.14,.50),(-.16,-.56))],
 'rise':[(9,(.20,.36),(-.24,-.42)),(18,(.17,.36),(-.17,-.46)),(27,(.17,.36),(-.17,-.46))],'cross':[(12,*WIDE),(20,*WIDE),(31,*WIDE)],
 'back':[(17,(.18,.46),(-.18,-.46)),(26,(.18,.46),(-.18,-.46))],'spin':[(28,(.20,.44),(-.20,-.50)),(39,(.20,.44),(-.20,-.50))]}
# 腰の高さと、体のひねりを大きくする
def bold(n,keys):
    out=[]
    for k in keys:
        f,g,u,e,hy,z,h=k; low=[s[0] for s in STEP.get(n,())]
        if low and low[0]-1<=f<=low[-1]+1: hy=min(hy,.735) if n!='rise' or f<13 else .84
        if n in('kesa','cross','rise') and 0<f<keys[-1][0]: h=(h+6)*1.55-6
        out.append((f,g,u,e,hy,z,h))
    return out
WL={k:(p,n,bold(k,v)) for k,(p,n,v) in WL.items()}

# 大剣を低く持って歩く（1周期 .8 秒、体の前に柄、切っ先は前へ少し上げる）と、同じ持ち方の構え
def low(f,z,s): # s：歩みの位相
    b=.012*np.cos(4*np.pi*s); w=np.sin(2*np.pi*s)
    return K(f,((.03+.012*w,.98+b,.36),(-.10,.36+.02*np.cos(4*np.pi*s),.93),(.02,-.93,.36)),.92+b*.8,z,-18+5*w)
WL['gwalk']=("A person walks forward carrying a heavy two-handed greatsword low in front of the hips.",97,[low(f,f/30*1.9,f/24) for f in range(0,97,4)])
WL['gstand']=("A person stands ready holding a heavy greatsword low with both hands, knees slightly bent.",60,[low(f,0,0) for f in range(0,60,8)]+[low(59,0,0)])

A=np.radians(20); TWO=.22; unit=lambda v:np.array(v,float)/np.linalg.norm(v)
def hands(C,u,e):
    u=unit(u); e=np.array(e,float); e=unit(e-u*(e@u)); C=np.array(C,float)
    z=np.cos(A)*u-np.sin(A)*e; f=np.cos(A)*e+np.sin(A)*u; out=[]
    for s,c in((-1,C),(1,C-u*TWO)):   # 右手、左手
        x=s*f; y=np.cross(z,x); R=np.stack([x,y,z],1); out.append((c-f*.085+y*.02,R))  # 手のひらは y の反対側
    return out

class Hold:
    """両手の位置と向き、腰の高さと道すじだけを決める。"""
    def __init__(s,sk,keys,off,step=()):
        import torch
        s.f=torch.tensor([k[0] for k in keys]); n=sk.bone_index; P,R=[],[]
        for k in keys:
            for (w,r),(h,m) in zip(hands(np.array(k[1])+[0,0,k[5]],k[2],k[3]),(('RightHand','RightHandMiddleEnd'),('LeftHand','LeftHandMiddleEnd'))):
                P+=[w,w+r@off[m]]; R+=[r]
        J=[n['RightHand'],n['RightHandMiddleEnd'],n['LeftHand'],n['LeftHandMiddleEnd']]
        t=lambda a:torch.tensor(np.array(a),dtype=torch.float32)
        pairs=[[k[0],j] for k in keys for j in J]
        for k in keys:   # 頭：腰からの傾き（度）で決める。腰が低いほど前へ傾ける
            l=np.radians(np.interp(k[4],[.72,.85,.89,.93],[24,14,5,0])); h=np.radians(k[6]); P.append(np.array([.57*np.sin(l)*np.sin(h),k[4]+.57*np.cos(l),k[5]+.57*np.sin(l)*np.cos(h)+.03])); pairs.append([k[0],n['Head']])
        # 足：始めと終わりは、構えと同じ立ち位置
        ft=FEET; rp=[[k[0],j] for k in keys for j in(J[0],J[2])]
        for k in(keys[0],keys[-1]) if step else ():
            h=np.radians(k[6]); T=np.array([[np.cos(h),0,np.sin(h)],[0,1,0],[-np.sin(h),0,np.cos(h)]])
            for i,j in enumerate(('LeftFoot','LeftToeBase','RightFoot','RightToeBase')): P.append(T@ft['P'][i]+[0,0,k[5]]); pairs.append([k[0],n[j]])
            for i,j in enumerate(('LeftFoot','RightFoot')): R.append(T@ft['R'][i]); rp.append([k[0],n[j]])
        for f,l,r in step:
            f=min((k[0] for k in keys),key=lambda x:abs(x-f))
            a=[k[0] for k in keys]; z,hd=(np.interp(f,a,[k[i] for k in keys]) for i in(5,6)); h=np.radians(hd if hd>200 else 0)
            for (x,d),j,toe in((l,'Left',0),(r,'Right',-35)):
                q=h+np.radians(toe); back=toe<0
                P.append([x*np.cos(h)+d*np.sin(h),.13 if back else .07,z-x*np.sin(h)+d*np.cos(h)]); pairs.append([f,n[j+'Foot']])
                P.append(np.array(P[-1])+[.134*np.sin(q),-.105 if back else -.05,.134*np.cos(q)]); pairs.append([f,n[j+'ToeBase']])
        s.pi=torch.tensor(pairs); s.ri=torch.tensor(rp)
        s.P,s.R=t(P),t(R); s.y=t([k[4] for k in keys]); s.r=t([[0,k[5]] for k in keys]); s.h=t([[np.cos(np.radians(k[6])),np.sin(np.radians(k[6]))] for k in keys])
    def update_constraints(s,d,i):
        for k,v,x in(('global_joints_positions',s.P,s.pi),('global_joints_rots',s.R,s.ri),('smooth_root_2d',s.r,s.f),('root_y_pos',s.y,s.f),('global_root_heading',s.h,s.f)): d[k].append(v); i[k].append(x)

# 構えの足（左足・左つま先・右足・右つま先の位置と、左右の足の向き）
FEET=dict(P=np.array([[ 0.2535, 0.0697, 0.1205], [ 0.318 , 0.0257, 0.2386], [-0.1539, 0.129 ,-0.205 ], [-0.1872, 0.0208,-0.1188]]),
 R=np.array([[[ 0.8873,-0.0974, 0.4508], [ 0.0848, 0.9952, 0.0481], [-0.4534,-0.0044, 0.8913]], [[ 0.9403,-0.1467,-0.3071], [-0.0193, 0.8778,-0.4786], [ 0.3397, 0.4559, 0.8226]]]))

def make(out,samples,steps,seed,names):
    import torch
    from kimodo.model.load_model import load_model
    texts=os.environ.get('KIMODO_TEXTS')
    if texts:
        table=torch.load(texts)
        class Texts:
            def __call__(s,t): return torch.stack([table[x] for x in t])[:,None].float(),[1]*len(t)
            def to(s,d): return s
            def eval(s): return s
            def get_device(s): return torch.device('cpu')
    device='cuda' if torch.cuda.is_available() else 'cpu'
    m=load_model('Kimodo-SOMA-RP-v1.2',device=device,**(dict(text_encoder=Texts()) if texts else {}))
    sk=m.skeleton; nj=sk.neutral_joints.cpu().numpy(); ix=sk.bone_index
    off={a:nj[ix[a]]-nj[ix[b]] for a,b in(('RightHandMiddleEnd','RightHand'),('LeftHandMiddleEnd','LeftHand'))}
    os.makedirs(out,exist_ok=True)
    for n in names or WL:
        text,frames,keys=WL[n]; torch.manual_seed(seed); t=time.time(); hold=Hold(sk,keys,off,STEP.get(n,()))
        o=m([text]*samples,frames,steps,constraint_lst=[hold]*samples,return_numpy=True,progress_bar=lambda x:x,cfg_weight=[2.,2.])
        np.savez(f'{out}/{n}.npz',prompt=text,bones=list(ix),index=list(ix.values()),**o); print(n,round(time.time()-t,1),flush=True)

def pack(src,picks):
    """選んだ案から、狩人の骨に当たる関節だけを取り出す。"""
    bones={'hips':'Hips','spine':'Spine1','chest':'Chest','neck':'Neck1','head':'Head'}
    for a,b in(('L','Left'),('R','Right')): bones.update({'uArm'+a:b+'Arm','fArm'+a:b+'ForeArm','hand'+a:b+'Hand','thigh'+a:b+'Leg','shin'+a:b+'Shin','foot'+a:b+'Foot'})
    o={'joints':np.array(list(bones))}
    for pick in picks:
        n,k=pick.split('='); z=np.load(f'{src}/{n}.npz'); at=dict(zip(z['bones'],z['index'])); ix=[at[j] for j in bones.values()]
        o[n+'_turn']=z['global_rot_mats'][int(k)][:,ix].astype('f4'); o[n+'_place']=z['posed_joints'][int(k)][:,ix].astype('f4')
    np.savez_compressed(Path(__file__).with_name('motions-tachi.npz'),**o)

if __name__=='__main__':
    if sys.argv[1]=='make': make(sys.argv[2],*map(int,sys.argv[3:6]),sys.argv[6:])
    else: pack(sys.argv[2],sys.argv[3:])
