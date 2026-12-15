"""Cut the face opening out of a head mesh and report where the hunter's own face goes."""
import numpy as np
EYE=dict(boar=dict(male=(3,410.5,437),female=(1.5,423,449)),bull=dict(male=(1.3,411,440.5),female=(.6,416.5,446)))
POLY=dict(boar=dict(
 male=[(-12.5,430),(-13,436),(-12,441),(-9,443.5),(-6.5,442.5),(-5,447),(-3.5,441),(-1,432),(1.5,440),(5,441.5),(8.5,443),(10.5,448),(12.5,443.5),(15,442.5),(18,439.5),(20,435),(20,429),(18,422),(13.5,416),(8,411.5),(3,409),(-2,410),(-7,414),(-11,420)],
 female=[(-15,443),(-15.5,449),(-13,453),(-9,454.5),(-7.5,458),(-6,453.5),(-4,449),(-2,442.5),(0,446),(4,452),(7.5,458),(10.5,464),(12.5,456),(16,453.5),(18.5,449),(18.5,441),(17,434),(12,428),(7,424),(2,422),(-3,423),(-8,428),(-13,435)]),bull=dict(
 male=[(-18,441),(-17,446.5),(-10,447.5),(-5,444),(-1.5,437),(1.2,433),(4,437),(8,444),(13,447.5),(19,446.5),(20.5,441),(17,432),(15.5,424),(11,416.5),(6,412),(1.5,410),(-3,412),(-8,416.5),(-12.5,424),(-14,432)],
 female=[(-19,445),(-17,450.5),(-11,451.5),(-5,449),(-2,444.5),(0.5,442),(3,444.5),(6,449),(12,451.5),(18,450.5),(20,445),(18,437),(15,430),(11,424),(6,419),(1,415.5),(-4,419),(-9,424),(-14,430),(-17,437)]))
def signed(p,poly):  # negative inside
    a=np.array(poly,float);b=np.roll(a,-1,0);d=b-a;best=np.full(len(p),1e9);inside=np.zeros(len(p),bool)
    for o,e,q in zip(a,d,b):
        t=np.clip(((p-o)@e)/(e@e),0,1);best=np.minimum(best,np.linalg.norm(p-o-t[:,None]*e,axis=1))
        c=(o[1]>p[:,1])!=(q[1]>p[:,1])
        with np.errstate(divide='ignore',invalid='ignore'):x=(q[0]-o[0])*(p[:,1]-o[1])/(q[1]-o[1])+o[0]
        inside^=c&(p[:,0]<x)
    return np.where(inside,-best,best)
def cut(V,arrays,F,use,poly,zmin,size=1.2):
    """Remove V's faces (rows of F selected by use) inside poly in front of zmin. arrays follow the vertices."""
    A=[V,*arrays]
    keep=F[~use];G=F[use]
    near=lambda G:(signed(A[0][G].mean(1)[:,:2],poly)<3)&(A[0][G][:,:,2].max(1)>zmin)
    n=near(G);keep=np.concatenate([keep,G[~n]]);G=G[n]
    def split(G,pairs,t):  # new vertices on edges
        new=len(A[0])+np.arange(len(pairs))
        for i in range(len(A)):
            a,b=A[i][pairs[:,0]],A[i][pairs[:,1]];w=t.reshape(-1,*[1]*(a.ndim-1))
            A[i]=np.concatenate([A[i],(a*(1-w)+b*w).astype(A[i].dtype)])
        return new
    for _ in range(5):
        e=np.stack([np.linalg.norm(A[0][G[:,(j+1)%3]]-A[0][G[:,j]],axis=1) for j in range(3)],1);big=e.max(1)>size
        if not big.any():break
        B=G[big];j=e[big].argmax(1);r=np.arange(len(B));a,b,c=B[r,j],B[r,(j+1)%3],B[r,(j+2)%3]
        m=split(G,np.stack([a,b],1),np.full(len(B),.5))
        G=np.concatenate([G[~big],np.stack([a,m,c],1),np.stack([m,b,c],1)])
    f=signed(A[0][:,:2],poly);f=np.where(A[0][:,2]>zmin,f,np.maximum(f,zmin-A[0][:,2]))
    s=f[G]>0;k=s.sum(1);out=[G[k==3]]
    for cnt in(1,2):
        B=G[k==cnt];sb=s[k==cnt];
        if not len(B):continue
        j=(sb if cnt==1 else ~sb).argmax(1);r=np.arange(len(B));a,b,c=B[r,j],B[r,(j+1)%3],B[r,(j+2)%3]
        ab=split(G,np.stack([a,b],1),f[a]/(f[a]-f[b]));ac=split(G,np.stack([a,c],1),f[a]/(f[a]-f[c]))
        out+= [np.stack([a,ab,ac],1)] if cnt==1 else [np.stack([ab,b,c],1),np.stack([ab,c,ac],1)]
    return A[0],A[1:],np.concatenate([keep,*out])
