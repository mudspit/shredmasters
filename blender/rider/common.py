import bpy,math,json,numpy as np
from mathutils import Vector as V, Matrix
RIG=json.load(open('/tmp/r/rig.json'))
def G(p): return V((p[0],-p[2],p[1]))
JP={k:G(m[12:15]) for k,m in RIG['bones'].items()}
AX={k:[G(m[0:3]),G(m[4:7]),G(m[8:11])] for k,m in RIG['bones'].items()}
def upd(): bpy.context.view_layer.update()
def mat(name,col,rough=.6,metal=0,**k):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes['Principled BSDF']
    n.inputs['Base Color'].default_value=(*col,1); n.inputs['Roughness'].default_value=rough; n.inputs['Metallic'].default_value=metal
    for a,v in k.items(): n.inputs[a.replace('_',' ')].default_value=v
    return m
def mesh(name,v,f,m=None,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v],[],[tuple(int(i) for i in q) for q in f]); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if m: me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def bike():
    cols={'frame':((.012,.013,.016),.32,.7),'steel':((.33,.36,.39),.3,.9),'gold':((.97,.45,.012),.25,.8),'rubber':((.012,.012,.013),.85,0)}
    for i,s in enumerate(RIG['out']):
        if s['kind']!='bike': continue
        P=np.array(s['P']).reshape(-1,3); P=np.stack([P[:,0],-P[:,2],P[:,1]],1); c,r,mt=cols[s['mat']]
        mesh(f'bike{i}',P,np.arange(len(P)).reshape(-1,3),mat('bk_'+s['mat'],c,r,mt),False)
def studio(res=720,samples=32):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.render.resolution_x=sc.render.resolution_y=res; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(.42,.5,.6,1); b.inputs[1].default_value=.7
    for n,e,s,l,t in (('key',260,1.2,(2.5,2.2,3.2),(1,.86,.7)),('rim',200,1.5,(-2.6,-1.6,2.6),(.75,.88,1)),('fill',60,2.5,(-2.5,3,1.2),(1,1,1))):
        L=bpy.data.lights.new(n,'AREA'); L.energy=e; L.size=s; L.color=t; o=bpy.data.objects.new(n,L); o.location=l; o.rotation_euler=(V((0,0,1))-V(l)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
    mesh('floor',[(-9,-9,0),(9,-9,0),(9,9,0),(-9,9,0)],[(0,1,2,3)],mat('floor',(.10,.085,.07),.95))
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); sc.collection.objects.link(o); sc.camera=o
def shots(prefix,views):
    from PIL import Image; sc=bpy.context.scene; o=sc.camera; ims=[]
    for i,(loc,at,lens) in enumerate(views):
        o.data.lens=lens; o.location=loc; o.rotation_euler=(V(at)-V(loc)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=f'/tmp/r/{prefix}{i}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(sc.render.filepath).convert('RGB'))
    w=ims[0].width; c=Image.new('RGB',(w*len(ims),ims[0].height)); [c.paste(m,(w*i,0)) for i,m in enumerate(ims)]; c.save(f'/tmp/r/{prefix}.jpg',quality=92)
VIEWS=[((3.0,2.4,1.45),(0,-.0,.95),50),((.9,3.9,1.35),(0,0,.95),50),((-2.6,-2.6,1.6),(0,0,.95),50)]
