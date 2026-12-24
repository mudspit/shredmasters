import sys; sys.path.insert(0,'/tmp/r'); from common import *
PV=json.load(open('/tmp/p/pov.json'))['bones']
def BM(n): # bone matrix in Blender space (columns are the game bone's own axes)
    m=np.array(PV[n]).reshape(4,4).T; C=np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1.]]); return Matrix((C@m).tolist())
def S(x,y,z,b='steer'): return BM(b)@V((x,y,z))
TILTA=27*math.pi/180
def barpt(x): return (x,0.174+(abs(x)-.25)*.04,-.042+(abs(x)-.25)*.147)
CAM=V((0,-.2,1.5-.055)); 
def fpcam(res=(1280,720),fov=90):
    sc=bpy.context.scene; sc.render.resolution_x,sc.render.resolution_y=res; o=sc.camera; o.location=CAM+V((0,-.03,0)); o.rotation_euler=(math.pi/2-.2,0,0); o.data.sensor_fit='VERTICAL'; o.data.angle=math.radians(fov)
