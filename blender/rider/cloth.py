import sys; sys.path.insert(0,'/tmp/r'); from common import *
import bmesh
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath='/tmp/r/body.blend')
b=bpy.data.objects['Human'];r=bpy.data.objects['Human.rig']; P=r.pose.bones; W=r.matrix_world.copy()
bpy.context.view_layer.objects.active=r; bpy.ops.object.mode_set(mode='POSE')
def turnv(n,deg,ax):
    p=P[n]; m=W@p.matrix; h=m.translation.copy(); p.matrix=W.inverted()@(Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,ax)@Matrix.Translation(-h)@m); upd()
for q in 'lr':
    sx=-1 if q=='l' else 1
    for f,a in (('index',(-38,-62,-40)),('middle',(-52,-66,-42)),('ring',(-54,-66,-42)),('pinky',(-52,-64,-40))):
        for i,d in enumerate(a): turnv(f'{f}_0{i+1}_{q}',d,V((1,0,0)))
    turnv('thumb_01_'+q,-28,V((1,0,0))); turnv('thumb_02_'+q,sx*-28,V((0,0,1))); turnv('thumb_03_'+q,sx*-22,V((0,0,1)))
bpy.ops.object.mode_set(mode='OBJECT')
_a=[m for m in b.modifiers if m.type=='ARMATURE'][0]; _a.show_viewport=False; upd(); _m=b.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); _m.transform(b.matrix_world); RC=np.array([v.co for v in _m.vertices]); _a.show_viewport=True; upd()
RB={n.name:np.array(W@n.bone.head_local) for n in P}
names=[g.name for g in b.vertex_groups]; dg=bpy.context.evaluated_depsgraph_get(); ev=b.evaluated_get(dg); me=ev.to_mesh(); me.transform(b.matrix_world)
bones=[n.name for n in P]; ix={g.index:g.name for g in b.vertex_groups}
Wt=np.zeros((len(me.vertices),len(bones)))
for i,v in enumerate(me.vertices):
    for g in v.groups:
        n=ix.get(g.group)
        if n in P: Wt[i,bones.index(n)]=g.weight
Wt/=np.maximum(Wt.sum(1,keepdims=True),1e-6)
co=np.array([v.co for v in me.vertices]); F=[tuple(p.vertices) for p in me.polygons]
print('body',len(co),len(F))
np.savez('/tmp/r/bodymesh.npz',co=co,W=Wt,bones=np.array(bones),F=np.array([f if len(f)==4 else f+(f[-1],) for f in F]))
sho=bpy.data.objects['Human.shoes04'].evaluated_get(dg).to_mesh(); sho.transform(bpy.data.objects['Human.shoes04'].matrix_world); sv=np.array([v.co for v in sho.vertices]); sf=[tuple(p.vertices) for p in sho.polygons]; suv=np.array([l.uv for l in sho.uv_layers[0].data]) if sho.uv_layers else None
W_=lambda *n: sum(Wt[:,bones.index(k)] for k in n)
pj=json.load(open('/tmp/r/pose.json'))
def along(a,b_): a,b_=np.array(a),np.array(b_); d=b_-a; return (co-a)@d/(d@d)
bh=lambda n:np.array(pj[n][:3])
# ---- regions
arms={q:(W_('upperarm_'+q),W_('lowerarm_'+q),along(bh('lowerarm_'+q),bh('hand_'+q))) for q in 'lr'}
sp=along(bh('pelvis'),bh('neck_01'))
hz=RB['thigh_l'][2]; front=np.clip(RC[:,1]-RB['thigh_l'][1],-.1,.12)
handw=sum(Wt[:,i] for i,n in enumerate(bones) if n.split('_')[0] in('hand','index','middle','ring','pinky','thumb'))
headw=W_('neck_01','head'); print('rest',hz,RC.min(0),RC.max(0))
jer=(RC[:,2]>hz-.035+np.clip(front,0,1)*.45)&(headw<.72)&(handw<.5)
for q in 'lr': u,l,t=arms[q]; jer&=~((l+handw>.4)&(t>.955))
pan=(RC[:,2]<hz+.085)&(RC[:,2]>RB['foot_l'][2]+.045)&(handw<.1)&(W_('lowerarm_l','lowerarm_r','upperarm_l','upperarm_r')<.1)
glo=np.zeros(len(co),bool)
for q in 'lr':
    h=1-(W_('upperarm_'+q,'lowerarm_'+q)); side=(co[:,0]<0) if q=='l' else (co[:,0]>0)
    hand=sum(Wt[:,i] for i,n in enumerate(bones) if n.endswith('_'+q) and n.split('_')[0] in('hand','index','middle','ring','pinky','thumb')); glo|=(hand>.5)|((Wt[:,bones.index('lowerarm_'+q)]>.4)&(along(bh('lowerarm_'+q),bh('hand_'+q))>.78))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def part(name,sel,off,smooth,subdiv,m,infl=None):
    keep=[f for f in F if all(sel[i] for i in f)]; used=sorted({i for f in keep for i in f}); mp={v:i for i,v in enumerate(used)}
    o=mesh(name,co[used],[[mp[i] for i in f] for f in keep],m); bm=bmesh.new(); bm.from_mesh(o.data); 
    # drop loose islands
    seen=set(); isl=[]
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); c=[v]
        while st:
            x=st.pop()
            for e in x.link_edges:
                y=e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y); c.append(y)
        isl.append(c)
    big=max(map(len,isl)); bmesh.ops.delete(bm,geom=[v for c in isl if len(c)<big*.4 for v in c],context='VERTS')
    bd=[v for v in bm.verts if v.is_boundary]; nb={v:[e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in bd}
    for _ in range(14):
        new={v:v.co*.5+sum((x.co for x in nb[v]),V((0,0,0)))/max(len(nb[v]),1)*.5 for v in bd}
        for v,c in new.items(): v.co=c
    for _ in range(smooth): bmesh.ops.smooth_vert(bm,verts=bm.verts,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.normal_update(); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update()
    N=[v.normal.copy() for v in bm.verts]
    for v,n in zip(bm.verts,N): v.co+=n*(off if infl is None else infl(v.co))
    bm.to_mesh(o.data); bm.free()
    if subdiv: 
        md=o.modifiers.new('s','SUBSURF'); md.levels=subdiv; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='s')
    o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); return o
body=mesh('body',co,F,mat('skin',(.42,.24,.16),.55))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/r/body2.blend')
cj,cp=mat('jersey',(.55,.03,.025),.8),mat('pants',(.03,.032,.036),.8)
def d2(p,k): return (V(p)-V(bh(k))).length
def fj(p): # looser over the back, belly and sleeves, snug at cuffs and collar
    return .024
jersey=part('jersey',jer,.021,6,2,cj); pants=part('pants',pan,.018,5,2,cp)
gloves=part('gloves',glo,.003,1,2,mat('glove',(.02,.021,.024),.7)) if False else None
def simulate(o,shrink,pinfn,frames,quality=4,mass=.25,bend=.10,tension=18,self_=True,cols=()):
    vg=o.vertex_groups.new(name='pin')
    bm=bmesh.new(); bm.from_mesh(o.data); bd=[v.index for v in bm.verts if v.is_boundary]; bm.free(); cnt=0
    kd=np.array([o.data.vertices[i].co for i in bd])
    for v in o.data.vertices:
        w=pinfn(np.array(v.co),np.sqrt(((kd-np.array(v.co))**2).sum(1)).min())
        if w>0: vg.add([v.index],w,'REPLACE'); cnt+=1
    c=o.modifiers.new('c','CLOTH'); s=c.settings; s.quality=quality; s.mass=mass; s.tension_stiffness=s.compression_stiffness=tension; s.shear_stiffness=6; s.bending_stiffness=bend; s.tension_damping=s.compression_damping=8; s.air_damping=2; s.vertex_group_mass='pin'; s.pin_stiffness=1; s.shrink_min=shrink
    k=c.collision_settings; k.distance_min=.004; k.use_self_collision=False; k.self_distance_min=.003; k.collision_quality=2; c.point_cache.frame_end=frames
    sc=bpy.context.scene; sc.frame_end=frames
    for f in range(1,frames+1):
        sc.frame_set(f)
        if f%10==0: print(o.name,f,time.time()-t0,flush=True)
    bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='c'); print(o.name,len(o.data.vertices),'pinned',cnt); sc.frame_set(1)
def collide(o,t=.004):
    m=o.modifiers.new('col','COLLISION'); o.collision.thickness_outer=t; o.collision.cloth_friction=12
collide(body)
import time; t0=time.time()
simulate(pants,-.07,lambda p,d:1.0 if d<.012 else 0,30); print(time.time()-t0)
collide(pants,.003)
simulate(jersey,-.085,lambda p,d:1.0 if d<.010 and not (p[1]<.0 and abs(p[0])<.25) else 0,30); print(time.time()-t0)
for o in (jersey,pants):
    for m in list(o.modifiers): o.modifiers.remove(m)
gv=part('gloves',glo,.0035,1,1,mat('glove',(.02,.021,.024),.7))
shoes=mesh('shoes',sv,sf,mat('shoe',(.05,.05,.055),.7))
if suv is not None: shoes.data.uv_layers.new(name='U').data.foreach_set('uv',suv.ravel())
for m in list(body.modifiers): body.modifiers.remove(m)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/r/dressed.blend')
