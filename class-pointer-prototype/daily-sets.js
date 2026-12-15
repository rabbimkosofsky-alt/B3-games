/* Daily sets (stage 4): the kinds of work a teacher gives every day, kept once, used on each day's pesukim.
   In Questions for the class, "📅 Daily sets…" saves the questions on the card as a set (their kinds and wording only:
   nothing tied to today's words, rows, items or answers) and lists the sets to use or delete. In Open a text, "Daily set"
   applies one as the text opens. Using a set adds its ready kinds to Ready to ask (the class sees one only when the
   teacher presses Ask now); kinds that need something from the day's text (words to match, items, rows) are listed to
   finish in Ask a question (worksheet-questions.js shows that list).
   Kept in My files: one small file (saved-work.js store.dailySets / saveDailySets), the teacher's own. */
(function(){
  'use strict';
  const B=window.ClassPointerBridge,TX=window.ClassPointerText,Q=window.ClassPointerQuestionsCore;
  if(!B?.isTeacher||!TX||!Q)return;
  const KINDS=Q.KINDS;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const store=()=>window.FTTSavedWork?.store;
  let sets=null;
  async function load(){
    if(sets)return sets;
    if(!store()?.dailySets)throw Error('My files is not ready yet.');
    sets=Q.cleanDailySets(await store().dailySets());
    return sets;
  }
  // The same small file keeps the teacher's settings (My trope): read it again so a save never drops them.
  async function save(list){
    const raw=await store().dailySets().catch(()=>null);
    await store().saveDailySets({...(raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}),v:1,sets:list});
    sets=list;
  }
  async function settings(){
    if(!store()?.dailySets)throw Error('My files is not ready yet.');
    const raw=await store().dailySets();
    return raw&&typeof raw.settings==='object'&&raw.settings?raw.settings:{};
  }
  async function saveSettings(patch){
    if(!store()?.saveDailySets)throw Error('My files is not ready yet.');
    const raw=await store().dailySets().catch(()=>null),base=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{sets:[]};
    await store().saveDailySets({...base,v:1,sets:Array.isArray(base.sets)?base.sets:[],settings:{...(base.settings||{}),...patch}});
  }
  const summary=set=>set.questions.map(q=>KINDS[q.kind]||q.kind).join(' · ');

  // Open a text: fill its "Daily set" choice (hidden while there are none).
  async function fillPicker(select){
    if(!select)return;
    const wrap=select.closest('label');
    try{
      const list=await load(),keep=select.value;
      select.innerHTML='<option value="">None</option>'+list.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
      if(list.some(s=>s.id===keep))select.value=keep;
      if(wrap)wrap.hidden=!list.length;
    }catch(_){if(wrap)wrap.hidden=true}
  }

  // Use a set on the open text: the ready kinds go straight to Ready to ask; the others are listed to finish.
  async function apply(id){
    const api=window.ClassPointerQuestions;
    if(!TX.lessonInfo?.()||!api?.addReady){B.status('Open a text first.');return}
    let set;
    try{set=(await load()).find(s=>s.id===id)}catch(error){B.status('The daily sets could not be read: '+(error.message||error));return}
    if(!set){B.status('That daily set is not in My files any more.');return}
    const kinds=api.kinds(),ready=window.ClassPointerWorksheet?.READY_KINDS||['typed','select','quote','mark','flow','teichen','trope','timeline','family_tree'];
    const now=[],later=[];
    for(const q of set.questions){
      const kind=kinds.includes(q.kind)?q.kind:'typed';
      if(ready.includes(kind)&&(q.prompt||kind!=='typed'&&kind!=='select'))now.push({kind,prompt:q.prompt});else later.push(q);
    }
    api.show?.();
    const n=now.length?api.addReady(now):0;
    if(later.length&&window.ClassPointerWorksheet?.open)window.ClassPointerWorksheet.open({items:later,title:set.name+': '+later.length+' to finish'});
    B.status(n+' question'+(n===1?'':'s')+' from “'+set.name+'” '+(n===1?'is':'are')+' ready to ask'+(later.length?'; '+later.length+' need'+(later.length===1?'s':'')+' finishing.':'.'));
  }

  // The window: the sets to use or delete, and saving the questions on the card as a set.
  async function open(){
    const api=window.ClassPointerQuestions,info=TX.lessonInfo?.();
    if(!info||!api){B.status('Open a text first.');return}
    const d=document.createElement('dialog');d.className='cp-text-dialog cp-assign-dialog cp-ws-dialog cp-sets-dialog';d.setAttribute('aria-labelledby','cpSetsTitle');
    document.body.appendChild(d);d.addEventListener('close',()=>d.remove());
    d.innerHTML='<h2 id="cpSetsTitle">Daily sets</h2><p class="helper">Reading My files…</p>';d.showModal();
    const draw=async(msg='')=>{
      let list;
      try{list=await load()}catch(error){d.innerHTML='<h2 id="cpSetsTitle">Daily sets</h2><p class="helper">My files could not be read: '+esc(error.message||error)+'</p><div class="controls"><button type="button" data-x>Close</button></div>';d.querySelector('[data-x]').onclick=()=>d.close();return}
      const mine=api.list(),here=Q.dailySetFrom(mine);
      d.innerHTML='<h2 id="cpSetsTitle">Daily sets</h2>'
        +'<p class="helper">The kinds of work you give every day. Use one on today’s pesukim: its questions come ready to ask. You can also pick one in Open a text.</p>'
        +(list.length?'<ul class="cp-mat-items cp-sets-list">'+list.map(s=>'<li><span><b>'+esc(s.name)+'</b><small>'+esc(summary(s))+'</small></span>'
          +'<span class="cp-sets-btns"><button type="button" class="primary" data-use="'+esc(s.id)+'">Use on this text</button><button type="button" data-del="'+esc(s.id)+'" aria-label="Delete '+esc(s.name)+'">Delete</button></span></li>').join('')+'</ul>'
          :'<p class="helper"><b>No daily sets yet.</b> Make the questions for one day, then save them as a set below.</p>')
        +'<form class="cp-text-form" method="dialog"><fieldset><legend>Save the questions on the card as a daily set</legend>'
        +(here.length?'<p class="helper">'+here.length+' question'+(here.length===1?'':'s')+': '+esc(here.map(q=>KINDS[q.kind]).join(' · '))+'. Only their kinds and wording are kept, not today’s words or answers.</p>'
          +'<label>Name <input name="name" maxlength="'+Q.SET_LIMITS.name+'" required placeholder="e.g. Chumash every day"></label>'
          :'<p class="helper">Ask or prepare a question first.</p>')
        +'</fieldset><p class="cp-text-error" role="alert"'+(msg?'':' hidden')+'>'+esc(msg)+'</p>'
        +'<div class="controls">'+(here.length?'<button type="submit" value="save">Save as a daily set</button>':'')+'<button type="submit" value="cancel" formnovalidate>Close</button></div></form>';
      d.querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{d.close();apply(b.dataset.use)});
      d.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{
        if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Delete it?';return}
        try{await save(list.filter(s=>s.id!==b.dataset.del));draw()}catch(error){draw('It could not be deleted: '+(error.message||error))}
      });
      const form=d.querySelector('form');
      form.addEventListener('submit',async event=>{
        if(event.submitter?.value!=='save')return;
        event.preventDefault();
        const name=form.name.value.replace(/\s+/g,' ').trim().slice(0,Q.SET_LIMITS.name);if(!name)return;
        const same=list.find(s=>s.name.toLowerCase()===name.toLowerCase());
        if(!same&&list.length>=Q.SET_LIMITS.sets){draw('You have '+Q.SET_LIMITS.sets+' daily sets. Delete one first.');return}
        const set={id:same?.id||Math.random().toString(36).slice(2,10).replace(/[^a-z0-9]/g,'')+'x',name,questions:here,savedAt:Date.now()};
        form.querySelectorAll('button').forEach(x=>{x.disabled=true});
        try{await save(Q.cleanDailySets({sets:[set,...list.filter(s=>s!==same)]}));B.status('Saved “'+name+'” as a daily set in My files.');draw()}
        catch(error){draw('It could not be saved: '+(error.message||error))}
      });
    };
    draw();
  }
  window.ClassPointerDailySets={open,apply,fillPicker,settings,saveSettings};
})();
