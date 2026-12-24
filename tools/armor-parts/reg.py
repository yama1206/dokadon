"""Bend a drawn outline onto the shape's outline, on a quarter-size grid (seconds instead of a minute). d with B(p+d)=A(p), full-size (dy,dx)."""
import numpy as np
from scipy import ndimage as nd
def register(A,B):
  sd=lambda m:(nd.distance_transform_edt(m)-nd.distance_transform_edt(~m)).astype(np.float32)
  a0,b0=sd(A)[2::4,2::4]/4,sd(B)[2::4,2::4]/4;S=a0.shape[0];d=np.zeros((2,S,S),np.float32);g=np.mgrid[:S,:S].astype(np.float32)
  for clip,sg,its in ((10,11,45),(5,6.5,60),(2.5,4.5,60)):
    a=np.clip(a0,-clip,clip);b=np.clip(b0,-clip,clip);gb=np.stack(np.gradient(nd.gaussian_filter(b,.6)));near=np.exp(-(a0/clip)**2*.5);den=nd.gaussian_filter(near,sg)+.02
    for _ in range(its):
      c=g+d;e=a-nd.map_coordinates(b,c,order=1,mode='nearest');gw=np.stack([nd.map_coordinates(x,c,order=1,mode='nearest') for x in gb]);st=gw*e/(gw**2).sum(0).clip(.15)
      d+=np.clip(np.stack([nd.gaussian_filter(x*near,sg) for x in st])/den,-1,1)*.7
      d=np.stack([nd.gaussian_filter(x,1.5) for x in d])
  f=np.stack([nd.zoom(x,4,order=1)*4 for x in d]);G=np.mgrid[:1024,:1024];W=nd.map_coordinates(B.astype(np.float32),G+f,order=1)>.5;iou=lambda p,q:(p&q).sum()/(p|q).sum()
  return f,iou(A,B),iou(A,W)
