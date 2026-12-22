// The painted sky: twinkling stars and a gentle parallax that follows the pointer.
{
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function paint(c){
  const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;const k=Math.min(2,devicePixelRatio||1),x=c.getContext('2d');c.width=w*k;c.height=h*k;x.scale(k,k);
  let s=17;const R=()=>(s=s*16807%2147483647)/2147483647,n=Math.round(w*h/3400);
  for(let i=0;i<n;i++){const px=R()*w,py=Math.pow(R(),1.25)*h,r=.4+R()**5*1.7,a=.35+R()*.65,col=['255,255,255','255,236,190','226,206,255','255,205,228'][R()*4|0];
   if(r>1.25){const g=x.createRadialGradient(px,py,0,px,py,r*7);g.addColorStop(0,`rgba(${col},${a*.45})`);g.addColorStop(1,`rgba(${col},0)`);x.fillStyle=g;x.fillRect(px-r*7,py-r*7,r*14,r*14);
    x.strokeStyle=`rgba(${col},${a*.7})`;x.lineWidth=.6;x.beginPath();x.moveTo(px-r*4.5,py);x.lineTo(px+r*4.5,py);x.moveTo(px,py-r*4.5);x.lineTo(px,py+r*4.5);x.stroke()}
   x.fillStyle=`rgba(${col},${a})`;x.beginPath();x.arc(px,py,r,0,7);x.fill()}
 }
 const starRO=new ResizeObserver(es=>es.forEach(e=>paint(e.target)));document.querySelectorAll('.stars').forEach(c=>starRO.observe(c));
 if(!still){
  const sky=document.querySelector('.plate .sky');let tx=0,ty=0,x=0,y=0,on=false;
  const go=()=>{x+=(tx-x)*.06;y+=(ty-y)*.06;sky.style.setProperty('--px',x.toFixed(3));sky.style.setProperty('--py',y.toFixed(3));if(Math.abs(tx-x)+Math.abs(ty-y)>.002)requestAnimationFrame(go);else on=false};
  document.querySelector('.plate').addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;tx=e.clientX/innerWidth*2-1;ty=e.clientY/innerHeight*2-1;if(!on){on=true;requestAnimationFrame(go)}},{passive:true});
 }
}
