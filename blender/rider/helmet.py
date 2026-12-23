import numpy as np
from skimage.measure import marching_cubes
h=.0022
def grid(lo,hi):
    ax=[np.arange(l,u,h,dtype=np.float32) for l,u in zip(lo,hi)]; return ax,np.meshgrid(*ax,indexing='ij')
def smin(a,b,k): t=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*t-k*t*(1-t)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(x,y,z,c,r): X,Y,Z=(x-c[0])/r[0],(y-c[1])/r[1],(z-c[2])/r[2]; q=np.sqrt(X*X+Y*Y+Z*Z)+1e-6; g=np.sqrt((X/r[0])**2+(Y/r[1])**2+(Z/r[2])**2)+1e-6; return q*(q-1)/g
def box(x,y,z,c,b,r): a,d,e=np.abs(x-c[0])-b[0]+r,np.abs(y-c[1])-b[1]+r,np.abs(z-c[2])-b[2]+r; return np.sqrt(np.maximum(a,0)**2+np.maximum(d,0)**2+np.maximum(e,0)**2)+np.minimum(np.maximum(a,np.maximum(d,e)),0)-r
def ext(d,ax):
    v,f,_,_=marching_cubes(d,0); 
    v=(v*h+np.array([a[0] for a in ax])).astype(np.float32); vol=np.einsum('ij,ij->i',v[f[:,0]],np.cross(v[f[:,1]],v[f[:,2]])).sum(); return v,(f if vol>0 else f[:,::-1])
def arc(x,y,a,b): q=np.sqrt((x/a)**2+(y/b)**2)+1e-6; g=np.sqrt((x/a**2)**2+(y/b**2)**2)/q+1e-6; return (q-1)/g
def shell(x,y,z,o=0): # solid outer form, forward +y
    d=ell(x,y,z,(0,-.012,.022),(.127-o,.156-o,.136-o))
    t=np.clip((.02-z)/.14,0,1); low=np.maximum(arc(x,y+.012,.123-.018*t-o,.142-.03*t-o),np.maximum(z-.03,-.128+.30*np.clip(-y-.02,0,.2)-z+o*.2))
    return smin(d,low,.03)
def chin(x,y,z,w=.014,hh=.036):
    f=np.clip(y/.19,0,1); zc=-.088+.012*f; r=arc(x,y-.0,.112,.192); u,v=np.abs(r)-w+.008,np.abs(z-zc)-(hh-.006*f)+.008
    d=np.sqrt(np.maximum(u,0)**2+np.maximum(v,0)**2)+np.minimum(np.maximum(u,v),0)-.008
    beak=box(x,y,z-.0,(0,.19,-.082),(.034,.012,.026),.009)
    return np.maximum(smin(d,beak,.02),-y-.005)
ax,(x,y,z)=grid((-.15,-.19,-.16),(.15,.225,.18)); X=np.abs(x)
o=shell(x,y,z)
# sculpted lines: raised centre spine, swept side ridges
ridge=np.abs(X-(.050+.10*np.clip(-y,-.12,.15)*.25))-.010; o-=.0045*np.clip(1-np.clip(ridge,0,1)/.008,0,1)*np.clip((z-.06)/.04,0,1)
o-=.005*np.clip(1-np.clip(X-.013,0,1)/.007,0,1)*np.clip((z-.05)/.05,0,1)
crease=np.abs(z-(.018-.22*(y+.02)))-.004; o+=.0035*np.clip(1-np.clip(crease,0,1)/.006,0,1)*np.clip((X-.075)/.03,0,1)*(y<.07)
solid=smin(o,chin(x,y,z),.022)
inner=shell(x,y,z,.020); hole=np.maximum(-inner,solid); 
hole=smax(hole,-np.maximum(arc(x,y,.097,.170),np.maximum(z+.03,-.2-z)),.004) # breathing room behind the chin bar
# face opening
op=box(x,y,z,(0,.16,-.006+0*y),(.150,.125,.050),.03); tilt=z-.10*np.clip(X-.05,0,1); op=box(x,y,tilt,(0,.165,-.004),(.16,.128,.051),.03)
s=smax(hole,-op,.006)
lip=np.maximum(np.abs(op)-.0045,np.maximum(solid-.0025,-(solid+.02)))
s=smin(s,np.where(y>.02,lip,1),.003)
# vents
def slot(px,py,ang,L,w,zl):
    c,q=np.cos(ang),np.sin(ang); a=(X-px)*c+(y-py)*q; b=-(X-px)*q+(y-py)*c; return np.maximum(np.sqrt(np.maximum(np.abs(b)-L,0)**2+a*a)-w,zl-z)
for v in (slot(.031,.055,.0,.022,.0075,.06),slot(.031,-.045,.05,.03,.0075,.06),slot(.074,-.03,.12,.026,.007,.05),slot(.070,.045,.15,.014,.006,.05)): s=smax(s,-v,.003)
rear=np.maximum(np.maximum(np.abs(z-.012)-.009,np.abs(X-.045)-.026),y+.05); s=smax(s,-rear,.003)
for zz in (-.095,-.071): s=smax(s,-np.maximum(np.maximum(np.abs(z-zz)-.0062,np.abs(X-.013)-.0095),.15-y),.002)
side=np.maximum(np.maximum(np.abs((z+.086)+.25*(X-.08))-.008,np.abs(y-.115)-.028),.04-X); s=smax(s,-side,.003)
P={}
P['shell']=ext(s,ax)
lin=np.maximum(shell(x,y,z,.012),-shell(x,y,z,.024)); lin=np.maximum(lin,-(op-.004)); lin=np.minimum(lin,np.maximum(chin(x,y,z,.005,.028),-(y-.02)))
P['liner']=ext(lin,ax)
# goggles: strap band, frame, lens
surf=lambda c:y-(.150-5.2*x*x-6*x**4*20-.25*np.abs(z)*.2+c)
out=lambda a,b,n=3.2:((np.abs(x)/a)**n+(np.abs(z+.004-.10*np.clip(X-.05,0,1)-.016*np.exp(-(x/.018)**2)*(z<-.004)*0)/b)**n)**(1/n)*b-b
nose=np.sqrt((x/1.0)**2+(z+.052)**2)-.020
O=smax(out(.091,.043),-nose,.008); I=smax(out(.081,.033),-(nose-.008),.008)
fr=smax(smax(O,np.abs(surf(-.008))-.014,.006),-np.maximum(I,-.0),.003); P['frame']=ext(np.maximum(fr,-(I)),ax)
P['lens']=ext(np.maximum(I-.003,np.abs(surf(.001))-.0022),ax)
strap=np.maximum(np.abs(o-.0025)-.0022,np.maximum(np.abs(z+.002-.03*np.clip(y,-.2,.1))-.019,y-.062)); 
link=np.maximum(np.abs(arc(x,y,.1255-.16*np.clip(y-.055,0,1),.40))-.0022,np.maximum(np.abs(z+.002-.03*np.clip(y,-.2,.1))-.017,np.maximum(.045-y,y-.118))); strap=smin(strap,link,.004); P['strap']=ext(strap,ax)
# visor
a2,(x,y,z)=grid((-.13,-.02,.03),(.13,.30,.18)); X=np.abs(x)
w=.116-.0*y-.55*np.clip(y-.09,0,1)**1.35*1.0
zs=.100+.22*(y-.03)-.42*(y-.03)**2-2.6*x*x-9*x**4
zs=zs+.0035*np.exp(-((X-.043)/.010)**2)-.003*np.exp(-(x/.016)**2)
front=y-(.255-2.6*x*x); back=(.050-1.35*np.clip(X-.062,0,1))-y
pl=smax(smax(X-w,front,.03),back,.012)
v=smax(pl,np.abs(z-zs)-.0034,.004)
v=smax(v,-np.maximum(np.maximum(np.abs(X-.060+.12*(y-.12))-.008,np.abs(y-.135)-.040),-1),.004)
v=smax(v,-shell(x,y,z,.002),.002)
bolt=np.maximum(np.sqrt((y-.012)**2+(z-.062)**2)-.0105,np.abs(X-.121)-.009); v=smin(v,np.maximum(bolt,-shell(x,y,z,.002)),.004)
P['visor']=ext(v,a2)
np.savez('/tmp/r/helmet.npz',**{k+'_v':a for k,(a,_) in P.items()},**{k+'_f':b for k,(_,b) in P.items()}); print({k:(len(a),len(b)) for k,(a,b) in P.items()})
