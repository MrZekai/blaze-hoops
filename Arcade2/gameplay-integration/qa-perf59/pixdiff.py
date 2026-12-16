import sys,numpy as np
from PIL import Image
a,b=sys.argv[1],sys.argv[2]
A=np.asarray(Image.open(a).convert('RGB')).astype(int);B=np.asarray(Image.open(b).convert('RGB')).astype(int)
d=np.abs(A-B);px=(d.sum(axis=2)>0)
print(f"{a.split('/')[-1]} vs {b.split('/')[-1]}: differing pixels {px.sum()} / {px.size} ({100*px.mean():.4f}%), mean abs diff {d.mean():.5f}/255, max {d.max()}, RMSE {np.sqrt((d**2).mean()):.4f}, >8 levels: {(d.max(axis=2)>8).sum()}")
