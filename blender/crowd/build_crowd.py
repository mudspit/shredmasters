import sys,os; sys.path.insert(0,'/tmp/r'); from common import *
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.locationservice import LocationService as LS
ud=LS.get_user_data(); X=lambda d,n:os.path.join(ud,d,n,n+'.mhclo')
PEOPLE=[ # gender, age, weight, ethnicity, skin, hair, clothes, shoes, tint
 (1,.5,.5,'asian','young_asian_male','short02','male_casualsuit02','shoes01'),
 (0,.5,.45,'asian','young_asian_female','ponytail01','female_casualsuit01','shoes03'),
 (1,.6,.62,'asian','middleage_asian_male','short04','male_casualsuit04','shoes05'),
 (0,.55,.5,'african','young_african_female','afro01','female_casualsuit01','shoes02'),
 (1,.5,.45,'african','young_african_male','short03','male_casualsuit06','shoes04'),
 (1,.65,.6,'caucasian','middleage_caucasian_male','short01','male_casualsuit03','shoes06'),
 (0,.6,.52,'asian','middleage_asian_female','bob01','female_casualsuit01','shoes01'),
 (1,.5,.5,'caucasian','young_caucasian_male','short02','male_casualsuit05','shoes02')]
ONLY=[int(a) for a in sys.argv[1:]] or range(len(PEOPLE))
for i in ONLY:
    g,age,wt,eth,skin,hair,cl,sho=PEOPLE[i]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    race={k:(1. if k==eth else 0.) for k in('asian','caucasian','african')}
    b=H.create_human(macro_detail_dict={'gender':float(g),'age':age,'muscle':.55,'weight':wt,'proportions':.6,'height':.52,'cupsize':.45,'firmness':.5,'race':race})
    r=H.add_builtin_rig(b,'game_engine')
    sk=os.path.join(ud,'skins',skin); mh=[f for f in os.listdir(sk) if f.endswith('.mhmat')][0]
    H.set_character_skin(os.path.join(sk,mh),b,skin_type='GAMEENGINE')
    for d,n,t in(('eyes','low-poly','Eyes'),('eyebrows','eyebrow001','Eyebrows'),('hair',hair,'Hair'),('clothes',cl,'Clothes'),('clothes',sho,'Clothes')):
        try: H.add_mhclo_asset(X(d,n),b,asset_type=t,subdiv_levels=1 if t=='Clothes' else 0,material_type='GAMEENGINE' if t=='Eyes' else 'MAKESKIN')
        except Exception as e: print('asset',n,repr(e)[:160])
    if cl[-2:] not in('03','05'): # plain shirt in this person's colour, over the pack's own fold shading
        from PIL import Image; tint=np.array([(176,58,40),(206,176,120),(54,72,60),(232,226,212),(38,42,48),(0,0,0),(70,104,128),(0,0,0)][i],float); d=os.path.join(ud,'clothes',cl)
        im=np.array(Image.open(f'{d}/{cl}_diffuse.png').convert('RGB')).astype(float); ao=np.array(Image.open(f'{d}/{cl}_ao.png').convert('L').resize(im.shape[1::-1])).astype(float)/255; n=im.shape[0]; yy,xx=np.mgrid[0:n,0:n]/n
        jeans=(yy>.42)&(xx<np.where(yy<.60,.785,.735)); rs=np.random.RandomState(i); fab=tint*(.62+.38*ao[...,None])*(1+rs.normal(0,.035,(n,n,1))); im=np.where(jeans[...,None],im,fab); fn=f'/tmp/r/crowd_tex{i}.png'; Image.fromarray(im.clip(0,255).astype(np.uint8)).save(fn)
        for g_ in bpy.data.images:
            if 'suit' in g_.name.lower()+g_.filepath.lower() and 'diffuse' in (g_.name+g_.filepath).lower(): g_.filepath=fn; g_.reload()
    upd(); P=r.pose.bones; W=r.matrix_world.copy(); bpy.context.view_layer.objects.active=r; bpy.ops.object.mode_set(mode='POSE')
    rest={p.name:p.matrix_basis.copy() for p in P}
    def aim(n,d):
        p=P[n]; m=W@p.matrix; q=(m.to_3x3()@V((0,1,0))).normalized().rotation_difference(V(d).normalized()); h=m.translation.copy(); p.matrix=W.inverted()@(Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@m); upd()
    def turn(n,deg,ax='X'):
        p=P[n]; m=W@p.matrix; h=m.translation.copy(); p.matrix=W.inverted()@(Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,ax)@Matrix.Translation(-h)@m); upd()
    # MakeHuman faces -Y; left is +X
    POSES={'up':dict(a=((.42,-.12,1),(.10,-.12,1)),b=((-.50,-.10,.9),(-.05,-.2,1)),lean=-3,head=6,fist=0,leg=.10),
           'fist':dict(a=((.45,-.35,-.75),(-.15,-.8,.55)),b=((-.55,-.25,.75),(-.02,-.15,1)),lean=4,head=2,fist=0,leg=.13),
           'clap':dict(a=((.42,-.45,-.62),(-.62,-.62,.52)),b=((-.42,-.45,-.62),(.62,-.62,.52)),lean=5,head=-2,fist=0,leg=.09)}
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=40; sc.cycles.use_denoising=True; sc.render.film_transparent=True; sc.render.resolution_x=256; sc.render.resolution_y=512; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.get('cw') or bpy.data.worlds.new('cw'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.62,.72,.70,1); w.node_tree.nodes['Background'].inputs[1].default_value=.75
    L=bpy.data.lights.new('sun','SUN'); L.energy=2.6; L.angle=.15; L.color=(1,.9,.76); lo=bpy.data.objects.new('sun',L); lo.rotation_euler=(.75,.35,.5); sc.collection.objects.link(lo)
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=2.5; co=bpy.data.objects.new('c',c); co.location=(0,-6,1.22); co.rotation_euler=(math.radians(90),0,0); sc.collection.objects.link(co); sc.camera=co
    k=1 if i%2 else -1
    for name,q in POSES.items():
        for p in P: p.matrix_basis=rest[p.name]
        upd(); turn('spine_01',q['lean']); turn('head',-q['head']); turn('spine_02',4*k,'Z')
        aim('thigh_l',(q['leg'],.0,-1)); aim('thigh_r',(-q['leg'],-.05,-1)); aim('calf_l',(q['leg']*.5,.05,-1)); aim('calf_r',(-q['leg']*.5,.08,-1))
        for s_,z in(('l','a'),('r','b')) if k>0 else (('l','b'),('r','a')):
            u,f=q[z]; sx=(1 if s_=='l' else -1); sg=1 if z=='a' else -1; mu=lambda d:(d[0]*sg*sx,d[1],d[2])
            aim('upperarm_'+s_,mu(u)); aim('lowerarm_'+s_,mu(f)); aim('hand_'+s_,mu((f[0]*.6,f[1]*.8,f[2]+.2)))
            if q['fist']:
                for fg in('index','middle','ring','pinky'):
                    for j in(1,2,3):
                        p=P[f'{fg}_0{j}_{s_}']; ax=(W@P['hand_'+s_].matrix).to_3x3()@V((0,1,0)); side=(W@P['index_01_'+s_].head-W@P['pinky_01_'+s_].head).normalized(); m=W@p.matrix; h=m.translation.copy(); p.matrix=W.inverted()@(Matrix.Translation(h)@Matrix.Rotation(math.radians(70)*(1 if s_=='l' else -1),4,side)@Matrix.Translation(-h)@m); upd()
        low=min((o.evaluated_get(bpy.context.evaluated_depsgraph_get()).matrix_world@V(cn)).z for o in bpy.data.objects if o.type=='MESH' and 'shoes' in o.name for cn in o.evaluated_get(bpy.context.evaluated_depsgraph_get()).bound_box) if any('shoes' in o.name for o in bpy.data.objects) else 0
        co.location.z=low+1.22; sc.render.filepath=f'/tmp/r/crowd/{i}_{name}.png'; bpy.ops.render.render(write_still=True)
    bpy.ops.object.mode_set(mode='OBJECT'); print('done',i,flush=True)
