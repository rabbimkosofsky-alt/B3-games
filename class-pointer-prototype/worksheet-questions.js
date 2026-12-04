/* Questions from a worksheet PDF, on the live whiteboard (stage 4). In "Ask a question", "Questions from a worksheet PDF…"
   opens a window: the teacher picks the worksheet (a PDF with text in it, or pastes its text), the questions on it are
   found and the kind of each is guessed (the Classroom's smart import: ../classroom/smart-import.mjs, the PDF read by
   ../classroom/pdf-pages.mjs). The teacher checks each one, changes the words or the kind, and adds them to Ready to ask
   (the class sees one only when the teacher presses Ask now). A kind that needs more than the question (the rows of an
   amdat, the items to put in order or sort, the words to match) goes to Ask a question to finish.
   Nothing is uploaded: the PDF is read in this browser. */
(function(){
  'use strict';
  const B=window.ClassPointerBridge,TX=window.ClassPointerText;
  if(!B?.isTeacher||!TX)return;
  const KINDS={select:'Select the words',who:'Who said it to whom',typed:'Typed answer',flow:'Shakla v’tarya',quote:'Quote and narration',mark:'Mark words',order:'Put in order',sort:'Sort into columns',teichen:'Teichen',amdat:'Amdat',match:'Match translations',wordbox:'Wordboxes',trope:'Trope',timeline:'Timeline',family_tree:'Family tree',rashi:'Rashi'};
  // The Classroom's kinds → the live ones. Kinds not live yet are asked as a typed answer (and say so).
  const FROM_CLASSROOM={typed:'typed',select:'select',quote:'quote',mark:'mark',flowchart:'flow',teichen:'teichen',amdat:'amdat',sequence:'order',categorizer:'sort',match_translations:'match',wordbox:'wordbox',trope:'trope',timeline:'timeline',family_tree:'family_tree',rashi:'rashi',task:'typed'};
  const NOT_LIVE={match_pictures:'Match pictures'};
  // These are ready as soon as there is a question; the others need something more in Ask a question.
  const READY_KINDS=['typed','select','quote','mark','flow','teichen','trope','timeline','family_tree'];
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let mods=null;
  const load=()=>mods||(mods=Promise.all([import(new URL('../classroom/smart-import.mjs',location.href).href),import(new URL('../classroom/pdf-pages.mjs',location.href).href)]).catch(error=>{mods=null;throw error}));

  // A worksheet's text from its PDF pages: the rows in reading order, a form feed between pages.
  const pagesText=pages=>pages.map(rows=>rows.map(r=>r.text).join('\n')).join('\n\f\n');
  // One found question → the live kind to use, and a note when the worksheet's kind is not live yet.
  function liveKind(type,kinds){
    let kind=FROM_CLASSROOM[type]||'typed';
    if(!kinds.includes(kind))kind='typed';
    return {kind,note:NOT_LIVE[type]?NOT_LIVE[type]+' is not live yet: asked as a typed answer.':type!=='typed'&&kind==='typed'&&FROM_CLASSROOM[type]&&FROM_CLASSROOM[type]!=='typed'?KINDS[FROM_CLASSROOM[type]]+' does not fit this text: asked as a typed answer.':''};
  }

  // items: [{kind, prompt}] to check and add (a daily set), with its own heading; without items, pick a worksheet first.
  function open({items=null,title=''}={}){
    const api=window.ClassPointerQuestions,info=TX.lessonInfo?.();
    if(!info||!api?.addReady){B.status('Open a text first.');return}
    const kinds=api.kinds();
    const d=document.createElement('dialog');d.className='cp-text-dialog cp-assign-dialog cp-ws-dialog';d.setAttribute('aria-labelledby','cpWsTitle');
    document.body.appendChild(d);d.addEventListener('close',()=>d.remove());
    let found=[];
    const step1=(msg='')=>{
      d.innerHTML='<h2 id="cpWsTitle">Questions from a worksheet</h2>'
        +'<p class="helper">Pick the worksheet. Its questions are found and each gets a kind; you check them before anything is added. The PDF is read on this computer and is not uploaded.</p>'
        +'<form class="cp-text-form" method="dialog"><label>Worksheet (PDF or .txt) <input type="file" name="file" accept=".pdf,.txt,application/pdf,text/plain"></label>'
        +'<label>…or paste its text <textarea name="paste" rows="5" dir="auto" placeholder="1. What did Hashem tell Moshe?&#10;2. Circle the words that…"></textarea></label>'
        +'<p class="cp-text-error" role="alert"'+(msg?'':' hidden')+'>'+esc(msg)+'</p>'
        +'<div class="controls"><button type="submit" value="find" class="primary">Find the questions</button><button type="submit" value="cancel" formnovalidate>Cancel</button></div></form>';
      const form=d.querySelector('form'),err=d.querySelector('.cp-text-error');
      form.addEventListener('submit',async event=>{
        if(event.submitter?.value==='cancel')return;
        event.preventDefault();err.hidden=true;
        const file=form.file.files[0],paste=form.paste.value.trim();
        if(!file&&!paste){err.textContent='Pick a worksheet or paste its text.';err.hidden=false;return}
        form.querySelectorAll('button').forEach(b=>{b.disabled=true});
        const btn=form.querySelector('[value="find"]');btn.textContent='Reading the worksheet…';
        try{
          const [{detectQuestions},{pdfPages}]=await load();
          let raw=paste;
          if(file)raw=/\.pdf$/i.test(file.name)||file.type==='application/pdf'?pagesText(await pdfPages(file)):await file.text();
          const list=detectQuestions(raw);
          if(!list.length){step1(/[A-Za-zא-ת]/.test(raw)?'No questions were found on it. Paste the questions, one on each line.':'This PDF has no text in it (it may be a scan). Paste the questions instead.');return}
          found=list.map(q=>({...liveKind(q.type,kinds),prompt:q.prompt,number:q.number,reason:q.reason,use:true}));
          step2();
        }catch(error){err.textContent='The worksheet could not be read: '+(error.message||error);err.hidden=false;form.querySelectorAll('button').forEach(b=>{b.disabled=false});btn.textContent='Find the questions'}
      });
    };
    let heading='';
    const step2=(msg='',title)=>{
      if(title!=null)heading=title;
      const opts=cur=>kinds.map(k=>'<option value="'+k+'"'+(k===cur?' selected':'')+'>'+esc(KINDS[k]||k)+'</option>').join('');
      d.innerHTML='<h2 id="cpWsTitle">'+(heading?esc(heading):found.length+' question'+(found.length===1?'':'s')+' found')+'</h2>'
        +'<p class="helper">Check each one. “Add to Ready to ask” adds the ticked ones; the class sees a question only when you press Ask now. Ones marked “to finish” go to Ask a question, where you add what they need.</p>'
        +'<form class="cp-text-form" method="dialog"><ul class="cp-mat-items cp-ws-list">'+found.map((q,i)=>{
          const more=!READY_KINDS.includes(q.kind);
          return '<li data-i="'+i+'"><label class="cp-ws-use"><input type="checkbox" data-use'+(q.use?' checked':'')+' aria-label="Use question '+(i+1)+'"> <span class="cp-mat-n">'+esc(q.number||i+1)+'</span></label>'
            +'<div class="cp-ws-q"><textarea data-prompt rows="2" maxlength="240" dir="auto" aria-label="Question '+(i+1)+'">'+esc(q.prompt)+'</textarea>'
            +'<div class="cp-ws-kind"><select data-kind aria-label="Kind of question '+(i+1)+'">'+opts(q.kind)+'</select>'
            +(more?'<button type="button" data-finish="'+i+'">Finish it in Ask a question</button><small class="cp-ws-more">to finish</small>':'')+'</div>'
            +(q.note?'<small class="cp-ws-note">'+esc(q.note)+'</small>':'')+'</div></li>';
        }).join('')+'</ul>'
        +'<p class="cp-text-error" role="alert"'+(msg?'':' hidden')+'>'+esc(msg)+'</p>'
        +'<div class="controls"><button type="submit" value="add" class="primary">Add to Ready to ask</button><button type="button" data-back>Another worksheet</button><button type="submit" value="cancel" formnovalidate>Close</button></div></form>';
      const form=d.querySelector('form');
      const read=()=>{for(const li of form.querySelectorAll('li[data-i]')){const q=found[+li.dataset.i];q.use=li.querySelector('[data-use]').checked;q.prompt=li.querySelector('[data-prompt]').value.trim();q.kind=li.querySelector('[data-kind]').value}};
      form.addEventListener('change',event=>{if(event.target.matches('[data-kind]')){read();step2()}});
      d.querySelector('[data-back]').onclick=()=>step1();
      form.addEventListener('click',event=>{
        const b=event.target.closest('[data-finish]');if(!b)return;
        read();const q=found[+b.dataset.finish];
        if(api.draft(q.kind,q.prompt)){found.splice(+b.dataset.finish,1);B.status('Finish it in Ask a question, then press Keep for later or Ask the class.');if(found.length)step2();else d.close()}
      });
      form.addEventListener('submit',event=>{
        if(event.submitter?.value==='cancel')return;
        event.preventDefault();read();
        const now=found.filter(q=>q.use&&q.prompt&&READY_KINDS.includes(q.kind));
        if(!now.length){step2(found.some(q=>q.use)?'The ticked ones need finishing: press “Finish it in Ask a question” on each.':'Tick at least one question.');return}
        const n=api.addReady(now.map(q=>({kind:q.kind,prompt:q.prompt})));
        found=found.filter(q=>!now.includes(q));
        B.status(n+' question'+(n===1?'':'s')+' added to Ready to ask.');
        if(found.some(q=>q.use))step2(n+' added to Ready to ask. These still need finishing.');else d.close();
      });
    };
    if(items){found=items.map(q=>({kind:kinds.includes(q.kind)?q.kind:'typed',prompt:q.prompt,number:null,use:true,note:kinds.includes(q.kind)?'':(KINDS[q.kind]||q.kind)+' does not fit this text: asked as a typed answer.'}));step2('',title)}
    else step1();
    d.showModal();
  }
  window.ClassPointerWorksheet={open,READY_KINDS};
})();
