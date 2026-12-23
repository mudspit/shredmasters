import sys; sys.path.insert(0,'/tmp/r'); from common import *
import time
bpy.ops.wm.open_mainfile(filepath='/tmp/r/low.blend'); t0=time.time(); S=2048
K=[o.name[:-4] for o in bpy.data.objects if o.name.endswith('_low')]; sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.use_denoising=False
im={n:bpy.data.images.new(n,S,S,float_buffer=True,is_data=True) for n in('nrm','ao','pos','wn')}
bm_=bpy.data.materials.new('bake'); bm_.use_nodes=True; nt=bm_.node_tree; tx=nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active=tx
pm=bpy.data.materials.new('pos'); pm.use_nodes=True; pn=pm.node_tree; pt=pn.nodes.new('ShaderNodeTexImage'); pn.nodes.active=pt; ge=pn.nodes.new('ShaderNodeNewGeometry'); em=pn.nodes.new('ShaderNodeEmission'); pn.links.new(em.outputs[0],pn.nodes['Material Output'].inputs[0])
hm=mat('hi',(.8,.8,.8))
for k in K:
    h=bpy.data.objects[k]; h.data.materials.clear(); h.data.materials.append(hm)
def setm(m):
    for k in K: l=bpy.data.objects[k+'_low']; l.data.materials.clear(); l.data.materials.append(m)
bk=sc.render.bake; bk.margin=6; bk.margin_type='EXTEND'
def run(kind,img,typ,samples,hi=True,first=True):
    sc.cycles.samples=samples; (tx if kind!='EMIT' else pt).image=im[img]
    for i,k in enumerate(K):
        bpy.ops.object.select_all(action='DESELECT'); l=bpy.data.objects[k+'_low']; l.select_set(True); bpy.context.view_layer.objects.active=l
        for j in K:
            bpy.data.objects[j+'_low'].hide_render=(j!=k); bpy.data.objects[j].hide_render=not hi
            if typ=='N': bpy.data.objects[j].hide_render=(j!=k)
        if hi: bpy.data.objects[k].select_set(True)
        bk.use_selected_to_active=hi; bk.cage_extrusion=.012 if k in('jersey','pants') else .006; bk.max_ray_distance=.03 if k in('jersey','pants') else .014
        bpy.ops.object.bake(type=kind,use_clear=(i==0),margin=6,use_selected_to_active=hi)
    a=np.empty(S*S*4,np.float32); im[img].pixels.foreach_get(a); np.save(f'/tmp/r/{img}.npy',a.reshape(S,S,4)[:,:,:3]); print(img,time.time()-t0,flush=True)
setm(pm); pn.links.new(ge.outputs['Position'],em.inputs[0]); run('EMIT','pos','P',1,False)
pn.links.new(ge.outputs['Normal'],em.inputs[0]); run('EMIT','wn','P',1,False)
setm(bm_); bk.normal_space='TANGENT'; run('NORMAL','nrm','N',1)
sc.world=sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance=.25; run('AO','ao','A',24)
# geometry and weights
B=np.load('/tmp/r/bodymesh.npz'); from scipy.spatial import cKDTree
GB=['pelvis','torso','head','uarmL','uarmR','farmL','farmR','handL','handR','thighL','thighR','shinL','shinR','shoeL','shoeR']
def tgt(n):
    q={'_l':'L','_r':'R'}.get(n[-2:],''); s=n.split('_')[0]
    if n in('pelvis','Root'): return {'pelvis':1}
    if n=='spine_01': return {'pelvis':.5,'torso':.5}
    if s in('spine','clavicle'): return {'torso':1}
    if s=='neck': return {'torso':.5,'head':.5}
    if s=='head': return {'head':1}
    return {{'upperarm':'uarm','lowerarm':'farm','thigh':'thigh','calf':'shin','foot':'shoe','ball':'shoe'}.get(s,'hand')+q:1}
M=np.zeros((len(B['bones']),len(GB)))
for i,n in enumerate(B['bones']):
    for a,w in tgt(str(n)).items(): M[i,GB.index(a)]=w
gw=B['W']@M; kd=cKDTree(B['co']); out={}; pid={}
for k in K:
    l=bpy.data.objects[k+'_low'].data; n=len(l.polygons)*3; co=np.empty(len(l.vertices)*3); l.vertices.foreach_get('co',co); co=co.reshape(-1,3); vi=np.empty(n,int); l.loops.foreach_get('vertex_index',vi); uv=np.empty(n*2); l.uv_layers[0].data.foreach_get('uv',uv); N=np.empty(n*3); l.corner_normals.foreach_get('vector',N)
    if k in('shell','liner','frame','lens','strap','visor'): w=np.zeros((len(co),15)); w[:,2]=1
    elif k=='shoes': w=np.zeros((len(co),15)); w[co[:,0]<0,13]=1; w[co[:,0]>0,14]=1
    else:
        d,ix=kd.query(co,k=24 if k in('jersey','pants') else 6); q=1/(d+.012)**2; w=(gw[ix]*q[...,None]).sum(1)/q.sum(1)[:,None]
        if k=='pants': w[:,1]=0
        if k=='gloves': w[:,[0,1,2,3,4]]=0
    o=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True)
    out.update({k+'_p':co[vi],k+'_n':N.reshape(-1,3),k+'_uv':uv.reshape(-1,2),k+'_j':o[vi],k+'_w':ww[vi]})
np.savez('/tmp/r/lowgeo.npz',parts=np.array(K),bones=np.array(GB),**out); print('ok')
