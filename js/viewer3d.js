/**
 * Minimal local WebGL PBR viewer for img2pbr.
 * Supports sphere/cube/plane, albedo+normal+roughness+ao+metallic+height(displacement approximation via normal/parallax-lite).
 * No external dependencies.
 */

function createShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(info || 'Shader compile error');
  }
  return s;
}
function createProgram(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, createShader(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, createShader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(p); gl.deleteProgram(p); throw new Error(info || 'Program link error');
  }
  return p;
}

function mat4Identity() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
function mat4Perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0]=f/aspect; out[5]=f; out[10]=(far+near)*nf; out[11]=-1; out[14]=(2*far*near)*nf;
  return out;
}
function mat4Multiply(a,b){ // a*b
  const o=new Float32Array(16);
  for(let c=0;c<4;c++) for(let r=0;r<4;r++) o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
  return o;
}
function mat4Translate(m,[x,y,z]){
  const o=new Float32Array(m);
  o[12]=m[0]*x+m[4]*y+m[8]*z+m[12];
  o[13]=m[1]*x+m[5]*y+m[9]*z+m[13];
  o[14]=m[2]*x+m[6]*y+m[10]*z+m[14];
  o[15]=m[3]*x+m[7]*y+m[11]*z+m[15];
  return o;
}
function mat4RotateX(m,rad){const c=Math.cos(rad),s=Math.sin(rad),o=new Float32Array(m);
  o[4]=m[4]*c+m[8]*s; o[5]=m[5]*c+m[9]*s; o[6]=m[6]*c+m[10]*s; o[7]=m[7]*c+m[11]*s;
  o[8]=m[8]*c-m[4]*s; o[9]=m[9]*c-m[5]*s; o[10]=m[10]*c-m[6]*s; o[11]=m[11]*c-m[7]*s; return o;}
function mat4RotateY(m,rad){const c=Math.cos(rad),s=Math.sin(rad),o=new Float32Array(m);
  o[0]=m[0]*c-m[8]*s; o[1]=m[1]*c-m[9]*s; o[2]=m[2]*c-m[10]*s; o[3]=m[3]*c-m[11]*s;
  o[8]=m[0]*s+m[8]*c; o[9]=m[1]*s+m[9]*c; o[10]=m[2]*s+m[10]*c; o[11]=m[3]*s+m[11]*c; return o;}
function mat3NormalFromMat4(m){
  // inverse transpose of upper-left 3x3 for uniform scale is same rotation; handle general case simply
  const a00=m[0],a01=m[1],a02=m[2],a10=m[4],a11=m[5],a12=m[6],a20=m[8],a21=m[9],a22=m[10];
  const b01=a22*a11-a12*a21, b11=-a22*a10+a12*a20, b21=a21*a10-a11*a20;
  let det=a00*b01+a01*b11+a02*b21; if(!det) det=1; det=1/det;
  return new Float32Array([
    b01*det, (-a22*a01+a02*a21)*det, (a12*a01-a02*a11)*det,
    b11*det, (a22*a00-a02*a20)*det, (-a12*a00+a02*a10)*det,
    b21*det, (-a21*a00+a01*a20)*det, (a11*a00-a01*a10)*det,
  ]);
}

function buildSphere(lat=48, lon=64) {
  const pos=[], norm=[], uv=[], idx=[];
  for(let y=0;y<=lat;y++){
    const v=y/lat, th=v*Math.PI;
    for(let x=0;x<=lon;x++){
      const u=x/lon, ph=u*Math.PI*2;
      const sx=Math.cos(ph)*Math.sin(th), sy=Math.cos(th), sz=Math.sin(ph)*Math.sin(th);
      pos.push(sx,sy,sz); norm.push(sx,sy,sz); uv.push(u,1-v);
    }
  }
  for(let y=0;y<lat;y++) for(let x=0;x<lon;x++){
    const a=y*(lon+1)+x, b=a+lon+1;
    idx.push(a,b,a+1,b,b+1,a+1);
  }
  return {pos:new Float32Array(pos), norm:new Float32Array(norm), uv:new Float32Array(uv), idx:new Uint16Array(idx)};
}

function buildPlane(seg=64) {
  const pos=[], norm=[], uv=[], idx=[];
  for(let y=0;y<=seg;y++){
    for(let x=0;x<=seg;x++){
      const u=x/seg,v=y/seg;
      const px=(u-0.5)*2, pz=(v-0.5)*2;
      pos.push(px,0,pz); norm.push(0,1,0); uv.push(u,1-v);
    }
  }
  for(let y=0;y<seg;y++) for(let x=0;x<seg;x++){
    const a=y*(seg+1)+x,b=a+seg+1;
    idx.push(a,b,a+1,b,b+1,a+1);
  }
  return {pos:new Float32Array(pos), norm:new Float32Array(norm), uv:new Float32Array(uv), idx:new Uint16Array(idx)};
}

function buildCube() {
  // each face separate for proper normals/uvs
  const faces=[
    {n:[0,0,1], v:[[ -1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]},
    {n:[0,0,-1],v:[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]},
    {n:[0,1,0], v:[[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]]},
    {n:[0,-1,0],v:[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]},
    {n:[1,0,0], v:[[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]]},
    {n:[-1,0,0],v:[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]]},
  ];
  const pos=[],norm=[],uv=[],idx=[]; let base=0;
  const faceUV=[[0,0],[1,0],[1,1],[0,1]];
  for(const f of faces){
    for(let i=0;i<4;i++){ pos.push(...f.v[i]); norm.push(...f.n); uv.push(faceUV[i][0],faceUV[i][1]); }
    idx.push(base,base+1,base+2,base,base+2,base+3); base+=4;
  }
  return {pos:new Float32Array(pos), norm:new Float32Array(norm), uv:new Float32Array(uv), idx:new Uint16Array(idx)};
}

const VS = `#version 100
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUv;
uniform mat4 uMVP;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform float uDisplacement;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec2 vUv;
void main(){
  vUv = aUv;
  vec3 displaced = aPos;
  vec4 wp = uModel * vec4(displaced, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(uNormalMat * aNorm);
  gl_Position = uMVP * vec4(displaced, 1.0);
}`;

const FS = `#version 100
precision mediump float;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec2 vUv;
uniform sampler2D uAlbedo;
uniform sampler2D uNormal;
uniform sampler2D uRoughness;
uniform sampler2D uAO;
uniform sampler2D uMetallic;
uniform sampler2D uHeight;
uniform vec3 uLightPos;
uniform vec3 uCamPos;
uniform float uLightIntensity;
uniform float uExposure;
uniform float uNormalScale;
uniform float uAOStrength;
uniform float uEnv;
uniform float uDisplacement;

vec3 fresnelSchlick(float cosTheta, vec3 F0){
  return F0 + (1.0 - F0) * pow(1.0 - cosTheta, 5.0);
}
float DistributionGGX(vec3 N, vec3 H, float roughness){
  float a = roughness*roughness;
  float a2 = a*a;
  float NdotH = max(dot(N,H),0.0);
  float NdotH2 = NdotH*NdotH;
  float nom = a2;
  float denom = (NdotH2 * (a2 - 1.0) + 1.0);
  denom = 3.14159265 * denom * denom;
  return nom / max(denom, 0.0001);
}
float GeometrySchlickGGX(float NdotV, float roughness){
  float r = (roughness + 1.0);
  float k = (r*r) / 8.0;
  float nom = NdotV;
  float denom = NdotV * (1.0 - k) + k;
  return nom / max(denom, 0.0001);
}
float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness){
  float NdotV = max(dot(N,V),0.0);
  float NdotL = max(dot(N,L),0.0);
  return GeometrySchlickGGX(NdotV, roughness) * GeometrySchlickGGX(NdotL, roughness);
}

void main(){
  vec3 albedo = pow(texture2D(uAlbedo, vUv).rgb, vec3(2.2));
  float roughness = clamp(texture2D(uRoughness, vUv).r, 0.04, 1.0);
  float metallic = texture2D(uMetallic, vUv).r;
  float ao = mix(1.0, texture2D(uAO, vUv).r, clamp(uAOStrength,0.0,2.0));

  vec3 N = normalize(vNormal);
  vec3 Nt = texture2D(uNormal, vUv).rgb * 2.0 - 1.0;
  Nt.xy *= uNormalScale;
  Nt = normalize(Nt);
  // derivative-free TBN approximation
  vec3 up = abs(N.y) < 0.999 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0);
  vec3 T = normalize(cross(up, N));
  vec3 B = cross(N, T);
  mat3 TBN = mat3(T, B, N);
  N = normalize(TBN * Nt);
  // simple height-based parallax-ish shading cue
  float h = texture2D(uHeight, vUv).r;
  N = normalize(N + vNormal * (h - 0.5) * uDisplacement * 0.5);

  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uLightPos - vWorldPos);
  vec3 H = normalize(V + L);
  float distance = length(uLightPos - vWorldPos);
  float attenuation = 1.0 / (1.0 + 0.09*distance + 0.032*distance*distance);
  vec3 radiance = vec3(1.0, 0.98, 0.95) * uLightIntensity * attenuation * 4.0;

  vec3 F0 = vec3(0.04);
  F0 = mix(F0, albedo, metallic);
  float NDF = DistributionGGX(N, H, roughness);
  float G = GeometrySmith(N, V, L, roughness);
  vec3 F = fresnelSchlick(max(dot(H,V),0.0), F0);
  vec3 nominator = NDF * G * F;
  float denom = 4.0 * max(dot(N,V),0.0) * max(dot(N,L),0.0) + 0.001;
  vec3 specular = nominator / denom;
  vec3 kS = F;
  vec3 kD = (vec3(1.0) - kS) * (1.0 - metallic);
  float NdotL = max(dot(N,L),0.0);
  vec3 Lo = (kD * albedo / 3.14159265 + specular) * radiance * NdotL;

  // simple environment approximation
  vec3 env = mix(vec3(0.03,0.035,0.04), vec3(0.18,0.2,0.24), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 ambient = env * albedo * (0.2 + uEnv) * ao;

  vec3 color = ambient + Lo;
  // tonemap + gamma
  color = vec3(1.0) - exp(-color * uExposure);
  color = pow(color, vec3(1.0/2.2));
  gl_FragColor = vec4(color, 1.0);
}`;

export class PBRViewer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL no disponible en este dispositivo/navegador.');
    this.gl = gl;
    // OES_standard_derivatives not required after derivative-free TBN fallback
    this.program = createProgram(gl, VS, FS);
    gl.useProgram(this.program);
    this.attribs = {
      pos: gl.getAttribLocation(this.program, 'aPos'),
      norm: gl.getAttribLocation(this.program, 'aNorm'),
      uv: gl.getAttribLocation(this.program, 'aUv'),
    };
    this.uniforms = {};
    for (const n of ['uMVP','uModel','uNormalMat','uHeight','uDisplacement','uAlbedo','uNormal','uRoughness','uAO','uMetallic','uLightPos','uCamPos','uLightIntensity','uExposure','uNormalScale','uAOStrength','uEnv']) {
      this.uniforms[n] = gl.getUniformLocation(this.program, n);
    }

    this.meshes = {
      sphere: this._uploadMesh(buildSphere(48,64)),
      cube: this._uploadMesh(buildCube()),
      plane: this._uploadMesh(buildPlane(64)),
    };
    this.currentMesh = 'sphere';

    // default 1x1 textures
    this.textures = {};
    const white = new Uint8Array([255,255,255,255]);
    const flatN = new Uint8Array([128,128,255,255]);
    const mid = new Uint8Array([128,128,128,255]);
    const black = new Uint8Array([0,0,0,255]);
    this.textures.albedo = this._createTexture(white,1,1);
    this.textures.normal = this._createTexture(flatN,1,1);
    this.textures.roughness = this._createTexture(mid,1,1);
    this.textures.ao = this._createTexture(white,1,1);
    this.textures.metallic = this._createTexture(black,1,1);
    this.textures.height = this._createTexture(mid,1,1);

    this.params = {
      lightIntensity: 1.5,
      exposure: 1.0,
      normalScale: 1.0,
      aoStrength: 1.0,
      displacement: 0.0,
      env: 0.35,
      autoRotate: true,
    };
    this.rotX = 0.5; this.rotY = 0.6; this.distance = 3.2;
    this.dragging = false; this.lastX = 0; this.lastY = 0;
    this._bindInput();
    this.running = false;
    this._raf = null;
  }

  _uploadMesh(mesh) {
    const gl = this.gl;
    const b = {};
    b.pos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.STATIC_DRAW);
    b.norm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b.norm); gl.bufferData(gl.ARRAY_BUFFER, mesh.norm, gl.STATIC_DRAW);
    b.uv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b.uv); gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
    b.idx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    b.count = mesh.idx.length;
    return b;
  }

  _createTexture(pixels, w, h) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (pixels instanceof ImageData) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    }
    return t;
  }

  updateTexture(name, imageData) {
    if (!this.textures[name]) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.textures[name]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageData);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  setMaps(maps) {
    const toImg = (m) => (m instanceof ImageData) ? m : new ImageData(new Uint8ClampedArray(m.data), m.width, m.height);
    if (maps.albedo) this.updateTexture('albedo', toImg(maps.albedo));
    if (maps.normal) this.updateTexture('normal', toImg(maps.normal));
    if (maps.roughness) this.updateTexture('roughness', toImg(maps.roughness));
    if (maps.ao) this.updateTexture('ao', toImg(maps.ao));
    if (maps.metallic) this.updateTexture('metallic', toImg(maps.metallic));
    if (maps.height) this.updateTexture('height', toImg(maps.height));
    this.render();
  }

  _bindInput() {
    const c = this.canvas;
    c.addEventListener('mousedown', (e)=>{ this.dragging=true; this.lastX=e.clientX; this.lastY=e.clientY; });
    window.addEventListener('mouseup', ()=>{ this.dragging=false; });
    window.addEventListener('mousemove', (e)=>{
      if(!this.dragging) return;
      const dx=e.clientX-this.lastX, dy=e.clientY-this.lastY;
      this.lastX=e.clientX; this.lastY=e.clientY;
      this.rotY += dx*0.005;
      this.rotX += dy*0.005;
      this.rotX = Math.max(-1.4, Math.min(1.4, this.rotX));
    });
    c.addEventListener('wheel', (e)=>{ e.preventDefault(); this.distance *= (1 + e.deltaY*0.001); this.distance=Math.max(1.8, Math.min(8, this.distance)); }, {passive:false});
    // touch
    let lastTouch=null, lastDist=null;
    c.addEventListener('touchstart',(e)=>{
      if(e.touches.length===1){ lastTouch={x:e.touches[0].clientX,y:e.touches[0].clientY}; }
      else if(e.touches.length===2){ const dx=e.touches[0].clientX-e.touches[1].clientX, dy=e.touches[0].clientY-e.touches[1].clientY; lastDist=Math.hypot(dx,dy); }
    },{passive:false});
    c.addEventListener('touchmove',(e)=>{
      e.preventDefault();
      if(e.touches.length===1 && lastTouch){
        const t=e.touches[0]; const dx=t.clientX-lastTouch.x, dy=t.clientY-lastTouch.y;
        lastTouch={x:t.clientX,y:t.clientY};
        this.rotY += dx*0.005; this.rotX += dy*0.005; this.rotX=Math.max(-1.4,Math.min(1.4,this.rotX));
      } else if(e.touches.length===2){
        const dx=e.touches[0].clientX-e.touches[1].clientX, dy=e.touches[0].clientY-e.touches[1].clientY;
        const dist=Math.hypot(dx,dy);
        if(lastDist){ this.distance *= lastDist/dist; this.distance=Math.max(1.8,Math.min(8,this.distance)); }
        lastDist=dist;
      }
    },{passive:false});
    c.addEventListener('touchend',()=>{ lastTouch=null; lastDist=null; });
  }

  resize() {
    const c = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(c.clientWidth * dpr));
    const h = Math.max(1, Math.floor(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.gl.viewport(0,0,w,h); }
  }

  render() {
    this.resize();
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    if (isLight) gl.clearColor(0.86, 0.90, 0.94, 1.0);
    else gl.clearColor(0.043, 0.063, 0.09, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.program);

    const aspect = this.canvas.width / Math.max(1,this.canvas.height);
    const proj = mat4Perspective(45*Math.PI/180, aspect, 0.1, 100);
    const camPos = [0,0,this.distance];
    let view = mat4Identity();
    view = mat4Translate(view, [0,0,-this.distance]);
    let model = mat4Identity();
    model = mat4RotateX(model, this.rotX);
    model = mat4RotateY(model, this.rotY);
    if (this.currentMesh === 'plane') { model = mat4RotateX(model, -0.35); }
    const mvp = mat4Multiply(proj, mat4Multiply(view, model));
    const nmat = mat3NormalFromMat4(model);

    gl.uniformMatrix4fv(this.uniforms.uMVP, false, mvp);
    gl.uniformMatrix4fv(this.uniforms.uModel, false, model);
    gl.uniformMatrix3fv(this.uniforms.uNormalMat, false, nmat);
    gl.uniform3f(this.uniforms.uLightPos, 2.5, 2.5, 3.5);
    gl.uniform3f(this.uniforms.uCamPos, camPos[0], camPos[1], camPos[2]);
    gl.uniform1f(this.uniforms.uLightIntensity, this.params.lightIntensity);
    gl.uniform1f(this.uniforms.uExposure, this.params.exposure);
    gl.uniform1f(this.uniforms.uNormalScale, this.params.normalScale);
    gl.uniform1f(this.uniforms.uAOStrength, this.params.aoStrength);
    gl.uniform1f(this.uniforms.uDisplacement, this.currentMesh === 'plane' ? this.params.displacement : 0.0);
    gl.uniform1f(this.uniforms.uEnv, this.params.env);

    const texUnits = ['albedo','normal','roughness','ao','metallic','height'];
    const uniformNames = ['uAlbedo','uNormal','uRoughness','uAO','uMetallic','uHeight'];
    for(let i=0;i<texUnits.length;i++){
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[texUnits[i]]);
      gl.uniform1i(this.uniforms[uniformNames[i]], i);
    }

    const mesh = this.meshes[this.currentMesh];
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos); gl.enableVertexAttribArray(this.attribs.pos); gl.vertexAttribPointer(this.attribs.pos,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.norm); gl.enableVertexAttribArray(this.attribs.norm); gl.vertexAttribPointer(this.attribs.norm,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv); gl.enableVertexAttribArray(this.attribs.uv); gl.vertexAttribPointer(this.attribs.uv,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      if (this.params.autoRotate && !this.dragging) this.rotY += 0.005;
      this.render();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  destroy() {
    this.stop();
    // Minimal cleanup; browser will GC GL resources with context loss eventually
  }
}
