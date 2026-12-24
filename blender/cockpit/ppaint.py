import numpy as np,json,struct,io,sys; sys.path.insert(0,'/tmp/p')
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import map_coordinates,gaussian_filter,distance_transform_edt
from glovefn import features,W,fa,hd,bp,S as SP
S=2048; g=np.load('plow.npz'); st=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1)); C=np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1.]])
PV={k:np.array(v).reshape(4,4).T for k,v in json.load(open('pov.json'))['bones'].items()}; BMX={k:C@m for k,m in PV.items()}
FT='/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'; CH=(.115,.12,.13); WH=(.86,.85,.82); AM=(.985,.66,.10)
G3=np.random.RandomState(7).rand(48,48,48).astype(np.float32)
class Sheet:
    def __init__(s,grp):
        s.parts=[str(k) for k in g[grp]]; s.pos,s.wn,s.nr,ao=[np.load(f'{grp}_{n}.npy') for n in('pos','wn','nrm','ao')]; s.ao=np.clip(ao[...,0],0,1)
        im=Image.new('L',(S,S),255); d=ImageDraw.Draw(im)
        for i,k in enumerate(s.parts):
            for t in(g[k+'_uv']*S).reshape(-1,3,2): d.polygon([tuple(q) for q in t],fill=i,outline=i)
        p=np.array(im); ix=distance_transform_edt(p==255,return_distances=False,return_indices=True); s.pid=p[ix[0],ix[1]]
        s.col=np.full((S,S,3),.1,np.float32); s.r=np.full((S,S),.8,np.float32); s.m=np.zeros((S,S),np.float32); s.t=np.zeros((S,S),np.float32); s.h=np.zeros((S,S),np.float32)
    def P(s,*k): return np.isin(s.pid,[s.parts.index(x) for x in k]).astype(np.float32)
    def put(s,a,c=None,r=None,m=None,t=None):
        a=np.clip(a,0,1).astype(np.float32)
        if c is not None: s.col=s.col*(1-a[...,None])+np.array(c,np.float32)*a[...,None]
        for n,v in(('r',r),('m',m),('t',t)):
            if v is not None: setattr(s,n,getattr(s,n)*(1-a)+v*a)
    def noise(s,f,o=3,sq=(1,1,1)):
        r=0;a=.5;t=0
        for i in range(o): r=r+a*map_coordinates(G3,[(s.pos[...,j]*f*sq[j]*2**i+7.3*i+3*j).ravel() for j in range(3)],order=1,mode='grid-wrap').reshape(S,S); t+=a; a*=.5
        return r/t
    def local(s,b): M=np.linalg.inv(BMX[b]); return s.pos@M[:3,:3].T+M[:3,3], s.wn@M[:3,:3].T
    def text(s,txt,u,v,h,sel,c,skew=.18,r=.4):
        f=ImageFont.truetype(FT,240); b=f.getbbox(txt); im=Image.new('L',(b[2]-b[0]+120,b[3]-b[1]+40),0); ImageDraw.Draw(im).text((30-b[0],20-b[1]),txt,font=f,fill=255); im=im.transform(im.size,Image.AFFINE,(1,skew,-skew*im.size[1]*.5,0,1,0),Image.BICUBIC); a=np.array(im)/255.; H,W_=a.shape; k=(H-40)/h
        s.put(map_coordinates(a,[(H/2-v*k).ravel(),(W_/2+u*k).ravel()],order=1,cval=0).reshape(S,S)*sel,c,r,0,0)
    def finish(s,name,mud,dust,cloth,weave=0):
        n2,n3=s.noise(60,3),s.noise(210,2); n1=s.noise(17,3); f=n1*.55+n2*.33+n3*.12
        md=st(.53,.60,f+mud*.42-.12)*np.clip(mud*2.4,0,1); spl=st(.72,.745,s.noise(150,2))*st(.04,.25,mud)*st(.40,.55,s.noise(14,2)); md=np.maximum(md*.93,spl*.9); du=np.clip(dust,0,.6)*(.45+n1)*(1.15-s.ao*.45)
        dry=np.array([.47,.38,.285])*(.8+.4*n2[...,None]); wet=np.array([.25,.185,.13])*(.8+.4*n3[...,None]); mc=wet+(dry-wet)*st(.35,.7,n2)[...,None]
        s.col*=(1+cloth*(n3-.5)*.25)[...,None]; s.col=s.col*(1-du[...,None])+np.array([.50,.42,.33])*du[...,None]; s.col=s.col*(1-md[...,None])+mc*md[...,None]; s.t*=(1-md)*(1-du*.8); s.m*=(1-md)*(1-du*.75); s.r=np.clip(s.r*(1-md)+.93*md+du*.3,.05,1); s.h+=md*(1.0+.9*n3)
        s.col=np.clip(s.col*(.52+.48*s.ao)[...,None],0,1); h=gaussian_filter(s.h,.6)+weave; gy,gx=np.gradient(h); n=s.nr*2-1; n[...,0]-=gx*.9; n[...,1]-=gy*.9; n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-6; n[n[...,2]<0]=(0,0,1)
        u8=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8)[::-1]; s.base=Image.fromarray(u8(np.dstack([s.col,1-.75*s.t]))); s.nim=Image.fromarray(u8(n*.5+.5)); s.orm=Image.fromarray(u8(np.dstack([s.ao,s.r,s.m]))).resize((1024,1024),Image.LANCZOS)
uu,vv=np.meshgrid(np.arange(S),np.arange(S)); wv=np.sin(uu*2.0)*np.sin(vv*2.0)
# ================= arms
s=Sheet('arms'); GL,SL=s.P('glove'),s.P('sleeve'); ii=np.where(GL.ravel()>0)[0]; hh,F=features(s.pos.reshape(-1,3)[ii],s.wn.reshape(-1,3)[ii])
def full(k): a=np.zeros(S*S,np.float32); a[ii]=F[k]; return a.reshape(S,S)
f={k:full(k) for k in F}; put=s.put
put(GL,(.185,.192,.205),.86); put(f['palm']*GL,(.20,.195,.185),.92); put(f['thumb']*GL*.6,(.10,.103,.11),.88); put(f['panel'],(.09,.094,.102),.45); put(f['pgroove'],AM,.6)
put(f['cuff'],(.085,.088,.095),.8); put(f['strap'],(.145,.15,.16),.7); put(f['tab'],AM,.55); put(f['tabg'],(.55,.34,.04),.6); put(f['guard'],(.075,.078,.085),.34); put(f['chev']*f['guard'],AM,.45); put(f['fpad'],(.07,.072,.078),.5); put(f['frib'],(.03,.03,.033),.6); put(f['seam']*.5*GL,(.07,.07,.075)); put(f['stitch']*GL*.75,(.52,.50,.46),.8)
dots=(np.hypot(((f['u']/.0034)%1)-.5,((f['v']/.0034)%1)-.5)<.20)*st(.15,.4,f['nb'])*(1-f['panel'])*(1-f['guard'])*(1-f['cuff'])*(1-f['finger'])*(f['t']<-.004)*(1-f['thumb'])*GL; put(dots,(.03,.03,.033)); s.h-=dots*.9
t=(s.pos-W)@fa; L=np.linalg.norm(hd('lowerarm')-W); x=t/L; put(SL,(.86,.86,.86),.84,0,1.); q=s.pos-W-t[...,None]*fa; up=np.array([0,0,1.])-fa*fa[2]; up/=np.linalg.norm(up); sd=np.cross(fa,up); an=np.arctan2(q@sd,q@up); sl=x+.055*np.abs(np.sin(an/2))*2
e=lambda v:st(-.004,.004,v); put(SL*e(.40-sl),CH,.88,0,0); put(SL*e(.030-np.abs(sl-.455)),WH,.8,0,0); put(SL*e(.014-np.abs(sl-.520)),AM,.8,0,0); put(SL*e(.022-np.abs(np.abs(an)-2.2)*.10)*0,CH)
rib=st(.27,.262,x); put(SL*rib,(.10,.104,.112),.9,0,0); s.h+=SL*rib*np.sin(an*70)*.55; seam=np.exp(-((np.abs(an)-2.75)/.035)**2)*SL; s.h-=seam*1.4; put(seam*.5,(.05,.05,.055)); hem=np.exp(-((x-.266)/.004)**2)*SL; s.h-=hem*1.5
s.finish('arms',.13*GL+.17*SL+.10*f['guard'],.07+.05*GL,1-.6*f['guard'],wv*.16*(SL+GL*(1-f['guard'])*(1-f['fpad'])*(1-f['tab'])*.7)); arms=s
# ================= cockpit
s=Sheet('gear'); put=s.put; P=s.P; ls,ns=s.local('steer'); lf,nf=s.local('frame'); lw,_=s.local('lower'); X,Y,Z=ls[...,0],ls[...,1],ls[...,2]; ax=np.abs(X)
B=P('bar'); put(B,(.055,.057,.062),.34,.35); tw=ns[...,1]*.8+ns[...,2]*.6; top=st(.35,.55,tw); an=np.arctan2(ns[...,2]*.8-ns[...,1]*.6,tw); arc=an*.0145
s.text('MUDPIXEL',X-.150,-arc,.0105,B*top,WH); s.text('SHRED',X+.150,-arc,.0105,B*top,WH)
for c_,w_,k in((.098,.0022,AM),(.092,.0010,AM),(.205,.0016,AM)): put(B*st(w_+.0002,w_-.0002,np.abs(ax-c_)),k,.35,.1)
put(P('grip'),(.075,.076,.08),.88); put(P('ring'),(.96,.60,.09),.26,.92); put(P('brake'),(.085,.088,.095),.38,.75); lid=P('brake')*st(.1915,.1920,Y)*(Y<.1945)*(ax>.19)*(ax<.247)*st(.7,.9,ns[...,1]); put(lid,(.05,.052,.057),.45,.6); put(lid*st(.0012,.0008,np.abs((X-.224)*.955+(Z+.0755)*.295-.004)-.0012),AM,.4,0)
put(P('lever'),(.95,.58,.08),.24,.92); put(P('hose'),(.045,.046,.05),.45)
ST=P('stem'); put(ST,(.075,.078,.085),.34,.8); put(ST*st(.0075,.0070,np.hypot(ax-.0185,np.minimum(np.abs(Y-.1435),np.abs(Y-.1085))))*st(-.075,-.077,Z),(.55,.56,.58),.3,.95); put(ST*st(.0044,.0041,np.hypot(ax-.0148,Z-.006))*(Y>.10)*(Y<.1092),(.60,.61,.63),.28,.95)
put(ST*st(.0016,.0012,np.abs(ax-.0205))*st(.6,.8,ns[...,1])*(Z>-.036),AM,.35,.2)
K=P('crownU','crownL'); put(K,(.80,.80,.80),.42,.55,1.); put(K*st(.0215,.0210,np.hypot(X,Z))*(Y>.083),(.95,.58,.08),.25,.92,0); pk=K*st(.55,.40,s.ao)*0; dl=np.hypot(ax-.073,Z+.049); put(P('crownU')*st(.0007,.0004,np.abs(dl-.0245))*st(.8,.95,ns[...,1]),AM,.35,.3,0)
put(P('stan'),(.80,.50,.17),.17,.95); CP=P('cap'); put(CP,(.075,.078,.085),.35,.8); put(CP*st(.0935,.0940,Y),(.96,.60,.09),.28,.92); put(CP*st(.0034,.0030,dl),(.02,.02,.02),.8,0)
LW=P('lowr'); put(LW,(.10,.104,.112),.36,.15); put(LW*st(.0055,.0050,np.abs(lw[...,2]))*(lw[...,0]>.075)*st(.13,.135,lw[...,1])*st(.30,.295,lw[...,1]),AM,.35,0); put(P('seal'),(.05,.05,.053),.75)
FR=P('frame'); fy,fz,fx=lf[...,1],lf[...,2],lf[...,0]; put(FR,(.80,.80,.80),.34,.45,1.); up=st(.45,.7,nf[...,1]); w_=.0125-.022*np.clip(fz+.22,0,.5); put(FR*up*st(.0005,-.0005,np.abs(fx)-w_)*st(-.215,-.212,fz),CH,.4,.2,0); put(FR*up*st(.0004,-.0004,np.abs(np.abs(fx)-w_-.0022)-.0009)*st(-.215,-.212,fz),AM,.38,0,0)
s.text('SHRED MASTERS',-(fz+.075),-fx,.0105,FR*up,WH,.12); HT=FR*st(-.245,-.250,fz+0*fy); 
n9=s.noise(55,2,(1,6,1)); met=P('bar','brake','lever','ring','stem','crownU','crownL','frame','lowr'); scr=met*st(.70,.74,n9)*st(.5,.62,s.noise(20,2)); put(scr*.45,(.62,.62,.63),.3,.9,0); smg=s.noise(30,3); s.r+=met*(smg-.5)*.22
mud=.03+P('lowr')*.50+P('seal')*.35+P('crownL')*.26+P('crownU')*.09+P('stan')*st(-.05,-.30,Y)*.2+FR*(.09+.16*st(-.1,-.3,fz))+P('bar','brake')*.05+P('grip')*.05; s.finish('gear',mud,.05+P('lowr','seal','crownL')*.18+FR*.02+P('crownU','bar','stem')*.05,np.zeros((S,S))); gear=s
# ================= GLB
buf=bytearray(); views=[]; acc=[]
def view(b,t=None):
    while len(buf)%4: buf.append(0)
    v={'buffer':0,'byteOffset':len(buf),'byteLength':len(b)}; 
    if t: v['target']=t
    buf.extend(b); views.append(v); return len(views)-1
def add(a,ct,ty,t=None,mm=False):
    o={'bufferView':view(a.tobytes(),t),'componentType':ct,'count':len(a),'type':ty}
    if mm: o['min'],o['max']=a.min(0).tolist(),a.max(0).tolist()
    acc.append(o); return len(acc)-1
JB=['frame','steer','lower','handL','handR','leverL','leverR','farmL','farmR','uarmL','uarmR']; MI={'glove','sleeve','grip','ring','brake','lever','hose','stan','cap','lowr','seal'}; BN={'lever':'lever','lowr':'lower','seal':'lower','frame':'frame'}; prims=[]
for grp,mi in(('arms',0),('gear',1)):
    A={k:[] for k in 'pnujw'}
    for k in [str(a) for a in g[grp]]:
        p,n,uv=g[k+'_p'],g[k+'_n'],g[k+'_uv']; N=len(p); w=np.zeros((N,11))
        if k=='glove':
            _,F=features(p,n); t=(p-W)@fa; f_=st(.0,.045,t)*.75; w[:,8]=f_; w[:,4]=1-f_; ti,tj=hd('index_02'),hd('index_01'); dI=np.linalg.norm(p-(tj+np.clip(((p-tj)@(ti-tj))/((ti-tj)@(ti-tj)),0,1)[:,None]*(ti-tj)),axis=1); from glovefn import tl; a,b=hd('index_02'),tl('index_03'); 
            dist=lambda A_,B_:np.linalg.norm(p-(A_+np.clip(((p-A_)@(B_-A_))/((B_-A_)@(B_-A_)),0,1)[:,None]*(B_-A_)),axis=1); near=np.minimum(dist(hd('index_02'),tl('index_02')),dist(hd('index_03'),tl('index_03'))); oth=np.minimum.reduce([dist(hd(f'{q}_0{i}'),tl(f'{q}_0{i}')) for q in('middle','ring','pinky') for i in(1,2,3)]); u=((p-hd('index_01'))@(hd('index_02')-hd('index_01')))/((hd('index_02')-hd('index_01'))@(hd('index_02')-hd('index_01'))); li=st(.35,1.25,np.where(near<dist(hd('index_01'),tl('index_01')),np.maximum(u,1.3),u))*((np.minimum(near,dI)<oth)&(np.minimum(near,dI)<.02)); w[:,6]=li; w[:,4]*=1-li; w[:,8]*=1-li
        elif k=='sleeve': E=hd('lowerarm'); d1=(hd('upperarm')-E)/np.linalg.norm(hd('upperarm')-E); bis=(d1-fa)*0+d1-fa*-1*0; q_=((p-E)@d1)-((p-E)@-fa); f_=st(-.075,.075,q_*.5); w[:,10]=f_; w[:,8]=1-f_
        elif k=='lever': w[:,6]=1
        else: w[:,JB.index(BN.get(k,'steer'))]=1
        for sg in((1,-1) if k in MI else (1,)):
            pp,nn,ww,q=p*[sg,1,1],n*[sg,1,1],w.copy(),np.arange(N)
            if sg<0: ww[:,[3,4]]=w[:,[4,3]]; ww[:,[5,6]]=w[:,[6,5]]; ww[:,[7,8]]=w[:,[8,7]]; ww[:,[9,10]]=w[:,[10,9]]; q=q.reshape(-1,3)[:,::-1].ravel()
            o=np.argsort(-ww,1)[:,:4]; x=np.take_along_axis(ww,o,1); x/=x.sum(1,keepdims=True)
            for a,v in zip('pnujw',(pp,nn,uv,o,x)): A[a].append(v[q])
    c3=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1); p,n,uv,j,w=[np.concatenate(A[a]) for a in 'pnujw']; p,n=c3(p),c3(n); uv=np.stack([uv[:,0],1-uv[:,1]],1); key=np.concatenate([p.round(5),n.round(2),uv.round(5)],1); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); big=len(first)>65534
    prims.append({'attributes':{'POSITION':add(p[first].astype('<f4'),5126,'VEC3',34962,True),'NORMAL':add(n[first].astype('<f4'),5126,'VEC3',34962),'TEXCOORD_0':add(uv[first].astype('<f4'),5126,'VEC2',34962),'JOINTS_0':add(j[first].astype('u1'),5121,'VEC4',34962),'WEIGHTS_0':add(w[first].astype('<f4'),5126,'VEC4',34962)},'indices':add(inv.astype('<u4' if big else '<u2'),5125 if big else 5123,'SCALAR',34963),'material':mi}); print(grp,len(first),'verts',len(inv)//3,'tris')
ib=add(np.array([np.linalg.inv(PV[b]).T.ravel() for b in JB],dtype='<f4'),5126,'MAT4')
def wp(im,q): b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=6,exact=True,alpha_quality=90); return b.getvalue()
imgs=[{'bufferView':view(wp(i,q)),'mimeType':'image/webp','name':n} for i,q,n in((arms.base,82,'arms'),(arms.nim,80,'arms_n'),(arms.orm,76,'arms_orm'),(gear.base,82,'gear'),(gear.nim,80,'gear_n'),(gear.orm,78,'gear_orm'))]
mt=lambda n,i:{'name':n,'pbrMetallicRoughness':{'baseColorTexture':{'index':i},'metallicFactor':1,'roughnessFactor':1,'metallicRoughnessTexture':{'index':i+2}},'normalTexture':{'index':i+1},'occlusionTexture':{'index':i+2}}
nodes=[{'name':'pov','mesh':0,'skin':0}]+[{'name':b,'matrix':PV[b].T.ravel().tolist()} for b in JB]
doc={'asset':{'version':'2.0','generator':'Shred Masters cockpit pipeline'},'extensionsUsed':['EXT_texture_webp'],'extensionsRequired':['EXT_texture_webp'],'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],'nodes':nodes,'meshes':[{'primitives':prims}],'skins':[{'joints':list(range(1,12)),'inverseBindMatrices':ib}],'materials':[mt('arms',0),mt('gear',3)],'textures':[{'sampler':0,'extensions':{'EXT_texture_webp':{'source':i}}} for i in range(6)],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':imgs,'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':0}]}
while len(buf)%4: buf.append(0)
doc['buffers'][0]['byteLength']=len(buf); js=json.dumps(doc,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open('cockpit.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf); print('MB',(len(js)+len(buf))/1e6)
def prev(a,tint): im=np.array(a.base).astype(float)/255; k=((1-im[...,3:])/.75); return Image.fromarray((im[...,:3]*(1-k+k*np.array(tint))*255).clip(0,255).astype(np.uint8))
prev(arms,(.26,.29,.33)).save('arms_prev.png'); prev(gear,(.16,.17,.19)).save('gear_prev.png')
