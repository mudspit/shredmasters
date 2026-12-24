import sys; sys.path.insert(0,'/tmp/p'); from pcommon import *; import bmesh
bpy.ops.wm.open_mainfile(filepath='/tmp/p/armhi.blend'); Z=np.load('/tmp/p/gear.npz'); BN={'lever':'leverR','lowr':'lower','seal':'lower','frame':'frame'}
ARMS={'glove':(6800,1.25),'sleeve':(4200,.72)}; GEAR={'bar':(1300,1.1),'grip':(1500,.8),'ring':(900,1.1),'brake':(1700,1.3),'lever':(800,1.),'hose':(700,.7),'stem':(2600,1.45),'crownU':(2600,1.35),'crownL':(1500,.8),'stan':(420,.7),'cap':(800,1.2),'lowr':(1000,.55),'seal':(340,.7),'frame':(2000,.8)}
for k in GEAR:
    M=np.array(BM(BN.get(k,'steer'))); o=mesh(k,Z[k+'_v']@M[:3,:3].T+M[:3,3],Z[k+'_f']); m=o.modifiers.new('s','SMOOTH'); m.iterations=2; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='s')
for grp,B in(('arms',ARMS),('gear',GEAR)):
    low=[]
    for k,(n,sc) in B.items():
        h=bpy.data.objects[k]; [h.modifiers.remove(m) for m in list(h.modifiers)]; l=h.copy(); l.data=h.data.copy(); l.name=k+'_low'; bpy.context.scene.collection.objects.link(l); bpy.context.view_layer.objects.active=l
        m=l.modifiers.new('t','TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); t=len(l.data.polygons); m=l.modifiers.new('d','DECIMATE'); m.ratio=min(1,n/t); bpy.ops.object.modifier_apply(modifier='d')
        while l.data.uv_layers: l.data.uv_layers.remove(l.data.uv_layers[0])
        l.data.uv_layers.new(name='UV'); bpy.ops.object.select_all(action='DESELECT'); l.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=0,scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
        uv=np.empty(len(l.data.loops)*2); l.data.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,3,2); e1,e2=uv[:,1]-uv[:,0],uv[:,2]-uv[:,0]; a=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]).sum()/2; A=sum(p.area for p in l.data.polygons); uv*=math.sqrt(A/a)*sc; l.data.uv_layers[0].data.foreach_set('uv',uv.ravel().astype(np.float32)); l.data.polygons.foreach_set('use_smooth',[True]*len(l.data.polygons)); low.append(l); print(k,t,'->',len(l.data.polygons),flush=True)
    bpy.ops.object.select_all(action='DESELECT'); [l.select_set(True) for l in low]; bpy.context.view_layer.objects.active=low[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0022,margin_method='FRACTION',shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.wm.save_as_mainfile(filepath='/tmp/p/plow.blend')
# bake
import time; t0=time.time(); S_=2048; sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.use_denoising=False; hm=mat('hi',(.8,)*3); bm_=bpy.data.materials.new('bake'); bm_.use_nodes=True; tx=bm_.node_tree.nodes.new('ShaderNodeTexImage'); bm_.node_tree.nodes.active=tx
pm=bpy.data.materials.new('pos'); pm.use_nodes=True; pn=pm.node_tree; pt=pn.nodes.new('ShaderNodeTexImage'); pn.nodes.active=pt; ge=pn.nodes.new('ShaderNodeNewGeometry'); em=pn.nodes.new('ShaderNodeEmission'); pn.links.new(em.outputs[0],pn.nodes['Material Output'].inputs[0])
ALL=[*ARMS,*GEAR]; sc.world=bpy.data.worlds.new('w'); sc.world.light_settings.distance=.08; bk=sc.render.bake; bk.margin=5; bk.margin_type='EXTEND'; bk.normal_space='TANGENT'
for k in ALL: h=bpy.data.objects[k]; h.data.materials.clear(); h.data.materials.append(hm)
G={}
for grp,B in(('arms',ARMS),('gear',GEAR)):
    for name,kind,hi,samp,m,out in(('pos','EMIT',0,1,pm,'Position'),('wn','EMIT',0,1,pm,'Normal'),('nrm','NORMAL',1,1,bm_,None),('ao','AO',1,20,bm_,None)):
        img=bpy.data.images.new(grp+name,S_,S_,float_buffer=True,is_data=True); (pt if kind=='EMIT' else tx).image=img; sc.cycles.samples=samp
        if out: pn.links.new(ge.outputs[out],em.inputs[0])
        for i,k in enumerate(B):
            l=bpy.data.objects[k+'_low']; l.data.materials.clear(); l.data.materials.append(m); bpy.ops.object.select_all(action='DESELECT'); l.select_set(True); bpy.context.view_layer.objects.active=l
            for j in ALL: bpy.data.objects[j+'_low'].hide_render=j!=k; bpy.data.objects[j].hide_render=not hi or (name=='nrm' and j!=k)
            if hi: bpy.data.objects[k].select_set(True)
            e={'sleeve':.005,'glove':.0022}.get(k,.0016); bk.cage_extrusion=e; bk.max_ray_distance=e*2.4; bpy.ops.object.bake(type=kind,use_clear=(i==0),margin=5,use_selected_to_active=bool(hi))
        a=np.empty(S_*S_*4,np.float32); img.pixels.foreach_get(a); np.save(f'/tmp/p/{grp}_{name}.npy',a.reshape(S_,S_,4)[:,:,:3]); print(grp,name,round(time.time()-t0),flush=True)
    for k in B:
        l=bpy.data.objects[k+'_low'].data; n=len(l.polygons)*3; co=np.empty(len(l.vertices)*3); l.vertices.foreach_get('co',co); vi=np.empty(n,int); l.loops.foreach_get('vertex_index',vi); uv=np.empty(n*2); l.uv_layers[0].data.foreach_get('uv',uv); N=np.empty(n*3); l.corner_normals.foreach_get('vector',N); G.update({k+'_p':co.reshape(-1,3)[vi],k+'_n':N.reshape(-1,3),k+'_uv':uv.reshape(-1,2)})
np.savez('/tmp/p/plow.npz',arms=np.array([*ARMS]),gear=np.array([*GEAR]),**G); print('ok')
