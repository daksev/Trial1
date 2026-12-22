from fit_drag import rs,np,json
import math
def fit(p,side):
 t=p[:,0];Y=p[:,1:]
 T=(t-t[0])/1000
 a,b=np.polyfit(T,Y,1);u=a/np.linalg.norm(a);w=np.array([-u[1],u[0]])
 if np.max(abs((Y-b)@w))>2.7:return None
 return b,u,np.linalg.norm(a)*.001,T.mean()
def rails(rs):
 for r in rs:
  for b in r['tracks']['rows']:
   if b['uncertain']:continue
   p=np.array(b['path'],float)
   for side,c in enumerate([266,996,739,2245]):
    k=side//2;sig=1 if side%2 else -1
    d=(p[:,k+1]-c)*sig
    for j in np.flatnonzero((d[1:-1]>=d[:-2])&(d[1:-1]>d[2:])&(d[1:-1]>-22))+1:
     if j<6 or j+6>=len(p) or d[j]-max(d[j-6],d[j+6])<25:continue
     x,y=p[j,1:]
     if k==0 and min(abs(y-v) for v in [739,1492,2245])<90 or k==1 and min(abs(x-v) for v in [266,996])<90:continue
     pre=fit(p[j-1:j-7:-1],1);post=fit(p[j+1:j+7],-1)
     if pre is None or post is None:continue
     a,u,vin,ti=pre;c2,v,vout,to=post
     det=np.linalg.det([u,v])
     if abs(det)<.12:continue
     h,l=np.linalg.solve(np.stack([u,-v],axis=1),c2-a)
     hit=a+h*u
     if abs(hit[k]-c)>10:continue
     vin+=vin/(.95+.45*vin)*(ti+h/1000/vin)
     vout+=vout/(.95+.45*vout)*(to-l/1000/vout)
     if min(vin,vout)<.1:continue
     yield [side,hit[k],vin,vout,abs(u[1-k]/u[k]),-v[k]*vout/(u[k]*vin),v[1-k]*vout/(u[1-k]*vin)]
if __name__=='__main__':
 a=np.array(list(rails(rs)))
 for i in range(4):
  b=a[a[:,0]==i]
  print(i,len(b),np.percentile(b[:,1],[10,25,50,75,90]).round(2))
 for lo,hi in zip([0,.2,.4,.7,1,1.5,2],[.2,.4,.7,1,1.5,2,10]):
  b=a[(a[:,4]>=lo)&(a[:,4]<hi)]
  if len(b):print(lo,len(b),np.percentile(b[:,4:],[25,50,75],axis=0).round(3))
 print(a[a[:,4]<.25].round(2)[:10])

