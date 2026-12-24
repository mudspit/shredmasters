import sys; sys.path.insert(0,'/tmp/p'); from pcommon import *
bpy.ops.wm.open_mainfile(filepath='/tmp/r/body.blend')
b=bpy.data.objects['Human'];r=bpy.data.objects['Human.rig']; P=r.pose.bones; W=r.matrix_world.copy(); WI=W.inverted()
bpy.context.view_layer.objects.active=r; bpy.ops.object.mode_set(mode='POSE')
hd=lambda n:W@P[n].head; tl=lambda n:W@P[n].tail
def setm(p,m): p.matrix=WI@m; upd()
def rotw(n,q): p=P[n]; m=W@p.matrix; h=m.translation.copy(); setm(p,Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@m)
def aim(n,d): rotw(n,(tl(n)-hd(n)).normalized().rotation_difference(V(d).normalized()))
from mathutils import Quaternion as Q
q='r'; g0,g1=S(*barpt(.275)),S(*barpt(.40)); ax=(g1-g0).normalized(); GC=S(*barpt(.337)); up=BM('steer').to_3x3()@V((0,1,0)); 
near=lambda p:g0+ax*((p-g0).dot(ax)); dist=lambda p:(p-near(p)).length
# move the whole arm: wrist where the game puts it, elbow along the game's forearm line
wr=V(BM('farmR').translation)+V((.004,-.010,.010)); fd=(BM('farmR').to_3x3()@V((0,1,0))).normalized(); L2=(hd('hand_r')-hd('lowerarm_r')).length; L1=(hd('lowerarm_r')-hd('upperarm_r')).length
el=wr+fd*L2; sh=el+(V((.17,-.42,1.36))-el).normalized()*L1
p=P['clavicle_r']; m=W@P['upperarm_r'].matrix; m.translation=sh; P['upperarm_r'].bone.use_inherit_rotation=True
for c in ('upperarm_r',): 
    if P[c].bone.use_connect: bpy.ops.object.mode_set(mode='EDIT'); r.data.edit_bones[c].use_connect=False; bpy.ops.object.mode_set(mode='POSE')
setm(P['upperarm_r'],m); aim('upperarm_r',el-sh); aim('lowerarm_r',wr-hd('lowerarm_r')); print('wrist err',(hd('hand_r')-wr).length)
MC=lambda f:hd(f+'_01_r')
def palm(target): # knuckles over the bar, knuckle line along the bar
    aim('hand_r',(1,0,0)) if False else None
    c=sum((MC(f) for f in('index','middle','ring','pinky')),V((0,0,0)))/4-hd('hand_r'); rotw('hand_r',c.normalized().rotation_difference((target-hd('hand_r')).normalized()))
    a=(target-hd('hand_r')).normalized(); k=MC('pinky')-MC('index'); k=(k-a*k.dot(a)).normalized(); t=(ax-a*ax.dot(a)).normalized(); s=k.cross(t).dot(a); rotw('hand_r',Q(a,math.atan2(s,k.dot(t))))
fwd=V((0,1,0)); fwd=(fwd-ax*fwd.dot(ax)).normalized(); upb=ax.cross(fwd); upb=upb if upb.z>0 else -upb
KN=GC+upb*.034-fwd*.004; 
for _ in range(3): palm(KN)
# if the hand bone is a different length than the gap, slide the wrist
c=sum((MC(f) for f in('index','middle','ring','pinky')),V((0,0,0)))/4; sl=KN-c; wr=wr+sl; print('slide',sl.length); m=W@P['upperarm_r'].matrix; m.translation+=sl; setm(P['upperarm_r'],m)
for f in('index','middle','ring','pinky'): print(f,'mcp',round(dist(MC(f)),4),'along',round((MC(f)-GC).dot(ax),4),[round((tl(f'{f}_0{i}_r')-hd(f'{f}_0{i}_r')).length,4) for i in(1,2,3)])
RG=.0182; FR={'index':.0098,'middle':.0098,'ring':.0092,'pinky':.0082}
def wrap(f):
    for i,ex in((1,.0035),(2,.0005),(3,0.0)):
        n=f'{f}_0{i}_r'; L=(tl(n)-hd(n)).length; best=None; h=hd(n); al=(MC(f)-GC).dot(ax)
        for k in range(0,360,2): # directions around the bar axis
            a=math.radians(k); d=fwd*math.cos(a)+upb*math.sin(a); e=h+d*L; mid=h+d*L*.5; R=RG+FR[f]*(.95 if i==1 else .85 if i==2 else .75)+ex
            if dist(mid)<R-.0035: continue
            v0=(h-near(h)); v1=(e-near(e)); turn=v0.cross(v1).dot(ax)*(-1 if ax.dot(fwd.cross(upb))>0 else 1)  # must travel forward, over and down
            c=abs(dist(e)-R)+(.05 if turn<0 else 0)
            if best is None or c<best[0]: best=(c,d)
        aim(n,best[1]); 
for f in('middle','ring','pinky'): wrap(f)
# index finger lies on the brake lever: over the bar, along to the blade, tip curled in front of it
lv=S(.315,.1645,-.0955); lup=up; h=MC('index'); aim('index_01_r',(S(.305,.196,-.062)-h)); h=hd('index_02_r'); aim('index_02_r',(S(.306,.1815,-.1105)-h)); h=hd('index_03_r'); aim('index_03_r',(S(.309,.150,-.1150)-h)); print('index tip',(BM('steer').inverted()@tl('index_03_r')))
# thumb under the bar
h=hd('thumb_01_r'); aim('thumb_01_r',S(.272,.170,.020)-h); h=hd('thumb_02_r'); aim('thumb_02_r',S(.280,.147,-.018)-h); h=hd('thumb_03_r'); aim('thumb_03_r',S(.303,.140,-.046)-h)
bpy.ops.object.mode_set(mode='OBJECT')
dg=bpy.context.evaluated_depsgraph_get(); me=b.evaluated_get(dg).to_mesh(); me.transform(b.matrix_world); bones=[n.name for n in P]; ix={g.index:g.name for g in b.vertex_groups}
W_=np.zeros((len(me.vertices),len(bones)))
for i,v in enumerate(me.vertices):
    for g in v.groups:
        n=ix.get(g.group)
        if n in P: W_[i,bones.index(n)]=g.weight
W_/=np.maximum(W_.sum(1,keepdims=True),1e-6); co=np.array([v.co for v in me.vertices]); F=[tuple(p.vertices) for p in me.polygons]
keep=np.array([n.endswith('_r') and n.split('_')[0] in('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb') for n in bones]); sel=W_[:,keep].sum(1)>.5
f2=[f for f in F if all(sel[i] for i in f)]; used=sorted({i for f in f2 for i in f}); mp={v:i for i,v in enumerate(used)}
J={n:[*hd(n),*tl(n)] for n in bones if n.endswith('_r')}; json.dump(J,open('/tmp/p/joints.json','w'))
np.savez('/tmp/p/arm.npz',co=co[used],W=W_[used],bones=np.array(bones),F=np.array([[mp[i] for i in(f if len(f)==4 else f+(f[-1],))] for f in f2])); print('arm',len(used))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
A=np.load('/tmp/p/arm.npz'); ff=[tuple(dict.fromkeys(f)) for f in A['F'].tolist()]; o=mesh('arm',A['co'],ff,mat('sk',(.5,.3,.22),.5)); s=o.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=2
def tube(a,b_,rad,m,n=32):
    bpy.ops.mesh.primitive_cylinder_add(radius=rad,depth=(b_-a).length,vertices=n,location=(a+b_)/2); c=bpy.context.object; c.rotation_euler=(b_-a).to_track_quat('Z','Y').to_euler(); c.data.materials.append(m); return c
tube(S(*barpt(.27)),S(*barpt(.40)),RG,mat('gr',(.03,.03,.03),.8)); 
for a,b_ in(((.258,.166,-.088),(.3,.164,-.098)),((.3,.164,-.098),(.345,.165,-.088))): tube(S(*a),S(*b_),.005,mat('lv',(.9,.5,.05),.3,.8))
studio(640,16); shots('../p/hand',[(GC+V((-.12,-.32,.30)),GC+V((0,-.04,0)),60),(GC+V((-.25,.22,.12)),GC,60),(GC+V((.05,.33,.02)),GC,60),(GC+V((-.3,-.05,-.1)),GC,60)])
