import sys; sys.path.insert(0,'/tmp/p'); from pcommon import *; import bmesh,time
from glovefn import *
A=np.load('/tmp/p/arm.npz'); bn=list(A['bones']); WT=A['W']; co=A['co']; FF=[tuple(dict.fromkeys(f)) for f in A['F'].tolist()]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
wf=WT[:,bn.index('lowerarm_r')]; wu=WT[:,bn.index('upperarm_r')]; el,shd=hd('lowerarm'),hd('upperarm'); tf=((co-W)@fa); Lf=np.linalg.norm(el-W); tu=((co-el)@nz(shd-el))/np.linalg.norm(shd-el)
def part(name,sel,it):
    keep=[f for f in FF if all(sel[i] for i in f)]; us=sorted({i for f in keep for i in f}); mp={v:i for i,v in enumerate(us)}; o=mesh(name,co[us],[[mp[i] for i in f] for f in keep]); bm=bmesh.new(); bm.from_mesh(o.data)
    bd=[v for v in bm.verts if v.is_boundary]; nb={v:[e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in bd}
    for _ in range(14):
        new={v:v.co*.5+sum((x.co for x in nb[v]),V((0,0,0)))/max(len(nb[v]),1)*.5 for v in bd}
        for v,c in new.items(): v.co=c
    for _ in range(it): bmesh.ops.smooth_vert(bm,verts=bm.verts,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def app(o,t,**k):
    m=o.modifiers.new('m',t); [setattr(m,a,b) for a,b in k.items()]; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='m')
def arr(o): v=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',v); n=np.empty_like(v); o.data.vertices.foreach_get('normal',n); return v.reshape(-1,3),n.reshape(-1,3)
g=part('glove',(wu<.5)&(tf<.062)&((tf<.03)|(wf>.0)),1); app(g,'SUBSURF',levels=2); v,n=arr(g); g.data.vertices.foreach_set('co',(v+n*.0020).ravel()); g.data.update(); app(g,'SMOOTH',iterations=6,factor=.5)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/p/glove_base.blend'); app(g,'SUBSURF',levels=2); v,n=arr(g); hh,_=features(v,n)
rs=np.random.RandomState(3); g.data.vertices.foreach_set('co',(v+n*hh[:,None]).ravel()); g.data.update(); app(g,'SMOOTH',iterations=1,factor=.4); g.data.polygons.foreach_set('use_smooth',[True]*len(g.data.polygons)); print('glove',len(v),hh.min(),hh.max())
# sleeve: draped over the forearm and elbow
arm=mesh('body',co,FF); arm.modifiers.new('c','COLLISION'); arm.collision.thickness_outer=.003
s=part('sleeve',((wf+wu)>.5)&(tf>.010)&(tu<.92),5); app(s,'SUBSURF',levels=1); v,n=arr(s); t=(v-W)@fa; loose=.0062+.0135*st(.05,.12,t); s.data.vertices.foreach_set('co',(v+n*loose[:,None]).ravel()); s.data.update(); app(s,'SUBSURF',levels=2)
vg=s.vertex_groups.new(name='pin'); v,_=arr(s); t=(v-W)@fa; tu2=((v-el)@nz(shd-el))/np.linalg.norm(shd-el)
bmx=bmesh.new(); bmx.from_mesh(s.data); bd=np.array([x.index for x in bmx.verts if x.is_boundary]); bmx.free(); from scipy.spatial import cKDTree; dd,_=cKDTree(v[bd]).query(v)
for i in np.where(dd<.012)[0]: vg.add([int(i)],1.0,'REPLACE')
c=s.modifiers.new('c','CLOTH'); q=c.settings; q.quality=5; q.mass=.2; q.tension_stiffness=q.compression_stiffness=16; q.shear_stiffness=5; q.bending_stiffness=.03; q.vertex_group_mass='pin'; q.shrink_min=-.16; q.air_damping=2; c.collision_settings.distance_min=.003; c.point_cache.frame_end=36
sc=bpy.context.scene; sc.frame_end=36; t0=time.time()
for f in range(1,37): sc.frame_set(f)
bpy.context.view_layer.objects.active=s; bpy.ops.object.modifier_apply(modifier='c'); app(s,'SMOOTH',iterations=2,factor=.5)
# carry the open end on past the shoulder, so it is never seen when the bike leans
bm=bmesh.new(); bm.from_mesh(s.data); dr=V((.17,-.42,1.36))-V(el); dr.normalize(); ring=[e_ for e_ in bm.edges if e_.is_boundary and (e_.verts[0].co-V(W)).dot(V(fa))>.15]; print('ring',len(ring))
for k in range(7):
    r_=bmesh.ops.extrude_edge_only(bm,edges=ring); vs=[x for x in r_['geom'] if isinstance(x,bmesh.types.BMVert)]; ring=[x for x in r_['geom'] if isinstance(x,bmesh.types.BMEdge) and x.is_boundary]; c_=sum((x.co for x in vs),V((0,0,0)))/len(vs)
    for x in vs: q_=x.co-c_; x.co=c_+dr*.05+(q_-dr*q_.dot(dr)*.5)*1.02
bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(s.data); bm.free(); app(s,'SMOOTH',iterations=2,factor=.5)
app(s,'SUBSURF',levels=1); print('sleeve',len(s.data.vertices),time.time()-t0); s.data.polygons.foreach_set('use_smooth',[True]*len(s.data.polygons)); bpy.data.objects.remove(arm)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/p/armhi.blend')
g.data.materials.append(mat('gl',(.045,.047,.052),.6)); s.data.materials.append(mat('sl',(.16,.17,.19),.85)); Z=np.load('/tmp/p/gear.npz')
for k in('bar','grip','ring','brake','lever'):
    M=np.array(BM('leverR' if k=='lever' else 'steer')); mesh(k,Z[k+'_v']@M[:3,:3].T+M[:3,3],Z[k+'_f'],mat('m'+k,(.7,.33,.03) if k in('ring','lever') else (.03,.03,.033),.35,.5))
studio(800,28); GC=V(bp(.337)); shots('../p/gl',[(GC+V((-.13,-.34,.32)),GC+V((.01,-.07,0)),50),(GC+V((-.22,.20,.16)),GC,55),(GC+V((.16,.24,.12)),GC,55)])
