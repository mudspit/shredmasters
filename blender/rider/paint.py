import numpy as np,json,struct,io
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import map_coordinates,gaussian_filter,binary_dilation,distance_transform_edt
S=2048; g=np.load('lowgeo.npz'); parts=[str(k) for k in g['parts']]
pos,wn,nr,ao=[np.load(f'{n}.npy') for n in('pos','wn','nrm','ao')]; ao=np.clip(ao[:,:,0],0,1)
idm=Image.new('L',(S,S),255); d=ImageDraw.Draw(idm)
for i,k in enumerate(parts):
    for t in (g[k+'_uv']*S).reshape(-1,3,2): d.polygon([tuple(q) for q in t],fill=i,outline=i)
pid=np.array(idm); ind=distance_transform_edt(pid==255,return_distances=False,return_indices=True); pid=pid[ind[0],ind[1]]   # rows run bottom-up like Blender
P=lambda *k: np.isin(pid,[parts.index(x) for x in k])
x,y,z=pos[...,0],pos[...,1],pos[...,2]; ax=np.abs(x); rs=np.random.RandomState(7); G3=rs.rand(48,48,48).astype(np.float32)
def noise(f,o=4,sq=(1,1,1)):
    r=0;a=.5;t=0
    for i in range(o):
        q=[(pos[...,j]*f*sq[j]*2**i+7.3*i+3*j).ravel() for j in range(3)]; r=r+a*map_coordinates(G3,q,order=1,mode='grid-wrap').reshape(S,S); t+=a; a*=.5
    return r/t
st=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
pel=np.array([0,-.403,1.017]); sd=np.array([0,.704,.710]); s=(pos-pel)@sd; back=(wn@np.array([0,-.71,.704])); 
pj=json.load(open('pose.json')); bh=lambda n:np.array(pj[n][:3])
def along(a,b): dd=b-a; return ((pos-a)@dd)/(dd@dd)
L=x<0; ua=np.where(L,along(bh('upperarm_l'),bh('lowerarm_l')),along(bh('upperarm_r'),bh('lowerarm_r'))); fa=np.where(L,along(bh('lowerarm_l'),bh('hand_l')),along(bh('lowerarm_r'),bh('hand_r')))
def seg(a,b): dd=b-a; t=np.clip(((pos-a)@dd)/(dd@dd),0,1)[...,None]; return np.linalg.norm(pos-(a+t*dd),axis=-1)
pr=lambda f,a,b: np.where(L,f(bh(a+'_l'),bh(b+'_l')),f(bh(a+'_r'),bh(b+'_r')))
du,df=pr(seg,'upperarm','lowerarm'),pr(seg,'lowerarm','hand'); dt=seg(np.array([0,-.35,1.05]),np.array([0,.0,1.38])); isf=((df<du)&(df<dt*.75)).astype(np.float32); isa=st(.17,.19,ax)*((np.minimum(du,df)<dt*.95))
col=np.full((S,S,3),.12,np.float32); rough=np.full((S,S),.8,np.float32); mask=np.zeros((S,S),np.float32); hgt=np.zeros((S,S),np.float32)
def put(m,c,r=None,mk=0.):
    m=m.astype(np.float32); 
    if m.ndim==2:
        col[:]=col*(1-m[...,None])+np.array(c,np.float32)*m[...,None]; mask[:]=mask*(1-m)+mk*m
        if r is not None: rough[:]=rough*(1-m)+r*m
CH=(.115,.12,.13); W=(.86,.85,.82); AM=(.985,.69,.12)
def edge(v,w=.0012): return st(-w,w,v)
# ---------------- jersey
J=P('jersey').astype(np.float32); put(J,(.80,.80,.80),.82,1.)
arm=isa; torso=1-arm
yoke=edge(s-(.478-.42*ax)); put(J*yoke*np.maximum(torso,st(.0,.03,.22-ua)),CH,.85)
sid=edge(ax-(.150+.05*st(.2,.42,s)))*torso*(s<.40); put(J*sid,CH,.85)
for o,w,c in ((.030,.009,W),(.052,.005,AM)): v=s-(.478-.42*ax)+o; put(J*torso*edge(w-np.abs(v))*(s>.18)*(1-sid),c,.8)
low=edge(fa-.36)*isf; put(J*low,CH,.85)
for a,w,c in ((.27,.030,W),(.18,.016,AM)): put(J*isf*edge((w-np.abs(fa-a))*.28),c,.8)
cd_=np.linalg.norm(pos-np.array([0,.035,1.40]),axis=-1); put(J*torso*edge(.125-cd_),CH,.85); cuff=st(.90,.905,fa)*isf; hgt-=J*cuff*.3
def decal(txt,size,cx,cs,width,sel,flip,c,font='/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf',skew=.18):
    f=ImageFont.truetype(font,300); b=f.getbbox(txt); im=Image.new('L',(b[2]-b[0]+160,b[3]-b[1]+40),0); ImageDraw.Draw(im).text((40-b[0],20-b[1]),txt,font=f,fill=255); im=im.transform(im.size,Image.AFFINE,(1,skew,-skew*im.size[1]*.5,0,1,0),Image.BICUBIC); a=np.array(im)/255.; hh,ww=a.shape
    u=((x*(-1 if flip else 1)-cx)/width+.5)*ww; v=(.5-(s-cs)/(width*hh/ww))*hh; m=map_coordinates(a,[v.ravel(),u.ravel()],order=1,cval=0).reshape(S,S); put(m*sel,c,.78)
decal('MUDPIXEL',1,0,.315,.27,J*(back>.25)*torso,False,W)
# ---------------- pants
T=P('pants').astype(np.float32); put(T,(.165,.17,.18),.86)
kn=lambda q:bh('calf_'+q); kd=np.where(L,np.linalg.norm(pos-kn('l'),axis=-1),np.linalg.norm(pos-kn('r'),axis=-1)); th=np.where(L,along(bh('thigh_l'),bh('calf_l')),along(bh('thigh_r'),bh('calf_r'))); sh=np.where(L,along(bh('calf_l'),bh('foot_l')),along(bh('calf_r'),bh('foot_r')))
front=wn[...,1]*.8+wn[...,2]*.45
kp=T*edge(.135-kd)*st(.15,.25,front); put(kp,(.085,.088,.095),.7); rib=np.sin(np.where(th<1,th*.46,.46+sh*.46)*2*np.pi/.017); hgt+=kp*rib*.55
outer=np.where(L,-wn[...,0],wn[...,0]); tdir=np.where(L[...,None],bh('calf_l')-bh('thigh_l'),bh('calf_r')-bh('thigh_r')); tdir=tdir/np.linalg.norm(tdir,axis=-1,keepdims=True); pp=np.cross(tdir,np.array([1.,0,0])); pp/=np.linalg.norm(pp,axis=-1,keepdims=True); ang=np.arctan2((wn*pp).sum(-1),outer)
for c0,w0 in ((.0,.20),(.34,.055)): put(T*edge((w0*(1-.55*np.clip((th-.15)/.7,0,1))-np.abs(ang-c0))*.06)*st(.12,.125,th+ang*.04)*st(.80,.795,th+ang*.04)*(sh<.02),AM if w0>.1 else W,.75)
put(T*edge(.055-(s+.055))*edge(s+.10)*0,CH)
# ---------------- gloves, shoes, neck
Gl=P('gloves').astype(np.float32); put(Gl,(.10,.102,.11),.72); kx=np.where(L,x+.335,x-.335); up=st(.35,.6,wn[...,2]); hy=np.where(L,along(bh('hand_l'),bh('middle_01_l')),along(bh('hand_r'),bh('middle_01_r')))
put(Gl*up*edge(.30-np.abs(hy-.55))*edge(.028-np.abs(kx)),AM,.6); put(Gl*up*edge(.12-np.abs(hy-.98)),(.05,.05,.055),.45); put(Gl*edge(.12-np.abs(hy+.12)),(.2,.2,.21),.7); hgt+=Gl*up*edge(.30-np.abs(hy-.55))*np.sin(hy*60)*.4
Sh=P('shoes').astype(np.float32); sole=np.where(L,.330,.330)+.0; sl=st(.012,.006,z-(.352)); put(Sh,(.13,.133,.14),.7); put(Sh*sl,(.40,.33,.24),.85); put(Sh*edge(.006-np.abs(z-.372)),AM,.6); put(Sh*st(.43,.44,z),(.75,.74,.71),.9)
put(P('head'),(.075,.078,.085),.9); hgt+=P('head')*np.sin(z*2*np.pi/.006)*.25
# ---------------- helmet
import math
c,q=math.cos(math.radians(4)),math.sin(math.radians(4)); hy_,hz_=y-.112,z-1.552; ly=c*hy_-q*hz_; lz=q*hy_+c*hz_
H=P('shell').astype(np.float32); put(H,(.84,.84,.84),.30,1.)
sw=lz-(.012-.55*(ly+.03)-.0*ax); lowr=edge(-(lz+.050-.35*np.clip(-ly,0,.2))); put(H*lowr,CH,.42)
v=lz+.050-.35*np.clip(-ly,0,.2); put(H*edge(.0035-np.abs(v-.010)),W,.3); put(H*edge(.0018-np.abs(v-.019)),AM,.3)
cen=edge(.030-ax-.10*np.clip(ly,-.1,.2))*(lz>.05); put(H*cen,CH,.35); put(H*edge(.0022-np.abs(ax-.034+.10*np.clip(ly,-.1,.2)))*(lz>.05),W,.3)
gold=edge(ax-.085)*edge(.012-np.abs(lz-.055+.45*(ly+.02)))*edge(.05-np.abs(ly+.045)); put(H*gold,AM,.3)
put(P('liner'),(.035,.036,.04),.95); put(P('frame'),(.07,.072,.08),.45); put(P('strap'),(.10,.10,.11),.85); Sp=P('strap'); put(Sp*edge(.0035-np.abs(np.abs(lz+.002-.03*np.clip(ly,-.2,.1))-.011)),AM,.8)
V_=P('visor').astype(np.float32); put(V_,CH,.42); put(V_*edge(.0035-np.abs(ax-.085+.55*np.clip(ly-.09,0,1)**1.35))*(ly>.06),AM,.4); put(P('lens'),(.9,.4,.05),.06)
cloth=P('jersey','pants').astype(np.float32); hard=P('shell','visor').astype(np.float32)
# seams where colours meet: a recessed line with a lighter edge
lum=col.mean(-1); e=np.abs(np.gradient(gaussian_filter(lum,1.0))[0])+np.abs(np.gradient(gaussian_filter(lum,1.0))[1]); hgt-=cloth*np.clip(e*3,0,.5)
# ---------------- wear, dust and mud
n1,n2,n3=noise(9),noise(38,3),noise(120,2); col*=(1+cloth*(n2-.5)*.22+cloth*(n3-.5)*.12)[...,None]
scr=hard*st(.66,.72,noise(60,2,(1,5,.6)))*st(.45,.6,n1); col[:]=col*(1-.35*scr[...,None])+.35*scr[...,None]*.6; rough+=scr*.25
stripe=st(.13,.03,ax)*st(.2,.6,back)*st(.27,.10,s)*P('jersey','pants')*(z>.85)
amt=.05+P('pants')*(st(.98,.42,z)*.62)+P('shoes')*.50+stripe*.50+P('gloves')*.10+P('shell','visor')*(.08+.10*st(.02,-.10,lz)); field=n1*.6+n2*.3+n3*.1
mud=st(.50,.56,field+amt*.42-.13)*np.clip(amt*2.2,0,1)
spl=st(.735,.755,noise(75,2))*st(.05,.3,amt+.13)*st(.42,.55,noise(6,2)); mud=np.maximum(mud*.92,spl*.9)*(1-P('lens','liner','head'))
dust=np.clip(.05+amt*.35,0,.45)*(.5+n1)*(1-ao*.35)*(1-P('lens','liner'))
dry=np.array([.50,.41,.31])*(.80+.4*n2[...,None]); wet=np.array([.27,.20,.14])*(.8+.4*n3[...,None]); mc=wet+(dry-wet)*st(.35,.7,n2)[...,None]
col=col*(1-dust[...,None])+np.array([.52,.44,.35])*dust[...,None]; mask*=(1-dust*.8); col=col*(1-mud[...,None])+mc*mud[...,None]; mask*=1-mud; rough=rough*(1-mud)+.93*mud; rough+=dust*.25*hard; hgt+=mud*(.55+.6*n3)
col*=(.62+.38*ao)[...,None]; col=np.clip(col,0,1); rough=np.clip(rough,.05,1)
# weave and painted relief into the normal map
hgt=gaussian_filter(hgt,.7)*1.0; uu,vv=np.meshgrid(np.arange(S),np.arange(S)); weave=cloth*(np.sin(uu*2.1)*np.sin(vv*2.1))*.10*(1-mud); hgt+=weave
gy,gx=np.gradient(hgt); n=nr*2-1; n[...,0]-=gx*.9; n[...,1]-=gy*.9; n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-6; n[n[...,2]<0]=(0,0,1)
u8=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8)[::-1]
base=Image.fromarray(u8(col)); nim=Image.fromarray(u8(n*.5+.5)); orm=Image.fromarray(u8(np.stack([ao,rough,mask],-1))).resize((1024,1024),Image.LANCZOS)
base.save('atlas.png'); nim.save('nrm.png'); orm.save('orm.png')
tint=np.array([164,35,34])/255; m=np.array(orm.resize((S,S)))[...,2:]/255.; Image.fromarray((np.array(base)*(1-m+m*tint*1.15)).clip(0,255).astype(np.uint8)).save('tinted.png')
# ---------------- GLB
RIG=json.load(open('rig.json'))['bones']; GB=[str(b) for b in g['bones']]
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
prims=[]
for ks,mi in (([k for k in parts if k!='lens'],0),(['lens'],1)):
    cat=lambda q:np.concatenate([g[k+q] for k in ks]); c3=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1)
    p,nn,uv,j,w=c3(cat('_p')),c3(cat('_n')),cat('_uv'),cat('_j'),cat('_w'); uv=np.stack([uv[:,0],1-uv[:,1]],1)
    key=np.concatenate([p.round(5),nn.round(2),uv.round(5)],1); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    prims.append({'attributes':{'POSITION':add(p[first].astype('<f4'),5126,'VEC3',34962,True),'NORMAL':add(nn[first].astype('<f4'),5126,'VEC3',34962),'TEXCOORD_0':add(uv[first].astype('<f4'),5126,'VEC2',34962),'JOINTS_0':add(j[first].astype('u1'),5121,'VEC4',34962),'WEIGHTS_0':add(w[first].astype('<f4'),5126,'VEC4',34962)},'indices':add(inv.astype('<u2' if len(first)<65535 else '<u4'),5123 if len(first)<65535 else 5125,'SCALAR',34963),'material':mi}); print(ks[0],len(first),'verts',len(inv)//3,'tris')
ib=add(np.array([np.linalg.inv(np.array(RIG[b]).reshape(4,4).T).T.ravel() for b in GB],dtype='<f4'),5126,'MAT4')
def jpg(im,q): b=io.BytesIO(); im.save(b,'JPEG',quality=q,subsampling=0); return b.getvalue()
imgs=[{'bufferView':view(jpg(i,q)),'mimeType':'image/jpeg','name':n} for i,q,n in((base,86,'colour'),(nim,88,'normal'),(orm,86,'orm'))]
nodes=[{'name':'rider','mesh':0,'skin':0}]+[{'name':b,'matrix':RIG[b]} for b in GB]
doc={'asset':{'version':'2.0','generator':'Shred Masters rider pipeline'},'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],'nodes':nodes,'meshes':[{'primitives':prims}],'skins':[{'joints':list(range(1,16)),'inverseBindMatrices':ib}],
'materials':[{'name':'kit','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':1,'metallicRoughnessTexture':{'index':2}},'normalTexture':{'index':1},'occlusionTexture':{'index':2}},{'name':'lens','pbrMetallicRoughness':{'baseColorFactor':[.9,.22,.02,1],'metallicFactor':.55,'roughnessFactor':.07}}],
'textures':[{'source':i,'sampler':0} for i in range(3)],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':imgs,'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':0}]}
while len(buf)%4: buf.append(0)
doc['buffers'][0]['byteLength']=len(buf); js=json.dumps(doc,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
open('rider.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf); print('glb',(28+len(js)+len(buf))/1e6,'MB')
