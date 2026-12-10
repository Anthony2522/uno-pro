// Short, deterministic golden lightning. Canvas covers the actual visible viewport,
// not the game arena or the discard pile. Geometry is generated once per resize.
type Point={x:number;y:number};
type Channel={points:Point[];width:number;delay:number;branch:boolean};
export const THUNDER_DURATION=900;
function rngFor(seed:number){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
function jagged(a:Point,b:Point,rough:number,depth:number,rng:()=>number):Point[]{
  if(!depth)return [a,b];
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
  const k=(rng()-.5)*rough;
  const mid={x:(a.x+b.x)/2-dy/len*k,y:(a.y+b.y)/2+dx/len*k};
  return [...jagged(a,mid,rough*.53,depth-1,rng).slice(0,-1),...jagged(mid,b,rough*.53,depth-1,rng)];
}
function channels(w:number,h:number,hit:Point,seed:number):Channel[]{
  const rng=rngFor(seed),unit=Math.min(w,h),result:Channel[]=[];
  const edges=[{x:w*(.12+rng()*.18),y:-20},{x:w*(.74+rng()*.17),y:-20},{x:-20,y:h*(.27+rng()*.22)},{x:w+20,y:h*(.52+rng()*.24)}];
  for(let i=0;i<edges.length;i++){
    const start=edges[i]!,p=jagged(start,hit,unit*(.22+rng()*.17),6,rng);
    result.push({points:p,width:i===0?3.8:2.4,delay:i*17,branch:false});
    for(let j=9;j<55;j+=9+Math.floor(rng()*5)){
      const from=p[j]!,direction=(i%2?1:-1)*(rng()>.3?1:-1),a=Math.atan2(hit.y-start.y,hit.x-start.x)+direction*(.55+rng()*1.05),len=unit*(.12+rng()*.25);
      const to={x:from.x+Math.cos(a)*len,y:from.y+Math.sin(a)*len};
      const twig=jagged(from,to,len*.48,4,rng);
      result.push({points:twig,width:.8+rng()*.75,delay:i*17+j*1.5,branch:true});
      if(rng()>.55){const f=twig[8]!,l=len*.48;result.push({points:jagged(f,{x:f.x+Math.cos(a+direction)*l,y:f.y+Math.sin(a+direction)*l},l*.45,3,rng),width:.65,delay:i*17+j*1.5+20,branch:true});}
    }
  }
  return result;
}
export function mountThunder(canvas:HTMLCanvasElement,seed:number){
  const ctx=canvas.getContext("2d");if(!ctx)return ()=>{};
  const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w=1,h=1,dpr=1,hit:Point={x:0,y:0},paths:Channel[]=[],raf=0,stopped=false;
  const start=performance.now(),duration=reduce?420:THUNDER_DURATION;
  const particles=Array.from({length:26},(_,i)=>{const a=i*2.399963;return {x:Math.cos(a),y:Math.sin(a),speed:45+(i*37%130),size:1+(i%4)*.48};});
  function measure(){
    const b=canvas.getBoundingClientRect(),p=document.querySelector("[data-discard-pile]")?.getBoundingClientRect();
    w=Math.max(1,b.width);h=Math.max(1,b.height);
    dpr=Math.min(window.devicePixelRatio||1,1.6,Math.sqrt(1600000/(w*h)));
    canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
    ctx!.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    hit=p?{x:p.left+p.width/2-b.left,y:p.top+p.height/2-b.top}:{x:w*.5,y:h*.43};
    paths=channels(w,h,hit,seed);
  }
  function trace(c:Channel,progress:number){
    const last=Math.min(c.points.length-1,Math.max(1,Math.floor(progress*(c.points.length-1))));
    ctx!.beginPath();ctx!.moveTo(c.points[0]!.x,c.points[0]!.y);
    for(let j=1;j<=last;j++)ctx!.lineTo(c.points[j]!.x,c.points[j]!.y);
  }
  function draw(now:number){
    if(stopped)return;
    const t=now-start;ctx!.clearRect(0,0,w,h);
    if(t>=duration)return;
    const fade=reduce?.35*(1-t/duration):Math.max(0,1-Math.max(0,t-150)/750)**1.55;
    const grow=reduce?1:Math.min(1,t/95);
    // One continuous flash envelope, no repeated full-screen strobing.
    if(!reduce){
      const flash=Math.max(0,1-Math.abs(t-100)/120);
      ctx!.fillStyle="rgba(255,202,68,"+(flash*.085)+")";ctx!.fillRect(0,0,w,h);
      const radius=Math.max(w,h)*.68;
      const glow=ctx!.createRadialGradient(hit.x,hit.y,0,hit.x,hit.y,radius);
      glow.addColorStop(0,"rgba(255,210,70,"+fade*.28+")");glow.addColorStop(.18,"rgba(231,151,15,"+fade*.12+")");glow.addColorStop(1,"rgba(0,0,0,0)");
      ctx!.fillStyle=glow;ctx!.fillRect(0,0,w,h);
    }
    ctx!.lineCap="round";ctx!.lineJoin="round";ctx!.globalCompositeOperation="source-over";
    for(const c of paths){
      const local=reduce?1:Math.min(1,Math.max(0,(t-c.delay)/95));if(!local)continue;
      const alpha=fade*(c.branch?.67:1);
      trace(c,Math.min(grow,local));
      ctx!.globalAlpha=alpha*.28;ctx!.strokeStyle="#a65303";ctx!.lineWidth=c.width*6;ctx!.shadowBlur=reduce?0:15;ctx!.shadowColor="#ffb600";ctx!.stroke();
      ctx!.globalAlpha=alpha*.8;ctx!.strokeStyle="#ffba19";ctx!.lineWidth=c.width*2.35;ctx!.shadowBlur=reduce?0:7;ctx!.stroke();
      ctx!.globalAlpha=alpha;ctx!.strokeStyle=c.branch?"#ffe7a3":"#fff6c5";ctx!.lineWidth=c.width;ctx!.shadowBlur=0;ctx!.stroke();
    }
    if(!reduce&&t>=95){
      const u=(t-95)/805,energy=Math.max(0,1-u);
      ctx!.globalAlpha=energy*.85;ctx!.strokeStyle="#ffd35a";ctx!.lineWidth=1.5;ctx!.beginPath();ctx!.arc(hit.x,hit.y,12+u*Math.min(w,h)*.45,0,Math.PI*2);ctx!.stroke();
      for(const p of particles){const x=hit.x+p.x*p.speed*u,y=hit.y+p.y*p.speed*u+u*u*35;ctx!.globalAlpha=energy**2;ctx!.strokeStyle="#fff0a4";ctx!.lineWidth=p.size;ctx!.beginPath();ctx!.moveTo(x,y);ctx!.lineTo(x-p.x*(5+10*energy),y-p.y*(5+10*energy));ctx!.stroke();}
    }
    ctx!.globalAlpha=1;ctx!.shadowBlur=0;
    raf=requestAnimationFrame(draw);
  }
  measure();window.addEventListener("resize",measure);window.visualViewport?.addEventListener("resize",measure);
  raf=requestAnimationFrame(draw);
  return ()=>{stopped=true;cancelAnimationFrame(raf);window.removeEventListener("resize",measure);window.visualViewport?.removeEventListener("resize",measure);ctx.clearRect(0,0,w,h);};
}
