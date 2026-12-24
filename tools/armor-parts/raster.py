import numpy as np
def raster(q,size):  # triangles in pixel coords -> index & barycentric
    idx=np.full((size,size),-1,np.int32);wt=np.zeros((size,size,2),np.float32)
    for i in range(0,len(q),2000):
        t=q[i:i+2000];lo=np.maximum(0,np.floor(t.min(1))).astype(int);hi=np.minimum(size-1,np.ceil(t.max(1))).astype(int)
        w,h=np.maximum(hi-lo+1,0).T;cnt=w*h;k=np.repeat(np.arange(len(t)),cnt);off=np.arange(len(k))-(np.cumsum(cnt)-cnt)[k]
        x,y=lo[k].T;x=x+off%w[k];y=y+off//w[k];a=t[:,0];b=t[:,1]-a;c=t[:,2]-a
        det=(b[:,0]*c[:,1]-b[:,1]*c[:,0]);det[abs(det)<1e-12]=1e-12;det=det[k]
        dx=x-a[k,0];dy=y-a[k,1];r=(dx*c[k,1]-dy*c[k,0])/det;s=(dy*b[k,0]-dx*b[k,1])/det
        e=.02;g=(r>=-e)&(s>=-e)&(r+s<=1+e);idx[y[g],x[g]]=k[g]+i;wt[y[g],x[g]]=np.column_stack([r[g],s[g]])
    return idx,wt
