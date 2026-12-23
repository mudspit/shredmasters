import sys; sys.path.insert(0,'/tmp/r'); from common import *
import bmesh,time
bpy.ops.wm.open_mainfile(filepath='/tmp/r/dressed.blend'); t0=time.time()
Z=np.load('/tmp/r/helmet.npz'); BM=np.load('/tmp/r/bodymesh.npz'); bn=list(BM['bones'])
HC=Matrix.Translation(V((0,.112,1.552)))@Matrix.Rotation(math.radians(-4),4,'X'); IH=HC.inverted()
# head and neck only from the body
b=bpy.data.objects['body']; hw=BM['W'][:,bn.index('head')]+BM['W'][:,bn.index('neck_01')]+BM['W'][:,bn.index('spine_03')]*(BM['co'][:,2]>1.36)
bm=bmesh.new(); bm.from_mesh(b.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[v for v in bm.verts if hw[v.index]<.35],context='VERTS'); bm.to_mesh(b.data); bm.free(); b.name='head'
for k in ('shell','liner','frame','lens','strap','visor'):
    v,f=Z[k+'_v'],Z[k+'_f']
    if k in('shell','liner'): # drop faces nobody can see: the inside of the shell
        c=v[f].mean(1); n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
        r=c-np.array([0,0,-.01]); r/=np.linalg.norm(r,axis=1,keepdims=True); q=(n*r).sum(1); keep=q>(-.35 if k=='shell' else .15)
        if k=='shell': keep|=(c[:,1]>.10)&(c[:,2]<-.03)
        f=f[keep]
    o=mesh(k,v,f,None); o.data.transform(HC); s=o.modifiers.new('s','SMOOTH'); s.iterations=4; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='s')
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[x for x in bm.verts if not x.link_faces],context='VERTS'); bm.to_mesh(o.data); bm.free()
BUD={'jersey':(4600,1.45),'pants':(3400,1.05),'gloves':(3000,1.0),'shoes':(1400,1.0),'head':(700,.45),'shell':(4200,1.5),'liner':(500,.4),'frame':(700,1.0),'lens':(260,.6),'strap':(420,.8),'visor':(900,1.25)}
low=[]
for k,(n,sc) in BUD.items():
    h=bpy.data.objects[k]; 
    for m in list(h.modifiers): h.modifiers.remove(m)
    l=h.copy(); l.data=h.data.copy(); l.name=k+'_low'; bpy.context.scene.collection.objects.link(l); bpy.context.view_layer.objects.active=l
    m=l.modifiers.new('t','TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); t=len(l.data.polygons)
    if t>n: m=l.modifiers.new('d','DECIMATE'); m.ratio=n/t; m.use_symmetry=False; bpy.ops.object.modifier_apply(modifier='d')
    while l.data.uv_layers: l.data.uv_layers.remove(l.data.uv_layers[0])
    l.data.uv_layers.new(name='UV'); bpy.ops.object.select_all(action='DESELECT'); l.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66 if k not in('jersey','pants') else 75),island_margin=.0,scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    # texel density: uv area proportional to surface area times importance
    uv=np.empty(len(l.data.loops)*2); l.data.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,3,2); e1,e2=uv[:,1]-uv[:,0],uv[:,2]-uv[:,0]; a=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]).sum()/2; A=sum(p.area for p in l.data.polygons); uv*=math.sqrt(A/a)*sc; l.data.uv_layers[0].data.foreach_set('uv',uv.ravel().astype(np.float32))
    l.data.polygons.foreach_set('use_smooth',[True]*len(l.data.polygons)); low.append(l); print(k,t,'->',len(l.data.polygons),flush=True)
bpy.ops.object.select_all(action='DESELECT')
for l in low: l.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0022,margin_method='FRACTION',shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); print('packed',time.time()-t0,flush=True)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/r/low.blend')
