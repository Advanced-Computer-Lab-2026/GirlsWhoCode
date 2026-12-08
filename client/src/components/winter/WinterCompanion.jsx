import './companion.css';
import { createReaction } from './mochiReaction.js';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useWinterMotion } from './winterMotion';
import { makeCat, nearestSurface, clamp } from './companionEngine.js';
const frames = Array.from({length:16}, (_,i)=>`${import.meta.env.BASE_URL}winter/cat-${i}.png`);
const hatSrc = `${import.meta.env.BASE_URL}winter/cat-santa-hat.png`;
// Brim x/y in the 340 × 270 source sprites, rotation in degrees, and width as a percentage.
const hatFits = [
  [238, 153, 19, 41], [218, 102, -1, 48], [257, 67, 5, 46], [203, 131, -5, 46],
  [245, 138, -4, 45], [264, 123, 2, 41], [233, 154, 23, 46], [260, 83, 3, 44],
  [253, 99, 5, 41], [254, 103, 5, 41], [254, 103, 5, 41], [253, 103, 5, 41],
  [256, 106, 5, 41], [261, 102, 5, 41], [262, 102, 5, 41], [263, 102, 5, 41],
];
const modalSelector='[role="dialog"], [role="alertdialog"], dialog[open], [data-slot="dialog-content"], [data-slot="alert-dialog-content"]';
const workspaceControlSelector='a[href], button, input, select, textarea, summary, label[for], [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [role="option"]';
const inPagePopoverSelector='[role="menu"], [role="listbox"], [role="tooltip"], .guc-directory-filters-popover, .guc-directory-sort-menu, .scheduling-credit__popover, .scheduling-header-hours__popover';
function visible(el) { if(!el)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none'; }
const surfaceIds = new WeakMap();
let nextSurfaceId = 0;
function idFor(el) { if(!surfaceIds.has(el))surfaceIds.set(el,`ledge-${++nextSurfaceId}`);return surfaceIds.get(el); }
function environment(user) {
  const dock=document.querySelector('[data-winter-dock="desk"]');
  const w=window.innerWidth,h=window.innerHeight;
  if(visible(dock)) {
    const r=dock.getBoundingClientRect(), width=Math.min(r.width,w*.45), paper=document.querySelector('.winter-paper')?.getBoundingClientRect();
    const left=clamp(r.left-width*.25,width*.48,w-width*.48),right=Math.max(left,Math.min(w-width*.45,r.right+width*.55,paper&&paper.top<r.bottom&&paper.bottom>r.top?paper.left-width*.45:w));
    return {mode:'desk',width,surfaces:[{id:'desk',left,right,y:r.bottom-width*20/340}].filter(s=>s.y>width*.6&&s.y<=h)};
  }
  if(!user||!document.querySelector('.guc-shell-topbar, .guc-shell-content'))return null;
  const rail = document.querySelector('[data-assignment-cat-rail]')?.closest('.guc-shell-content');
  if (rail) {
    const { left, right, bottom } = rail.getBoundingClientRect();
    const railHeight = parseFloat(getComputedStyle(rail).paddingBottom);
    const railTop = bottom - railHeight;
    const width = Math.min(92, w * .27, h * .24);
    const safeLeft = Math.min(w - width / 2, Math.max(width / 2, left + width / 2));
    const safeRight = Math.max(safeLeft, Math.min(right, w) - width / 2);
    const floor = bottom - width * .08;
    const ledge = Math.max(railTop + width * .74, floor - width * .13);
    return {mode:'workspace', width, safeLeft, railTop, railBottom:bottom, surfaces:[
      {id:'assignment-floor', left:safeLeft, right:safeRight, y:floor},
      ...(ledge < floor - 3 ? [{id:'assignment-ledge', left:safeLeft, right:safeLeft + (safeRight-safeLeft)*.4, y:ledge}] : []),
    ]};
  }
  const width=w<600?90:136, margin=width*.48;
  const sidebar=document.querySelector('.guc-shell-sidebar')?.getBoundingClientRect();
  // Keep the whole cat inside the visible workspace, clear of the fixed rail.
  const safeLeft=Math.min(w-width*.5,Math.max(margin, (sidebar?.right ?? 0)+width*.5));
  const floorClearance=Math.min(24,Math.max(12,h*.025));
  const surfaces=[{id:'floor',left:safeLeft,right:Math.max(safeLeft,w-width*.5),y:h-floorClearance}];
  // Observable UI surfaces, not arbitrary fixed top-bar bounds. Clip to viewport.
  const nodes=document.querySelectorAll('.guc-shell-topbar, .guc-shell-content table, .guc-shell-content [data-slot="card"], .guc-shell-content .guc-student-table, .guc-shell-content .guc-card, .guc-shell-page > section, .guc-shell-page > article, .guc-shell-page > div');
  Array.from(nodes).slice(0,45).forEach(el=>{
    if(!visible(el))return;const r=el.getBoundingClientRect();
    const left=Math.max(safeLeft,r.left+margin),right=Math.min(w-width*.5,r.right-margin),y=el.classList.contains('guc-shell-topbar')?r.bottom:r.top;
    if(right-left<=width*.7)return;
    const id=idFor(el);
    const add=(id,y)=>{if(y>width*.8&&y<h-15&&!surfaces.some(s=>Math.abs(s.y-y)<5&&Math.abs(s.left-left)<10&&Math.abs(s.right-right)<10))surfaces.push({id,left,right,y});};
    add(id,y);
    // The lower border is another ledge; it helps build a reachable series of surfaces.
    if(!el.classList.contains('guc-shell-topbar')&&r.height>width*1.0)add(`${id}-lower`,r.bottom);
  });
  const protectedRoots = document.querySelectorAll('.coordinator-advising-details, [data-winter-protect-controls]');
  const protectedRects = Array.from(protectedRoots).filter(root => !root.classList.contains('teamup-workspace')).flatMap(root =>
    Array.from(root.querySelectorAll('.coordinator-student-nav-row, .guc-advisor-pagination, input, select, button, [data-winter-protect-controls] a[href], [role="region"], .ga-step-footer, .ga-next-actions, .ga-confirm-row'))
      .map(node => node.getBoundingClientRect())
      .filter(rect => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < h),
  );
  // Every workspace control stays clickable beneath the cat, on all stakeholder pages.
  const shell = document.querySelector('.guc-shell-content');
  const onScreen = nodes => Array.from(nodes).map(node => node.getBoundingClientRect())
    .filter(rect => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < h);
  const controlRects = shell ? onScreen(shell.querySelectorAll(workspaceControlSelector)) : [];
  // In-page popovers share the flattened workspace layer, so the body-level cat
  // would paint over them; the cat yields while it overlaps one.
  const popoverRects = shell ? onScreen(shell.querySelectorAll(inPagePopoverSelector)) : [];
  return {mode:'workspace',width,surfaces,safeLeft,protectedRects:[...protectedRects, ...controlRects],popoverRects, passive: [...protectedRoots].some(root => root.classList.contains('ga-page'))};
}
export default function WinterCompanion(){
  const {user}=useAuth();const {pathname}=useLocation();const [paused]=useWinterMotion();
  const node=useRef(null),visual=useRef(null),image=useRef(null),journeyNode=useRef(null),runtime=useRef(null),live=useRef({user,pathname,paused});
  useEffect(()=>{live.current={user,pathname,paused};},[user,pathname,paused]);
  useEffect(()=>{
    frames.forEach(src=>{const i=new Image();i.src=src;});
    // Warm the existing arrival artwork while the login scene is visible. Never await it.
    for(const name of ['room.webp','street.webp']){const i=new Image();i.src=`${import.meta.env.BASE_URL}winter/${name}`;}
    const el=node.current,sprite=visual.current,img=image.current,scene=journeyNode.current,engine=makeCat(),c=engine.c;
    let raf,last=0,measured=0,env=null,path='',frame=-1,clickTimer,drag=null,dirty=true,hiddenAt=0,blocked=false, suppressUntil=0, pending=null, journey=null;
    const reaction=createReaction();
    const onReaction=e=>{
      if(!live.current.user||live.current.paused||blocked||el.hidden||drag||journey||c.mode!=='workspace'||env?.passive||env?.railTop!=null||document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      if(reaction.start(e.detail?.kind,performance.now(),c.state))el.dataset.mochiReaction=e.detail.kind;
    };
    window.addEventListener('mochi:reaction',onReaction);
    const cancelReaction=()=>{reaction.cancel();delete el.dataset.mochiReaction;};
    const invalidate=()=>{dirty=true;};
    const arrival=()=>{
      if(live.current.paused||c.mode!=='desk'||el.hidden)return;
      pending={x:c.x,y:c.y,width:c.width,at:performance.now()};
      // The verified event fires before routing. Cover the handoff before a new
      // shell can paint, using the same room and the same persistent cat.
      scene.style.opacity='1';scene.style.setProperty('--winter-city-reveal','0');
      scene.style.setProperty('--winter-city-scroll','0%');scene.style.setProperty('--winter-city-zoom','0');scene.hidden=false;
      el.classList.add('winter-cat-travelling');
    };
    function finishJourney(){
      pending=null;journey=null;scene.hidden=true;scene.style.removeProperty('opacity');
      el.classList.remove('winter-cat-travelling');
      if(c.mode==='journey'){
        const floor=env?.mode==='workspace'&&env.surfaces[0];
        if(floor&&live.current.user){
          engine.place({mode:'workspace',width:env.width,x:clamp(c.x,floor.left,floor.right),y:floor.y,surface:floor.id},performance.now(),live.current.paused);
          paint();
        }else{c.mode='';}
        dirty=true;
      }
    }
    const keyboard=()=>{if(journey||pending)finishJourney();};
    const visibility=()=>{if(document.hidden){finishJourney();if(!hiddenAt)hiddenAt=performance.now();}dirty=true;};
    window.addEventListener('winter:cancel-arrival',finishJourney);window.addEventListener('winter:verified-arrival',arrival);window.addEventListener('keydown',keyboard,true);document.addEventListener('visibilitychange',visibility);

    const observer=new ResizeObserver(invalidate);observer.observe(document.documentElement);
    window.addEventListener('resize',invalidate);window.addEventListener('scroll',invalidate,true);
    function paint(){
      el.style.width=`${c.width}px`;
      el.style.transform=`translate3d(${c.x-c.width/2}px,${c.y-c.width*250/340}px,0)`;
      sprite.style.transform=`scaleX(${c.dir})`;
      const pose=reaction.frame(performance.now(),c.state);
      if(pose===null)delete el.dataset.mochiReaction;
      const shown=pose??c.frame;
      if(frame!==shown){
        frame=shown;
        img.src=frames[frame];
        const [x,y,angle,width]=hatFits[frame];
        sprite.style.setProperty('--hat-x', `${x / 340 * 100}%`);
        sprite.style.setProperty('--hat-y', `${y / 270 * 100}%`);
        sprite.style.setProperty('--hat-angle', `${angle}deg`);
        sprite.style.setProperty('--hat-width', `${width}%`);
      }
      el.dataset.behavior=c.state;
      el.dataset.place=c.mode;
      el.dataset.paused=String(live.current.paused);
      // Interactive companions yield over controls. The passive assignment companion cannot capture input.
      const left = c.x - c.width * .4;
      const right = c.x + c.width * .4;
      const top = c.y - c.width * .65;
      const overlapsControl = !env?.passive && env?.protectedRects?.some(rect =>
        left < rect.right && right > rect.left && top < rect.bottom && c.y > rect.top);
      el.toggleAttribute('data-advising-control-overlap', Boolean(overlapsControl));
      const underPopover = env?.popoverRects?.some(rect =>
        left < rect.right && right > rect.left && top < rect.bottom && c.y > rect.top);
      el.toggleAttribute('data-winter-under-popover', Boolean(underPopover));
    }
    function tick(now){
      raf=requestAnimationFrame(tick);if(now-last<25)return;const dt=Math.min((now-last)/1000,.05);last=now;
      const current=live.current;const routeChanged=path!==current.pathname;if(routeChanged||current.paused||document.hidden||drag||journey||window.matchMedia('(prefers-reduced-motion: reduce)').matches)cancelReaction();
      if(dirty||now-measured>350||path!==current.pathname){env=environment(current.user);measured=now;dirty=false;path=current.pathname;}
      blocked=env?.railTop == null && [...document.querySelectorAll(modalSelector)].some(visible);
      el.toggleAttribute('data-assignment-rail', env?.railTop != null);
      el.tabIndex = env?.railTop != null || env?.passive ? -1 : 0;
      if(pending&&(now-pending.at>6000||current.paused||document.hidden||blocked))finishJourney();
      if(journey&&(!current.user||current.paused||blocked||document.hidden||routeChanged||env?.railTop != null||env?.mode!=='workspace'||!env?.surfaces.length))finishJourney();
      if(!env?.surfaces.length||document.hidden||blocked){
        // Keep the last login pose through the short authenticated mount gap.
        if(pending&&!document.hidden&&!blocked&&!current.paused){el.hidden=false;return;}
        cancelReaction();el.hidden=true;if(!hiddenAt)hiddenAt=now;if(drag){drag=null;engine.rest(now);}return;}
      if(hiddenAt){const delta=Math.max(0,now-hiddenAt);if(c.state==='jump'&&c.start)c.start.time+=delta;c.until+=delta;hiddenAt=0;}
      el.hidden=false;
      if(pending&&env.railTop == null&&env.mode==='workspace'&&current.user&&!current.paused){journey={...pending,start:now};pending=null;scene.style.opacity='1';scene.style.setProperty('--winter-city-reveal','0');scene.style.setProperty('--winter-city-scroll','0%');scene.style.setProperty('--winter-city-zoom','0');scene.hidden=false;el.classList.add('winter-cat-travelling');}
      if(pending){paint();return;}
      if(journey){
        const t=now-journey.start, travel=clamp((t-650)/2000,0,1), jump=clamp(t/650,0,1);
        // Cut between the original illustrations near the jump apex.
        // A short dissolve avoids the prolonged double-exposure of both scenes.
        scene.style.setProperty('--winter-city-reveal',String(clamp((t-275)/100,0,1)));
        // A camera that accelerates into the walk and gently settles at arrival.
        const camera=travel*travel*(3-2*travel);
        scene.style.setProperty('--winter-city-scroll',`${camera*100}%`);
        // A gentle camera push toward the village before entering the workspace.
        const approach=clamp((t-700)/1500,0,1);
        scene.style.setProperty('--winter-city-zoom',String(approach*approach*(3-2*approach)*0.085));
        // The last part of the existing walk enters the actual workspace.
        // Fade the old scene and converge on the real floor in the same frames.
        const linear=clamp((t-2200)/450,0,1), reveal=linear*linear*(3-2*linear);
        const floor=env.surfaces[0];
        scene.style.opacity=String(1-reveal);
        c.mode='journey';
        const streetWidth=journey.width+(Math.min(innerWidth*.18,155)-journey.width)*jump;
        c.width=streetWidth+(env.width-streetWidth)*reveal;
        const startX=innerWidth*.20,ground=innerHeight*.89;
        const departure=jump*jump*(3-2*jump);
        const streetX=t<650?journey.x+(startX-journey.x)*departure:startX+innerWidth*.36*travel;
        const streetY=t<650?journey.y+(ground-journey.y)*departure-Math.sin(Math.PI*jump)*65:ground;
        c.x=streetX+(clamp(streetX,floor.left,floor.right)-streetX)*reveal;
        c.y=streetY+(floor.y-streetY)*reveal;
        c.dir=t<650&&startX<journey.x?-1:1;c.state=t<650?'jump':'walk';c.frame=t<220?3:t<500?5:t<650?6:8+Math.floor(innerWidth*.45*travel/Math.max(1,c.width*.48)*8)%8;
        paint();if(t>=2650){finishJourney();window.dispatchEvent(new Event('winter:arrival-complete'));}return;
      }
      if(c.mode!==env.mode){const first=env.surfaces[0];c.mode=env.mode;c.width=env.width;engine.place({x:env.mode==='desk'?clamp((first.left+first.right)/2,first.left,first.right):clamp(c.x||first.left,first.left,first.right),y:first.y,surface:first.id},now,env.mode==='desk');}
      c.width=env.width;
      if(routeChanged&&c.mode==='workspace'&&c.state!=='drag'&&!env.surfaces.some(s=>s.id===c.surface&&Math.abs(s.y-c.y)<15))engine.move(nearestSurface(env.surfaces,c),now);
      if(c.state!=='drag'){
        const surface=env.surfaces.find(s=>s.id===c.surface);
        if(c.target){const target=env.surfaces.find(s=>s.id===c.target.surface);if(!target){engine.move(nearestSurface(env.surfaces,c),now);}else{c.target.x=clamp(c.target.x,target.left,target.right);c.target.y=target.y;}}
        if(!['jump','walk'].includes(c.state)){if(!surface)engine.move(nearestSurface(env.surfaces,c),now);else{c.x=clamp(c.x,surface.left,surface.right);c.y=surface.y;}}
        else if(c.state==='walk'&&surface&&Math.abs(c.y-surface.y)>8)c.y=surface.y;
      }
      engine.step(now,dt,env.surfaces,current.paused);
      const catLeft=env.mode==='workspace'?env.safeLeft:c.width*.5;
      c.x=clamp(c.x,catLeft,Math.max(catLeft,innerWidth-c.width*.5));
      c.y = env.railTop != null
        ? clamp(c.y, env.railTop + c.width * 250 / 340, env.railBottom - c.width * .06)
        : clamp(c.y,c.width*.6,env.mode==='workspace'?innerHeight-Math.min(24,Math.max(12,innerHeight*.025)):innerHeight);
      paint();
    }
    const react=kind=>{if(!env?.surfaces.length||el.hidden)return;if(live.current.paused){if(kind==='away'||kind==='drop'){const p=kind==='away'?env.surfaces.flatMap(s=>[{x:s.left,y:s.y,surface:s.id},{x:s.right,y:s.y,surface:s.id}]).sort((a,b)=>Math.hypot(b.x-c.x,b.y-c.y)-Math.hypot(a.x-c.x,a.y-c.y))[0]:nearestSurface(env.surfaces,c);engine.place(p,performance.now());paint();}return;}engine.react(performance.now(),kind,env.surfaces);};
    runtime.current={skip:finishJourney,click(){if(performance.now()<suppressUntil)return;clearTimeout(clickTimer);clickTimer=setTimeout(()=>{react('pet');window.dispatchEvent(new Event('mochi:pet'));},230);},away(){clearTimeout(clickTimer);react('away');},hover(){react('curious');},down(e){if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:c.x,oy:c.y,moved:false};el.setPointerCapture(e.pointerId);},move(e){if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<7)return;if(!drag.moved){drag.moved=true;clearTimeout(clickTimer);el.setPointerCapture(e.pointerId);engine.react(performance.now(),'drag',env?.surfaces||[]);}c.x=clamp(drag.ox+dx,env?.mode==='workspace'?env.safeLeft:c.width*.5,Math.max(env?.mode==='workspace'?env.safeLeft:c.width*.5,innerWidth-c.width*.5));c.y=clamp(drag.oy+dy,c.width*.6,innerHeight);paint();},up(e){if(!drag||drag.id!==e.pointerId)return;const moved=drag.moved;drag=null;if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);if(moved){react('drop');suppressUntil=performance.now()+250;}}};
    raf=requestAnimationFrame(tick);
    return()=>{cancelReaction();window.removeEventListener('mochi:reaction',onReaction);cancelAnimationFrame(raf);clearTimeout(clickTimer);observer.disconnect();window.removeEventListener('resize',invalidate);window.removeEventListener('scroll',invalidate,true);window.removeEventListener('winter:cancel-arrival',finishJourney);window.removeEventListener('winter:verified-arrival',arrival);window.removeEventListener('keydown',keyboard,true);document.removeEventListener('visibilitychange',visibility);runtime.current=null;};
  },[]);
  if (typeof document === 'undefined' || !document.body) return null;
  return createPortal(<><button ref={journeyNode} hidden type="button" className="winter-companion-journey" onClick={()=>runtime.current?.skip()} aria-label="Skip arrival animation"><span>Skip</span></button><button ref={node} hidden type="button" className="winter-persistent-cat" aria-label="Pet the cat; double click or press Escape to move her away" onClick={()=>{runtime.current?.click();}} onDoubleClick={()=>runtime.current?.away()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();runtime.current?.away();}}} onPointerEnter={()=>runtime.current?.hover()} onPointerDown={e=>runtime.current?.down(e)} onPointerMove={e=>runtime.current?.move(e)} onPointerUp={e=>runtime.current?.up(e)} onPointerCancel={e=>runtime.current?.up(e)} onLostPointerCapture={e=>runtime.current?.up(e)}>
    <span ref={visual} className="winter-cat-visual">
      <img ref={image} src={frames[0]} alt="" draggable={false}/>
      <img className="winter-cat-hat" src={hatSrc} alt="" draggable={false}/>
    </span>
  </button></>,document.body);
}
