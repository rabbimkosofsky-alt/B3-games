/* The Classroom's material on the live whiteboard (classroom.html?dashboard=teacher&material=<id>).
   Material is made in the Classroom (../classroom/, "Material for class": no due date or marks). Here it opens with its
   text, and a Material card in the side dock lists its questions and wordboxes: the teacher ticks the ones he wants and
   "Send as an assignment" makes a Classroom assignment from them, given to a class now (or kept in the library).
   Data: the Classroom's own data layer (../classroom/setup.mjs). In this preview it is the fictional data kept in this
   browser, as the fictional Demo Teacher A; on the real site it will be the teacher's own account (B3's Firebase). */
(function(){
  'use strict';
  const B=window.ClassPointerBridge,TX=window.ClassPointerText;
  if(!B?.isTeacher||!TX)return;
  const id=new URL(location.href).searchParams.get('material');
  if(!id||!/^[\w-]{1,64}$/.test(id))return;
  const $=x=>document.getElementById(x);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const FICTIONAL_TEACHER='teacher-a';
  const KINDS={select:'Select the words',quote:'Quote and narration',amdat:'Amdat',wordbox:'Wordbox',rashi:'Rashi',trope:'Marking trope',typed:'Typed answer',mark:'Mark words',teichen:'Teichen',task:'Task',flowchart:'Shakla v’tarya',match_pictures:'Match pictures',match_translations:'Match translations',timeline:'Timeline',family_tree:'Family tree',sequence:'Sequence',categorizer:'Categorizer'};
  let C=null,viewer=null,material=null,classes=[];
  // A Classroom text ("shemos-4", "mishnah-shabbos-1", "bava-metzia-21a") as Class Pointer's choice of text.
  function choiceFor(source,text){
    const m=/^(.*?)-(\d+)([ab])?$/.exec(String(text?.id||source.text_id||''));if(!m)return null;
    const from=(source.from??0)+1,to=(source.to??0)+1;
    if(text?.kind==='gemara')return {book:m[1],daf:m[2]+(m[3]||'a')};
    if(text?.kind==='mishna')return {book:'m-'+m[1].replace(/^mishnah-/,''),chapter:+m[2],from,to};
    return {book:m[1],chapter:+m[2],from,to};
  }
  async function start(){
    // Wait for the classroom to be open (the text button is there).
    for(let i=0;i<100&&!$('openTextLesson');i++)await new Promise(r=>setTimeout(r,200));
    try{
      C=await import(new URL('../classroom/setup.mjs',location.href).href);
      viewer=await C.data.profile(FICTIONAL_TEACHER);
      material=await C.data.getAssignment(viewer,id);
      classes=await C.data.classesFor(viewer);
      if(material.source?.kind==='text'){
        const text=await C.data.text(viewer,material.source.text_id);
        const choice=choiceFor(material.source,text);
        if(choice)await TX.openText(choice,material.source.translation==='fill'?'fill':material.source.show_translation===false?'hidden':'shown');
      }
      buildCard();
      B.status('Material: '+material.title+'. Tick questions in the Material card and send them as an assignment.');
    }catch(error){B.status('The material could not be opened: '+(error.message||error))}
  }
  function buildCard(){
    const items=material.items||[];
    const card=document.createElement('aside');card.className='cp-text-panel cp-material-panel';card.id='cpMaterialPanel';card.setAttribute('aria-label','Material');
    card.innerHTML='<div class="cp-text-head"><span class="cp-text-badge" aria-hidden="true">📚</span><span class="cp-text-titles"><strong>'+esc(material.title)+'</strong><small>Material · '+items.length+' question'+(items.length===1?'':'s')+'</small></span></div>'
      +'<div class="cp-text-body">'
      +(items.length?'<p class="helper">Tick what to send. "Send as an assignment" makes an assignment from them in the Classroom.</p><ul class="cp-mat-items">'+items.map((it,i)=>'<li><label><input type="checkbox" data-item="'+esc(it.id)+'"> <span class="cp-mat-n">'+(i+1)+'</span><span><b>'+esc(KINDS[it.type]||it.type)+'</b><small>'+esc(it.prompt||'')+'</small></span></label></li>').join('')+'</ul>'
        +'<label class="cp-mat-field">Class <select data-class>'+classes.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></label>'
        +'<label class="cp-mat-field">Due (optional) <input type="date" data-due></label>'
        +'<div class="cp-text-row2"><button type="button" data-send="give" class="cp-mat-send">Send as an assignment</button><button type="button" data-send="keep">Keep it in the library</button></div>'
        +'<p class="cp-mat-done" role="status" hidden></p>'
        :'<p class="helper">This material has no questions yet. Add them in the Classroom.</p>')
      +'</div>';
    ($('cpDock')||document.body).appendChild(card);
    card.addEventListener('click',event=>{const b=event.target.closest('[data-send]');if(b)void send(b.dataset.send==='give',card)});
    window.ClassPointerDock?.sync?.();
  }
  async function send(give,card){
    const done=card.querySelector('.cp-mat-done'),picked=[...card.querySelectorAll('[data-item]:checked')].map(x=>x.dataset.item);
    if(!picked.length){done.hidden=false;done.textContent='Tick at least one question first.';return}
    try{
      const items=structuredClone((material.items||[]).filter(it=>picked.includes(it.id)));
      const day=new Date().toLocaleDateString(undefined,{month:'short',day:'numeric'});
      const made=await C.data.saveAssignment(viewer,{title:material.title+' · from class '+day,folder_id:material.folder_id??null,source:material.source,items,
        layout:material.layout,instructions:material.instructions||'',token_value:material.token_value||0,draft:false,material:false});
      let given=null;
      if(give)given=await C.data.assign(viewer,{assignment_id:made.id,class_id:card.querySelector('[data-class]').value,due_at:card.querySelector('[data-due]').value||null});
      const where=given?'../classroom/index.html#/given/'+encodeURIComponent(given.id):'../classroom/index.html#/edit/'+encodeURIComponent(made.id);
      done.hidden=false;done.innerHTML=(given?'Sent to '+esc(classes.find(c=>c.id===given.class_id)?.name||'the class')+': ':'Kept in the library: ')+picked.length+' question'+(picked.length===1?'':'s')+'. <a href="'+where+'" target="_blank" rel="noopener">Open it in the Classroom</a>';
      card.querySelectorAll('[data-item]:checked').forEach(x=>{x.checked=false});
      B.status(given?'The assignment is on its way to the class.':'The assignment is in the library.');
    }catch(error){done.hidden=false;done.textContent='Could not send it: '+(error.message||error)}
  }
  void start();
})();
