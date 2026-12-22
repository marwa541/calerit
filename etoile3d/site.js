// Puts the 3D Étoile on Calerit: the header cat, the little walking cat and the "day complete" card.
// The page keeps driving its cats with the same classes as before (blink, wink, purr, walk, sleep…);
// this file reads those classes and moves the 3D cat. If 3D can't start, the drawn cats simply stay.
import {T,makeCat,makeEnv,setNight,groundShadow} from './cat.js';
const $=i=>document.getElementById(i),root=document.documentElement;
const still=matchMedia('(prefers-reduced-motion: reduce)').matches,phone=matchMedia('(pointer: coarse)').matches;
const glc=document.createElement('canvas');
const gl=new T.WebGLRenderer({canvas:glc,alpha:true,antialias:true,powerPreference:'high-performance'});
gl.setClearColor(0,0);gl.setScissorTest(true);makeEnv(gl);
let dpr=Math.min(devicePixelRatio||1,phone?2.5:2);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),ease=(r,dt)=>1-Math.exp(-r*dt);

const has=(el,c)=>el.classList.contains(c);
const mouse={x:innerWidth/2,y:innerHeight*.4,at:-1e9};
for(const ev of['pointermove','pointerdown'])addEventListener(ev,e=>{mouse.x=e.clientX;mouse.y=e.clientY;mouse.at=performance.now()},{passive:true});

// ---- views: each has its own small canvas in the page, all painted by one renderer ----
const views=[];
function view(host,cls,o){
 const c=document.createElement('canvas');c.className='cat3d '+cls;c.setAttribute('aria-hidden','true');host.appendChild(c);
 const cat=makeCat(o.cat),scene=new T.Scene,cam=new T.PerspectiveCamera(o.fov,1,.1,40);
 scene.add(cat.root,groundShadow(...o.shadow));
 const v={...o,c,x:c.getContext('2d'),cat,scene,cam,host,w:0,h:0,i:{yaw:0,pitch:0,still}};
 new ResizeObserver(()=>{v.w=c.clientWidth;v.h=c.clientHeight;fit()}).observe(c);views.push(v);return v;
}
function fit(){
 let W=1,H=1;for(const v of views){if(!v.w)continue;const w=Math.round(v.w*dpr),h=Math.round(v.h*dpr);if(v.c.width!==w||v.c.height!==h){v.c.width=w;v.c.height=h}W=Math.max(W,w);H=Math.max(H,h);
  v.cam.aspect=v.w/v.h;v.cam.position.set(0,v.eye[0]+v.eye[1],v.eye[2]);v.cam.lookAt(0,v.eye[0],0);v.cam.updateProjectionMatrix()}
 if(glc.width<W||glc.height<H)gl.setSize(Math.max(W,glc.width),Math.max(H,glc.height),false);
}
function paint(v){
 const w=v.c.width,h=v.c.height;gl.setViewport(0,0,w,h);gl.setScissor(0,0,w,h);gl.clear();gl.render(v.scene,v.cam);
 v.x.clearRect(0,0,w,h);v.x.drawImage(glc,0,glc.height-h,w,h,0,0,w,h);
}

// where she should look: towards the pointer, or slowly around when it rests
function gaze(v,t,cx,cy,out){
 if(t-mouse.at<4500||still){out.yaw=Math.atan2(mouse.x-cx,430);out.pitch=Math.atan2(mouse.y-cy,520)}
 else{if(t>(v.nextLook||0)){v.nextLook=t+1400+Math.random()*2600;v.ly=(Math.random()*2-1)*.75;v.lp=(Math.random()*2-1)*.28}out.yaw=v.ly;out.pitch=v.lp}
}

// ---- header cat ----
const box=$('moonBox'),svg=$('moonCat');
const big=view(box,'big',{cat:{pose:'sit',shells:phone?14:20},shadow:[2.7,2.1],fov:22,eye:[1.66,.42,9.75]});
let spin=0,spinV=0,drag=null,dragged=false,wave=0,bat=0;
box.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,id:e.pointerId};dragged=false});
addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x;if(!dragged&&Math.abs(dx)<7)return;if(!dragged){dragged=true;try{box.setPointerCapture(e.pointerId)}catch(_){}}drag.x=e.clientX;spin+=dx*.011;spinV=dx*.011*60},{passive:true});
for(const ev of['pointerup','pointercancel'])addEventListener(ev,()=>{drag=null});
box.addEventListener('click',e=>{if(dragged){e.stopImmediatePropagation();dragged=false}},true); // turning her is not petting her
big.step=(t,dt)=>{
 const r=big.c.getBoundingClientRect(),i=big.i,cx=r.left+r.width/2,cy=r.top+r.height*.40;
 if(!drag||!dragged){spin+=spinV*dt;spinV*=Math.exp(-3.2*dt);if(Math.abs(spinV)<1.2){const home=Math.round(spin/(2*Math.PI))*2*Math.PI;spin+=(home-spin)*ease(1.7,dt)}}
 big.cat.root.rotation.y=spin;gaze(big,t,cx,cy,i);
 const away=Math.cos(spin);i.yaw=clamp(i.yaw-Math.atan2(Math.sin(spin),away),-1.1,1.1);
 i.closed=has(svg,'blink');i.wink=has(svg,'wink');i.purr=has(svg,'purr');i.perk=has(svg,'perk');i.twL=has(svg,'twL');i.twR=has(svg,'twR');
 // she bats at the pointer when it dangles by her paws, and waves hello
 const nx=(mouse.x-cx)/r.width,ny=(mouse.y-r.top)/r.height,near=t-mouse.at<700&&Math.abs(nx)<.34&&ny>.58&&ny<1;
 bat=near?bat+dt:0;i.paw=t<wave?{side:1}:bat>.18&&away>.5?{side:nx<0?-1:1}:null;
};
big.on=()=>{const r=big.c.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.width>0};

// ---- little walking cat ----
const pet=$('pet');
const small=view(pet,'small',{cat:{pose:'walk',shells:phone?8:11,freq:3.4,len:.16},shadow:[2.1,3.5,.30],fov:22,eye:[1.50,.50,10.6]});
let turn=.95,px=null;
small.step=(t,dt)=>{
 const r=small.c.getBoundingClientRect(),i=small.i,walking=has(pet,'walk'),left=has(pet,'left'),cx=r.left+r.width/2;
 const want=(left?-1:1)*(walking?1.22:.80);turn+=(want-turn)*ease(walking?5:2.4,dt);
 small.cat.root.rotation.y=turn;gaze(small,t,cx,r.top+r.height*.45,i);
 if(walking){i.yaw=i.yaw*.35+(left?-1:1)*.5;i.pitch*=.5}
 i.yaw=clamp(i.yaw-turn,-1.75,1.75);
 const unit=small.h/(2*Math.tan(Math.PI*11/180)*10.6),v=px===null?0:Math.abs(r.left-px)/Math.max(dt,.001);px=r.left;
 i.walking=walking;i.speed=walking?clamp(v/unit/Math.max(.6,Math.abs(Math.sin(turn))),0,1.6):0;
 if(t>(small.nb||0)){small.nb=t+2600+Math.random()*3800;small.bt=t+130}
 i.closed=t<(small.bt||0);i.sleep=has(pet,'sleep');i.happy=has(pet,'happy');i.purr=has(pet,'purring');
 i.hop=has(pet,'hop')&&t<small.hopTo&&Math.sin((small.hopTo-t)/80)>0;
 i.perk=Math.hypot(mouse.x-cx,mouse.y-r.top-r.height/2)<150;
};
new MutationObserver(()=>{const h=has(pet,'hop');if(h&&!small.was)small.hopTo=performance.now()+1000;small.was=h}).observe(pet,{attributes:true,attributeFilter:['class']});
small.on=()=>pet.style.display!=='none';

// ---- "day complete" card ----
const party=$('party'),pc=$('pcat'),holder=document.createElement('div');holder.className='pcat3d';pc.after(holder);
let card=null;
new MutationObserver(()=>{if(has(party,'show')){if(!card){card=view(holder,'mid',{cat:{pose:'sit',shells:12},shadow:[2.7,2.1],fov:22,eye:[1.72,.42,9.9]});
  card.step=(t,dt)=>{const i=card.i,k=(t-card.t0)/1000;i.yaw=Math.sin(k*2)*.25;i.pitch=0;i.happy=k>.7;i.paw=k>.25?{side:k%1.6<.8?1:-1}:null;i.hop=k<.5;card.cat.root.rotation.y=still?0:Math.max(0,1-k/.9)**2*-2.4};
  card.on=()=>has(party,'show')}card.t0=performance.now()}}).observe(party,{attributes:true,attributeFilter:['class']});

// ---- day and night ----
const night=()=>setNight(has(root,'isdark'));night();new MutationObserver(()=>{night();dirty=true}).observe(root,{attributes:true,attributeFilter:['class']});
let dirty=true;

// ---- loop: paints only what is on screen, and lightens the fur on slower devices ----
let last=0,slow=0,level=0,n=0;
function lighten(){level++;if(level===1)dpr=Math.min(dpr,1.5);else if(level===2){for(const v of views)v.cat.setShells(2)}else if(level===3)dpr=1;fit()}
function frame(t){
 requestAnimationFrame(frame);
 if(document.hidden){last=t;return}
 const gap=t-last;if(still&&gap<90&&!dirty)return;last=t;const dt=clamp(gap/1000,.001,.05);dirty=false;
 if(level<3&&gap<400&&n++>40){slow=slow*.96+gap*.04;if(slow>30){slow=0;n=0;lighten()}}else if(n<=40)slow=16;
 for(const v of views)if(v.w&&v.on()){v.step(t,dt);v.cat.update(dt,v.i);paint(v)}
}
root.classList.add('has3d'); // swaps the drawn cats for the 3D one, painted before the browser shows the change
try{for(const v of[big,small]){v.w=v.c.clientWidth;v.h=v.c.clientHeight}fit();for(const v of[big,small]){v.step(performance.now(),.016);v.cat.update(.016,v.i);if(v.w)paint(v)}}
catch(e){root.classList.remove('has3d');throw e}
requestAnimationFrame(t=>{last=t;wave=t+(still?0:3200);frame(t)});
glc.addEventListener('webglcontextlost',e=>{e.preventDefault();root.classList.remove('has3d')});
glc.addEventListener('webglcontextrestored',()=>{root.classList.add('has3d')});
