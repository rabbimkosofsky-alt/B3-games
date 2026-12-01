'use strict';
// The side dock (teacher's screen): the Permissions panel and the Text panel sit in one column at the right,
// beside the lesson, instead of floating over it. The lesson gets the rest of the width. Drag the dock's edge
// (or use the arrow keys on it) to give the lesson more or less room; the width is remembered in this browser.
// Full screen keeps its own Permissions panel over the lesson (teacher-dashboard.js); the Text panel stays docked.
(function(){
  if(new URL(location.href).searchParams.has('room'))return;
  const KEY='cpDockWidth',MIN=280,MAX=560,STEP=20;
  const $=id=>document.getElementById(id);
  let width=340;
  try{const w=Number(localStorage.getItem(KEY));if(w)width=clamp(w)}catch{}
  function clamp(w){return Math.round(Math.min(MAX,Math.max(MIN,w,0)))}
  let dock=null,grip=null,lastKey='';

  function make(){
    if(dock)return;
    dock=document.createElement('aside');dock.id='cpDock';dock.className='cp-dock';dock.setAttribute('aria-label','Side panels');dock.hidden=true;
    grip=document.createElement('div');grip.className='cp-dock-grip';grip.tabIndex=0;grip.hidden=true;
    grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label','Width of the side panels');
    grip.setAttribute('aria-valuemin',MIN);grip.setAttribute('aria-valuemax',MAX);
    grip.title='Drag to give the lesson more or less room';
    document.body.append(dock,grip);
    setWidth(width,false);
    let drag=null;
    grip.addEventListener('pointerdown',event=>{if(event.button!==0)return;drag={id:event.pointerId};grip.setPointerCapture?.(event.pointerId);grip.classList.add('cp-dragging');event.preventDefault()});
    grip.addEventListener('pointermove',event=>{if(drag&&drag.id===event.pointerId)setWidth(innerWidth-16-event.clientX,true)});
    for(const type of ['pointerup','pointercancel'])grip.addEventListener(type,()=>{if(!drag)return;drag=null;grip.classList.remove('cp-dragging');save();resized()});
    grip.addEventListener('keydown',event=>{
      const d=event.key==='ArrowLeft'?STEP:event.key==='ArrowRight'?-STEP:0;
      if(event.key==='Home')setWidth(MAX,true);else if(event.key==='End')setWidth(MIN,true);else if(d)setWidth(width+d,true);else return;
      event.preventDefault();save();resized();
    });
  }
  function setWidth(w,live){
    width=clamp(w);document.body.style.setProperty('--cp-dock-w',width+'px');
    grip?.setAttribute('aria-valuenow',width);grip?.setAttribute('aria-valuetext',width+' pixels');
    if(live)resizedSoon();
  }
  function save(){try{localStorage.setItem(KEY,String(width))}catch{}}
  // The PDF, whiteboard and pointer layers measure the lesson again after its size changes.
  let timer=null;
  function resizedSoon(){clearTimeout(timer);timer=setTimeout(resized,80)}
  function resized(){window.dispatchEvent(new Event('resize'))}

  function sync(){
    if(!document.body?.classList.contains('teacher-view'))return;
    make();
    const side=$('cpStudentsDrawer'),text=$('cpTextPanel');
    // Permissions on top, the Text panel under it. Full screen moves Permissions over the lesson; it comes back here after.
    if(side&&!side.classList.contains('cp-drawer-overlay')&&side.parentNode!==dock)dock.prepend(side);
    if(text&&text.parentNode!==dock)dock.append(text);
    const permsOpen=!!side&&side.parentNode===dock&&!document.body.classList.contains('cp-drawer-closed');
    const textOpen=!!text&&!text.classList.contains('collapsed');
    // A folded Text panel alone takes no room: its title floats at the right and the lesson keeps the whole width.
    const open=(permsOpen||textOpen)&&innerWidth>=1000;
    dock.hidden=!(permsOpen||text);
    grip.hidden=!open;
    const key=open+'|'+dock.hidden;
    if(key===lastKey)return;
    lastKey=key;
    document.body.classList.toggle('cp-dock-open',open);
    setTimeout(resized,60);
  }
  window.ClassPointerDock={sync,width:()=>width,setWidth:w=>{setWidth(w,true);save()}};
  function start(){
    sync();
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
    // Panels are made and moved by other scripts; a light check catches those moves.
    setInterval(()=>{if(!document.hidden)sync()},500);
    window.addEventListener('resize',sync);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
