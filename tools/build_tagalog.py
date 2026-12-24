import asyncio,ssl,os,edge_tts,edge_tts.communicate as c
c._SSL_CTX=ssl.create_default_context(cafile=os.path.expanduser('~/.ccr/ca-bundle.crt'))
T={'aray1':'Aray ku!','aray2':'Aray! Aray ku!','aray3':'Aaaray ku!','naku1':'Naku po!','naku2':'Nakupooo!','woo1':'Wuhuuuu!','woo2':'Wooohooo!','oi1':'Oy! Oy! Oy!','oi2':'Hoy! Oy! Oy!','bagal1':'Ang bagal mo! Ang bagal mo!','bagal2':'Ang bagal mo!'}
async def main():
    for v,n in(('fil-PH-AngeloNeural','m'),('fil-PH-BlessicaNeural','f')):
        for k,t in T.items():
            for tr in range(3):
                try: await edge_tts.Communicate(t,v,rate='+12%',volume='+50%',pitch='+20Hz',proxy=os.environ.get('HTTPS_PROXY')).save(f'{n}_{k}.mp3'); break
                except Exception as e: err=e; await asyncio.sleep(2)
            else: print(n,k,repr(err)[:200])
asyncio.run(main())
"""Turns calm generated Filipino speech into shouted lines: higher and wilder pitch, raised formants, bright strained tone, rasp, stretched vowels."""
import subprocess,numpy as np,pyworld as pw,os
from scipy.ndimage import gaussian_filter1d
R=24000; os.makedirs('out',exist_ok=True)
def load(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(R),'-f','f64le','-'],capture_output=True).stdout,np.float64).copy()
def tight(x,gap=.05): # squeeze the polite pauses
    n=240; e=np.array([np.abs(x[i:i+n]).max() for i in range(0,len(x)-n,n)]); on=e>.035*e.max(); k=[]; q=0
    for i,o in enumerate(on): q=0 if o else q+1; k.append(o or (q*.01<=gap and i>np.argmax(on)))
    k=np.array(k); k[np.where(on)[0][-1]+3:]=False; return np.concatenate([x[i*n:(i+1)*n] for i in np.where(k)[0]])
def shout(src,dst,pitch,form,rng=1.7,slow=1.,shape=None,seed=0,gap=.05,tail=0):
    x=tight(load(src),gap); f,t=pw.harvest(x,R,f0_floor=70,f0_ceil=500); sp=pw.cheaptrick(x,f,t,R); ap=pw.d4c(x,f,t,R); rs=np.random.RandomState(seed)
    n=len(f); v=f>0; med=np.exp(np.median(np.log(f[v]))); g=np.where(v,med*(f/np.maximum(med,1))**rng*pitch,0)
    # stretch voiced sound, keep consonants crisp
    e=np.sqrt(sp.sum(1)); loud=gaussian_filter1d((v&(e>.35*e.max())).astype(float),3); dur=1+(slow-1)*loud*1.6; w_=np.where(v)[0]; dur[int(w_[0]+.62*(w_[-1]-w_[0])):int(w_[0]+.90*(w_[-1]-w_[0]))]+=tail; T=np.concatenate([[0],np.cumsum(dur)]); m=int(T[-1]); ix=np.clip(np.interp(np.arange(m),T[:-1],np.arange(n)),0,n-1); i0=ix.astype(int)
    g,sp,ap=g[i0],sp[i0],ap[i0]; u=np.linspace(0,1,m); vv=g>0
    if shape is not None: g=np.where(vv,med*pitch*np.interp(u,*shape),0)
    else: g=np.where(vv,g*(1+.16*np.sin(np.pi*np.clip(u*1.15,0,1))),0)
    g=np.where(vv,g*(1+.018*np.sin(np.arange(m)*2*np.pi*.034)+gaussian_filter1d(rs.normal(0,1,m),1.2)*.016),0)
    F=np.arange(sp.shape[1]); warp=np.clip(F/form,0,len(F)-1); sp=np.array([np.interp(warp,F,s) for s in sp]); hz=F*R/2/(len(F)-1)
    tilt=np.interp(hz,[0,250,600,1100,2800,4500,9000,12000],[-9,-7,-1,5,11,9,4,0]); sp=sp*10**(tilt/10)[None]; E=sp.sum(1,keepdims=True); sp=sp*(E/E.max()+1e-5)**-.35
    ap=np.clip(ap+np.interp(hz,[0,1500,4000,12000],[.0,.05,.16,.2])[None]*vv[:,None],0,1)
    y=pw.synthesize(np.ascontiguousarray(g),np.ascontiguousarray(sp),np.ascontiguousarray(ap),R); tt=np.arange(len(y))/R; f_i=np.interp(tt,np.arange(m)*.005,np.where(g>0,g,150)); ph=np.cumsum(f_i)/R
    y=y/np.abs(y).max(); y=y*(1+.22*np.sin(np.pi*ph*2*.5+.6*np.sin(tt*37)))  # throat rasp, half the pitch
    y=np.tanh(y*2.6); y/=np.abs(y).max(); subprocess.run(['ffmpeg','-y','-v','error','-f','f64le','-ar',str(R),'-ac','1','-i','-',dst],input=(y*.9).tobytes(),check=True)
WOO=([0,.08,.2,.32,.6,.85,1],[1.0,1.2,1.1,1.6,1.9,1.7,1.1]); NAK=([0,.2,.35,.6,1],[1.05,1.35,1.2,1.65,1.15])
CASTS={'you':('m',1.62,1.10),'Moss':('m',1.42,1.02),'Brigg':('m',1.75,1.15),'Tansy':('f',1.30,1.05),'Koll':('m',1.55,1.19),'Vero':('m',1.36,.98)}
L={'aray1':('aray1',1.5,1.35,None),'aray2':('aray2',1.6,1.1,None),'naku':('naku2',1.4,1.05,None),'woo':('woo2',1,1.2,WOO),'oi':('oi1',1.5,.85,None),'bagal':('bagal1',1.7,.90,None)}
for w,(s,p,f) in CASTS.items():
    for k,(src,rng,slow,sh) in L.items(): shout(f'{s}_{src}.mp3',f'out/{w}_{k}.wav',p,f,rng,slow,sh,seed=len(w)+len(k),gap=.12 if k=='naku' else .05,tail={'woo':7,'naku':1.6,'aray1':.5}.get(k,0))
