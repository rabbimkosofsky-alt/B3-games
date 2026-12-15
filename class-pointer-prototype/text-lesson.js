/* Text lessons in Class Pointer (screen part). Rules and the lesson page: text-lesson-core.js.
   Teacher: "Chumash / Mishna / Gemara" opens a text as the lesson (sent to the class like a webpage), with a Text panel:
   translation shown / blank lines / hidden, Change the lines, and the Select words permission (Nobody / Selected / Everyone,
   plus "Choose" one student). The teacher types translations into the blank lines during class; the class sees them.
   Students: tap words when allowed; everyone sees each student's words in that student's color.
   The teacher is authoritative: a student's words are checked on receipt, as for pointers and drawings. */
(function(){
  'use strict';
  const B=window.ClassPointerBridge,T=window.ClassPointerTextCore;
  if(!B||!T)return;
  const $=id=>document.getElementById(id);
  const isTeacher=!!B.isTeacher;
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  const stage=()=>$('stage');
  const frame=()=>stage()?.querySelector('iframe.lesson-webpage')||null;
  const inner=()=>{try{return frame()?.contentDocument||null}catch{return null}};
  const keyOf=m=>m?.studentId?String(m.studentId):m?.name?'name:'+String(m.name).toLocaleLowerCase():null;

  // ---------- shared: paint the lesson page (words in each student's color, filled-in translations) ----------
  let view={id:null,on:false,fills:{},words:[],canPick:false,turn:false};
  // Other parts that work on the text (text-questions.js: questions the teacher makes during class) hook in here:
  // {clickable(hit), click(hit), paint(doc), fromTeacher(message), fromStudent(member,message), studentJoined(member), lessonChanged(info)}.
  const hooks=[];
  function paint(){
    // While the page is being made again (new lines, new view) it may not have a head yet: paint once it is there.
    const doc=inner();if(!doc||!doc.head||!doc.body||!view.on)return;
    if(!doc.getElementById('cp-text-style')){
      const st=doc.createElement('style');st.id='cp-text-style';
      st.textContent='.w.cp-hover{background-image:linear-gradient(#33415533,#33415533);box-shadow:0 0 0 2px #64748b88}.cp-picked{border-radius:5px}'
        +'td.fill.cp-hover{background:#eff6ff;box-shadow:inset 0 0 0 2px #93c5fd}.cp-splitting .w:first-child{text-decoration:underline dotted #94a3b8}';
      doc.head.appendChild(st);
    }
    for(const w of doc.querySelectorAll('.w.cp-picked')){w.classList.remove('cp-picked');w.style.backgroundColor='';w.title=''}
    for(const entry of view.words)for(const id of entry.ids){
      const w=doc.querySelector('.w[data-w="'+id+'"]');if(!w)continue;
      w.classList.add('cp-picked');w.style.backgroundColor=hexA(entry.color,.35);w.title=entry.name||'';
    }
    for(const td of doc.querySelectorAll('td.fill[data-fill]'))if(td!==editingCell)td.textContent=view.fills[td.dataset.fill]||'';
    doc.body.classList.toggle('cp-splitting',isTeacher&&splitting);
    for(const h of hooks)try{h.paint?.(doc)}catch(error){console.error(error)}
  }
  const hexA=(hex,a)=>{const m=/^#([0-9a-f]{6})$/i.exec(hex||'');if(!m)return 'rgba(250,204,21,'+a+')';const n=parseInt(m[1],16);return 'rgba('+(n>>16)+','+((n>>8)&255)+','+(n&255)+','+a+')'};
  // The lesson page is re-made by pdf-mode.js when it opens or a student joins: paint again when its frame appears.
  let lastFrame=null;
  new MutationObserver(()=>{const f=frame();if(f&&f!==lastFrame){lastFrame=f;f.addEventListener('load',()=>setTimeout(paint,30));setTimeout(paint,60)}})
    .observe(document.documentElement,{childList:true,subtree:true});

  // What is under the mouse in the lesson page (it is a still copy: clicks are looked up, as pdf-mode.js does for links).
  function at(event){
    const f=frame(),doc=inner();if(!f||!doc||!f.offsetWidth)return null;
    const r=f.getBoundingClientRect(),k=r.width/f.offsetWidth;if(!k)return null;
    const x=(event.clientX-r.left)/k,y=(event.clientY-r.top)/k;if(x<0||y<0||x>f.offsetWidth||y>f.offsetHeight)return null;
    const node=doc.elementFromPoint(x,y);
    return {word:node?.closest?.('.w')||null,fill:node?.closest?.('td.fill[data-fill]')||null,rect:r,k};
  }
  // Hover box and hand cursor, only where a click does something.
  let hovered=null;
  function setHover(node){if(hovered!==node){hovered?.classList.remove('cp-hover');hovered=node;hovered?.classList.add('cp-hover')}const c=stage()?.querySelector('.pdf-content')||stage();if(c)c.style.cursor=node?'pointer':''}
  function clickable(hit){
    if(!hit||!view.on)return null;
    for(const h of hooks){const n=h.clickable?.(hit);if(n)return n}
    if(isTeacher){if((splitting||pickPart)&&hit.word)return hit.word;if(lesson?.translation==='fill'&&hit.fill&&B.navigating())return hit.fill;return null}
    return view.canPick&&hit.word?hit.word:null;
  }
  let down=null;
  // The line between the Hebrew and the English: the teacher drags it (with the ↖ arrow) to give one side more room.
  function nearLine(event){
    if(!isTeacher||!view.on||!lesson||lesson.translation==='hidden'||!B.navigating())return null;
    const hit=at(event),doc=inner(),grid=doc?.querySelector('.grid'),he=grid?.querySelector('td.he');if(!hit||!he)return null;
    const g=grid.getBoundingClientRect(),line=he.getBoundingClientRect().left,y=(event.clientY-hit.rect.top)/hit.k,x=(event.clientX-hit.rect.left)/hit.k;
    if(y<g.top||y>g.bottom||Math.abs(x-line)>8)return null;
    return {hit,g};
  }
  let colDrag=null;
  function moveColDrag(event){
    const {hit,g,guide}=colDrag,x=(event.clientX-hit.rect.left)/hit.k;
    const [lo,hi]=T.LOOK_LIMITS.heShare,share=Math.min(hi,Math.max(lo,Math.round((g.right-x)/g.width*50)*2));
    colDrag.share=share;
    guide.style.left=(hit.rect.left+(g.right-g.width*share/100)*hit.k)+'px';
    guide.dataset.share=share+'% Hebrew';
  }
  document.addEventListener('pointerdown',event=>{
    if(!stage()?.contains(event.target))return;
    const near=nearLine(event);if(!near)return;
    event.preventDefault();event.stopImmediatePropagation();down=null;
    const guide=el('div','cp-col-guide');const top=near.hit.rect.top+near.g.top*near.hit.k;
    Object.assign(guide.style,{top:top+'px',height:(near.g.height*near.hit.k)+'px'});document.body.appendChild(guide);
    colDrag={...near,guide,share:null};moveColDrag(event);
  },true);
  document.addEventListener('pointermove',event=>{if(colDrag){event.stopImmediatePropagation();moveColDrag(event)}},true);
  document.addEventListener('pointerup',event=>{
    if(!colDrag)return;event.stopImmediatePropagation();
    const {guide,share}=colDrag;colDrag=null;guide.remove();
    if(share&&share!==T.cleanLook(lesson.look).heShare)setLook('heShare',share);
  },true);
  // The text on the canvas: the teacher drags it by its title (move) or by its left or right edge (narrower or wider),
  // with the ↖ arrow. Where it was put is part of the view (look.pos, look.width): every screen gets the same page,
  // and the drawings stay.
  function nearCard(event){
    if(!isTeacher||!view.on||!lesson||!B.navigating()||splitting)return null;
    const hit=at(event),doc=inner(),page=doc?.querySelector('.page'),sub=doc?.querySelector('.page .sub');if(!hit||!page)return null;
    const p=page.getBoundingClientRect(),x=(event.clientX-hit.rect.left)/hit.k,y=(event.clientY-hit.rect.top)/hit.k;
    if(y<p.top||y>p.bottom||x<p.left-6||x>p.right+6)return null;
    if(Math.abs(x-p.right)<=10||Math.abs(x-p.left)<=10)return {kind:'resize',side:Math.abs(x-p.right)<=10?'right':'left',hit,p,x,y};
    const headEnd=(sub?sub.getBoundingClientRect().bottom:p.top+90)+14;
    return y<=headEnd?{kind:'move',hit,p,x,y}:null;
  }
  let cardDrag=null;
  function moveCardDrag(event){
    const d=cardDrag,x=(event.clientX-d.hit.rect.left)/d.hit.k,y=(event.clientY-d.hit.rect.top)/d.hit.k,k=d.hit.k;
    let left=d.p.left,top=d.p.top,width=d.p.width;
    if(d.kind==='move'){left=Math.max(0,Math.min(1000-width,d.p.left+x-d.x));top=Math.max(0,Math.min(T.CANVAS_H-200,d.p.top+y-d.y))}
    else if(d.side==='right')width=Math.max(T.LOOK_LIMITS.width[0]-88,Math.min(1000-left,d.p.width+x-d.x));
    else{const right=d.p.right;left=Math.max(0,Math.min(right-(T.LOOK_LIMITS.width[0]-88),d.p.left+x-d.x));width=right-left}
    Object.assign(d.box,{left,top,width});
    Object.assign(d.outline.style,{left:(d.hit.rect.left+left*k)+'px',top:(d.hit.rect.top+top*k)+'px',width:(width*k)+'px',height:(d.p.height*k)+'px'});
  }
  document.addEventListener('pointerdown',event=>{
    if(!stage()?.contains(event.target))return;
    const near=nearCard(event);if(!near)return;
    event.preventDefault();event.stopImmediatePropagation();down=null;
    const outline=el('div','cp-card-outline');document.body.appendChild(outline);
    cardDrag={...near,outline,box:{left:near.p.left,top:near.p.top,width:near.p.width}};moveCardDrag(event);
  },true);
  document.addEventListener('pointermove',event=>{if(cardDrag){event.stopImmediatePropagation();moveCardDrag(event)}},true);
  document.addEventListener('pointerup',event=>{
    if(!cardDrag)return;event.stopImmediatePropagation();
    const d=cardDrag;cardDrag=null;d.outline.remove();
    const moved=Math.abs(d.box.left-d.p.left)>3||Math.abs(d.box.top-d.p.top)>3,resized=Math.abs(d.box.width-d.p.width)>3;
    if(!moved&&!resized)return;
    const width=Math.round(d.box.width)+88;
    lesson.look=T.cleanLook({...lesson.look,width});
    setLook('pos',{x:Math.round(d.box.left),y:Math.round(d.box.top)},{keepMarks:true});
    B.status(moved?'The text is where you put it; the drawings stay.':'The text is '+(resized&&d.box.width>d.p.width?'wider':'narrower')+' now; the drawings stay.');
  },true);
  document.addEventListener('pointermove',event=>{
    if(colDrag||cardDrag)return;if(!view.on||!stage()?.contains(event.target))return setHover(null);
    const card=nearCard(event);
    if(card){setHover(null);const c=stage()?.querySelector('.pdf-content')||stage();if(c)c.style.cursor=card.kind==='move'?'move':'ew-resize';return}
    if(nearLine(event)){setHover(null);const c=stage()?.querySelector('.pdf-content')||stage();if(c)c.style.cursor='col-resize';return}
    setHover(clickable(at(event)));
  },true);
  document.addEventListener('pointerdown',event=>{if(view.on&&stage()?.contains(event.target))down={x:event.clientX,y:event.clientY}},true);
  document.addEventListener('pointerup',event=>{
    const d=down;down=null;if(!d||!view.on||Math.hypot(event.clientX-d.x,event.clientY-d.y)>=6||!stage()?.contains(event.target))return;
    const hit=at(event),target=clickable(hit);if(!target)return;
    for(const h of hooks)if(h.click?.(hit))return;
    if(isTeacher){if(pickPart&&hit.word)return pickPartWord(hit.word.dataset.w);if(splitting&&hit.word)return splitAt(hit.word.dataset.w);if(hit.fill)return editFill(hit.fill,hit)}
    else pickWord(target.dataset.w);
  },true);

  // ---------- student ----------
  let mine=new Set();
  function pickWord(id){
    mine.has(id)?mine.delete(id):mine.add(id);
    const me=view.words.find(w=>w.mine);
    if(me)me.ids=[...mine];else view.words.push({mine:true,ids:[...mine],color:B.ownColor(),name:'You'});
    paint();
    B.sendTeacher({type:'text-words',id:view.id,ids:[...mine]});
  }
  function fromTeacher(message){
    if(typeof message?.type==='string'&&message.type.startsWith('text-q-')){if(!isTeacher)for(const h of hooks)if(h.fromTeacher?.(message))break;return true}
    if(!message||message.type!=='text-state')return false;
    if(isTeacher)return true;
    view={id:message.id||null,on:message.on===true,fills:T.cleanFills(message.fills),canPick:message.canPick===true,turn:message.turn===true,
      words:(Array.isArray(message.words)?message.words:[]).filter(w=>w&&Array.isArray(w.ids)).map(w=>({ids:w.ids.map(String).slice(0,T.LIMITS.wordsPerStudent),color:String(w.color||''),name:String(w.name||'').slice(0,40),mine:w.mine===true}))};
    mine=new Set(view.words.find(w=>w.mine)?.ids||[]);
    if(!view.canPick)setHover(null);
    showStudentNote();paint();for(const h of hooks)h.viewChanged?.(view);return true;
  }
  function showStudentNote(){
    let note=$('cpTextNote');
    if(!view.on||(!view.canPick&&!view.turn)){note?.remove();return}
    if(!note){note=el('div','cp-text-note');note.id='cpTextNote';note.setAttribute('role','status');document.body.appendChild(note)}
    note.textContent=view.turn?'Your teacher chose you: tap the words in the text. Tap a word again to take it back.':'You may choose words: tap them in the text.';
  }

  // ---------- teacher ----------
  let lesson=null,splitting=false,editingCell=null,perm={policy:'nobody',selected:[],turn:null};
  const chosen=new Map(); // key -> ids
  if(isTeacher)init();
  function init(){
    // The card in "What are you teaching from?" (teacher-dashboard.js) clicks this hidden button.
    const chumashOnly=(T.SHOWN_KINDS||[]).join()==='chumash';
    const open=el('button',null,chumashOnly?'📜 Chumash':'📜 Chumash / Mishna / Gemara');open.id='openTextLesson';open.type='button';open.hidden=true;
    open.title=chumashOnly?'Open a Chumash text with its translation as the lesson':'Open a Chumash, Mishna or Gemara text with its translation as the lesson';
    open.addEventListener('click',()=>void chooseText());
    ($('openWebpage')?.parentNode||document.body).appendChild(open);
    document.addEventListener('classpointer:lesson-opened',event=>{
      const given=event.detail?.given;
      if(given?.textLessonId&&lesson&&given.textLessonId===lesson.id){view.on=true;view.id=lesson.id;renderPanel();publish()}
      else if(lesson)stop();
    });
    document.addEventListener('classpointer:roster',()=>{if(lesson)renderPanel()});
    // The page is gone: the text was closed. Not while it is only set aside (Student Screens): Resume presenting brings
    // the same text back, and its questions and answers are kept meanwhile.
    setInterval(()=>{if(lesson&&view.on&&!frame()&&!window.ClassPointerPdf?.hasHeld?.())stop()},1500);
  }
  function notifyLesson(){const info=lessonInfo();for(const h of hooks)try{h.lessonChanged?.(info)}catch(error){console.error(error)}}
  function lessonInfo(){return lesson?{key:lesson.key,kind:lesson.kind,title:lesson.title,heTitle:lesson.heTitle,segments:lesson.segments,choice:lesson.choice||null,translation:lesson.translation,
    rows:lesson.segments.flatMap((s,i)=>T.textRows(s.he,lesson.kind,lesson.splits[i]).map(([a,b])=>{const ids=[];for(let k=a;k<=b;k++)ids.push(T.wordId(i,k));return ids})),order:T.allIds?T.allIds(lesson):lesson.segments.flatMap((s,i)=>T.words(s.he).map((_,k)=>T.wordId(i,k)))}:null}
  function stop(){const had=!!lesson;lesson=null;view={id:null,on:false,fills:{},words:[]};splitting=false;panelView='main';chosen.clear();perm.turn=null;$('cpTextPanel')?.remove();$('cpWordsPerm')?.remove();document.body.classList.remove('cp-text-on');window.ClassPointerDock?.sync?.();setHover(null);publish(true);if(had)notifyLesson()}
  async function fetchVersion(ref,lang,titles){
    let last=null;
    for(const title of titles){
      try{
        const res=await fetch(T.apiUrl(ref,lang,title),{credentials:'omit'});
        if(!res.ok){last=Error('Sefaria answered '+res.status);continue}
        const j=await res.json(),v=j.versions?.[0];if(v)return v;
      }catch(error){last=error}
    }
    if(lang==='english')return null;
    throw last||Error('The text could not be loaded.');
  }
  async function chooseText(){
    const d=dialog();d.showModal();
    window.ClassPointerDailySets?.fillPicker?.(d.querySelector('select[name=dset]'));
  }
  let dlg=null;
  function dialog(){
    if(dlg)return dlg;
    dlg=el('dialog','cp-text-dialog');dlg.setAttribute('aria-labelledby','cpTextTitle');
    const shown=Object.entries(T.KIND_NAMES).filter(([kind])=>(T.SHOWN_KINDS||[kind]).includes(kind)),one=shown.length===1;
    const groups=one?T.BOOKS.filter(b=>b.kind===shown[0][0]).map(b=>'<option value="'+b.key+'">'+b.name+' · '+b.he+'</option>').join(''):shown.map(([kind,label])=>'<optgroup label="'+label+'">'+T.BOOKS.filter(b=>b.kind===kind).map(b=>'<option value="'+b.key+'">'+b.name+' · '+b.he+'</option>').join('')+'</optgroup>').join('');
    dlg.innerHTML='<h2 id="cpTextTitle">Open a text</h2><form method="dialog" class="cp-text-form">'
      +'<label>'+(one&&shown[0][0]==='chumash'?'Sefer':'Sefer or masechta')+' <select name="book">'+groups+'</select></label>'
      +'<div class="cp-text-row" data-for="perek"><label>Perek <input name="chapter" type="number" min="1" value="1" required></label>'
      +'<label>From <input name="from" type="number" min="1" placeholder="start"></label><label>To <input name="to" type="number" min="1" placeholder="end"></label></div>'
      +'<div class="cp-text-row" data-for="daf" hidden><label>Daf and amud <input name="daf" placeholder="e.g. 21a" pattern="[0-9]{1,3}[abAB]"></label></div>'
      +'<fieldset><legend>Translation</legend>'+Object.entries(T.TRANSLATION).map(([k,v],i)=>'<label class="cp-text-pill"><input type="radio" name="tr" value="'+k+'"'+(k==='hidden'?' checked':'')+'> '+v+'</label>').join('')+'</fieldset>'
      +'<label class="cp-daily-pick" hidden>Daily set <select name="dset"><option value="">None</option></select><small>Its questions come ready to ask with the text.</small></label>'
      +'<p class="helper">The text comes from Sefaria with its translation. It is laid out as a table, one row per phrase; you can change where the lines break after it opens.</p>'
      +'<p class="cp-text-error" role="alert" hidden></p>'
      +'<div class="controls"><button type="submit" value="open" class="primary">Open for the class</button><button type="submit" value="cancel" formnovalidate>Cancel</button></div></form>';
    document.body.appendChild(dlg);
    const form=dlg.querySelector('form'),sync=()=>{const b=T.book(form.book.value),g=b?.kind==='gemara';
      dlg.querySelector('[data-for=perek]').hidden=g;dlg.querySelector('[data-for=daf]').hidden=!g;form.chapter.required=!g;form.daf.required=g;form.chapter.max=b?.chapters||''};
    form.book.addEventListener('change',sync);sync();
    form.addEventListener('submit',event=>{
      if(event.submitter?.value!=='open')return;
      event.preventDefault();
      const choice={book:form.book.value,chapter:form.chapter.value,from:form.from.value,to:form.to.value,daf:form.daf.value.toLowerCase()};
      const info=T.refFor(choice),err=dlg.querySelector('.cp-text-error');
      if(!info){err.textContent='Check the perek, pesukim or daf.';err.hidden=false;return}
      err.hidden=true;form.querySelector('.primary').disabled=true;
      const dset=form.dset?.value||'';
      openLesson(info,form.tr.value,{choice}).then(()=>{dlg.close();if(dset)window.ClassPointerDailySets?.apply?.(dset)}).catch(error=>{err.textContent=error.message||'The text could not be opened.';err.hidden=false})
        .finally(()=>{form.querySelector('.primary').disabled=false});
    });
    return dlg;
  }
  // saved: a text lesson from My files (already checked: T.cleanLessonFile) with its lines, pages, look and questions.
  async function openLesson(info,translation,{choice=null,saved=null,file=null}={}){
    // The text takes the whiteboard's place: keep what is on the board first.
    const go=await window.ClassPointerPdf?.keepBoardFirst?.('This whiteboard could not be saved to My files. If you load the text, what is on the board will be lost. Load the text anyway?');
    if(go===false)throw Error('The whiteboard is still open. Save it with 💾 Save, then load the text.');
    B.status('Loading '+info.title+' from Sefaria…');
    const [he,en]=await Promise.all([fetchVersion(info.ref,'hebrew',[info.book.heV]),fetchVersion(info.ref,'english',info.book.enV)]);
    const text=T.fromSefaria(info,he,en);
    if(!text.segments.length)throw Error('That text has nothing in it. Check the perek or pesukim.');
    lesson={key:Math.random().toString(36).slice(2),id:Math.random().toString(36).slice(2),title:info.title,heTitle:info.heTitle,kind:info.kind,book:info.book.key,chapter:info.chapter||null,daf:info.daf||null,layout:saved?.layout||'text',pages:saved?saved.pages.map(p=>({...p})):[],segments:text.segments,credits:text.credits,translation,splits:saved?{...saved.splits}:{},fills:saved?{...saved.fills}:{},choice:T.cleanChoice(choice),fileId:file?.id||null,fileName:file?.name||null,
      look:saved?T.cleanLook(saved.look):savedLook(),fontBase:new URL('fonts/',location.href).href};
    chosen.clear();perm.turn=null;splitting=false;taitchQueue=[];pageMarks.clear();pickPart=null;
    await show();
    notifyLesson();
    if(saved)for(const h of hooks)try{h.loadQuestions?.(saved.questions)}catch(error){console.error(error)}
    if(file)B.status(info.title+' is open from My files'+(saved.questions.length?', with its questions ready to ask in Questions for the class':'')+'. Only you see it until Show to students.');
  }
  // (Re)open the page for the class: after a change of translation mode or lines. Drawings on it start fresh.
  let shownId=null;
  async function show({keepMarks=false}={}){
    if(!lesson)return;
    // Moving or resizing the text keeps the drawings: they are put back once the page is made again.
    const marks=keepMarks?(B.highlights?.()||[]).map(m=>({...m})):null;
    // A new text opens private (only the teacher sees it) until Show to students. The same text made again (a new view,
    // translation or lines) stays shown if the class was already seeing it.
    const P=window.ClassPointerPdf,again=!!lesson.id&&lesson.id===shownId&&!!P?.isBoardShared?.();
    if(again)P.shareNextBoard?.();
    lesson.id=Math.random().toString(36).slice(2);shownId=lesson.id;
    await P.openHtml(T.lessonHtml(lesson),lesson.title,{label:'text',textLessonId:lesson.id,
      status:(again?'':'Only you can see the text until you press Show to students. ')+(lesson.translation==='fill'?'Text open. With the ↖ arrow, click a blank line to type its translation; the class sees it.':'Text open. Point and draw as on any lesson. The Text panel has the translation and who may choose words.')});
    if(marks?.length)B.restoreMarks?.(marks);
  }
  // ---- filled-in translations ----
  function editFill(td,hit){
    const key=td.dataset.fill;editingCell=td;
    const r=td.getBoundingClientRect(),k=hit.k,fr=hit.rect;
    const input=el('input','cp-text-fill');input.dir='auto';input.value=lesson.fills[key]||'';input.maxLength=300;input.setAttribute('aria-label','Translation for this line');
    Object.assign(input.style,{left:(fr.left+r.left*k)+'px',top:(fr.top+r.top*k)+'px',width:Math.max(160,r.width*k)+'px',height:Math.max(30,r.height*k)+'px',fontSize:Math.max(12,22*k)+'px'});
    document.body.appendChild(input);input.focus();input.select();
    const done=()=>{input.remove();editingCell=null;paint()};
    input.addEventListener('input',()=>{setFill(key,input.value);td.textContent=input.value});
    input.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();done()}
      if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();done();const cells=[...(inner()?.querySelectorAll('td.fill[data-fill]')||[])],next=cells[cells.indexOf(td)+(e.shiftKey?-1:1)];if(next){const r2=at({clientX:fr.left+(next.getBoundingClientRect().left+4)*k,clientY:fr.top+(next.getBoundingClientRect().top+4)*k});if(r2)editFill(next,r2)}}
    });
    input.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==input&&input.isConnected)done()},0));
  }
  // ---- keep the lesson in My files (saved-work.js): the text, its lines, pages, look and questions ----
  // The first save asks for a name; after that Save changes replaces the same file. Nothing about students is saved.
  async function saveLesson(){
    const store=window.FTTSavedWork?.store;
    if(!store?.saveText){B.status('My files is not ready on this page yet. Try again in a moment.');return}
    if(!lesson.choice){B.status('This text cannot be saved: open it again with Change text.');return}
    let name=lesson.fileName;
    if(!lesson.fileId){name=await askName(lesson.heTitle||lesson.title);if(!name)return}
    const questions=hooks.flatMap(h=>{try{return h.savedQuestions?.()||[]}catch{return []}});
    const kept=lesson;
    B.status('Saving '+name+' to My files…');
    try{
      const id=await store.saveText({id:kept.fileId||undefined,name,data:T.lessonFile(kept,questions)});
      kept.fileId=id;kept.fileName=name;
      try{window.dispatchEvent(new CustomEvent('ftt-myfiles-changed',{detail:{from:'text'}}))}catch{}
      if(lesson===kept)renderPanel();
      B.status('Saved in My files: '+name+(questions.length?', with '+questions.length+' question'+(questions.length===1?'':'s'):'')+'.');
    }catch(error){B.status('The text lesson could not be saved: '+(window.FTTSavedWorkCore?.errorText?.(error,true)||error.message||error))}
  }
  function askName(suggested){
    return new Promise(resolve=>{
      const d=el('dialog','cp-text-dialog cp-save-dialog');d.setAttribute('aria-labelledby','cpSaveTitle');
      d.innerHTML='<h2 id="cpSaveTitle">Save to My files</h2><form method="dialog" class="cp-text-form">'
        +'<label>Name <input name="name" maxlength="60" required></label>'
        +'<p class="helper">Keeps the text with your lines, pages and the questions in Questions for the class. Open it from My files to teach it, or to use it again.</p>'
        +'<div class="controls"><button type="submit" value="save" class="primary">Save</button><button type="submit" value="cancel" formnovalidate>Cancel</button></div></form>';
      document.body.appendChild(d);
      const input=d.querySelector('input');input.value=suggested||'';
      d.addEventListener('close',()=>{const v=d.returnValue==='save'?window.FTTSavedWorkCore?.cleanName?.(input.value)??input.value.trim():'';d.remove();resolve(v||null)});
      d.showModal();input.select();
    });
  }
  // ---- pages: part of the text on a page of its own ----
  // The teacher taps the first and the last word of a part; it becomes a page with just those lines (the same word ids,
  // so words and questions work there too). Each page keeps its own drawings; the class sees the page the teacher is on.
  let pickPart=null;const pageMarks=new Map();
  const pageKey=id=>id||'whole';
  function paintPick(){
    const doc=inner();if(!doc)return;
    if(!doc.getElementById('cp-part-style')){const st=doc.createElement('style');st.id='cp-part-style';st.textContent='.w.cp-part-anchor{outline:3px dashed #2f7d4f;outline-offset:2px;border-radius:5px}';doc.head.appendChild(st)}
    for(const w of doc.querySelectorAll('.w.cp-part-anchor'))w.classList.remove('cp-part-anchor');
    if(pickPart?.anchor)doc.querySelector('.w[data-w="'+pickPart.anchor+'"]')?.classList.add('cp-part-anchor');
  }
  function pickPartWord(id){
    if(!pickPart)return;
    if(!pickPart.anchor){pickPart.anchor=id;paintPick();B.status('Now tap the last word of the part.');return}
    const part=T.cleanPart({a:pickPart.anchor,b:id});pickPart=null;paintPick();if(!part)return;
    lesson.pages=lesson.pages||[];
    const [as]=part.a.split(':').map(Number),[bs]=part.b.split(':').map(Number),na=lesson.segments[as]?.n,nb=lesson.segments[bs]?.n;
    const label=lesson.kind==='gemara'?'':' · '+(na===nb?T.hebNum(na):T.hebNum(na)+'–'+T.hebNum(nb));
    const page={id:Math.random().toString(36).slice(2,8),name:'Part '+(lesson.pages.length+1)+label,part};
    lesson.pages.push(page);
    void switchPage(page.id);
  }
  async function switchPage(id){
    if(!lesson)return;
    pageMarks.set(pageKey(lesson.page),(B.highlights?.()||[]).map(m=>({...m})));
    lesson.page=id&&lesson.pages?.some(p=>p.id===id)?id:null;
    lesson.part=lesson.page?lesson.pages.find(p=>p.id===lesson.page).part:null;lesson.partLabel=lesson.page?lesson.pages.find(p=>p.id===lesson.page).name:null;
    await show();
    const back=pageMarks.get(pageKey(lesson.page));if(back?.length)B.restoreMarks?.(back);
    renderPanel();B.status(lesson.page?lesson.pages.find(p=>p.id===lesson.page).name+': the class sees this page.':'The whole text.');
  }
  function removePage(id){
    if(!lesson?.pages)return;
    lesson.pages=lesson.pages.filter(p=>p.id!==id);pageMarks.delete(id);
    if(lesson.page===id)void switchPage(null);else renderPanel();
  }
  function pagesHtml(){
    if(!lesson)return '';
    const pages=lesson.pages||[],cur=lesson.page||null;
    return '<div class="cp-text-place cp-text-pages"><span>Pages</span><div class="cp-pages">'
      +'<button type="button" data-page="whole" class="'+(cur?'':'on')+'" aria-pressed="'+!cur+'">Whole text</button>'
      +pages.map(p=>'<span class="cp-page"><button type="button" data-page="'+p.id+'" class="'+(cur===p.id?'on':'')+'" aria-pressed="'+(cur===p.id)+'">'+escapeHtml(p.name)+'</button><button type="button" data-page-del="'+p.id+'" class="cp-page-x" aria-label="Remove '+escapeHtml(p.name)+'">✕</button></span>').join('')
      +'</div><button type="button" data-a="page-new" class="cp-page-new'+(pickPart?' on':'')+'">'+(pickPart?'Tap the first word, then the last… (press again to stop)':'＋ New page from part of the text')+'</button></div>';
  }
  let fillTimer=null;
  function setFill(key,value){const v=T.cleanFill(value);if(v)lesson.fills[key]=v;else delete lesson.fills[key];view.fills={...lesson.fills};clearTimeout(fillTimer);fillTimer=setTimeout(()=>publish(),150)}
  // ---- change the lines ----
  function splitAt(id){
    const [seg,wi]=id.split(':').map(Number),s=lesson.segments[seg];if(!s)return;
    const before=T.textRows(s.he,lesson.kind,lesson.splits[seg]);
    lesson.splits[seg]=T.toggleSplit(s.he,lesson.kind,lesson.splits[seg],wi);
    lesson.fills=T.remapFills(lesson.fills,seg,before,T.textRows(s.he,lesson.kind,lesson.splits[seg]));
    void show().then(()=>{splitting=true;renderPanel();paint()});
  }
  // ---- choosing words ----
  function fromStudent(member,message){
    if(typeof message?.type==='string'&&message.type.startsWith('text-q-')){for(const h of hooks)if(h.fromStudent?.(member,message))break;return true}
    if(message?.type!=='text-words')return false;
    if(!lesson||!view.on||message.id!==lesson.id)return true;
    const key=keyOf(member);
    if(!T.mayChooseWords(perm,key)){publishTo(member);return true}
    const ids=T.cleanWords(message.ids,lesson);
    if(ids.length)chosen.set(key,ids);else chosen.delete(key);
    publish();renderPanel();return true;
  }
  const students=()=>[...B.members().values()].filter(m=>m.admitted);
  function wordsList(forKey){
    const byKey=new Map(students().map(m=>[keyOf(m),m]));
    return [...chosen.entries()].map(([key,ids])=>{const m=byKey.get(key);return {ids,color:m?.color||'#facc15',name:m?.name||'',mine:key===forKey}});
  }
  function stateFor(member){
    const key=keyOf(member);
    return {type:'text-state',id:view.on?lesson?.id:null,on:!!(lesson&&view.on),fills:lesson?.fills||{},words:lesson?wordsList(key):[],canPick:!!lesson&&T.mayChooseWords(perm,key),turn:!!lesson&&perm.turn===key};
  }
  function publishTo(member){try{B.send(member.connection,stateFor(member))}catch{}}
  function publish(off=false){
    for(const m of students())publishTo(m);
    if(!off){view.words=lesson?wordsList(null):[];view.fills={...(lesson?.fills||{})};paint()}
  }
  function studentJoined(member){if(lesson&&view.on)setTimeout(()=>publishTo(member),400);for(const h of hooks)h.studentJoined?.(member)}
  // ---- the Text panel ----
  function renderPanel(){
    document.body.classList.toggle('cp-text-on',!!lesson);
    if(!lesson){$('cpTextPanel')?.remove();return}
    let p=$('cpTextPanel');
    const collapsed=p?.classList.contains('collapsed');
    const viewBox=p?.querySelector('.cp-text-look');if(viewBox)lookOpen=viewBox.open;
    // The panel lives in the side dock (cp-dock.js) beside the lesson; without the dock it floats at the right.
    if(!p){p=el('aside','cp-text-panel');p.id='cpTextPanel';p.setAttribute('aria-label','Text lesson');($('cpDock')||document.body).appendChild(p)}
    const dafOnly=lesson.kind==='gemara'&&lesson.layout==='daf',shown=lesson.translation!=='hidden'&&!dafOnly,sets=drillSets();
    if((panelView==='lines'&&!shown)||(panelView==='drills'&&!sets))panelView='main';
    const head='<div class="cp-text-head"><span class="cp-text-badge">'+(window.ClassPointerIcons?.aText||ICON.book)+'</span>'
      +'<span class="cp-text-titles"><strong dir="rtl" lang="he">'+escapeHtml(lesson.heTitle||lesson.title)+'</strong><small>'+escapeHtml(lesson.title+' · '+subtitle())+'</small></span>'
      +'<button type="button" data-a="fold" class="cp-text-fold" aria-expanded="'+!collapsed+'" aria-label="'+(collapsed?'Open':'Fold')+' the Text panel">'+ICON.chevron+'</button></div>';
    const back=title=>'<div class="cp-text-sub"><button type="button" data-go="main" class="cp-text-back" aria-label="Back to the Text panel">'+ICON.back+'</button><strong>'+title+'</strong></div>';
    let body;
    if(panelView==='lines'){
      body=back('Change the lines')
        +'<p class="helper">Click a word on the text to start a new line there. Click the first word of a line to join it to the line above.</p>'
        +'<p class="helper">Drawings on the text start fresh.</p>'
        +'<button type="button" class="cp-text-done" data-go="main">Done</button>';
    }else if(panelView==='drills'){
      body=back('Drills for this perek')+D.panelHtml(sets,{...drillState,open:true,taitchLeft:taitchQueue.length});
    }else if(panelView==='look'){
      body=back('Look &amp; feel')+lookHtml(true);
    }else{
      const seg=(name,value,cur,label,choices)=>'<div class="cp-seg" role="radiogroup" aria-label="'+label+'">'+choices.map(([k,v])=>'<label><input type="radio" name="'+name+'" value="'+k+'"'+(cur===k?' checked':'')+'><span>'+v+'</span></label>').join('')+'</div>';
      const go=(id,icon,titleText,sub)=>'<button type="button" class="cp-text-go" data-go="'+id+'"><span class="cp-text-go-ico">'+icon+'</span><span class="cp-text-go-t"><strong>'+titleText+'</strong><small>'+sub+'</small></span>'+ICON.next+'</button>';
      body='<div class="cp-text-actions"><button type="button" data-a="change">'+ICON.page+'Change text</button><button type="button" data-a="close" class="cp-text-close">'+ICON.square+'Close text</button></div>'
        // Keep the text with its lines, pages and questions in My files: to prepare before class, or to use again.
        +'<button type="button" data-a="save" class="cp-text-save">'+ICON.save+(lesson.fileId?'Save changes to My files':'Save to My files')+'</button>'
        +(lesson.fileId?'<p class="helper cp-text-saved">In My files as “'+escapeHtml(lesson.fileName||lesson.title)+'”.</p>':'')
        // Gemara: the text, the page of the Vilna Shas (tzuras hadaf), or the page with the text under it.
        +(lesson.kind==='gemara'&&T.dafImage(lesson.book,lesson.daf)?'<div class="cp-text-place"><span>Show</span>'+seg('cpTextLayout','',lesson.layout||'text','What the class sees',Object.entries(T.LAYOUTS))+'</div>':'')
        // The daf: zoom in on the part being learned; the class follows the teacher's zoom and scrolling.
        +(lesson.kind==='gemara'&&lesson.layout&&lesson.layout!=='text'&&T.dafImage(lesson.book,lesson.daf)?'<div class="cp-text-place"><span>Zoom the daf</span><div class="cp-text-row2 cp-daf-zoom"><button type="button" data-a="daf-zoom-out" aria-label="Zoom out">−</button><button type="button" data-a="daf-zoom-in" aria-label="Zoom in">+</button><button type="button" data-a="daf-whole">Whole daf</button></div><p class="helper">Zoom in, then drag the daf (with the ↖ arrow) to the part you are learning. The class follows your zoom and where you are.</p></div>':'')
        +(dafOnly?'':'<label class="cp-switch-row"><span>Show translation</span><input type="checkbox" role="switch" data-a="tr-on"'+(lesson.translation!=='hidden'?' checked':'')+'></label>')
        +(shown?seg('cpTextTr','',lesson.translation,'How the translation shows',[['shown','Full text'],['fill','Fill-in lines']]):'')
        +(shown&&lesson.translation==='fill'?'<p class="helper">With the ↖ arrow, click a blank line to write its translation. The class sees it.</p>':'')
        +pagesHtml()
        +'<div class="cp-text-gos">'
        // Who may select words is a student permission: it is set in the Permissions panel, beside the other levels.
        +go('words',ICON.users,'Who can select words',escapeHtml(T.POLICIES[perm.policy]==='Selected students'?'Some students':T.POLICIES[perm.policy]||'Nobody')+(perm.turn?' · someone is choosing':'')+' · in Permissions')
        +(shown?go('lines',ICON.scissors,'Change the lines','Split or join lines'):'')
        +(sets?go('drills',ICON.star,'Drills for this perek','Practice games · '+D.count(sets))
          // The drills and questions (from the B5 WT class site) are only for the perakim that class learned: say so, rather than hide the row.
          :lesson.kind==='chumash'&&D?'<div class="cp-text-go cp-text-go-off" role="note"><span class="cp-text-go-ico">'+ICON.star+'</span><span class="cp-text-go-t"><strong>Drills and questions</strong><small>Not ready for this perek yet. Ready: '+escapeHtml(drillsReady())+'.</small></span></div>':'')
        +hooks.map(h=>h.panelRow?.(go)||'').join('')
        +go('look',ICON.sliders,'Look &amp; feel','Font, size, background')
        +(taitchQueue.length?'<div class="cp-text-row2"><button type="button" class="on" data-drill="taitch:next">Next meaning ('+taitchQueue.length+' left)</button><button type="button" data-drill="taitch:rest">All</button></div>':'')
        +'</div>';
    }
    p.innerHTML=head+'<div class="cp-text-body" data-view="'+panelView+'">'+body+'</div>';
    p.classList.toggle('collapsed',!!collapsed);
    renderWords();
    window.ClassPointerDock?.sync?.();
  }
  // ---- Select words: a section of the Permissions panel while a text is open ----
  function renderWords(){
    const side=$('cpStudentsDrawer');let sec=$('cpWordsPerm');
    if(!lesson||!side){sec?.remove();return}
    if(!sec){
      sec=el('section','cp-words-perm');sec.id='cpWordsPerm';sec.setAttribute('aria-label','Select words in the text');
      // Its own listeners: in full screen the Permissions panel keeps clicks from reaching the page.
      sec.addEventListener('click',event=>{if(lesson)onClick(event)});
      sec.addEventListener('change',event=>{if(lesson)onChange(event)});
    }
    const after=side.querySelector('.cp-everyone');
    if(after?after.nextSibling!==sec:sec.parentNode!==side)after?after.after(sec):side.append(sec);
    const list=students();
    sec.innerHTML='<h3>Select words in the text</h3>'
      +'<div class="cp-seg" role="radiogroup" aria-label="Who can select words">'+[['nobody','Nobody'],['selected','Some'],['everyone','Everyone']].map(([k,v])=>'<label><input type="radio" name="cpWordsPolicy" value="'+k+'"'+(perm.policy===k?' checked':'')+'><span>'+v+'</span></label>').join('')+'</div>'
      +(perm.policy==='selected'?'<p class="cp-words-help">Tick “may” for the students who may choose.</p>':'')
      +(perm.turn?'<p class="cp-text-turn">🔤 '+escapeHtml(list.find(m=>keyOf(m)===perm.turn)?.name||'A student')+' is choosing words. <button type="button" data-a="done">Done</button></p>':'')
      +(list.length?'<table class="cp-text-roster"><tbody>'+list.map(m=>{const key=keyOf(m),n=chosen.get(key)?.length||0;
        return '<tr><td><span class="cp-dot" style="background:'+escapeHtml(m.color||'#facc15')+'"></span>'+escapeHtml(m.name)+(n?' <small>('+n+')</small>':'')+'</td>'
          +'<td>'+(perm.policy==='selected'?'<label title="May choose words"><input type="checkbox" data-sel="'+escapeHtml(key)+'"'+(perm.selected.includes(key)?' checked':'')+'> may</label>':'')+'</td>'
          +'<td><button type="button" data-turn="'+escapeHtml(key)+'"'+(perm.turn===key?' class="on"':'')+' title="Let only this student choose now">Choose</button>'+(n?'<button type="button" data-clear="'+escapeHtml(key)+'" aria-label="Clear '+escapeHtml(m.name)+'\'s words">✕</button>':'')+'</td></tr>'}).join('')+'</tbody></table>'
        :'<p class="cp-text-info">'+ICON.info+'No students have joined yet</p>')
      +(chosen.size?'<button type="button" data-a="clear-all">Clear everyone\'s words</button>':'');
  }
  // "Who can select words" in the Text panel opens Permissions at that section.
  function openWords(){
    const panel=window.ClassPointerStudentsPanel;
    if(panel&&!panel.isOpen())panel.toggle();
    renderWords();
    const sec=$('cpWordsPerm');sec?.scrollIntoView?.({block:'nearest'});sec?.querySelector('input:checked')?.focus?.();
  }
  // "Shemos 4:1" over "Chumash · 5 lines".
  function subtitle(){
    let lines=0;
    try{lesson.segments.forEach((s,i)=>{lines+=lesson.translation==='hidden'?1:T.textRows(s.he,lesson.kind,lesson.splits[i]).length})}catch{lines=lesson.segments.length}
    const kind={chumash:'Chumash',mishna:'Mishna',gemara:'Gemara'}[lesson.kind]||'Text';
    return kind+' · '+(lesson.translation==='hidden'?lines+(lines===1?' pasuk':' pesukim'):lines+(lines===1?' line':' lines'));
  }
  let panelView='main',lastShown='shown';
  // Line icons for the panel (decorative: every button has words).
  const svg=d=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+d+'</svg>';
  const ICON={
    book:svg('<path d="M6 4h10a2 2 0 012 2v14l-4-2.5L10 20H6a2 2 0 01-2-2V6a2 2 0 012-2z"/>'),
    chevron:svg('<path d="M6 9l6 6 6-6"/>'),back:svg('<path d="M15 6l-6 6 6 6"/>'),next:svg('<path d="M9 6l6 6-6 6"/>'),
    page:svg('<path d="M6 3h9l3 3v15H6z"/>'),square:svg('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
    users:svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><path d="M16 4.5a3.5 3.5 0 010 7"/><path d="M18.5 14a6.5 6.5 0 013 6"/>'),
    info:svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
    scissors:svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1L20 20M8.1 15.9L20 4"/>'),
    star:svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
    save:svg('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>'),
    sliders:svg('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>')
  };
  function goTo(view){
    const from=panelView;panelView=view;
    if(view==='lines'&&!splitting){splitting=true;paint();B.status('Change the lines: click a word to start a new line there.')}
    else if(from==='lines'&&view!=='lines'&&splitting){splitting=false;paint()}
    renderPanel();
    const p=$('cpTextPanel');
    (view==='main'?p?.querySelector('[data-go="'+from+'"]')||p?.querySelector('.cp-text-actions button'):p?.querySelector('.cp-text-back'))?.focus?.();
  }
  // ---- how the text looks: fonts, sizes, background, width (remembered in this browser for the next text) ----
  function savedLook(){try{return T.cleanLook(JSON.parse(localStorage.getItem('cpTextLook')||'{}'))}catch{return T.cleanLook({})}}
  let lookTimer=null,lookOpen=false;
  function setLook(key,value,{keepMarks=false}={}){
    const next={...lesson.look,[key]:value};
    if(key==='color')next.background='color';
    // Left / Middle / Right puts the text back in its place; dragging it sets where it is (pos).
    if(key==='align')next.pos=null;
    lesson.look=T.cleanLook(next);
    // Kept for the next text too (but not where this one was dragged).
    try{localStorage.setItem('cpTextLook',JSON.stringify({...lesson.look,pos:null}))}catch{}
    renderPanel();
    // Slide or pick, then the page is made again for everyone. Moving or resizing the text keeps the drawings.
    clearTimeout(lookTimer);lookTimer=setTimeout(()=>void show({keepMarks}),keepMarks?0:450);
  }
  function lookHtml(open){
    const L=T.cleanLook(lesson.look),opts=(list,cur)=>Object.entries(list).map(([k,v])=>'<option value="'+k+'"'+(k===cur?' selected':'')+'>'+escapeHtml(v.label||v)+'</option>').join('');
    const range=(key,label,[lo,hi],step,unit)=>'<label>'+label+' <span class="cp-text-val">'+L[key]+unit+'</span><input type="range" data-look="'+key+'" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+L[key]+'"></label>';
    return '<details class="cp-text-look"'+(open||lookOpen?' open':'')+'><summary>'+(window.ClassPointerIcons?.textOptions?'<span class="cp-text-ico">'+window.ClassPointerIcons.textOptions+'</span>':'')+'View: fonts, size, background, width</summary>'
      +'<label>Hebrew font <select data-look="heFont">'+opts(T.HE_FONTS,L.heFont)+'</select></label>'
      +range('heSize','Hebrew size',T.LOOK_LIMITS.heSize,2,'')
      +'<label class="cp-text-check"><input type="checkbox" data-look="plain"'+(L.plain?' checked':'')+'> Without nekudos and trope</label>'
      +'<label>English font <select data-look="enFont">'+opts(T.EN_FONTS,L.enFont)+'</select></label>'
      +range('enSize','English size',T.LOOK_LIMITS.enSize,1,'')
      +range('heShare','Hebrew column',T.LOOK_LIMITS.heShare,2,'%')
      +'<p class="helper">Or drag the line between the Hebrew and the English on the lesson (with the ↖ arrow).</p>'
      +'<fieldset><legend>Background</legend>'+Object.entries(T.BACKGROUNDS).map(([k,v])=>'<label><input type="radio" name="cpTextBg" data-look="background" value="'+k+'"'+(L.background===k?' checked':'')+'> '+v+(k==='color'?' <input type="color" data-look="color" value="'+L.color+'" aria-label="Background color">':'')+'</label>').join('')+'</fieldset>'
      +'<div class="cp-text-place"><span>Where the text sits</span><div class="cp-seg" role="radiogroup" aria-label="Where the text sits">'+Object.entries(T.ALIGNS).map(([k,v])=>'<label><input type="radio" name="cpTextAlign" data-look="align" value="'+k+'"'+(!L.pos&&L.align===k?' checked':'')+'><span>'+v+'</span></label>').join('')+'</div>'
      +(L.pos?'<p class="helper">You moved the text yourself. Pick one of these to put it back in its place.</p>':'')
      +'<p class="helper">Or move it yourself: with the ↖ arrow, drag the text by its title, or by its left or right edge to make it narrower or wider. The drawings stay.</p></div>'
      +range('width',(window.ClassPointerIcons?.wider?'<span class="cp-text-ico">'+window.ClassPointerIcons.wider+'</span>':'')+'Width of the text',T.LOOK_LIMITS.width,20,' px')
      +'<p class="helper">Students see the same. Changing the view makes the page again, so drawings on it start fresh.</p></details>';
  }
  // ---- Chumash drills (chumash-drills.js, from the B5 WT class site) ----
  const D=window.ClassPointerDrills;
  const drillState={open:false,whole:false,kind:null};
  let taitchQueue=[];
  // Which perakim have drills and questions, for the note when this one has none (e.g. 'Shemos 1–13').
  function drillsReady(){
    const data=window.ClassPointerDrillsData?.QUESTION_SETS||{},name={'שמות':'Shemos'};
    return Object.entries(data).map(([he,perakim])=>{const n=Object.keys(perakim).map(Number).filter(Number.isFinite).sort((x,y)=>x-y);if(!n.length)return '';const run=n.at(-1)-n[0]+1===n.length;return (name[he]||he)+' '+(run?n[0]+(n.length>1?'–'+n.at(-1):''):n.join(', '))}).filter(Boolean).join('; ')||'none yet';
  }
  function drillSets(){
    if(!D||!lesson?.chapter)return null;
    const all=D.setsFor(window.ClassPointerDrillsData,lesson.book,lesson.chapter);
    if(!all||drillState.whole)return all;
    const ns=lesson.segments.map(s=>s.n).filter(Number.isFinite);
    return ns.length?D.forPesukim(all,Math.min(...ns),Math.max(...ns)):all;
  }
  function drillsHtml(){const sets=drillSets();return sets?D.panelHtml(sets,{...drillState,taitchLeft:taitchQueue.length}):''}
  function runDrill(id){
    const [kind,which]=id.split(':'),sets=drillSets();if(!sets)return;
    const where=lesson.heTitle;
    if(kind==='taitch'&&(which==='next'||which==='rest')){
      const take=which==='next'?taitchQueue.splice(0,1):taitchQueue.splice(0);
      for(const {key,meaning} of take)lesson.fills[key]=T.cleanFill(meaning);
      view.fills={...lesson.fills};publish();renderPanel();return;
    }
    if(kind==='quiz'){window.ClassPointerTools?.quizQuestions(sets.questions,lesson.title);return}
    const item=sets[kind]?.[Number(which)];if(!item)return;
    if(kind==='who')return window.ClassPointerPoll?.ask?.(D.whoPoll(item,where));
    if(kind==='words')return window.ClassPointerPoll?.ask?.(D.wordPoll(item,where));
    if(kind==='order')return window.ClassPointerTools?.card(D.orderCard(item,where));
    if(kind==='questions')return window.ClassPointerTools?.card(D.questionCard(item,where));
    if(kind==='taitch'){
      // The translation lines become the taitch pieces; the meanings are written in one by one (Next meaning).
      const seg=lesson.segments.findIndex(s=>s.n===D.heVal(item.p));
      if(seg<0){B.status('That taitch is for pasuk '+item.p+'. Load the text with that pasuk to use it.');return}
      const plan=D.taitchPlan(lesson.segments[seg].he,item.pairs);
      if(!plan){B.status('The taitch pieces do not match the words of this text.');return}
      lesson.splits[seg]=plan.splits;
      for(const key of Object.keys(lesson.fills))if(key.split('.')[0]===String(seg))delete lesson.fills[key];
      taitchQueue=plan.rows.map(r=>({key:seg+'.'+r.row,meaning:r.meaning}));
      lesson.translation='fill';splitting=false;
      void show().then(()=>{renderPanel();publish()});
      B.status('Pasuk '+item.p+': the lines follow the taitch. Ask the class, then click Next meaning.');
    }
  }
  document.addEventListener('toggle',event=>{
    const d=event.target;if(!d?.classList)return;
    if(d.classList.contains('cp-drills'))drillState.open=d.open;
    else if(d.classList.contains('cp-drill-kind')&&d.open)drillState.kind=d.dataset.drillKind;
  },true);
  const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Clicks and changes in the Text panel (and in the Select words section of the Permissions panel).
  document.addEventListener('click',event=>{const p=$('cpTextPanel');if(p&&p.contains(event.target)&&lesson)onClick(event)});
  document.addEventListener('change',event=>{const p=$('cpTextPanel');if(p&&p.contains(event.target)&&lesson)onChange(event)});
  function onClick(event){
    const p=$('cpTextPanel');
    const t=event.target.closest('button');if(!t)return;
    const a=t.dataset.a;
    if(a==='fold'){p?.classList.toggle('collapsed');renderPanel();return}
    if(t.dataset.go==='words'){openWords();return}
    if(t.dataset.go==='questions'){for(const h of hooks)h.openPanel?.();return}
    if(t.dataset.go){goTo(t.dataset.go);return}
    if(a==='change'){void chooseText();return}
    if(a==='save'){void saveLesson();return}
    if(a==='page-new'){pickPart=pickPart?null:{anchor:null};paintPick();renderPanel();if(pickPart)B.status('Tap the first word of the part, then the last word.');return}
    if(t.dataset.page){void switchPage(t.dataset.page==='whole'?null:t.dataset.page);return}
    if(t.dataset.pageDel){removePage(t.dataset.pageDel);return}
    // Zoom the daf: the same buttons as the zoom of the lesson (pdf-mode.js), so every screen follows.
    if(a==='daf-zoom-in'||a==='daf-zoom-out'||a==='daf-whole'){const title=a==='daf-zoom-in'?'Zoom in':a==='daf-zoom-out'?'Zoom out':'Fit the page';[...document.querySelectorAll('#pdfNav button')].find(b=>(b.title||'').startsWith(title))?.click();return}
    if(a==='close'){window.ClassPointerPdf?.close?.();stop();return}
    if(t.dataset.drill){runDrill(t.dataset.drill);return}
    if(a==='split'){splitting=!splitting;renderPanel();paint();if(splitting)B.status('Change the lines: click a word to start a new line there.');return}
    if(a==='done'){perm.turn=null;publish();renderPanel();return}
    if(a==='clear-all'){chosen.clear();publish();renderPanel();return}
    if(t.dataset.turn){perm.turn=perm.turn===t.dataset.turn?null:t.dataset.turn;publish();renderPanel();return}
    if(t.dataset.clear){chosen.delete(t.dataset.clear);publish();renderPanel()}
  }
  function onChange(event){
    const t=event.target;
    if(t.dataset.a==='tr'){lesson.translation=t.value;splitting=false;void show();return}
    // Show translation on / off; when on, the whole translation or blank lines to fill in.
    if(t.dataset.a==='tr-on'||t.name==='cpTextTr'){
      lesson.translation=t.dataset.a==='tr-on'?(t.checked?(lastShown||'shown'):'hidden'):t.value;
      if(lesson.translation!=='hidden')lastShown=lesson.translation;
      splitting=false;if(panelView==='lines')panelView='main';void show();renderPanel();return;
    }
    if(t.name==='cpTextLayout'){lesson.layout=t.value;splitting=false;if(panelView==='lines')panelView='main';void show();renderPanel();return}
    if(t.dataset.look){setLook(t.dataset.look,t.type==='checkbox'?t.checked:t.value);return}
    if('drillAll' in t.dataset){drillState.whole=t.checked;renderPanel();return}
    if(t.name==='cpWordsPolicy'){perm.policy=t.value;publish();renderPanel();return}
    if(t.dataset.sel){const s=new Set(perm.selected);t.checked?s.add(t.dataset.sel):s.delete(t.dataset.sel);perm.selected=[...s];publish();renderPanel()}
  }

  // Word ids of the page on this screen, in reading order (a student has no lesson object, only the page).
  const pageOrder=()=>[...(inner()?.querySelectorAll('.w[data-w]')||[])].map(w=>w.dataset.w);
  window.ClassPointerText={fromTeacher,fromStudent,studentJoined,active:()=>!!(lesson&&view.on)||view.on,
    hook(h){hooks.push(h)},lessonInfo:()=>isTeacher?lessonInfo():null,isOn:()=>!!view.on,pageId:()=>view.id,pageOrder,inner,paint,send:msg=>B.sendTeacher(msg),
    refresh:()=>{if(lesson)renderPanel()},
    // The teacher opens a text by its book, perek and pesukim (or daf): the Classroom's material (classroom-material.js).
    openText:async(choice,translation='shown')=>{if(!isTeacher)return;const info=T.refFor(choice);if(!info)throw Error('That text is not in Class Pointer yet.');await openLesson(info,TRANSLATION_OK(translation),{choice})},
    // A text lesson kept in My files (teacher-files.js opens it): the text as it was saved, its questions ready to ask.
    openSaved:async(raw,file)=>{if(!isTeacher)return false;const saved=T.cleanLessonFile(raw);if(!saved)throw Error('This text lesson could not be opened.');const info=T.refFor(saved.choice);await openLesson(info,saved.translation,{choice:saved.choice,saved,file});return true}};
  const TRANSLATION_OK=t=>T.TRANSLATION[t]?t:'shown';
})();
