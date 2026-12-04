/* Live questions → a Classroom assignment (stage 2). In the questions card, "Send as an assignment…" opens a window:
   the teacher ticks the questions (asked or still ready), names it, picks the class and an optional due date, and sends
   it (or keeps it in the Classroom library). The students then do it in the Classroom (../classroom/): it is saved as
   they work, turned in, marked and sent back there. The questions are changed into Classroom work by
   ../classroom/live-import.mjs (the words are checked against the Classroom's copy of the text first).
   Data: the Classroom's own data layer (../classroom/setup.mjs). In this preview it is the fictional data kept in this
   browser, as the fictional Demo Teacher A; on the real site it will be the teacher's own account. */
(function(){
  'use strict';
  const B=window.ClassPointerBridge,TX=window.ClassPointerText;
  if(!B?.isTeacher||!TX)return;
  const FICTIONAL_TEACHER='teacher-a';
  const KINDS={select:'Select the words',who:'Who said it to whom',typed:'Typed answer',flow:'Shakla v’tarya',quote:'Quote and narration',mark:'Mark words',order:'Put in order',sort:'Sort into columns',teichen:'Teichen',amdat:'Amdat',match:'Match translations',wordbox:'Wordboxes',trope:'Trope',timeline:'Timeline',family_tree:'Family tree',rashi:'Rashi'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let mods=null;
  const load=()=>mods||(mods=Promise.all([import(new URL('../classroom/setup.mjs',location.href).href),import(new URL('../classroom/live-import.mjs',location.href).href)]).catch(error=>{mods=null;throw error}));

  async function open(){
    const info=TX.lessonInfo?.(),list=window.ClassPointerQuestions?.list?.()||[];
    if(!info){B.status('Open a text first.');return}
    if(!list.length){B.status('Ask or prepare a question first.');return}
    const d=document.createElement('dialog');d.className='cp-text-dialog cp-assign-dialog';d.setAttribute('aria-labelledby','cpAssignTitle');
    d.innerHTML='<h2 id="cpAssignTitle">Send as an assignment</h2><p class="helper">Getting the Classroom ready…</p>';
    document.body.appendChild(d);d.addEventListener('close',()=>d.remove());d.showModal();
    try{
      const [{data},L]=await load();
      const viewer=await data.profile(FICTIONAL_TEACHER),classes=await data.classesFor(viewer);
      const where=L.classroomTextFor(info.choice);
      const text=where?await data.text(viewer,where.textId).catch(()=>null):null;
      if(!text){d.innerHTML='<h2 id="cpAssignTitle">Send as an assignment</h2><p class="helper">'+esc(info.title)+' is not in the Classroom library yet, so it cannot become an assignment. The Classroom has Bereishis, Shemos, Bava Metzia 21a–30b, Berachos 2a and many perakim of Mishnayos.</p><div class="controls"><button type="button" data-x>Close</button></div>';d.querySelector('[data-x]').onclick=()=>d.close();return}
      d.innerHTML='<h2 id="cpAssignTitle">Send as an assignment</h2><form class="cp-text-form" method="dialog">'
        +'<label>Name <input name="title" maxlength="120" required value="'+esc(info.title+' · questions')+'"></label>'
        +'<fieldset><legend>Questions</legend><ul class="cp-mat-items">'+list.map((q,i)=>'<li><label><input type="checkbox" data-pick="'+esc(q.id)+'" checked> <span class="cp-mat-n">'+(i+1)+'</span><span><b>'+esc(KINDS[q.kind]||q.kind)+(q.ready?' · not asked yet':'')+'</b><small>'+esc(q.prompt)+'</small></span></label></li>').join('')+'</ul></fieldset>'
        +'<div class="cp-text-row"><label>Class <select name="cls">'+classes.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></label>'
        +'<label>Due (optional) <input type="date" name="due"></label></div>'
        +'<p class="cp-text-error" role="alert" hidden></p>'
        +'<div class="controls"><button type="submit" value="give" class="primary">Send to the class</button><button type="submit" value="keep">Keep in the Classroom library</button><button type="submit" value="cancel" formnovalidate>Cancel</button></div></form>';
      const form=d.querySelector('form'),err=d.querySelector('.cp-text-error');
      form.addEventListener('submit',async event=>{
        const how=event.submitter?.value;if(how==='cancel')return;
        event.preventDefault();err.hidden=true;
        const picked=new Set([...form.querySelectorAll('[data-pick]:checked')].map(x=>x.dataset.pick));
        if(!picked.size){err.textContent='Tick at least one question.';err.hidden=false;return}
        form.querySelectorAll('button').forEach(b=>{b.disabled=true});
        try{
          const {source,items,skipped}=L.liveToItems({lesson:info,questions:list.filter(q=>picked.has(q.id)),text});
          if(!items.length)throw Error(skipped.length?'None of these questions could be sent: '+skipped.map(s=>s.why).join('; ')+'.':'Nothing to send.');
          const made=await data.saveAssignment(viewer,{title:form.title.value,folder_id:null,source,items,layout:'side',instructions:'',draft:false,material:false});
          const given=how==='give'?await data.assign(viewer,{assignment_id:made.id,class_id:form.cls.value,due_at:form.due.value||null}):null;
          const link='../classroom/index.html#/'+(given?'given/'+encodeURIComponent(given.id):'edit/'+encodeURIComponent(made.id));
          const cls=classes.find(c=>c.id===given?.class_id)?.name;
          d.innerHTML='<h2 id="cpAssignTitle">'+(given?'Sent to '+esc(cls||'the class'):'Kept in the Classroom library')+'</h2>'
            +'<p class="cp-assign-done" role="status">'+items.length+' question'+(items.length===1?'':'s')+' in “'+esc(made.title)+'”.'+(given?' The students find it in the Classroom.':'')+'</p>'
            +(skipped.length?'<p class="helper">Not sent: '+skipped.map(s=>'“'+esc(s.prompt)+'” ('+esc(s.why)+')').join(', ')+'.</p>':'')
            +'<div class="controls"><a class="primary cp-assign-open" href="'+link+'" target="_blank" rel="noopener">Open it in the Classroom</a><button type="button" data-x>Close</button></div>';
          d.querySelector('[data-x]').onclick=()=>d.close();
          B.status(given?'The assignment is on its way to '+(cls||'the class')+'.':'The assignment is in the Classroom library.');
        }catch(error){err.textContent=error.message||String(error);err.hidden=false;form.querySelectorAll('button').forEach(b=>{b.disabled=false})}
      });
    }catch(error){d.innerHTML='<h2 id="cpAssignTitle">Send as an assignment</h2><p class="helper">The Classroom could not be opened: '+esc(error.message||error)+'</p><div class="controls"><button type="button" data-x>Close</button></div>';d.querySelector('[data-x]').onclick=()=>d.close()}
  }
  window.ClassPointerAssign={open};
})();
