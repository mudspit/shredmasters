// Turns the rendered frame into brushwork: structure tensor -> blur -> anisotropic Kuwahara
// (flattens colour into strokes that follow the forms), then bristle relief, canvas weave and grading.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mk = (u, fs) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });

export class Painter {
  constructor(renderer) {
    this.r = renderer; this.style = 'bold';
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.ao = new THREE.WebGLRenderTarget(4, 4, { ...o, type: THREE.UnsignedByteType });
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const px = { value: new THREE.Vector2() }, half = { value: new THREE.Vector2() };
    this.px = px; this.half = half;
    this.tensor = mk({ t: { value: this.scene.texture }, px }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      vec3 s(float x, float y){ vec3 c = max(texture2D(t, vUv + vec2(x,y)*px*1.5).rgb, 0.); return sqrt(c/(1.+c)); }
      void main(){ vec3 a=s(-1.,-1.),b=s(0.,-1.),c=s(1.,-1.),d=s(-1.,0.),e=s(1.,0.),f=s(-1.,1.),g=s(0.,1.),h=s(1.,1.);
        vec3 X=(c+2.*e+h-a-2.*d-f)*.25, Y=(f+2.*g+h-a-2.*b-c)*.25;
        gl_FragColor = vec4(dot(X,X), dot(Y,Y), dot(X,Y), 1.); }`);
    this.blur = mk({ t: { value: null }, dir: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 dir;
      void main(){ vec4 c = texture2D(t,vUv)*.2; for(int i=1;i<5;i++){ float w = .16 - float(i)*.024; c += (texture2D(t,vUv+dir*float(i)*1.4)+texture2D(t,vUv-dir*float(i)*1.4))*w; } gl_FragColor = c; }`);
    this.final = mk({
      t: { value: this.scene.texture }, g: { value: this.a.texture }, px, rad: { value: 5 }, time: { value: 0 },
      hurt: { value: 0 }, speed: { value: 0 }, on: { value: 1 }, exposure: { value: 1.0 }, aspect: { value: 1 },
    }, `varying vec2 vUv; uniform sampler2D t, g; uniform vec2 px; uniform float rad, time, hurt, speed, on, exposure, aspect;
      vec3 S(vec2 u){ vec3 c = max(texture2D(t, u).rgb, 0.) * exposure; c = c*(2.51*c*.62+.03)/(c*.62*(2.43*c*.62+.59)+.14)*.62*1.12; return sqrt(clamp(c,0.,1.)); }
      float h(vec2 p){ p = fract(p*vec2(.1031,.1130)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      void main(){
        vec3 q = texture2D(g, vUv).xyz;
        float tr = q.x + q.y, df = sqrt((q.x-q.y)*(q.x-q.y) + 4.*q.z*q.z);
        float l1 = .5*(tr+df), l2 = .5*(tr-df);
        vec2 v = vec2(l1 - q.x, -q.z);
        vec2 T = dot(v,v) > 1e-9 ? normalize(v) : vec2(.92,.39);     // along the edge
        float A = l1+l2 > 1e-6 ? (l1-l2)/(l1+l2) : 0.;
        vec2 N = vec2(-T.y, T.x);
        vec2 c0 = vUv - .5;
        float R = rad * (1. + .35*speed*smoothstep(.25,.75,length(c0)));   // looser strokes at the edges when fast
        float la = R*(1.+A*.9), lb = R/(1.+A*.7);
        vec3 col;
        if (on > .5) {
          vec4 acc = vec4(0.);
          for (int k=0;k<8;k++){
            float a = float(k)*.785398; vec3 m = vec3(0.), sq = vec3(0.); float ws = 0.;
            for (int j=1;j<=3;j++) for (int e=0;e<2;e++){
              float aa = a + (float(e)-.5)*.42; float rr = float(j)/3.;
              vec2 o = T*cos(aa)*la*rr + N*sin(aa)*lb*rr;
              vec3 c = S(vUv + o*px); float w = 1.25 - rr*.6; m += c*w; sq += c*c*w; ws += w; }
            m /= ws; sq = abs(sq/ws - m*m);
            float s2 = sq.r+sq.g+sq.b; float w = 1./(1.+pow(s2*900., 3.));
            acc += vec4(m*w, w); }
          col = acc.rgb/max(acc.a,1e-5);
        } else col = S(vUv);
        // bristle marks: noise dragged along the stroke direction
        vec2 fp = vUv/px; float br = 0.;
        for (int i=-3;i<=3;i++) br += n((fp + T*float(i)*rad*1.1)*.42);
        br = br/7. - .5;
        float lum = dot(col, vec3(.3,.6,.1));
        col += br*.30*on*(.35+lum);
        // split-tone: cool violet darks, warm lights
        col = mix(col, col*vec3(.90,.93,1.16)+vec3(.012,.004,.035), (1.-smoothstep(.0,.42,lum))*.75);
        col = mix(col, col*vec3(1.05,1.01,.92), smoothstep(.45,.9,lum));
        col = mix(vec3(dot(col,vec3(.3,.6,.1))), col, 1.04);
        // canvas weave
        float weave = (sin(fp.x*1.35)*sin(fp.y*1.35))*.5; col += weave*.016*on;
        vec2 e2 = c0*vec2(min(aspect,1.4),1.); float vg = smoothstep(.95,.35,length(e2)+ (n(fp*.02)-.5)*.12);
        col *= mix(.72,1.,vg);
        col = mix(col, vec3(.62,.12,.07), hurt*(1.-vg*.75)*.7);
        gl_FragColor = vec4(clamp(col*col,0.,1.), 1.);
        gl_FragColor = linearToOutputTexel(gl_FragColor);
      }`);
    // ---- realistic path: contact shadows, sky glow, then an action-camera lens
    const depth = { value: this.scene.depthTexture }, inv = { value: new THREE.Matrix4() }, proj = { value: new THREE.Matrix4() };
    this.inv = inv; this.proj = proj; this.toPrev = { value: new THREE.Matrix4() }; this.prevVP = new THREE.Matrix4(); this.hasPrev = false;
    this.ssao = mk({ z: depth, px, inv, proj }, `varying vec2 vUv; uniform sampler2D z; uniform vec2 px; uniform mat4 inv, proj;
      vec3 P(vec2 u){ vec4 p = inv * vec4(vec3(u, texture2D(z, u).r)*2.-1., 1.); return p.xyz/p.w; }
      void main(){ vec3 p = P(vUv); if (-p.z > 45.) { gl_FragColor = vec4(1.); return; }
        vec3 dx = P(vUv+vec2(px.x,0.))-p, dx2 = p-P(vUv-vec2(px.x,0.)), dy = P(vUv+vec2(0.,px.y))-p, dy2 = p-P(vUv-vec2(0.,px.y));
        vec3 n = normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2, abs(dy.z)<abs(dy2.z)?dy:dy2));
        vec2 c = mod(floor(gl_FragCoord.xy), 4.); float ph = fract((c.x*4.+c.y)*.618034)*6.2832;
        float R = -p.z < 1.4 ? .07 : .75, rs = min(R*proj[1][1]*.5/-p.z, .16), o = 0.;
        for (int i=0;i<12;i++){ float f = (float(i)+.5)/12., a = ph + float(i)*2.39996; vec2 u = vUv + vec2(cos(a), sin(a))*vec2(px.x/px.y,1.)*rs*f;
          vec3 v = P(u)-p; float l = dot(v,v); o += max(0., dot(v,n)/sqrt(l+1e-5) - .12) * smoothstep(R*R*1.6, 0., l); }
        gl_FragColor = vec4(vec3(clamp(1.-o/12.*2.7, 0., 1.)), 1.); }`);
    this.bright = mk({ t: { value: this.scene.texture } }, `varying vec2 vUv; uniform sampler2D t; void main(){ vec3 c = min(texture2D(t, vUv).rgb, vec3(6.)); float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c*smoothstep(.9,1.9,l), 1.); }`);
    this.lens = mk({ t: { value: this.scene.texture }, z: depth, ao: { value: this.ao.texture }, gl: { value: this.a.texture }, px, inv, toPrev: this.toPrev, shutter: { value: 0.5 }, aspect: { value: 1 }, time: { value: 0 }, hurt: { value: 0 }, exposure: { value: 0.92 }, bend: { value: 0.3 }, blurOn: { value: 1 }, bold: { value: 1 } },
    `varying vec2 vUv; uniform sampler2D t, z, ao, gl; uniform vec2 px; uniform mat4 inv, toPrev; uniform float shutter, aspect, time, hurt, exposure, bend, blurOn, bold;
      float lin(vec2 u){ vec4 p = inv*vec4(vec3(u, texture2D(z,u).r)*2.-1.,1.); return -p.z/p.w; }
      float AO(vec2 u){ float s=0.; for(int x=0;x<4;x++) for(int y=0;y<4;y++) s += texture2D(ao, u + (vec2(x,y)-1.5)*px*2.).r; return s/16.; }
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec2 c = vUv-.5; vec2 k = c*vec2(aspect,1.); float r2 = dot(k,k), rc = .25*(aspect*aspect+1.);
        vec2 u = .5 + c*(1.+bend*r2)/(1.+bend*rc);             // barrel bend of a wide action camera
        float d = texture2D(z,u).r, near = lin(u); vec4 np = vec4(vec3(u,d)*2.-1.,1.); vec4 pp = toPrev*np; vec2 vel = (u - (pp.xy/pp.w*.5+.5))*shutter*blurOn;
        vel *= smoothstep(.4, .9, texture2D(t,u).a);
        float vl = length(vel); vel *= min(1.,   .036/max(vl,1e-5));
        vec3 col = texture2D(t,u).rgb; float w = 1., j = h(gl_FragCoord.xy+fract(time)*61.)-.5;
        vec3 soft = (texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*.25;
        if (vl > px.x*1.5) for(int i=0;i<10;i++){ vec2 q = u + vel*((float(i)+.5+j)/10.-.5); vec4 s = texture2D(t,q); if (s.a > .6) { col += min(s.rgb, 4.); w += 1.; } }
        else col = max(col + clamp(col-soft, -.12, .12)*(.55+bold*.35), 0.);
        col /= w;
        float fogless = smoothstep(45., 12., near); col *= mix(1., AO(u), fogless*.95);
        col += texture2D(gl,u).rgb*.16;
        col *= exposure*(1.+bold*.1)*(1.-(.42-bold*.2)*smoothstep(.25,1.25,r2/rc*1.15));
        col = (col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
        float l = dot(col, vec3(.2126,.7152,.0722));
        col = mix(vec3(l), col, .94); col = mix(col, col*vec3(.94,1.0,.97), 1.-smoothstep(0.,.3,l)); col *= vec3(1.02,1.,.975);
        if (bold > .5) { // punchy poster colour: teal shade, warm light
          l = dot(col, vec3(.2126,.7152,.0722)); col = max(mix(vec3(l), col, 1.3), 0.);
          col = mix(col, col*vec3(.74,1.05,1.16)+vec3(0.,.008,.013), 1.-smoothstep(0.,.3,l)); col *= mix(vec3(1.), vec3(1.05,1.01,.92), smoothstep(.25,.8,l));
          col = mix(col, col*col*(3.-2.*col), .22);
        }
        col = mix(col, vec3(.35,.02,.01), hurt*smoothstep(.1,1.,r2/rc)*.6);
        gl_FragColor = linearToOutputTexel(vec4(clamp(col,0.,1.),1.)); gl_FragColor.rgb += (h(gl_FragCoord.xy+time*37.)-.5)*(.022-bold*.016); }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final); this.quad.frustumCulled = false;
    this.cam = new THREE.Camera(); this.sc = new THREE.Scene(); this.sc.add(this.quad);
  }
  size(w, h) {
    w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h));
    this.scene.setSize(w, h); this.ao.setSize(w >> 1, h >> 1); this.lens.uniforms.aspect.value = w / h; this.a.setSize(w >> 1, h >> 1); this.b.setSize(w >> 1, h >> 1);
    this.px.value.set(1 / w, 1 / h); this.half.value.set(2 / w, 2 / h);
    this.final.uniforms.rad.value = Math.max(2.4, h / 185); this.final.uniforms.aspect.value = w / h;
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }
  cut() { this.hasPrev = false; } // call when the camera jumps
  render(scene, camera, dt) {
    this.r.setRenderTarget(this.scene); this.r.render(scene, camera);
    if (this.style !== 'painted') { this.lens.uniforms.bold.value = this.style === 'bold' ? 1 : 0;
      this.inv.value.copy(camera.projectionMatrixInverse); this.proj.value.copy(camera.projectionMatrix);
      const vp = this.vp ||= new THREE.Matrix4(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const ivp = this.ivp ||= new THREE.Matrix4(); ivp.copy(vp).invert();
      this.toPrev.value.multiplyMatrices(this.hasPrev && dt > 0 ? this.prevVP : vp, ivp);
      this.prevVP.copy(vp); this.hasPrev = true;
      this.lens.uniforms.shutter.value = Math.min(1.2, 0.0085 / Math.max(dt, 0.004)); // same streak length at any frame rate
      this.pass(this.ssao, this.ao); this.pass(this.bright, this.b);
      const B = this.blur.uniforms, h = this.half.value;
      B.t.value = this.b.texture; B.dir.value.set(h.x * 3, 0); this.pass(this.blur, this.a);
      B.t.value = this.a.texture; B.dir.value.set(0, h.y * 3); this.pass(this.blur, this.b);
      B.t.value = this.b.texture; B.dir.value.set(h.x * 1.2, h.y * 1.2); this.pass(this.blur, this.a);
      this.pass(this.lens, null); return;
    }
    this.pass(this.tensor, this.a);
    this.blur.uniforms.t.value = this.a.texture; this.blur.uniforms.dir.value.set(this.half.value.x, 0); this.pass(this.blur, this.b);
    this.blur.uniforms.t.value = this.b.texture; this.blur.uniforms.dir.value.set(0, this.half.value.y); this.pass(this.blur, this.a);
    this.pass(this.final, null);
  }
}
