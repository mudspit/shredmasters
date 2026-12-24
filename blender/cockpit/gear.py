"""Cockpit parts as distance fields, in the game's own part spaces (x right, y up, z back)."""
import numpy as np
from skimage.measure import marching_cubes
def smin(a,b,k): t=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*t-k*t*(1-t)
def smax(a,b,k): return -smin(-a,-b,k)
class Gd:
    def __init__(s,lo,hi,h): s.lo=np.array(lo,np.float32); s.h=h; s.x,s.y,s.z=np.meshgrid(*[np.arange(a,b,h,dtype=np.float32) for a,b in zip(lo,hi)],indexing='ij')
    def cap(s,a,b,ra,rb=None):
        a,b=np.array(a,np.float32),np.array(b,np.float32); d=b-a; t=np.clip(((s.x-a[0])*d[0]+(s.y-a[1])*d[1]+(s.z-a[2])*d[2])/(d@d),0,1); return np.sqrt((s.x-a[0]-t*d[0])**2+(s.y-a[1]-t*d[1])**2+(s.z-a[2]-t*d[2])**2)-(ra+(((ra if rb is None else rb)-ra)*t))
    def cyl(s,a,b,r,rd=.001): # flat ended, rounded edge
        a,b=np.array(a,np.float32),np.array(b,np.float32); d=b-a; L=np.linalg.norm(d); d/=L; t=(s.x-a[0])*d[0]+(s.y-a[1])*d[1]+(s.z-a[2])*d[2]; q=np.sqrt(np.maximum((s.x-a[0]-t*d[0])**2+(s.y-a[1]-t*d[1])**2+(s.z-a[2]-t*d[2])**2,0)); u,v=q-r+rd,np.abs(t-L/2)-L/2+rd
        return np.sqrt(np.maximum(u,0)**2+np.maximum(v,0)**2)+np.minimum(np.maximum(u,v),0)-rd
    def box(s,c,b,r,rx=0,ry=0):
        x,y,z=s.x-c[0],s.y-c[1],s.z-c[2]
        if ry: x,z=x*np.cos(ry)+z*np.sin(ry),-x*np.sin(ry)+z*np.cos(ry)
        if rx: y,z=y*np.cos(rx)+z*np.sin(rx),-y*np.sin(rx)+z*np.cos(rx)
        X,Y,Z=np.abs(x)-b[0]+r,np.abs(y)-b[1]+r,np.abs(z)-b[2]+r; return np.sqrt(np.maximum(X,0)**2+np.maximum(Y,0)**2+np.maximum(Z,0)**2)+np.minimum(np.maximum(X,np.maximum(Y,Z)),0)-r
    def out(s,d):
        d=d.copy(); d[[0,-1]]=1e-3; d[:,[0,-1]]=1e-3; d[:,:,[0,-1]]=1e-3; v,f,_,_=marching_cubes(d,0); v=v*s.h+s.lo; vol=np.einsum('ij,ij->i',v[f[:,0]],np.cross(v[f[:,1]],v[f[:,2]])).sum(); return v.astype(np.float32),(f if vol>0 else f[:,::-1])
P={}
from scipy.interpolate import make_interp_spline
bp=lambda x:np.array([x,.174+(x-.25)*.04,-.042+(x-.25)*.147]); ba=(bp(.4)-bp(.25)); ba/=np.linalg.norm(ba)
# bar, whole
L=[(-.4,.18,-.02),(-.25,.174,-.042),(-.13,.16,-.055),(-.055,.126,-.056),(.055,.126,-.056),(.13,.16,-.055),(.25,.174,-.042),(.4,.18,-.02)]; Rr=[.0111,.0111,.0135,.0159,.0159,.0135,.0111,.0111]
fx=np.linspace(-.4,.4,41); LX=[p[0] for p in L]; from scipy.ndimage import gaussian_filter1d
Y,Z_,R_=[np.interp(np.linspace(-.44,.44,353),LX,[q[i] if i<3 else q for q in (L if i<3 else Rr)]) for i in(1,2,3)]; X=np.linspace(-.44,.44,353); Y,Z_,R_=[gaussian_filter1d(a,4) for a in(Y,Z_,R_)]
g=Gd((-.41,.10,-.085),(.41,.205,.0),.0013); d=np.full(g.x.shape,1.,np.float32); idx=np.arange(16,338,6)
for i,j in zip(idx[:-1],idx[1:]): 
    lo=max(0,int((X[i]-.03-g.lo[0])/g.h)); hi=int((X[j]+.03-g.lo[0])/g.h); s=slice(lo,hi); sub=object.__new__(Gd); sub.x,sub.y,sub.z=g.x[s],g.y[s],g.z[s]; d[s]=np.minimum(d[s],sub.cap((X[i],Y[i],Z_[i]),(X[j],Y[j],Z_[j]),R_[i],R_[j]))
P['bar']=g.out(d)
# grip: waffle and ribs, half flange inside, lock rings
g=Gd((.24,.13,-.085),(.425,.225,.02),.0006); a=bp(.268); t=(g.x-a[0])*ba[0]+(g.y-a[1])*ba[1]+(g.z-a[2])*ba[2]; rx,ry,rz=g.x-a[0]-t*ba[0],g.y-a[1]-t*ba[1],g.z-a[2]-t*ba[2]; q=np.sqrt(rx*rx+ry*ry+rz*rz); an=np.arctan2(ry,rz)
wf=np.minimum(np.abs(((t/.0052)%1)-.5),np.abs(((an*q/.0052)%1)-.5)); rib=np.abs(((t/.0036)%1)-.5); under=np.clip((np.cos(an-(-1.2))+.1)*3,0,1); tex=np.where(under>.5,.0009*np.clip(wf*7-.4,0,1),.0011*np.clip((rib-.12)*6,0,1))
body=np.maximum(q-(.0158+tex*(t>.012)*(t<.121)),np.abs(t-.0665)-.0655); P['grip']=g.out(body)
def ring(c): 
    d=np.maximum(q-.0205,np.abs(t-c)-.0055); d=smax(d,-(np.maximum(np.abs(t-c)-.0008,.0195-q)),.0004); b=np.sqrt((an-(1.9))**2*q*q+(t-c)**2); boss=np.maximum(np.maximum(np.abs((an-1.9)*q)-.0065,np.abs(t-c)-.0052),np.abs(q-.0205)-.004); d=smin(d,boss,.002); return smax(d,-np.maximum(b-.0021,.0225-q),.0004)
P['ring']=g.out(np.minimum(np.minimum(ring(-.006),ring(.137)),np.maximum(q-.0125,np.abs(t-.1435)-.004)))
# brake: clamp, body, reservoir with lid, banjo
g=Gd((.165,.125,-.125),(.29,.215,-.02),.0007); c=bp(.222); cy=lambda t0,t1,r:g.cyl(c+ba*t0,c+ba*t1,r,.0012)
d=np.maximum(cy(-.0075,.0075,.0185),-g.cap(c-ba*.05,c+ba*.05,.0118)); A,B=(.190,.170,-.064),(.262,.1665,-.0865); body=g.cap(A,B,.0092,.0098); d=smin(d,body,.007); d=smin(d,g.box((.224,.1855,-.0755),(.0215,.0062,.0118),.0035,ry=.30),.004); lid=g.box((.224,.1925,-.0755),(.0195,.0014,.0102),.0012,ry=.30); d=np.minimum(d,lid)
for sx in(-.0155,.0155): d=smax(d,-g.cyl((.224+sx*np.cos(.3),.1925,-.0755+sx*np.sin(.3)*-1),(.224+sx*np.cos(.3),.20,-.0755-sx*np.sin(.3)),.0017,.0002),.0003)
fork_=g.box((.262,.1665,-.0905),(.0085,.0105,.0095),.003,ry=.3); fork_=smax(fork_,-g.box((.270,.1665,-.098),(.013,.0052,.011),.001,ry=.3),.0005); d=smin(d,fork_,.003); d=np.minimum(d,g.cyl((.262,.153,-.0895),(.262,.180,-.0895),.0036,.0006)); nut=g.cyl((.176,.1708,-.0595),(.192,.170,-.0645),.0066,.0008); d=np.minimum(d,nut); P['brake']=g.out(d)
# lever blade in lever space (pivot .258,.166,-.088)
pv=np.array([.258,.166,-.088]); g=Gd((-.02,-.022,-.045),(.135,.022,.03),.0006); pts=np.array([(.258,.166,-.0885),(.280,.1650,-.0975),(.302,.1642,-.1005),(.324,.1645,-.0975),(.344,.1652,-.0920),(.358,.1660,-.0935),(.366,.1665,-.0985)])-pv; d=np.full(g.x.shape,1.,np.float32); yy=g.y; g.y=g.y*.62 # taller than thick
pts=make_interp_spline(np.linspace(0,1,len(pts)),pts,k=3)(np.linspace(0,1,40))*[1,.62,1]
for a_,b_ in zip(pts[:-1],pts[1:]): d=np.minimum(d,g.cap(a_,b_,.0042))
g.y=yy
for x_,z_ in((.292,-.0997),(.306,-.1003),(.319,-.0985)): d=smax(d,-(np.sqrt((g.x-(x_-pv[0]))**2+(g.y-(.1643-pv[1]))**2)-.0028),.0006)
d=smin(d,g.cyl((.002,-.0048,-.001),(.002,.0048,-.001),.0062,.0008),.002); P['lever']=g.out(d)
# hose with a soft curve
from scipy.interpolate import make_interp_spline
hp=np.array([(.180,.1705,-.0610),(.162,.172,-.078),(.140,.168,-.110),(.105,.140,-.128),(.072,.080,-.124),(.056,.010,-.108),(.050,-.09,-.092)]); sp=make_interp_spline(np.linspace(0,1,len(hp)),hp,k=3)(np.linspace(0,1,60)); g=Gd((.04,-.095,-.14),(.19,.185,-.05),.0009); d=np.full(g.x.shape,1.,np.float32)
for a_,b_ in zip(sp[:-1],sp[1:]): d=np.minimum(d,g.cap(a_,b_,.0027))
P['hose']=g.out(d)
# stem: machined direct mount, split clamp, bolts
g=Gd((-.045,.075,-.105),(.045,.165,.035),.0007); X_=np.abs(g.x); bc=(0,.126,-.056)
arm=smin(g.box((0,.1005,-.014),(.0225,.0095,.030),.005),g.cap((-.017,.1165,-.040),(.017,.1165,-.040),.014),.010); cl=g.cyl((-.026,.126,-.056),(.026,.126,-.056),.0232,.002); d=smin(arm,cl,.008); d=smax(d,-g.box((0,.1045,-.018),(.0095,.02,.0165),.005),.002); d=smax(d,-(np.maximum(np.abs((g.z+.0635)+.12*(g.y-.126))-.0007,X_-.05)),.0003); d=smax(d,-np.maximum(np.maximum(np.abs(X_-0)-.0085,g.y-.2),-(g.z+.063)+0*g.z-.0) if False else -g.box((0,.150,-.078),(.0085,.02,.014),.003),.002)
for sx in(-.0185,.0185):
    for y_,z_ in((.1435,-.0735),(.1085,-.0735)): 
        d=smin(d,g.cyl((sx,y_,z_+.012),(sx,y_,z_-.006),.0056,.0008),.001); d=smax(d,-g.cyl((sx,y_,z_-.0035),(sx,y_,z_-.02),.0026,.0002),.0003)
    d=smax(d,-g.cyl((sx*.80,.1065,.006),(sx*.80,.13,.006),.0048,.0003),.0005); d=np.minimum(d,smax(g.cyl((sx*.80,.100,.006),(sx*.80,.1085,.006),.0038,.0006),-g.cyl((sx*.80,.1062,.006),(sx*.80,.12,.006),.0019,.0001),.0003))
P['stem']=g.out(d)
# crowns
def crown(y0,hh,z0): 
    g=Gd((-.112,y0-hh-.006,-.088),(.112,y0+hh+.006,.042),.0009); X_=np.abs(g.x); pl=np.sqrt(g.x**2+(g.z-0)**2)-.0265; leg=np.sqrt((X_-.073)**2+(g.z+.049)**2)-.0275; dx=np.clip((X_*.073+(-g.z)*.049)/(.073**2+.049**2),0,1); web=np.sqrt((X_-dx*.073)**2+(g.z+dx*.049)**2)-(.0225-.006*np.sin(dx*np.pi)); d2=smin(smin(pl,leg,.012),web,.010); d=smax(d2,np.abs(g.y-y0)-hh,.003)
    pk=np.sqrt((X_-dx*.073)**2+(g.z+dx*.049)**2)-.0095; pk=np.maximum(np.maximum(pk,.034-np.sqrt(g.x**2+g.z**2)),.0335-np.sqrt((X_-.073)**2+(g.z+.049)**2)); d=smax(d,-np.maximum(pk,y0+hh-.0055-g.y),.002)
    d=smax(d,-np.maximum(np.sqrt((X_-.073)**2+(g.z+.049)**2)-.0196,-1),.0008); slot=np.maximum(np.maximum(np.abs(g.x*0+(X_-.073)*.62-(g.z+.049)*.78)-.0009,-( (X_-.073)*.78+(g.z+.049)*.62)),-1); ear=np.sqrt(((X_-.073)*.78+(g.z+.049)*.62-.0285)**2+0*(g.y))-.0062; ear=np.maximum(np.maximum(ear,np.abs((X_-.073)*.62-(g.z+.049)*.78)-.0115),np.abs(g.y-y0)-hh+.002); d=smin(d,ear,.004); d=smax(d,-slot,.0003); return g,d
g,d=crown(.072,.0105,0); d=np.minimum(d,smax(g.cyl((0,.07,0),(0,.0885,0),.0205,.002),-g.cyl((0,.0865,0),(0,.1,0),.004,.0002),.0005)); P['crownU']=g.out(d); g,d=crown(-.078,.0135,0); P['crownL']=g.out(d)
# right leg: stanchion with top cap; lowers with wiper seal, guard and arch half
g=Gd((.045,-.36,-.078),(.101,.106,-.020),.0009); c=(.073,-.049); d=g.cyl((c[0],-.35,c[1]),(c[0],.0885,c[1]),.0192,.001); P['stan']=g.out(d)
g=Gd((.045,.080,-.078),(.101,.112,-.020),.0006); q=np.arctan2(g.z-c[1],g.x-c[0]); d=np.maximum(g.cyl((c[0],.082,c[1]),(c[0],.0945,c[1]),.0165,.001),-1); d=smin(d,g.cyl((c[0],.094,c[1]),(c[0],.1035,c[1]),.0105,.0012)+.0007*np.cos(q*14),.001); d=smax(d,-g.cyl((c[0],.1005,c[1]),(c[0],.12,c[1]),.0032,.0002),.0004); P['cap']=g.out(d)
g=Gd((-.004,-.05,-.085),(.116,.415,.052),.0013); d=g.cap((.073,.345,0),(.073,.12,0),.0272,.0255); d=smin(d,g.cap((.073,.12,0),(.068,-.01,.003),.0255,.0195),.01); d=np.maximum(d,g.y-.352); d=smin(d,g.cyl((.073,.335,0),(.073,.353,0),.0292,.002),.004); arch=np.minimum(g.cap((.070,.325,-.020),(.045,.388,-.050),.0125,.0115),g.cap((.045,.388,-.050),(-.01,.396,-.054),.0115,.011)); ar2=np.minimum(g.cap((.070,.29,-.022),(.040,.372,-.046),.006),g.cap((.040,.372,-.046),(-.01,.380,-.050),.006)); d=smin(d,np.minimum(arch,ar2),.012); d=np.maximum(d,-g.x-.0005); P['lowr']=g.out(d)
g=Gd((.04,.345,-.035),(.106,.372,.035),.0008); q=np.sqrt((g.x-.073)**2+g.z**2); d=smax(np.maximum(q-.0262+.35*np.clip(g.y-.360,0,1),np.abs(g.y-.3575)-.0085),-(np.abs(g.y-.3585)*1.0-.0009+np.clip(.0245-q,0,1)*9),.0004); P['seal']=g.out(d)
# head tube, top tube, down tube start (frame space)
H=np.array([0,.93,-.34]); sa=np.array([0,np.cos(27*np.pi/180),np.sin(27*np.pi/180)]); g=Gd((-.052,.60,-.41),(.052,1.0,.17),.0013); d=g.cyl(H-sa*.064,H+sa*.058,.0275,.002); d=smin(d,np.minimum(g.cyl(H-sa*.066,H-sa*.052,.0305,.002),g.cyl(H+sa*.046,H+sa*.060,.0305,.002)),.003)
def tube(pts,w,hh,p=3.):
    o=None
    for (a_,b_),(w0,w1),(h0,h1) in zip(zip(pts[:-1],pts[1:]),zip(w[:-1],w[1:]),zip(hh[:-1],hh[1:])):
        a_,b_=np.array(a_),np.array(b_); dd=b_-a_; t=np.clip(((g.y-a_[1])*dd[1]+(g.z-a_[2])*dd[2])/(dd@dd),0,1); cy_,cz_=a_[1]+t*dd[1],a_[2]+t*dd[2]; n=np.hypot(g.y-cy_,g.z-cz_); W,HH=w0+(w1-w0)*t,h0+(h1-h0)*t; e=((np.abs(g.x)/W)**p+(n/HH)**p)**(1/p); e=(e-1)*np.minimum(W,HH); o=e if o is None else smin(o,e,.01)
    return o
d=smin(d,tube([(0,.925,-.318),(0,.875,-.2),(0,.76,.03),(0,.69,.17)],[.0245,.0255,.022,.02],[.036,.032,.025,.022]),.014); d=smin(d,tube([(0,.895,-.322),(0,.77,-.235),(0,.62,-.095)],[.028,.0345,.036],[.044,.047,.046]),.014); P['frame']=g.out(d)
np.savez('/tmp/p/gear.npz',**{k+'_v':a for k,(a,_) in P.items()},**{k+'_f':b for k,(_,b) in P.items()}); print({k:len(b) for k,(_,b) in P.items()})
