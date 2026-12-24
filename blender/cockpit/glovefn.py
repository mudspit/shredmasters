import numpy as np,json
J={k:np.array(v) for k,v in json.load(open('/tmp/p/joints.json')).items()}
hd=lambda n:J[n+'_r'][:3]; tl=lambda n:J[n+'_r'][3:]
FN=('index','middle','ring','pinky'); st=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1)); nz=lambda v:v/np.linalg.norm(v)
import sys; PV=json.load(open('/tmp/p/pov.json'))['bones']; C=np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1.]]); ST=C@np.array(PV['steer']).reshape(4,4).T
S=lambda x,y,z:(ST@np.array([x,y,z,1]))[:3]; bp=lambda x:S(x,.174+(x-.25)*.04,-.042+(x-.25)*.147); g0,ax=bp(.275),nz(bp(.4)-bp(.275))
W=hd('hand'); K=np.array([hd(f+'_01') for f in FN]); KC=K.mean(0); hy=nz(KC-W); hx=K[3]-K[0]; hx=nz(hx-hy*(hx@hy)); hz=np.cross(hx,hy); hz=hz if hz[2]>0 else -hz; HL=np.linalg.norm(KC-W); fa=nz(hd('lowerarm')-W) # forearm direction, toward the elbow
def rbox(u,v,w,h,r): a,b=np.abs(u)-w+r,np.abs(v)-h+r; return np.sqrt(np.maximum(a,0)**2+np.maximum(b,0)**2)+np.minimum(np.maximum(a,b),0)-r
def features(p,n):
    """height in metres above the plain glove, plus masks, for points p with normals n"""
    q=p-W; u=q@hy; v=q@hx; w=q@hz; nb=n@hz; F={}; h=np.zeros(len(p))
    best=np.full(len(p),9.); fid=np.zeros(len(p),int); seg=np.zeros(len(p),int); T=np.zeros(len(p)); LAT=np.zeros(len(p)); DOR=np.zeros(len(p)); LEN=np.ones(len(p))
    for i,f in enumerate(FN):
        for s in(1,2,3):
            a,b=hd(f'{f}_0{s}'),tl(f'{f}_0{s}'); d=b-a; L=np.linalg.norm(d); d=d/L; t=((p-a)@d)/L; c=a+np.clip(t,0,1)[:,None]*L*d; r=np.linalg.norm(p-c,axis=1); m=(a+b)/2; rad=m-(g0+ax*((m-g0)@ax)); 
            if f=='index' and s==1: rad=rad*.3+hz*.03
            rad=nz(rad-d*(rad@d)); lat=np.cross(d,rad); k=r<best; best=np.where(k,r,best); fid=np.where(k,i,fid); seg=np.where(k,s,seg); T=np.where(k,t,T); LAT=np.where(k,(p-m)@lat,LAT); DOR=np.where(k,n@rad,DOR); LEN=np.where(k,L,LEN)
    a,b=hd('thumb_02'),tl('thumb_03'); th=np.minimum(*[np.linalg.norm(p-(A+np.clip(((p-A)@(B-A))/((B-A)@(B-A)),0,1)[:,None]*(B-A)),axis=1) for A,B in((hd('thumb_01'),tl('thumb_01')),(a,b))]); isth=(th<best)&(v<0)
    finger=(u>HL*1.0)&~isth&(best<.022); fw=finger.astype(float); back=st(.05,.35,nb)*(u<HL*1.18)*(u>-.01)*(~isth)
    # moulded knuckle guard: four linked lozenges, each with a chevron groove
    kn=np.full(len(p),9.)
    for i,f in enumerate(FN): kv,ku=(K[i]-W)@hx,(K[i]-W)@hy; du,dv=u-ku+.002,v-kv; e=rbox(du+.35*np.abs(dv),dv,.0125,.0088,.005); kn=np.minimum(kn,e); F['chev']=np.maximum(F.get('chev',0),st(.0012,.0004,np.abs(du+.9*np.abs(dv)-.002))*(e<-.002))
    F['guard']=st(.0009,-.0009,kn)*st(.1,.4,nb+.2*(u>HL)); h+=.0030*F['guard']-.0012*F['chev']*F['guard']
    pl=rbox(u-HL*.44,v-.002-.05*(u-HL*.44),.0215,.0265,.010); F['panel']=st(.0007,-.0007,pl)*back; h+=.0011*F['panel']; gr=np.abs((((u-.18*np.abs(v))/.0068)%1)-.5); F['pgroove']=F['panel']*st(.10,.04,gr)*st(-.002,-.004,pl); h-=.0008*F['pgroove']
    pad=rbox((T-.52)*LEN,LAT,np.where(seg==1,.0095,.0075),.0052,.003); F['fpad']=st(.0006,-.0006,pad)*st(.35,.7,DOR)*fw*(seg<3); h+=.0015*F['fpad']; F['frib']=F['fpad']*st(.16,.06,np.abs((((T*LEN)/.0042)%1)-.5)); h-=.0007*F['frib']
    side=np.exp(-((DOR+.05)/.09)**2)*fw; F['seam']=side; h+=.0005*side; F['stitch']=side*(np.abs(((T*LEN/.0022)%1)-.5)<.28)
    bend=np.exp(-(np.minimum(T,1-T)*LEN/.0020)**2)*fw*st(-.2,.4,DOR)*(seg>1)*(1-F['fpad']); h-=.0006*bend
    t=q@fa; F['cuff']=st(.004,.0055,t)*st(.050,.0485,t); h+=.0013*F['cuff']; nn=q-t[:,None]*fa; an=np.arctan2(nn@hz,nn@hx); sr=np.abs(t-.027)-.0115; F['strap']=st(.0006,-.0006,sr)*st(-.9,-.86,an)*st(2.5,2.46,an); h+=.0016*F['strap']; F['tab']=F['strap']*st(.95,.99,an)*st(1.95,1.91,an); h+=.0010*F['tab']; F['tabg']=F['tab']*st(.15,.06,np.abs((an*7%1)-.5)); h-=.0008*F['tabg']
    F['palm']=np.where(finger,st(.05,-.15,DOR),st(.05,-.2,nb)*(~isth)); F['thumb']=isth.astype(float); F['back']=back; F['u']=u;F['v']=v;F['t']=t; F['finger']=fw; F['T']=T*LEN; F['LAT']=LAT; F['nb']=nb
    wr=np.sin(u*900+np.sin(v*230)*2.2)*st(.018,-.004,np.abs(t-.0))*0; edge=st(.0535,.0515,t)
    return h,F
