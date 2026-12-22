// Étoile in 3D: soft layered fur, glossy eyes, fairy wings, ribbon and star charm.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js';
import M from './mesh.js';
export {T};
const {sin,cos,PI,min,max,abs,exp,hypot,atan2,acos}=Math;
const clamp=(v,a,b)=>min(b,max(a,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const v3=(...a)=>new T.Vector3(...a),mat=()=>new T.Matrix4();
const F=M.face;

// ---- light, shared by every material; day and night only change these ----
export const LIGHT={
 day:{key:'#fffdf8',amb:'#d6c6ea',bounce:'#f6ead6',rim:'#ffffff',shade:'#8a6fb4',rimK:.18},
 night:{key:'#fbf6ff',amb:'#b6a5da',bounce:'#a07fc4',rim:'#e6ccff',shade:'#6f55a0',rimK:.35}};
const L={uKey:{value:new T.Color},uAmb:{value:new T.Color},uBounce:{value:new T.Color},uRim:{value:new T.Color},uShade:{value:new T.Color},uRimK:{value:.2},uDir:{value:v3(-.45,.72,.62).normalize()},uTime:{value:0},uNight:{value:0}};
const raw=(c,h)=>{const n=parseInt(h.slice(1),16);c.setRGB((n>>16)/255,(n>>8&255)/255,(n&255)/255,T.LinearSRGBColorSpace)};
export function setNight(on){const p=LIGHT[on?'night':'day'];raw(L.uKey.value,p.key);raw(L.uAmb.value,p.amb);raw(L.uBounce.value,p.bounce);raw(L.uRim.value,p.rim);raw(L.uShade.value,p.shade);L.uRimK.value=p.rimK;L.uNight.value=on?1:0}
setNight(false);
const LIT=`
uniform vec3 uKey,uAmb,uBounce,uRim,uShade,uDir;uniform float uRimK,uTime,uNight;
vec3 lit(vec3 base,vec3 n,vec3 v,float ao){
 float d=dot(n,uDir)*.5+.5,k=smoothstep(.12,.92,d);
 vec3 amb=mix(uBounce,uAmb,smoothstep(-.9,.5,n.y));
 vec3 c=mix(amb,uKey,k*mix(ao,1.,.35));
 c=mix(c*uShade*1.25,c,smoothstep(0.,.85,ao)*.62+.38);
 float r=pow(1.-max(dot(n,v),0.),3.);
 return base*c+uRim*r*uRimK*(.3+.7*ao);
}`;

// ---- tileable strand field: r = closeness to a strand, g = that strand's own length ----
function strands(){
 const S=64,C=11,pt=new Float32Array(C*C*C*4),d=new Uint8Array(S*S*S*2);let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=0;i<pt.length;i++)pt[i]=R();
 const m=(v)=>(v+C)%C;let o=0;
 for(let z=0;z<S;z++)for(let y=0;y<S;y++)for(let x=0;x<S;x++){
  const px=x/S*C,py=y/S*C,pz=z/S*C,ix=px|0,iy=py|0,iz=pz|0;let b=9,h=0;
  for(let k=-1;k<2;k++)for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){
   const q=(m(iz+k)*C*C+m(iy+j)*C+m(ix+i))*4,a=ix+i+pt[q]-px,e=iy+j+pt[q+1]-py,f=iz+k+pt[q+2]-pz,D=a*a+e*e+f*f;
   if(D<b){b=D;h=pt[q+3]}}
  d[o++]=255*clamp(1-Math.sqrt(b)/.95,0,1);d[o++]=255*h}
 const t=new T.Data3DTexture(d,S,S,S);t.format=T.RGFormat;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
let strandTex;

// ---- meshes ----
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const geoCache={};
function geo(name,bind){
 const key=name;if(geoCache[key])return geoCache[key];
 const m=M[name],q=new Uint16Array(bytes(m.p).buffer),n=new Int8Array(bytes(m.nr).buffer),a=bytes(m.a),g=new T.BufferGeometry(),p=new Float32Array(m.n*3),b=new Float32Array(m.n*3);
 for(let i=0;i<m.n;i++){for(let k=0;k<3;k++)p[i*3+k]=m.lo[k]+(m.hi[k]-m.lo[k])*q[i*3+k]/65535;b.set(bind(p[i*3],p[i*3+1],p[i*3+2]),i*3)}
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3,true));g.setAttribute('aD',new T.BufferAttribute(a,4,true));g.setAttribute('aB',new T.BufferAttribute(b,3));
 g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(m.i).buffer),1));
 return geoCache[key]=g;
}
const BIND={
 head:(x,y)=>[0,x<0?1:2,smooth(.62,.95,y)*smooth(.2,.5,abs(x))],
 sit:(x,y)=>[0,1,smooth(.3,1.1,y)],
 walk:(x,y,z)=>[0,1,0],
 leg:(x,y)=>y>.25?[0,1,1-smooth(.36,.64,y)]:[1,2,1-smooth(.12,.24,y)],
 tail:(x,y)=>{const s=clamp(y/F.tailLen,0,.9999)*TAILN-.5,i=clamp(Math.floor(s),0,TAILN-2);return[i,i+1,clamp(s-i,0,1)]}};
const TAILN=12;

const FUR_V=`
attribute vec4 aD;attribute vec3 aB;uniform mat4 uB[12];uniform float uS,uLen,uWind;uniform vec3 uComb;uniform vec4 uEye;uniform vec2 uShut;
varying vec3 vR,vN,vV;varying vec4 vD;
#include <common>
void main(){
 vec3 p=position,n=normal,c=p-uComb;c-=n*dot(c,n);c/=max(length(c),.15);
 float near=1.-smoothstep(uEye.w*.98,uEye.w*1.42,distance(vec3(abs(p.x),p.yz),uEye.xyz)); // eyelid fluff closes over the lids
 float fl=max(aD.y,near*.42*(p.x>0.?uShut.x:uShut.y));float l=uLen*fl;
 vec3 sway=vec3(sin(uWind+p.y*4.+p.x*2.),0.,cos(uWind*.8+p.y*3.))*.10;
 p+=n*l*uS*(1.-.22*uS)+(c*.62+sway)*l*uS*uS;
 int a=int(aB.x+.5),b=int(aB.y+.5);mat4 m=uB[a]*(1.-aB.z)+uB[b]*aB.z;
 vec4 w=modelMatrix*(m*vec4(p,1.));vR=position;vD=vec4(aD.x,fl,aD.zw);
 vN=mat3(modelMatrix)*(mat3(m)*n);vV=cameraPosition-w.xyz;
 gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FUR_F=`
precision highp float;precision highp sampler3D;
uniform sampler3D uTex;uniform float uS,uFreq,uPads;varying vec3 vR,vN,vV;varying vec4 vD;
${LIT}
void main(){
 vec3 n=normalize(vN),v=normalize(vV);
 vec2 s=texture(uTex,vR*uFreq).rg;float al=1.;
 float h=.42+.58*s.g;
 if(uS>0.){if(vD.y<.03)discard;float t=uS/h;al=smoothstep(.10,.34,s.r-(t*t*.62+t*.08)+.12);if(t>1.05||al<.08)discard;}
 float ao=vD.x;
 n=normalize(n+(s.g-.5)*.34*uS*vec3(1.,.4,.7)*step(.05,vD.y));
 vec3 base=vec3(1.);
 base=mix(base,vec3(1.,.70,.82),vD.z*(1.-.35*uS));
 base=mix(base,vec3(1.,.60,.76),vD.w);
 if(uPads>.5&&vR.y<.05){ // toe beans, with a heart in the middle
  vec2 q=vec2(abs(vR.x),vR.z),h=(q-vec2(0.,.045))/.078;float d=1e3;
  d=length(h-vec2(.42,-.15))-.62;d=min(d,max(abs(h.x)*.75+h.y*.66-.62,-h.y-.2));
  float t=min(length((q-vec2(.045,.215))/vec2(1.,1.25))-.031,length((q-vec2(.128,.160))/vec2(1.,1.25))-.029);
  float m=max(1.-smoothstep(-.12,.06,d),1.-smoothstep(-.006,.006,t))*(1.-smoothstep(.02,.05,vR.y));
  base=mix(base,vec3(1.,.55,.72),m);ao=mix(ao,1.,.85*step(vR.y,.03));}
 vec3 c=lit(base,n,v,ao);
 float depth=mix(1.,.80+.24*uS+.05*(s.g-.5),smoothstep(.02,.3,vD.y));
 c*=mix(vec3(.93,.88,1.),vec3(1.),depth)*mix(.97,1.,depth);
 c*=mix(1.,depth,.32);
 gl_FragColor=vec4(min(c,1.)*al,al);
}`;

function furPart(name,shells,len,freq,comb){
 strandTex=strandTex||strands();
 const g=geo(name,BIND[name]),B=Array.from({length:12},mat),grp=new T.Group,U={...L,uB:{value:B},uTex:{value:strandTex},uFreq:{value:freq},uLen:{value:len},uComb:{value:comb},uWind:{value:0},uPads:{value:name==='leg'?1:0},uEye:{value:name==='head'?new T.Vector4(...F.eye,F.er):new T.Vector4(0,-99,0,.01)},uShut:{value:new T.Vector2}};
 for(let i=0;i<=shells;i++){
  const m=new T.ShaderMaterial({vertexShader:FUR_V,fragmentShader:FUR_F,uniforms:{...U,uS:{value:i/shells}},transparent:i>0,premultipliedAlpha:true});
  if(i){m.blending=T.CustomBlending;m.blendSrc=T.OneFactor;m.blendDst=T.OneMinusSrcAlphaFactor}
  const o=new T.Mesh(g,m);o.frustumCulled=false;o.renderOrder=i?2+i/shells:0;o.userData.shell=i;grp.add(o)}
 return{grp,B,U};
}

// ---- jewellery and satin need something to reflect ----
let env;
export function makeEnv(r){
 if(env)return env;
 const s=new T.Scene;s.background=new T.Color('#5b4470');
 const pl=(c,k,x,y,z,w,h)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
 pl('#ffffff',7,-3,4,3,3,3);pl('#ffe9a8',3,4,1,2,1.5,4);pl('#ffc4dd',2.5,-4,-1,1,2,3);pl('#c9b4ff',2,0,2,-4,6,3);pl('#fff3c4',1.4,0,-4,1,6,4);pl('#fff1cf',1.5,0,.6,6,7,2.2);pl('#ffffff',3.2,-1.6,1.9,5,1.6,1.1);
 const p=new T.PMREMGenerator(r);env=p.fromScene(s,.03).texture;p.dispose();return env;
}
const gold=()=>new T.MeshStandardMaterial({color:'#ffc93a',metalness:.8,roughness:.27,envMap:env,envMapIntensity:1.35,emissive:'#e39a00',emissiveIntensity:.5});
function pillow(pts,h){ // fan from the centre so the face catches light in facets
 const pos=[],n=pts.length;
 for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n];for(const s of[1,-1]){const c=[0,0,s*h],A=[a[0],a[1],0],B=[b[0],b[1],0];s>0?pos.push(...c,...B,...A):pos.push(...c,...A,...B)}}
 const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g}
function roundStar(n,R,r,round){ // star with softened points
 const P=[];for(let i=0;i<n*2;i++){const a=PI/2+i*PI/n,q=i%2?r:R;P.push([cos(a)*q,sin(a)*q])}
 const out=[];P.forEach((p,i)=>{const a=P[(i+P.length-1)%P.length],b=P[(i+1)%P.length],k=i%2?round*.6:round;for(let j=0;j<=6;j++){const t=j/6,q0=[lerp(p[0],a[0],k),lerp(p[1],a[1],k)],q1=[lerp(p[0],b[0],k),lerp(p[1],b[1],k)];out.push([(1-t)**2*q0[0]+2*t*(1-t)*p[0]+t*t*q1[0],(1-t)**2*q0[1]+2*t*(1-t)*p[1]+t*t*q1[1]])}});return out;
}
const sparkle=R=>{const o=[];for(let k=0;k<4;k++)for(let j=0;j<12;j++){const t=j/12,a=k*PI/2,p0=[0,R],p1=[R*.12,R*.12],p2=[R,0],x=(1-t)**2*p0[0]+2*t*(1-t)*p1[0]+t*t*p2[0],y=(1-t)**2*p0[1]+2*t*(1-t)*p1[1]+t*t*p2[1];o.push([x*cos(a)+y*sin(a),-x*sin(a)+y*cos(a)])}return o};
function ribbon(pts,ax){
 const n=pts.length,P=pts.map(p=>v3(...p)),A=v3(...ax).normalize(),C=P.reduce((a,p)=>a.add(p),v3()).divideScalar(n),K=14,pos=[],idx=[];
 for(let i=0;i<n;i++){const N=P[i].clone().sub(C);N.addScaledVector(A,-N.dot(A)).normalize();for(let k=0;k<K;k++){const a=k/K*2*PI,q=P[i].clone().addScaledVector(N,.05+cos(a)*.03).addScaledVector(A,sin(a)*.068);pos.push(q.x,q.y,q.z)}}
 for(let i=0;i<n;i++)for(let k=0;k<K;k++){const a=i*K+k,b=((i+1)%n)*K+k,c=i*K+(k+1)%K,d=((i+1)%n)*K+(k+1)%K;idx.push(a,b,c,b,d,c)}
 const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
 return new T.Mesh(g,new T.MeshPhysicalMaterial({color:'#f0528f',emissive:'#d02c6e',emissiveIntensity:.28,roughness:.40,sheen:1,sheenColor:new T.Color('#ffc0d8'),sheenRoughness:.4,envMap:env,envMapIntensity:.95,side:T.DoubleSide}));
}
function taper(pts,r0,r1,mat,seg=20){
 const c=new T.CatmullRomCurve3(pts.map(p=>v3(...p))),g=new T.TubeGeometry(c,seg,1,7),p=g.attributes.position,q=v3();
 for(let i=0;i<=seg;i++){c.getPointAt(i/seg,q);const r=lerp(r0,r1,i/seg);for(let k=0;k<=7;k++){const j=i*8+k;p.setXYZ(j,q.x+(p.getX(j)-q.x)*r,q.y+(p.getY(j)-q.y)*r,q.z+(p.getZ(j)-q.z)*r)}}
 return new T.Mesh(g,mat);
}

// ---- wings: veins and swirls drawn like the original, on thin iridescent film ----
let wingTex;
function drawWings(){
 const W=1024,c=document.createElement('canvas');c.width=W;c.height=W;const x=c.getContext('2d');
 x.fillStyle='#000';x.fillRect(0,0,W,W);x.globalCompositeOperation='lighter';x.lineCap=x.lineJoin='round';
 const up=new Path2D('M40 470C150 210 420 40 690 60C900 76 1000 210 960 360C915 520 640 560 420 540C260 526 120 510 40 470Z'),lo=new Path2D('M60 560C200 570 470 590 610 700C720 790 700 930 580 965C430 1005 200 800 60 560Z');
 for(const p of[up,lo]){x.fillStyle='rgb(0,150,0)';x.fill(p);
  x.save();x.clip(p);x.shadowColor='rgb(0,105,0)';x.shadowBlur=70;x.strokeStyle='rgb(0,40,0)';x.lineWidth=60;x.stroke(p);
  x.shadowBlur=0;for(let i=0;i<170;i++){const r=Math.random;x.fillStyle=`rgb(0,0,${60+r()*195})`;x.beginPath();x.arc(r()*W,r()*W,1.5+r()*r()*6,0,7);x.fill()}x.restore();
  x.strokeStyle='rgb(255,0,0)';x.lineWidth=13;x.stroke(p)}
 x.strokeStyle='rgb(215,0,0)';x.lineWidth=7;
 for(const d of['M60 468C240 300 520 190 820 210','M70 478C300 410 520 390 640 400','M90 590C260 640 420 730 520 850'])x.stroke(new Path2D(d));
 x.lineWidth=9;x.strokeStyle='rgb(240,0,0)';
 for(const d of['M640 400C740 400 800 330 760 270C725 222 650 250 665 300C676 334 720 326 716 300','M430 742C500 742 560 790 540 840C520 882 462 862 474 826'])x.stroke(new Path2D(d));
 x.lineWidth=3.5;x.strokeStyle='rgb(120,0,0)';
 for(const d of['M250 345C300 250 380 180 470 140','M430 245C500 190 570 150 650 130','M600 212C680 180 760 160 830 160','M300 415C400 470 520 500 640 505','M640 400C740 440 830 430 900 400','M250 640C260 700 300 760 350 800'])x.stroke(new Path2D(d));
 const t=new T.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8;return t;
}
const WING_V=`varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vN=mat3(modelMatrix)*normal;vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const WING_F=`precision highp float;uniform sampler2D uW;varying vec2 vU;varying vec3 vN,vV;${LIT}
void main(){
 vec3 t=texture2D(uW,vU).rgb,n=normalize(vN),v=normalize(vV);float f=abs(dot(n,v));
 float h=fract(f*1.5+vU.x*.55-vU.y*.35+sin(uTime*.35)*.06);
 vec3 a=vec3(1.,.77,.89),b=vec3(.80,.73,1.),c=vec3(1.,.95,.76),e=vec3(.78,.92,1.);
 vec3 film=h<.25?mix(a,b,h*4.):h<.5?mix(b,e,h*4.-1.):h<.75?mix(e,c,h*4.-2.):mix(c,a,h*4.-3.);
 film=mix(film,vec3(1.),.22);film=mix(film,film*vec3(.80,.66,1.)*1.05,uNight);
 float fa=t.g*mix(.92,.80,uNight),line=smoothstep(.12,.8,t.r);
 vec3 lc=mix(vec3(.45,.29,.83),vec3(.80,.68,1.),uNight);
 float tw=t.b*(.35+.65*pow(.5+.5*sin(uTime*1.7+vU.x*41.+vU.y*57.),3.));
 vec3 col=mix(film,lc,line);float al=max(fa,line*.96);
 col+=tw*vec3(1.,.96,.85)*(1.-line);al=max(al,tw*.9);
 if(al<.01)discard;gl_FragColor=vec4(min(col,1.)*al,al);
}`;
function wing(side,s){
 wingTex=wingTex||drawWings();
 const g=new T.PlaneGeometry(1.5,1.5,16,16);g.translate(.75,.02,0);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,-.16*x*x+.10*sin(y*2.4)*x)}
 g.computeVertexNormals();
 const m=new T.Mesh(g,new T.ShaderMaterial({vertexShader:WING_V,fragmentShader:WING_F,uniforms:{...L,uW:{value:wingTex}},side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}));
 m.renderOrder=1;const piv=new T.Group;piv.add(m);piv.scale.set(side*s,s,s);return piv;
}

// ---- eyes ----
const EYE_V=`varying vec3 vP,vN,vV;void main(){vP=normalize(position);vec4 w=modelMatrix*vec4(position,1.);vN=mat3(modelMatrix)*normal;vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const EYE_F=`precision highp float;uniform vec3 uG;uniform float uPup,uGlow;varying vec3 vP,vN,vV;${LIT}
void main(){
 vec3 p=normalize(vP),g=normalize(uG),n=normalize(vN),v=normalize(vV);
 float a=acos(clamp(dot(p,g),-1.,1.));vec3 up=normalize(vec3(0.,1.,0.)-g*g.y),rt=cross(up,g);vec2 q=vec2(dot(p,rt),dot(p,up));
 vec3 rimc=vec3(.115,.045,.165);
 float ang=atan(q.y,q.x),rays=.5+.5*sin(ang*23.+sin(ang*9.)*2.);
 float low=smoothstep(.45,-.55,q.y);
 vec3 iris=mix(vec3(.30,.15,.60),vec3(.80,.42,.86),low);iris=mix(iris,vec3(1.,.72,.80),pow(low,3.)*.75);
 iris*=.86+.2*rays*smoothstep(.2,.7,a);iris+=uGlow*.10;
 float R=.90,P=uPup;
 vec3 c=mix(iris,rimc,smoothstep(R-.16,R,a));
 c=mix(vec3(.075,.025,.115),c,smoothstep(P-.05,P+.05,a));
 vec3 hl=normalize(g*.55+vec3(-.02,0.,.45)+vec3(-.30,.36,0.));vec3 h2=normalize(g*.7+vec3(0.,0.,.3)+vec3(.27,-.30,0.));vec3 h3=normalize(g*.6+vec3(0.,0.,.4)+vec3(-.05,.10,0.)+vec3(.30,.20,0.));
 c=mix(c,vec3(1.),smoothstep(.225,.185,acos(clamp(dot(p,hl),-1.,1.))));
 c=mix(c,vec3(1.,.94,1.),smoothstep(.115,.085,acos(clamp(dot(p,h2),-1.,1.)))*.95);
 c=mix(c,vec3(1.),smoothstep(.060,.035,acos(clamp(dot(p,h3),-1.,1.)))*.85);
 float fr=pow(1.-max(dot(n,v),0.),3.);c+=fr*vec3(.28,.20,.42)*.5;
 gl_FragColor=vec4(c,1.);
}`;
const SKIN_F=`precision highp float;precision highp sampler3D;uniform sampler3D uTex;varying vec3 vP,vN,vV;${LIT}void main(){
 vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec2 s=texture(uTex,vP*vec3(1.5,.75,1.5)).rg;
 n=normalize(mix(n,vec3(0.,.25,1.)*length(n),.35)+(s.g-.5)*.32*vec3(1.,.4,.7));
 vec3 c=lit(vec3(1.),n,normalize(vV),1.)*(.955+.05*s.r+.06*(s.g-.5));gl_FragColor=vec4(min(c,1.),1.);}`;
const ink=()=>new T.MeshBasicMaterial({color:'#2a1236'});
function eye(side){
 const r=F.er*.985,g=new T.Group;g.position.set(F.eye[0]*side,F.eye[1],F.eye[2]);
 const U={...L,uG:{value:v3(0,0,1)},uPup:{value:.46},uGlow:{value:0}};
 g.add(new T.Mesh(new T.SphereGeometry(r,40,28),new T.ShaderMaterial({vertexShader:EYE_V,fragmentShader:EYE_F,uniforms:U})));
 const skin=()=>new T.ShaderMaterial({vertexShader:EYE_V,fragmentShader:SKIN_F,uniforms:{...L,uTex:{value:strandTex}},side:T.DoubleSide});
 const lid=(top)=>{const l=new T.Group,R=r*(top?1.045:1.03),m=new T.Mesh(new T.SphereGeometry(R,40,18,0,2*PI,top?0:PI/2,PI/2),skin());l.add(m);
  const line=new T.Mesh(new T.TorusGeometry(R*1.002,top?.017:.012,10,40,PI*(top?.86:.66)),ink());line.rotation.set(PI/2,0,PI*(top?.07:.17));l.add(line);
  if(top)for(const[a,len]of[[.50,.12],[.72,.10]]){const x=cos(a)*R*side,z=sin(a)*R;l.add(taper([[x,0,z],[x*1.12,.03+len*.2,z*1.12],[x*(1.12+len*1.6),.05+len*.95,z*1.10]],.011,.003,ink(),8))}
  g.add(l);return l};
 const top=lid(true),bot=lid(false);
 return{g,U,set(open,happy){ // open 1..0, happy lifts the lower lid into a smile
  const shut=clamp(1-open,0,1),k=1-.045*shut;g.position.set(F.eye[0]*side*k,F.eye[1],F.eye[2]*k);top.rotation.x=lerp(-.88,lerp(.24,-.50,happy),shut);bot.rotation.x=lerp(.95,lerp(.24,-.52,happy),shut);
 }};
}

// ---- the cat ----
const spring=(k,d)=>({x:0,v:0,k,d,to(t,dt){const n=Math.ceil(dt/.012);for(let i=0;i<n;i++){const h=dt/n;this.v+=((t-this.x)*this.k-this.v*this.d)*h;this.x+=this.v*h}return this.x}});
const Y=v3(0,1,0),tmpA=v3(),tmpB=v3(),tmpC=v3(),bas=mat();
function about(out,p,e){out.makeRotationFromEuler(e);const q=tmpA.copy(p).applyMatrix4(out);out.setPosition(p.x-q.x,p.y-q.y,p.z-q.z);return out}
// two-bone leg: shoulder to ankle, elbow bends towards `bend`
const U1=.45,U2=.36;
function solveLeg(B,S,A,bend,pawPitch,side,roll=0){
 const d=tmpA.subVectors(A,S);let D=d.length();const reach=(U1+U2)*.999;if(D>reach){d.multiplyScalar(reach/D);D=reach}
 const u=d.clone().divideScalar(D),a=(U1*U1-U2*U2+D*D)/(2*D),h=Math.sqrt(max(0,U1*U1-a*a)),b=bend.clone().addScaledVector(u,-bend.dot(u)).normalize();
 const E=S.clone().addScaledVector(u,a).addScaledVector(b,h),K=S.clone().add(d),X=v3(cos(roll),0,sin(roll));
 const seg=(m,top,bot,restTop)=>{const y=tmpB.subVectors(top,bot).normalize().clone(),z=tmpC.crossVectors(X,y).normalize().clone(),x=y.clone().cross(z);m.makeBasis(x,y,z);const o=v3(0,restTop,0).applyMatrix4(m);m.setPosition(top.x-o.x,top.y-o.y,top.z-o.z)};
 seg(B[0],S,E,.95);seg(B[1],E,K,.5);
 B[2].makeRotationFromEuler(new T.Euler(pawPitch,-roll,0));const o=v3(0,.14,0).applyMatrix4(B[2]);B[2].setPosition(K.x-o.x,K.y-o.y,K.z-o.z);
}
export function makeCat({pose='sit',shells=20,freq=5.2,len=.135}={}){
 const walk=pose==='walk',root=new T.Group,parts=[];
 const P=(name,comb,k=1)=>{const p=furPart(name,shells,len*k,freq,comb);root.add(p.grp);parts.push(p);return p};
 const body=P(walk?'walk':'sit',walk?v3(0,1.6,4):v3(0,5,1.2)),head=P('head',v3(0,-.18,.95)),tail=P('tail',v3(0,-9,0),1.15);
 const legs=(walk?[[1,1],[-1,1],[1,-1],[-1,-1]]:[[1,1],[-1,1]]).map(([s,f])=>({s,f,...P('leg',v3(0,6,0)),paw:spring(120,15)}));
 const H=new T.Group;H.matrixAutoUpdate=false;root.add(H);
 const eyes=[eye(1),eye(-1)];eyes.forEach(e=>H.add(e.g));
 // nose, smile, whiskers, star
 const nose=new T.Mesh(new T.SphereGeometry(1,24,18),new T.MeshPhysicalMaterial({color:'#ff7fae',roughness:.3,clearcoat:.8,clearcoatRoughness:.2,envMap:env,envMapIntensity:.7,emissive:'#ff5f9a',emissiveIntensity:.18}));
 {const p=nose.geometry.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)*(.62+.46*smooth(-1,.6,y)))}nose.geometry.computeVertexNormals()}
 nose.scale.set(.072,.05,.045);nose.position.set(...F.nose).z+=.012;H.add(nose);
 const K=ink(),off=(p,z=.012)=>[p[0],p[1],p[2]+z];
 H.add(taper(F.stem.map(p=>off(p)),.011,.012,K,4),taper(F.mouth.map(p=>off(p)),.013,.010,K),taper(F.mouth.map(p=>off([-p[0],p[1],p[2]])),.013,.010,K));
 const whisk=[];
 for(const s of[1,-1]){const g=new T.Group;g.position.set(.42*s,-.29,.5);H.add(g);whisk.push(g);
  [[.09,.13],[0,-.02],[-.09,-.18]].forEach(([y,t])=>g.add(taper([[0,y*.7,0],[.30*s,y+t*.35+.035,.10],[.86*s,y+t,.0]],.0105,.003,K,16)))}
 const sN=v3(...F.starN),spk=new T.Mesh(pillow(sparkle(.165),.05),gold());spk.position.set(...F.star).addScaledVector(sN,.035);spk.quaternion.setFromUnitVectors(v3(0,0,1),sN);H.add(spk);
 // ribbon and star charm
 const col=M.collar,cp=walk?col.walk:col.sit,rib=ribbon(cp,walk?col.axWalk:col.axSit);root.add(rib);
 const front=cp.reduce((a,p)=>p[2]-(walk?p[1]:0)>a[2]-(walk?a[1]:0)?p:a),charm=new T.Group;charm.position.set(0,front[1]-.045,front[2]+.095);
 const star=new T.Mesh(pillow(roundStar(5,.185,.10,.22),.07),gold());star.position.y=-.135;
 const ring=new T.Mesh(new T.TorusGeometry(.03,.010,8,20),star.material);ring.position.y=.012;charm.add(star,ring);root.add(charm);
 // wings
 const wp=walk?v3(.14,1.44,.10):v3(.10,1.16,-.46),wings=[1,-1].map(s=>{const w=wing(s,walk?.86:1.24);w.position.set(wp.x*s,wp.y,wp.z);root.add(w);return w});
 const all=[];root.traverse(o=>{if(o.isMesh&&o.userData.shell===undefined){o.frustumCulled=false;if(!o.renderOrder)o.renderOrder=.5}else if(o.isMesh)all.push(o)});

 const st={yaw:spring(70,13),pitch:spring(70,13),roll:spring(50,10),gx:spring(260,28),gy:spring(260,28),openL:spring(900,52),openR:spring(900,52),happy:spring(260,30),purr:spring(40,12),perk:spring(120,14),earL:spring(420,17),earR:spring(420,17),pup:spring(60,14),crouch:spring(30,10),bow:spring(60,9),gait:spring(24,9),charm:spring(90,5),body:spring(26,9),phase:0,t:Math.random()*20};
 st.openL.x=st.openR.x=1;
 const e=new T.Euler,Hm=mat(),m1=mat(),m2=mat(),neck=v3(0,-.52,-.10),hp=v3(...(walk?F.headWalk:F.headSit));
 const EL=v3(-.58,.62,-.05),ER_=v3(.58,.62,-.05),tb=mat();
 return{root,st,H,parts,
  setShells(k){for(const o of all){const i=o.userData.shell;o.visible=!i||i%k===0}},
  // i: yaw,pitch (where to look, radians, seen from the cat's own front), wink, closed, happy, purr, perk, twL, twR, walking, speed, sleep, paw(0..1), hop
  update(dt,i){
   dt=min(dt,.05);const t=st.t+=dt,calm=i.still?0:1;L.uTime.value=t;
   const sl=i.sleep?1:0,pr=st.purr.to(i.purr?1:0,dt),cr=st.crouch.to(sl,dt),ga=st.gait.to(i.walking?1:0,dt);
   const lim=walk?1.15:.72;
   const ty=clamp(i.yaw*.66,-lim,lim)*(1-cr),tp=clamp(i.pitch*.6,-.34,.36)*(1-cr);
   const hy=st.yaw.to(ty,dt),hx=st.pitch.to(tp+cr*.30-pr*.10,dt),hr=st.roll.to(-ty*.16+pr*.15*sin(t*.9)+calm*.035*sin(t*.7)+(i.wink?.13:0),dt);
   // eyes lead, the head follows
   const gx=st.gx.to(clamp((i.yaw-hy)*1.0+ty*.42,-.50,.50),dt),gy=st.gy.to(clamp((i.pitch-hx)*.9+tp*.4,-.34,.34),dt);
   const br=calm*sin(t*(sl?1.5:2.1)),buzz=pr*calm*sin(t*70)*.0035;
   const hop=st.bow.to(i.hop?1:0,dt);
   // body
   const low=walk?-.05-cr*.60:0,bob=walk?ga*.022*sin(st.phase*4*PI+.6):0,swayR=walk?ga*.035*sin(st.phase*2*PI):0;
   const lift=low+bob+max(0,hop)*.34;
   e.set(walk?ga*.012*sin(st.phase*4*PI):0,0,swayR);body.B[0].makeRotationFromEuler(e).setPosition(buzz,lift,0);
   m1.makeScale(1+.012*br,1+.008*br,1+.016*br);body.B[1].copy(body.B[0]).multiply(m1);
   if(walk){body.B[0].multiply(m1.makeScale(1+.012*br+cr*.06,1+.010*br,1+.01*br))}
   rib.matrixAutoUpdate=false;rib.matrix.copy(body.B[walk?0:1]);
   // head
   e.set(hx,hy,hr,'YXZ');m1.makeRotationFromEuler(e);const o=neck.clone().applyMatrix4(m1);
   const nodz=walk?ga*.02*sin(st.phase*4*PI+1.4):0;
   m1.setPosition(hp.x+neck.x-o.x+buzz,hp.y+neck.y-o.y+lift+br*.010+nodz-(walk?cr*.16:cr*.04),hp.z+neck.z-o.z+cr*(walk?.05:.03));
   Hm.copy(m1);H.matrix.copy(Hm);H.matrixWorldNeedsUpdate=true;head.B[0].copy(Hm);
   const pk=st.perk.to(i.perk?1:0,dt),eL=st.earL.to(i.twL?1:0,dt),eR=st.earR.to(i.twR?1:0,dt);
   head.B[1].copy(Hm).multiply(about(m2,EL,e.set(pk*.13-pr*.10-cr*.12,0,pr*.13+cr*.16-pk*.06+eL*.32+gx*.05,'XYZ')));
   head.B[2].copy(Hm).multiply(about(m2,ER_,e.set(pk*.13-pr*.10-cr*.12,0,-pr*.13-cr*.16+pk*.06-eR*.32+gx*.05,'XYZ')));
   whisk.forEach((w,k)=>{const s=k?-1:1;w.rotation.set(0,s*(-pk*.22),s*(calm*.03*sin(t*1.7+k)+pr*.05*sin(t*31)-pk*.05))});
   // face
   const hap=st.happy.to(i.happy||i.purr?1:sl?0:i.wink?1:0,dt),shut=i.happy||i.purr||sl;
   const oR=st.openR.to(shut||i.closed||i.wink?0:1,dt),oL=st.openL.to(shut||i.closed?0:1,dt);
   eyes[0].set(clamp(oR,0,1.06),hap);eyes[1].set(clamp(oL,0,1.06),shut?hap:0);head.U.uShut.value.set(clamp(1-oR*1.4,0,1),clamp(1-oL*1.4,0,1));
   const pu=st.pup.to(i.perk?.56:.45,dt);for(const y of eyes){y.U.uG.value.set(sin(gx)*cos(gy),-sin(gy),cos(gx)*cos(gy));y.U.uPup.value=pu;y.U.uGlow.value=L.uNight.value}
   // charm swings with the head and the step
   const sw=st.charm.to(-st.yaw.v*.10-hop*.4+ga*.12*sin(st.phase*4*PI),dt);charm.position.y=front[1]-.045+lift;charm.position.x=buzz;charm.rotation.set(walk?-.10:-.20,sw*.8,sw);
   // legs
   if(walk){
    st.phase=(st.phase+dt*(i.speed||0)*.62/.52*ga)%1; // the paw travels .52 while it is on the ground for 62% of the step, so it never slides
    const ph={'1,-1':0,'1,1':.27,'-1,-1':.5,'-1,1':.77};
    for(const l of legs){
     const p=(st.phase+ph[[l.s,l.f]])%1,D=.62;let z,y=0,pp=0;
     if(p<D)z=lerp(.26,-.26,p/D);else{const q=(p-D)/(1-D),s=q*q*(3-2*q);z=lerp(-.26,.26,s);y=.17*sin(PI*q)**.9;pp=lerp(.75,-.25,smooth(.1,.9,q))*sin(PI*min(1,q*1.05))}
     const x=l.s*(l.f>0?.235:.27),zz=l.f>0?.46:-.62;
     const S=v3(x,.93+lift,zz),A=v3(x*.92,.14+y*ga+max(0,hop)*.2,zz+z*ga+(1-ga)*(l.f>0?.02:-.04)+cr*(l.f>0?.26:.06));
     solveLeg(l.B,S,A,v3(0,0,l.f>0?-1:(cr>.3?1:-1)*1),pp*ga+max(0,hop)*.5,l.s);
    }
   }else for(const l of legs){
    const w=clamp(l.paw.to(i.paw&&i.paw.side===l.s?1:0,dt),0,1.1),b=w*calm;
    const S=v3(l.s*.235,.93,.30),A=v3(l.s*.215,.14,.52);
    A.lerp(v3(l.s*(.40+.05*sin(t*9)),.98+.05*sin(t*9+1),.92),b);
    solveLeg(l.B,S,A,v3(l.s*.5*b,-b,-1+b),b*-1.15,l.s);
   }
   // tail
   const sway=calm*(sl?.3:1);let x=walk?0:.30,y=walk?1.20+lift:.24,z=walk?-1.02:-.52,a=walk?0:-1.72,seg=F.tailLen/TAILN;
   for(let k=0;k<TAILN;k++){const f=k/(TAILN-1);
    if(walk){ // rises from the back, then hooks
     const c=lerp(-.55,.95*f*f*f,min(1,f*1.6))*1+.05,ang=lerp(lerp(-1.05,.10,smooth(0,.45,f)),1.15,smooth(.55,1,f))+sway*.10*sin(t*1.6-f*2.4)*f;
     const side=sway*(.34*sin(t*1.25-f*2.2)*f+.06*ga*sin(st.phase*2*PI)),A2=lerp(ang,-1.9+f*1.2,cr*.0);
     const dx=sin(side),dy=cos(A2)*cos(side),dz=sin(A2)*cos(side);
     place(tail.B[k],x,y,z,dx,dy,dz,k);x+=dx*seg;y+=dy*seg;z+=dz*seg;
    }else{ // sweeps to her side and curls up
     a+=k?lerp(.16,.40,smooth(.35,1,f))+sway*.045*sin(t*1.35-f*2.6)+pr*.03*sin(t*3-f*4):0;
     const dx=-sin(a),dy=cos(a),dz=.16*(1-f);place(tail.B[k],x,y,z,dx,dy,dz,k);x+=dx*seg;y+=dy*seg;z+=dz*seg}
   }
   // wings flutter in little bursts
   const burst=calm*(smooth(.55,1,sin(t*.8))+pr*.6+max(0,hop)),fl=calm*.07*sin(t*1.8)+burst*.20*sin(t*17);
   wings.forEach((w,k)=>{const s=k?-1:1;w.position.y=wp.y+lift+br*.01;w.position.x=wp.x*s;walk?w.rotation.set(-.35,s*(.95+fl),s*.98):w.rotation.set(0,s*(.20+fl),s*.17)});
   const fwd=root.rotation.y,back=cos(walk?0:fwd)<-.1;wings.forEach(w=>w.children[0].renderOrder=back||(walk&&sin(fwd)*w.scale.x<0)?4:1);
   for(const p of parts)p.U.uWind.value=calm*t*1.1;
  }};
}
const _d=v3(),_q=new T.Quaternion;
function place(m,x,y,z,dx,dy,dz,k){_d.set(dx,dy,dz).normalize();_q.setFromUnitVectors(Y,_d);m.makeRotationFromQuaternion(_q);const r=v3(0,(k)/TAILN*F.tailLen,0).applyMatrix4(m);m.setPosition(x-r.x,y-r.y,z-r.z)}
// soft shadow under her paws
export function groundShadow(w,d,a=.34){
 const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:{uA:{value:a},uNight:L.uNight},vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float uA,uNight;void main(){float r=length(u);float a=uA*pow(max(0.,1.-r),1.6)*1.5;a=min(a,uA);vec3 c=mix(vec3(.35,.16,.30),vec3(.03,.0,.06),uNight);gl_FragColor=vec4(c*a,a);}'}));
 m.rotation.x=-PI/2;m.renderOrder=-1;return m;
}
