import sys; sys.path.insert(0,'/tmp/r'); from common import *
import importlib,shutil,os
H=None
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.locationservice import LocationService as LS
ud=LS.get_user_data(); 
for d in os.listdir('/tmp/r/mh'):
    s='/tmp/r/mh/'+d
    if os.path.isdir(s): shutil.copytree(s,os.path.join(ud,d),dirs_exist_ok=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
macro={'gender':1.0,'age':.5,'muscle':.72,'weight':.45,'proportions':.6,'height':.55,'cupsize':.5,'firmness':.5,'race':{'asian':.5,'caucasian':.35,'african':.15}}
b=H.create_human(macro_detail_dict=macro); r=H.add_builtin_rig(b,'game_engine'); print('dims',b.dimensions)
sh=H.add_mhclo_asset(os.path.join(ud,'clothes/shoes04/shoes04.mhclo'),b,asset_type='Clothes',subdiv_levels=0); print('shoe',sh)
s=1.80/ [v for v in [max((b.matrix_world@x.co).z for x in b.data.vertices)-min((b.matrix_world@x.co).z for x in b.data.vertices)]][0]; print('scale',s)
r.scale=(s,)*3; r.rotation_euler=(0,0,math.pi); upd()
bpy.context.view_layer.objects.active=r; bpy.ops.object.mode_set(mode='POSE'); P=r.pose.bones; W=r.matrix_world.copy()
def turn(n,deg,ax='X'):
    p=P[n]; m=W@p.matrix; h=m.translation.copy(); p.matrix=W.inverted()@(Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,ax)@Matrix.Translation(-h)@m); upd()
def aim(n,d):
    p=P[n]; m=W@p.matrix; q=(m.to_3x3()@V((0,1,0))).normalized().rotation_difference(V(d).normalized()); h=m.translation.copy()
    p.matrix=W.inverted()@(Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@m); upd()
hd=lambda n:W@P[n].head; tl=lambda n:W@P[n].tail
p=P['pelvis']; m=W@p.matrix; m.translation=JP['torso']+V((0,-.01,.01)); p.matrix=W.inverted()@m; upd()
turn('pelvis',-30); turn('spine_01',-9); turn('spine_02',-8); turn('spine_03',-3); turn('neck_01',14); turn('head',28)
for k in ('clavicle_l','clavicle_r'): turn(k,-8)
print('neck',hd('neck_01'),'head',hd('head'),tl('head'),'want head',JP['head'])
for q,g in (('l','L'),('r','R')):
    sx=-1 if g=='L' else 1
    for n,t,mid,out in (('upperarm_','lowerarm_',None,None),):
        a=hd('upperarm_'+q); wr=JP['hand'+g]+V((0,-.1,.022)); l1=(tl('upperarm_'+q)-a).length; l1=(hd('lowerarm_'+q)-a).length; l2=(hd('hand_'+q)-hd('lowerarm_'+q)).length
        def two(a,b,l1,l2,o):
            v=b-a; d=min(v.length,(l1+l2)*.995); n_=v.normalized(); k=(l1*l1-l2*l2+d*d)/(2*d); h=math.sqrt(max(0,l1*l1-k*k)); o=(o-n_*o.dot(n_)).normalized(); return a+n_*k+o*h
        e=two(a,wr,l1,l2,V((sx*1.15,-.12,.35))); aim('upperarm_'+q,e-a); aim('lowerarm_'+q,wr-hd('lowerarm_'+q)); print(q,'arm',l1,l2,'elbow',hd('lowerarm_'+q),JP['farm'+g],'wrist',hd('hand_'+q),wr)
        a=hd('thigh_'+q); l1=(hd('calf_'+q)-a).length; l2=(hd('foot_'+q)-hd('calf_'+q)).length; an=JP['shoe'+g]+V((0,-.045,.085)); k=two(a,an,l1,l2,V((sx*.34,1,.3))); aim('thigh_'+q,k-a); aim('calf_'+q,an-hd('calf_'+q)); print(q,'leg',l1,l2,'knee',hd('calf_'+q),JP['shin'+g],'ankle',hd('foot_'+q),an)
    # foot flat on the pedal
    aim('foot_'+q,(sx*.05,.8,-.42)); aim('ball_'+q,(sx*.05,1,-.02))
    aim('hand_'+q,(-sx*.05,1,-.12))
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.wm.save_as_mainfile(filepath='/tmp/r/body.blend')
json.dump({n.name:[*(W@n.head),*(W@n.tail),*((W@n.matrix).to_3x3()@V((1,0,0))),*((W@n.matrix).to_3x3()@V((0,0,1)))] for n in P},open('/tmp/r/pose.json','w'))
b.data.polygons.foreach_set('use_smooth',[True]*len(b.data.polygons)); b.data.materials.clear(); b.data.materials.append(mat('clay',(.35,.25,.2),.6)); bike(); studio(560,16); shots('body',VIEWS)
