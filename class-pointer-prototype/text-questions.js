/* Questions on the text, made by the teacher during class (rules: text-questions-core.js).
   Teacher: a "Questions for the class" card in the side dock: ask (Select the words, Who said it to whom, Typed answer,
   Shakla v'tarya for Gemara), see every answer as it comes in, mark and show the answer, show a student's answer on the board.
   Where the questions appear for students (beside or below the text) and whether they follow the teacher's scrolling
   are the teacher's choice.
   Students: the questions in their own window beside or below the text. The text and the questions scroll separately,
   so a student moves around in both at the same time. Words are chosen on the text: tap the first word, then the last.
   The teacher is authoritative: every answer is checked on receipt (text-questions-core.js). */
(function(){
  'use strict';
  const B=window.ClassPointerBridge,Q=window.ClassPointerQuestionsCore,TX=window.ClassPointerText;
  if(!B||!Q||!TX)return;
  const isTeacher=!!B.isTeacher;
  const $=id=>document.getElementById(id);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const keyOf=m=>m?.studentId?String(m.studentId):m?.name?'name:'+String(m.name).toLocaleLowerCase():null;
  const noTrope=w=>String(w).replace(/[֑-ֽ֯׀]/g,'');
  // The words of the page on this screen (teacher and student both have the page).
  function wordsText(ids,max=16){
    const doc=TX.inner();if(!doc||!ids?.length)return '';
    const list=ids.map(id=>doc.querySelector('.w[data-w="'+id+'"]')?.textContent||'').filter(Boolean).map(noTrope);
    return list.length>max?list.slice(0,max-3).join(' ')+' … '+list.slice(-2).join(' '):list.join(' ');
  }
  const partStyle=p=>'background:'+p.color+';color:'+p.text;
  // Kinds where each boy marks parts of the text: Shakla v'tarya, Quote and narration, Mark words.
  const isSpan=q=>Q.SPAN_KINDS.includes(q?.kind);
  const partName=cat=>{const p=Q.PART[cat];return p?(p.he||''):''};
  // Rashi: the parts to mark, and the Rashi itself (in the questions window, not on the page): each word in the color of
  // its part; the first word tapped is outlined until the last is tapped.
  const rashiChips=(cur,attr)=>'<div class="cp-q-chips">'+Q.RASHI_PARTS.map(p=>'<button type="button" '+attr+'="cat" data-cat="'+p.id+'" class="'+(cur===p.id?'on':'')+'" title="'+esc(p.label)+'"><span class="cp-q-chip" style="'+partStyle(p)+'">'+esc(p.he)+'</span></button>').join('')+'</div>';
  let rAnchor=null;
  function rashiHtml(q,spans,picking){
    const cat=new Map();(spans||[]).forEach(s=>s.ids.forEach(id=>cat.set(id,s.cat)));
    return '<div class="cp-q-rashi'+(picking?' picking':'')+'" dir="rtl" lang="he">'+q.rashi.words.map((w,i)=>{const id='r:'+i,p=Q.PART[cat.get(id)];
      return '<span class="cp-r-w'+(picking&&rAnchor?.qid===q.id&&rAnchor.id===id?' anchor':'')+'" data-r="'+id+'"'+(p?' style="'+partStyle(p)+'"':'')+'>'+esc(w)+'</span>'}).join(' ')+'</div>';
  }
  const rashiText=(q,spans)=>(spans||[]).map(s=>(Q.PART[s.cat]?.he||'')+': '+s.ids.slice(0,6).map(id=>q.rashi.words[+id.slice(2)]||'').join(' ')+(s.ids.length>6?' …':'')).join(' · ');
  // Rashi on the lesson's pesukim, from Sefaria (public domain), once for each lesson: [{seg, he, dibur}].
  async function loadRashi(){
    const key=T.lesson?.key;if(!key||T.rashi.key===key&&(T.rashi.list||T.rashi.loading))return;
    T.rashi={key,list:null,error:'',loading:true};T.rashiPick=0;
    try{
      const TC=window.ClassPointerTextCore,ref=TC?.refFor?.(TX.lessonInfo()?.choice)?.ref;if(!ref)throw Error('this text has no Rashi');
      const res=await fetch(TC.apiUrl('Rashi on '+ref,'hebrew'),{credentials:'omit'});if(!res.ok)throw Error('Sefaria answered '+res.status);
      let text=(await res.json())?.versions?.[0]?.text??[];if(!Array.isArray(text))text=[text];
      if(text.every(x=>typeof x==='string'))text=[text];
      const list=text.flatMap((cs,seg)=>(Array.isArray(cs)?cs:[cs]).map(c=>{const he=TC.clean(c).replace(/\s+/g,' ').trim();return {seg,he,dibur:(/^(.{1,60}?)\.\s/.exec(he)||[,he.split(' ').slice(0,4).join(' ')])[1]}}).filter(c=>c.he));
      if(T.rashi.key===key)T.rashi={key,list,error:'',loading:false};
    }catch(error){if(T.rashi.key===key)T.rashi={key,list:null,error:error.message||String(error),loading:false}}
    if(T.kind==='rashi')renderComposer();
  }
  // Trope: Connect words (a group) or Stop (after a word).
  const TROPE_HELP='Connect words: tap the first and last word that go together. Stop: tap the word a stop comes after. Tap again to take it off.';
  const tropeChips=(cur,attr)=>'<div class="cp-q-chips">'+[['group','Connect words','#0f766e'],['stop','Stop','#dc2626']].map(([c,l,col])=>'<button type="button" '+attr+'="cat" data-cat="'+c+'" class="'+(cur===c?'on':'')+'"><span class="cp-q-chip" style="background:'+col+';color:#fff">'+l+'</span></button>').join('')+'</div>';
  // The text's words with their trope marks, for the answer (whatever the page shows: with or without nekudos).
  function tropeWords(){const info=TX.lessonInfo?.(),TC=window.ClassPointerTextCore;if(!info||!TC)return [];return info.segments.flatMap((s,i)=>TC.words(s.he).map((w,k)=>({id:TC.wordId(i,k),seg:i,text:w})))}
  // Kinds of question as tiles with line icons (as Make an assignment in the Classroom, classroom/ui.mjs KIND_PATHS):
  // the main kinds for this text show; the rest are under More types.
  const KIND_PATHS={
    typed:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    select:'<path d="M4 7h10M4 12h7M4 17h9"/><path d="M15 11l5 5-2.2.6L19 19l-1.3.6-1.2-2.4L15 19z"/>',
    quote:'<path d="M5 6h14a1.5 1.5 0 011.5 1.5v8A1.5 1.5 0 0119 17h-7l-4 3.5V17H5a1.5 1.5 0 01-1.5-1.5v-8A1.5 1.5 0 015 6z"/><path d="M8.5 10.5h7M8.5 13h4"/>',
    amdat:'<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M9 5v14M14.5 5v14"/>',
    wordbox:'<rect x="3.5" y="6" width="7" height="6" rx="1.2"/><rect x="13.5" y="6" width="7" height="6" rx="1.2"/><path d="M5 16h14M8 19h8"/>',
    rashi:'<path d="M4 6.5C4 5.1 5.1 4 6.5 4H12v15H6.5A2.5 2.5 0 004 21.5z"/><path d="M20 6.5C20 5.1 18.9 4 17.5 4H12v15h5.5a2.5 2.5 0 012.5 2.5z"/>',
    trope:'<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    mark:'<ellipse cx="12" cy="12" rx="8.5" ry="5.5"/><path d="M7.5 12h9"/>',
    teichen:'<path d="M4 6h7M4 10h5M4 14h7M4 18h5"/><path d="M14 6h6M14 10h6M14 14h6M14 18h6" stroke-dasharray="2 2"/>',
    timeline:'<path d="M3.5 12h17"/><circle cx="7" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="17" cy="12" r="1.8"/><path d="M7 7v3M17 7v3M12 14v3"/>',
    family_tree:'<rect x="9" y="3.5" width="6" height="4.5" rx="1"/><rect x="3.5" y="16" width="6" height="4.5" rx="1"/><rect x="14.5" y="16" width="6" height="4.5" rx="1"/><path d="M12 8v4M6.5 16v-4h11v4"/>',
    order:'<path d="M10 6h10M10 12h10M10 18h10"/><path d="M5 5v3M4 17h2.2L4 19.5h2.5M4.2 11a1 1 0 011.8.6c0 .9-2 1.6-2 2.4h2"/>',
    sort:'<rect x="3.5" y="5" width="7.5" height="14" rx="1.5"/><rect x="13" y="5" width="7.5" height="14" rx="1.5"/><path d="M6 9h2.5M6 12.5h2.5M15.5 9h2.5"/>',
    flow:'<rect x="8.5" y="3.5" width="7" height="4.5" rx="1"/><path d="M12 8v3"/><path d="M12 11l4 3-4 3-4-3z"/><path d="M12 17v3.5"/>',
    match:'<path d="M4 6.5h6M4 17.5h6M14 6.5h6M14 17.5h6"/><path d="M10 6.5l4 11M10 17.5l4-11"/>',
    who:'<circle cx="6.5" cy="7" r="2.3"/><circle cx="6.5" cy="17" r="2.3"/><circle cx="6.5" cy="17" r=".8" fill="currentColor"/><path d="M11.5 7H20M11.5 17H20"/>'
  };
  const kindIcon=k=>KIND_PATHS[k]?'<svg class="cp-qt-ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+KIND_PATHS[k]+'</svg>':'';
  const MAIN_KINDS={chumash:['select','quote','trope','wordbox','teichen','rashi','typed','who'],mishna:['amdat','select','quote','wordbox','teichen','typed','who','mark'],gemara:['flow','select','quote','typed','who','mark','match','teichen']};
  const SHORT_KINDS={select:'Select the words',who:'Who said it',typed:'Typed answer',flow:'Shakla v’tarya',quote:'Quote and narration',mark:'Mark words',order:'Put in order',sort:'Sort',teichen:'Teichen',amdat:'Amdat',match:'Match translations',wordbox:'Wordbox',trope:'Trope',timeline:'Timeline',family_tree:'Family tree',rashi:'Rashi'};
  const kindTile=(k,cur)=>'<label class="cp-qt" title="'+esc(Q.KINDS[k])+'"><input type="radio" name="cpQKind" value="'+k+'"'+(cur===k?' checked':'')+'><span>'+kindIcon(k)+'<b>'+esc(SHORT_KINDS[k]||Q.KINDS[k])+'</b></span></label>';
  // A wordbox's parts as letters: tap between two letters to split a part, ⊕ to join two (as the Classroom's wordbox editor).
  function wbLetters(b){
    const g=Q.graphemes(b.text),parts=(b.parts||[]).map(p=>Q.graphemes(p));
    if(!parts.length||parts.reduce((s,p)=>s+p.length,0)!==g.length)return [g];
    let i=0;return parts.map(p=>{const out=g.slice(i,i+p.length);i+=p.length;return out});
  }
  function wbToggleCut(b,at){
    const parts=wbLetters(b),cuts=[];let n=0;for(const p of parts.slice(0,-1)){n+=p.length;cuts.push(n)}
    const meanings=parts.map((_,i)=>b.meanings?.[i]??''),j=cuts.indexOf(at);
    if(j>=0){cuts.splice(j,1);meanings.splice(j,2,[meanings[j],meanings[j+1]].filter(Boolean).join(' '))}
    else{if(parts.length>=Q.LIMITS.parts){B.status('Five parts at most.');return}const k=cuts.filter(c=>c<at).length;cuts.push(at);cuts.sort((x,y)=>x-y);meanings.splice(k+1,0,'')}
    const g=parts.flat(),edges=[0,...cuts,g.length];
    b.parts=edges.slice(1).map((e,i)=>g.slice(edges[i],e).join(''));b.meanings=meanings;b.checked=true;
  }
  function wbEditor(b,i){
    const parts=wbLetters(b),cut=[];let n=0;for(const p of parts){n+=p.length;cut.push(n)}
    return '<div class="cp-wbk" data-i="'+i+'"><div class="cp-wbk-head">'+(b.checked?'<span>The answer</span>':'<span class="cp-wbk-warn">Suggested: check it</span>')+'<button type="button" data-q="wb-x" data-i="'+i+'" aria-label="Take off '+esc(b.text)+'" title="Take this word off">✕</button></div>'
      +'<div class="cp-wbk-word" dir="rtl" lang="he">'+esc(b.text)+'</div>'
      +'<div class="cp-wbk-parts" dir="rtl" lang="he">'+parts.map((p,pi)=>(pi?'<button type="button" class="cp-wbk-join" data-q="wb-join" data-i="'+i+'" data-at="'+cut[pi-1]+'" title="Join these two parts" aria-label="Join parts '+pi+' and '+(pi+1)+'">⊕</button>':'')
        +'<span class="cp-wbk-slot">'+p.map((g,gi)=>(gi?'<button type="button" class="cp-wbk-cut" data-q="wb-split" data-i="'+i+'" data-at="'+((cut[pi-1]||0)+gi)+'" title="Split here" aria-label="Split before '+esc(g)+'"></button>':'')+'<span class="cp-wbk-l">'+esc(g)+'</span>').join('')+'</span>').join('')+'</div>'
      +'<div class="cp-wbk-means" dir="rtl">'+parts.map((_,pi)=>'<input data-wb="meaning" data-i="'+i+'" data-p="'+pi+'" dir="auto" maxlength="40" value="'+esc(b.meanings?.[pi]||'')+'" placeholder="meaning" aria-label="Meaning of part '+(pi+1)+'">').join('')+'</div>'
      +'<input class="cp-wbk-whole" data-wb="whole" data-i="'+i+'" dir="auto" maxlength="80" value="'+esc(b.whole||'')+'" placeholder="Meaning of the whole word" aria-label="Meaning of the whole word">'
      +'<p class="cp-wbk-foot">Tap between two letters to split a part, ⊕ to join two parts. The meanings can wait: you mark each boy’s answer.</p></div>';
  }
  const pickHelp=q=>q.kind==='flow'?'Pick a shape, then tap the first and last word of that part of the sugya.':q.kind==='quote'?'Pick Quote or Narration, then tap the first and last word of that part.':'Tap the first and last word of what fits. Tap them again to take them off.';

  // ---------- painting on the page (both screens) ----------
  let marks=[]; // [{ids, color, kind:'sel'|'key'|'quote'|'anchor'|'board'|'part', label?, text?}]
  const STYLE='.cp-q-m{border-radius:5px}'
    +'.cp-q-m.cp-q-sel{background-image:linear-gradient(color-mix(in srgb,var(--qc) 22%,transparent),color-mix(in srgb,var(--qc) 22%,transparent));box-shadow:inset 0 -3px 0 var(--qc)}'
    +'.cp-q-m.cp-q-board{background-image:linear-gradient(color-mix(in srgb,var(--qc) 28%,transparent),color-mix(in srgb,var(--qc) 28%,transparent))}'
    +'.cp-q-m.cp-q-key{outline:3px solid #16a34a;outline-offset:1px}'
    +'.cp-q-m.cp-q-quote{text-decoration:underline 3px var(--qc);text-underline-offset:7px}'
    +'.cp-q-m.cp-q-anchor{outline:2px dashed var(--qc);outline-offset:2px}'
    +'.cp-q-m.cp-q-part{background-image:linear-gradient(color-mix(in srgb,var(--qc) 30%,transparent),color-mix(in srgb,var(--qc) 30%,transparent))}'
    +'.cp-q-m.cp-q-group{box-shadow:inset 0 -2px 0 color-mix(in srgb,var(--qc) 80%,transparent)}'
    +'.cp-q-m.cp-q-under{--qc0:var(--qc)}.cp-q-m.cp-q-under.cp-q-sel,.cp-q-m.cp-q-under.cp-q-part,.cp-q-m.cp-q-under.cp-q-board{background-image:linear-gradient(color-mix(in srgb,var(--qc) 12%,transparent),color-mix(in srgb,var(--qc) 12%,transparent))}'
    +'.cp-q-m.cp-q-under.cp-q-key{outline:2px solid color-mix(in srgb,#16a34a 40%,transparent)}.cp-q-m.cp-q-under.cp-q-anchor{outline-color:color-mix(in srgb,var(--qc) 40%,transparent)}'
    +'.cp-q-m.cp-q-under.cp-q-quote{text-decoration-color:color-mix(in srgb,var(--qc) 40%,transparent)}.cp-q-m.cp-q-under.cp-q-group{box-shadow:inset 0 -2px 0 color-mix(in srgb,var(--qc) 35%,transparent)}'
    +'.cp-q-tag.cp-q-under{opacity:.4}.cp-q-m.cp-q-out{opacity:.3}'
    +'.cp-q-tag{display:inline-block;font:600 12px system-ui,"Segoe UI",sans-serif;padding:1px 7px;border-radius:99px;margin:0 2px;vertical-align:middle;direction:rtl}';
  function paintDoc(doc){
    if(!doc.getElementById('cp-q-style')){const st=doc.createElement('style');st.id='cp-q-style';st.textContent=STYLE;doc.head.appendChild(st)}
    for(const t of doc.querySelectorAll('.cp-q-tag'))t.remove();
    for(const w of doc.querySelectorAll('.cp-q-m')){w.className=w.className.replace(/\bcp-q-\S+/g,'').trim();w.style.removeProperty('--qc')}
    const tagged=new Set(); // one name per part, also when the same part shows twice (his own answer and the board)
    const full=new Set(marks.filter(m=>!m.under&&m.kind!=='stop').flatMap(m=>m.ids)),fullTags=new Set(marks.filter(m=>!m.under&&m.label).map(m=>m.ids[0]));
    for(const m of marks){
      m.ids.forEach((id,i)=>{
        const w=doc.querySelector('.w[data-w="'+id+'"]');if(!w)return;
        if(m.kind==='out'){w.classList.add('cp-q-m','cp-q-out');return}
        if(m.kind!=='stop'&&!(m.under&&full.has(id))){w.classList.add('cp-q-m','cp-q-'+m.kind);if(m.under&&!w.classList.contains('cp-q-over'))w.classList.add('cp-q-under');else{w.classList.remove('cp-q-under');w.classList.add('cp-q-over')}w.style.setProperty('--qc',m.color)} // a stop is only its tag
        if(i===0&&m.label&&!(m.under&&fullTags.has(id))&&!tagged.has(id+'|'+m.label)){tagged.add(id+'|'+m.label);const tag=doc.createElement('span');tag.className='cp-q-tag'+(m.under?' cp-q-under':'');tag.textContent=m.label;tag.style.cssText=m.tagStyle||'';if(m.after)w.after(tag);else w.before(tag)}
      });
    }
  }
  const repaint=()=>TX.paint();
  // Range picking on the page: tap the first word, then the last.
  let anchor=null;
  function rangeTap(id,done){
    if(!anchor){anchor=id;refreshMarks();repaint();return}
    const a=anchor;anchor=null;done(a,id);
  }

  TX.hook({
    clickable(hit){return hit?.word&&picking()&&Q.inSegs(pickingQ(),hit.word.dataset.w)?hit.word:null},
    click(hit){if(!hit?.word||!picking())return false;if(Q.inSegs(pickingQ(),hit.word.dataset.w))pickWord(hit.word.dataset.w);return true},
    // Questions from My files are listed before the text page is ready: their words are written once it is.
    paint(doc){paintDoc(doc);if(!isTeacher)fillLines();if(listStale&&isTeacher&&doc.querySelector('.w[data-w]')){listStale=false;renderList()}},
    fromTeacher(m){return fromTeacher(m)},
    fromStudent(member,m){return fromStudent(member,m)},
    studentJoined(member){if(T.lesson)setTimeout(()=>sendTo(member),600)},
    lessonChanged(info){lessonChanged(info)},
    viewChanged(){if(!isTeacher)syncStudentPane()},
    panelRow(go){if(!isTeacher||!T.lesson)return '';
      return go('questions',ICON_Q,'Questions for the class',summary()||'Ask as you go, or prepare them before class')},
    openPanel(){openCard()},
    // A text lesson kept in My files carries its questions (text-lesson.js saves and opens it).
    savedQuestions(){return isTeacher&&T.lesson?T.questions.map(Q.forFile):[]},
    loadQuestions(list){if(isTeacher&&T.lesson)loadSaved(list)}
  });
  // The Classroom turns the questions into an assignment (classroom-assign.js): every question with its answer.
  if(isTeacher)window.ClassPointerQuestions={list:()=>T.lesson?T.questions.map(q=>({...Q.forFile(q),ready:!!q.ready})):[],status:()=>classStatus(),
    // Questions from a worksheet (worksheet-questions.js): the kinds this text has, adding to Ready to ask, and one to finish.
    kinds:()=>T.lesson?lessonKinds().map(([k])=>k):[],addReady,draft,show:()=>{if(T.lesson)openCard()}};
  // How each boy is doing on the questions asked, for Student Screens (student-screens-glow.js) and the class strip:
  // red: has not started (no answer yet); purple: started, nothing new for 2 minutes and a question still open and
  // unanswered; orange: an answer is wrong. Red comes before purple, purple before orange. pct: his score on the asked
  // questions (right 1, partly right ½), as a whole number.
  const IDLE_MS=120000;
  function classStatus(now=Date.now()){
    const asked=T.lesson?T.questions.filter(q=>!q.ready):[],out=[];
    if(!asked.length)return out;
    for(const m of students()){
      const key=keyOf(m);if(!key)continue;
      let answered=0,wrong=0,points=0,openGap=false;
      for(const q of asked){
        const a=T.answers.get(q.id)?.get(key),tm=markOf(q,key);
        if(!a){if(q.open)openGap=true;continue}
        answered++;
        const ok=Q.MARKED_KINDS.includes(q.kind)?(tm==='right'?true:tm==='wrong'?false:null):Q.check(q,a.answer);
        if(ok===false)wrong++;
        points+=ok===true?1:Q.MARKED_KINDS.includes(q.kind)&&tm==='half'?0.5:0;
      }
      const last=T.activity.get(key)||0;
      const state=!answered?'red':openGap&&now-last>=IDLE_MS?'purple':wrong?'orange':'';
      out.push({key,name:m.name||'',state,pct:Math.round(100*points/asked.length),answered,asked:asked.length});
    }
    return out;
  }
  // "2 open · 3 asked · 4 ready": asked questions, and the ones prepared before class (students do not see those yet).
  function summary(){
    const asked=T.questions.filter(q=>!q.ready),ready=T.questions.length-asked.length,open=asked.filter(q=>q.open).length,out=[];
    if(asked.length)out.push(open+' open · '+asked.length+' asked');
    if(ready)out.push(ready+' ready to ask');
    return out.join(' · ');
  }
  let listStale=false;
  function loadSaved(list){
    listStale=true;
    T.questions=Q.cleanSaved(list,{known:new Set(T.order),textKind:T.lesson.kind});
    T.past=T.questions.filter(q=>q.kind==='who').map(q=>({who:q.who,toWhom:q.toWhom}));
    if(T.questions.length)openCard();
    changed();
  }
  const ICON_Q='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5h14v10H9l-4 4z"/><path d="M10 9.2a2 2 0 113 1.7c-.6.4-1 .8-1 1.6M12 14.5h.01"/></svg>';
  function picking(){return isTeacher?!!T.mode&&B.navigating?.()!==false:!!S.mode}
  // The question being answered or marked on the text (its pesukim are the words that can be tapped).
  function pickingQ(){return isTeacher?(T.mode?.qid?T.questions.find(x=>x.id===T.mode.qid):null):S.mode?S.questions.find(x=>x.id===S.mode.qid):null}
  function pickWord(id){
    if(isTeacher){
      const m=T.mode;
      if(m.type==='pair')return rangeTap(id,(a,b)=>{T.draftPair={ids:Q.rangeIds(T.order,a,b)};T.mode=null;renderComposer();refreshMarks();repaint();$('cpQPanel')?.querySelector('[data-q="pair-text"]')?.focus()});
      if(m.type==='wbword'){toggleBox(id);return}
      if(m.type==='quote')return rangeTap(id,(a,b)=>{T.draftQuote=Q.rangeIds(T.order,a,b);T.mode=null;renderComposer();refreshMarks();repaint()});
      const q=T.questions.find(x=>x.id===m.qid);if(!q)return;
      const order=T.order.filter(w=>Q.inSegs(q,w));
      if(q.kind==='trope'){if(m.cat==='stop'){q.key=Q.tropeStop(q.key,order,id);changed();return}return rangeTap(id,(a,b)=>{q.key=Q.tropeGroup(q.key,order,a,b);changed()})}
      if(q.kind==='select')return rangeTap(id,(a,b)=>{q.key=Q.toggleRange(q.key,order,a,b);changed()});
      if(isSpan(q))return rangeTap(id,(a,b)=>{q.key=Q.markSpan(q.key,order,a,b,m.cat);changed()});
      return;
    }
    const q=S.questions.find(x=>x.id===S.mode.qid);if(!q||!q.open){S.mode=null;return}
    const order=TX.pageOrder().filter(w=>Q.inSegs(q,w));
    if(q.kind==='trope'){if(S.mode.cat==='stop')answer(q,Q.tropeStop(S.mine[q.id],order,id));else rangeTap(id,(a,b)=>answer(q,Q.tropeGroup(S.mine[q.id],order,a,b)));return}
    if(q.kind==='select')rangeTap(id,(a,b)=>answer(q,Q.toggleRange(S.mine[q.id]||[],order,a,b)));
    if(isSpan(q))rangeTap(id,(a,b)=>answer(q,Q.markSpan(S.mine[q.id]||[],order,a,b,S.mode.cat)));
  }
  // Wordboxes: a tapped word gets a box (with the first guess at its parts); tapped again, it is taken off.
  function toggleBox(id){
    const i=T.draftBoxes.findIndex(b=>b.word===id);
    if(i>=0)T.draftBoxes.splice(i,1);
    else{if(T.draftBoxes.length>=Q.LIMITS.boxes){B.status('Six words at a time: ask these, then choose more.');return}
      const text=Q.wordOnly(TX.inner()?.querySelector('.w[data-w="'+id+'"]')?.textContent||'');if(!Q.letters(text))return;
      T.draftBoxes.push({word:id,text,...Q.suggestWordbox(text),checked:false})}
    renderComposer();refreshMarks();repaint();
  }
  function refreshMarks(){
    marks=[];
    const add=(ids,color,kind,extra)=>{if(ids?.length)marks.push({ids,color,kind,...extra})};
    // Trope: groups in two colors by turns (so two groups side by side are told apart), a stop after its word.
    // The answer shown to a boy: its stops only (they show where each group ends), so his own groups stay in view.
    const trope=(t,isKey,x={})=>{if(!isKey)(t?.groups||[]).forEach((g,i)=>add(g,i%2?'#7e22ce':'#0f766e','group',x));(t?.stops||[]).forEach(id=>add([id],isKey?'#16a34a':'#dc2626','stop',{label:isKey?'✓🛑':'🛑',after:true,tagStyle:isKey?'background:#dcfce7;border:1px solid #16a34a;padding:0 4px':'background:none;padding:0 1px',...x}))};
    const parts=(spans,kind,x={})=>(spans||[]).forEach(s=>{const p=Q.PART[s.cat];if(p)add(s.ids,p.color,kind||'part',{label:p.he,tagStyle:partStyle(p),...x})});
    if(isTeacher){
      if(!T.lesson)return;
      // Every question's answer stays on the text, lighter than the one being marked (and than one shown to the class);
      // the eye on a question hides its answer, and "Only the one I'm marking" hides the others.
      for(const q of T.questions){
        const marking=T.mode?.qid===q.id,live=q.open&&!q.ready&&(q.kind==='who'||q.kind==='wordbox');
        if(!marking&&(T.view.hidden.has(q.id)||(T.view.only&&!q.shown&&!live)))continue;
        const x={under:!marking&&!q.shown&&!live};
        if(q.kind==='who')add(q.quote,q.color,'quote',x);
        if(q.kind==='wordbox')add(q.boxes.map(b=>b.word),q.color,'anchor',x);
        if(q.kind==='trope')trope(q.key,false,x);
        if(q.kind==='select')add(q.key,'#16a34a','key',x);
        if(isSpan(q))parts(q.key,undefined,x);
      }
      if(T.draftQuote.length)add(T.draftQuote,'#2563eb','quote');
      if(T.kind==='wordbox')for(const b of T.draftBoxes)add([b.word],'#0e7490','anchor');
      if(T.kind==='match'){for(const p of T.draftPairs)add(p.ids,'#0e7490','anchor');if(T.draftPair?.ids?.length)add(T.draftPair.ids,'#2563eb','quote')}
      for(const b of T.board)add(b.ids,b.color,'board'),parts(b.spans);
    }else{
      for(const q of S.questions){
        if(q.kind==='who'&&q.open)add(q.quote,q.color,'quote');
        if(q.kind==='match'&&q.open)for(const w of q.words)add(w.ids,q.color,'anchor');
        if(q.kind==='wordbox'&&q.open)add(q.boxes.map(b=>b.word),q.color,'anchor');
        if(q.kind==='trope'){trope(S.mine[q.id]);if(q.shown)trope(q.key,true)}
        if(q.kind==='select'){add(S.mine[q.id],q.color,'sel');if(q.shown)add(q.key,'#16a34a','key')}
        if(isSpan(q)){parts(S.mine[q.id]);if(q.shown)(q.key||[]).forEach(s=>add(s.ids,'#16a34a','key'))}
      }
      for(const b of S.board)add(b.ids,b.color,'board'),parts(b.spans);
    }
    // A question set for some pesukim: while it is answered or marked, the other pesukim are faded.
    const pq=pickingQ();if(pq?.segs?.length){const out=(isTeacher?T.order:TX.pageOrder()).filter(w=>!Q.inSegs(pq,w));if(out.length)marks.push({ids:out,color:'#000',kind:'out'})}
    if(anchor)add([anchor],isTeacher?'#2563eb':(S.questions.find(q=>q.id===S.mode?.qid)?.color||'#2563eb'),'anchor');
  }

  // ---------- teacher ----------
  const T={lesson:null,order:[],questions:[],answers:new Map(),marks:new Map(),board:[],layout:'side',follow:true,mode:null,draftQuote:[],draftPairs:[],draftPair:null,draftBoxes:[],kind:'select',past:[],activity:new Map(),rashi:{key:null,list:null,error:'',loading:false},rashiPick:0};
  // answers: qid -> Map(studentKey -> {answer, name, color})
  // verdicts: qid -> Map(answer signature -> right|half|wrong): one mark for every boy with the same answer, also later ones.
  // A boy's own mark (marks) comes first. folded: groups shown as one line. view: which questions' answers show on the text
  // (only: just the one being marked; hidden: the ones with their eye shut).
  Object.assign(T,{verdicts:new Map(),folded:new Set(),view:{only:false,hidden:new Set()},moreOpen:false,tropeLevel:null,pk:{segs:null,each:false}});
  // Which pesukim a new question is for (Select, Quote and narration, Mark words, Trope on Chumash), as Make an assignment
  // in the Classroom: all of them to start; "One question for each pasuk" makes one for each, as a group.
  const segN=i=>{const s=T.lesson?.segments?.[i];return s?window.ClassPointerTextCore.hebNum(s.n):String(i+1)};
  function segsLabel(segs){if(!segs?.length)return '';const l=[...segs].sort((a,b)=>a-b);if(l.length===1)return 'pasuk '+segN(l[0]);const run=l.every((x,i)=>!i||x===l[i-1]+1);return 'pesukim '+(run?segN(l[0])+'–'+segN(l.at(-1)):l.map(segN).join(', '))}
  const pkOn=()=>T.lesson?.kind==='chumash'&&Q.SEG_KINDS.includes(T.kind)&&(T.lesson.segments?.length||0)>1;
  const pkSegs=()=>T.pk.segs||new Set(); // none chosen to start: the teacher chooses (or Choose all)
  function pkChooser(){
    if(!pkOn())return '';
    const segs=pkSegs(),have=new Set(T.questions.filter(q=>q.kind===T.kind).flatMap(q=>q.segs||[])),n=segs.size,every=n===T.lesson.segments.length;
    return '<div class="cp-pk" role="group" aria-label="Which pesukim"><span class="cp-pk-head"><b>Which pesukim?</b> <small>'+(every?'all of them':n?esc(segsLabel([...segs])):'none chosen yet')+'</small> <button type="button" class="cp-pk-all" data-q="pk-all">'+(every?'Clear all':'Choose all')+'</button></span>'
      +'<div class="cp-pk-row">'+T.lesson.segments.map((_,i)=>'<button type="button" class="cp-pk-b'+(segs.has(i)?' on':'')+(have.has(i)?' has':'')+'" data-q="pk-seg" data-i="'+i+'" aria-pressed="'+segs.has(i)+'" title="pasuk '+esc(segN(i))+(have.has(i)?' · already has a question of this kind':'')+'">'+esc(segN(i))+'</button>').join('')+'</div>'
      +(have.size?'<small class="cp-pk-note">Underlined: already has a question of this kind.</small>':'')
      +'<label class="cp-pk-each"><input type="checkbox" data-q="pk-each"'+(T.pk.each?' checked':'')+'> One question for each pasuk</label></div>';
  }
  function markOf(q,key){
    const own=T.marks.get(q.id)?.get(key);if(own)return own;
    const a=T.answers.get(q.id)?.get(key),sig=a?Q.answerSig(q,a.answer):'';
    return sig&&T.verdicts.get(q.id)?.get(sig)||null;
  }
  // The teacher marks one boy's answer: every boy with the same answer gets the same mark (and so does a boy who gives it later).
  function setMark(q,key,v){
    const a=T.answers.get(q.id)?.get(key),sig=a?Q.answerSig(q,a.answer):'';
    if(!T.marks.has(q.id))T.marks.set(q.id,new Map());
    const mk=T.marks.get(q.id),same=markOf(q,key)===v;
    if(!sig){if(same)mk.delete(key);else mk.set(key,v);return 1}
    if(!T.verdicts.has(q.id))T.verdicts.set(q.id,new Map());
    const vd=T.verdicts.get(q.id);let n=0;
    for(const [k,x] of T.answers.get(q.id)||[])if(Q.answerSig(q,x.answer)===sig){mk.delete(k);n++}
    // The boy the teacher marked keeps his mark when he goes on typing; the others with this answer share it.
    if(same)vd.delete(sig);else{vd.set(sig,v);mk.set(key,v)}
    return n;
  }
  // My trope: the stops this teacher marks, kept in My files with the daily sets (and on this computer until it is read).
  const TROPE_PREF='cp.myTrope';
  const myTrope=(()=>{try{const x=JSON.parse(localStorage.getItem(TROPE_PREF)||'null');if(Array.isArray(x?.marks))return {marks:Q.cleanTropeMarks(x.marks),saved:true,read:false}}catch{}return {marks:Q.DEFAULT_TROPE_MARKS.slice(),saved:false,read:false}})();
  const myTropeNames=()=>{const n=Q.TROPE_MARKS.filter(m=>myTrope.marks.includes(m.id)).map(m=>m.he);return n.length?n.slice(0,4).join(', ')+(n.length>4?' +'+(n.length-4):''):'sof pasuk only'};
  function readMyTrope(){
    if(myTrope.read||!window.ClassPointerDailySets?.settings)return;myTrope.read=true;
    window.ClassPointerDailySets.settings().then(s=>{if(!Array.isArray(s?.tropeMarks))return;
      Object.assign(myTrope,{marks:Q.cleanTropeMarks(s.tropeMarks),saved:true});try{localStorage.setItem(TROPE_PREF,JSON.stringify({marks:myTrope.marks}))}catch{}
      if(T.kind==='trope')renderComposer()}).catch(()=>{myTrope.read=false});
  }
  function myTropeDialog(){
    const d=document.createElement('dialog');d.className='cp-text-dialog cp-assign-dialog cp-trope-dialog';d.setAttribute('aria-labelledby','cpTropeTitle');
    document.body.appendChild(d);d.addEventListener('close',()=>d.remove());
    d.innerHTML='<h2 id="cpTropeTitle">My trope</h2><form class="cp-text-form" method="dialog"><p class="helper">Which trope marks are stops when you make a trope question. The end of each pasuk is always a stop. Kept with your account in My files.</p>'
      +'<div class="cp-trope-marks">'+Q.TROPE_MARKS.map(m=>'<label><input type="checkbox" name="m" value="'+m.id+'"'+(myTrope.marks.includes(m.id)?' checked':'')+'><span class="cp-tm-t"><b dir="rtl" lang="he">'+esc(m.he)+'</b><small>'+esc(m.en)+'</small></span></label>').join('')+'</div>'
      +'<p class="cp-text-error" role="alert" hidden></p><div class="controls"><button type="submit" value="save" class="primary">Save</button><button type="submit" value="cancel" formnovalidate>Cancel</button></div></form>';
    const form=d.querySelector('form');
    form.addEventListener('submit',async e=>{
      if(e.submitter?.value!=='save')return;e.preventDefault();
      const marks=[...form.querySelectorAll('input[name=m]:checked')].map(i=>i.value);
      Object.assign(myTrope,{marks:Q.cleanTropeMarks(marks),saved:true});T.tropeLevel='mine';
      try{localStorage.setItem(TROPE_PREF,JSON.stringify({marks:myTrope.marks}))}catch{}
      d.close();renderComposer();
      try{await window.ClassPointerDailySets?.saveSettings?.({tropeMarks:myTrope.marks});B.status('My trope is saved.')}
      catch(error){B.status('My trope is kept on this computer; My files could not be reached: '+(error?.message||error))}
    });
    d.showModal();
  }
  function lessonChanged(info){
    if(!isTeacher)return;
    if(info&&T.lesson&&info.key===T.lesson.key){T.lesson=info;T.order=info.order;return}
    Object.assign(T,{lesson:info,order:info?.order||[],pk:{segs:null,each:false},questions:[],answers:new Map(),marks:new Map(),verdicts:new Map(),folded:new Set(),view:{only:false,hidden:new Set()},board:[],mode:null,draftQuote:[],draftPairs:[],draftPair:null,draftBoxes:[],past:[],activity:new Map()});anchor=null;
    if(!info){$('cpQPanel')?.remove();publish();return}
    if($('cpQPanel'))renderCard();
    TX.refresh?.();publish();
  }
  const students=()=>[...B.members().values()].filter(m=>m.admitted);
  function messageFor(member){
    const key=keyOf(member),mine={},marked={};
    for(const q of T.questions){const a=T.answers.get(q.id)?.get(key);if(a)mine[q.id]=a.answer;const tm=markOf(q,key);if(tm)marked[q.id]=tm}
    return {type:'text-q-state',lessonId:T.lesson?.key||null,questions:T.lesson?T.questions.filter(q=>!q.ready).map(q=>{const o=Q.forStudents(q);if(o.segs)o.where=segsLabel(o.segs);return o}):[],mine,marked,layout:T.layout,follow:T.follow,board:T.board};
  }
  function sendTo(member){try{B.send(member.connection,messageFor(member))}catch{}}
  let pubTimer=null;
  function publish(){clearTimeout(pubTimer);pubTimer=setTimeout(()=>{for(const m of students())sendTo(m)},60)}
  function changed(){refreshMarks();repaint();renderList();publish();refreshRow()}
  function refreshRow(){const row=document.querySelector('#cpTextPanel [data-go="questions"] small');if(row)row.textContent=summary()||'Ask as you go, or prepare them before class'}
  function fromStudent(member,m){
    if(!isTeacher||m.type!=='text-q-answer')return true;
    if(!T.lesson||m.lessonId!==T.lesson.key)return true;
    const q=T.questions.find(x=>x.id===m.qid),key=keyOf(member);if(!q||!key)return true;
    const a=Q.cleanAnswer(q,m.answer,new Set(T.order));
    if(a===undefined){sendTo(member);return true}
    if(!T.answers.has(q.id))T.answers.set(q.id,new Map());
    const markBefore=Q.MARKED_KINDS.includes(q.kind)?markOf(q,key):null;
    const empty=Array.isArray(a)?!a.length:q.kind==='trope'?Q.tropeEmpty(a):!a;
    T.activity.set(key,Date.now());
    if(empty)T.answers.get(q.id).delete(key);else T.answers.get(q.id).set(key,{answer:a,name:member.name||'',color:member.color||'#2563eb'});
    // A student's answer that is on the board follows his changes.
    for(const b of T.board)if(b.key===key&&b.qid===q.id){if(q.kind==='select')b.ids=empty?[]:a;else b.spans=empty?[]:a}
    renderList();if(T.board.some(b=>b.key===key))changed();
    // His mark may now come from the same answer marked before (or go): send it only when it changed, so his typing is not disturbed.
    if(Q.MARKED_KINDS.includes(q.kind)&&markOf(q,key)!==markBefore)sendTo(member);
    return true;
  }
  // The card in the side dock.
  function openCard(){
    let card=$('cpQPanel');
    if(!card){card=buildCard()}
    card.classList.remove('collapsed');card.hidden=false;
    card.scrollIntoView?.({block:'nearest'});card.querySelector('[data-q-kind]:checked, textarea')?.focus?.();
  }
  function buildCard(){
    const card=el('aside','cp-text-panel cp-q-panel');card.id='cpQPanel';card.setAttribute('aria-label','Questions for the class');
    card.innerHTML='<div class="cp-text-head"><span class="cp-text-badge">'+ICON_Q+'</span><span class="cp-text-titles"><strong>Questions for the class</strong><small class="cp-q-sub"></small></span>'
      +'<button type="button" class="cp-text-fold" data-q="fold" aria-label="Fold the questions">'+'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'
      +'<button type="button" class="cp-q-x" data-q="hide" aria-label="Close the questions card">✕</button></div>'
      +'<div class="cp-text-body"><div class="cp-q-settings"></div><div class="cp-q-compose"></div><div class="cp-q-list" aria-live="polite"></div><div class="cp-q-foot" hidden></div></div>';
    ($('cpDock')||document.body).appendChild(card);
    card.addEventListener('click',onCardClick);card.addEventListener('change',onCardChange);card.addEventListener('input',onCardInput);
    card.addEventListener('toggle',e=>{if(e.target.classList?.contains('cp-qt-more'))T.moreOpen=e.target.open},true);
    renderCard();window.ClassPointerDock?.sync?.();
    return card;
  }
  function renderCard(){renderSettings();renderComposer();renderList()}
  function lessonKinds(){return Object.entries(Q.KINDS).filter(([k])=>(k!=='flow'||T.lesson.kind==='gemara')&&(k!=='amdat'||T.lesson.kind==='mishna')&&(k!=='trope'&&k!=='rashi'||T.lesson.kind==='chumash'))}
  // Add questions to Ready to ask (the class does not see them until Ask now). list: [{kind, prompt}]; returns how many were added.
  function addReady(list){
    if(!T.lesson)return 0;let n=0;
    for(const it of Array.isArray(list)?list:[]){
      if(T.questions.length>=Q.LIMITS.questions)break;
      const q=Q.makeQuestion(it?.kind,{prompt:it?.prompt,lines:TX.lessonInfo?.()?.rows||[],words:it?.kind==='trope'?tropeWords():[]},{n:T.questions.length,order:T.order,textKind:T.lesson.kind,past:T.past});
      if(!q)continue;q.ready=true;q.open=false;T.questions.push(q);n++;
    }
    if(n){$('cpQPanel')&&renderList();changed()}
    return n;
  }
  // Put a question in Ask a question for the teacher to finish (words to choose, rows, items…).
  function draft(kind,prompt){
    if(!T.lesson||!lessonKinds().some(([k])=>k===kind))return false;
    if(!$('cpQPanel'))openCard();
    const panel=$('cpQPanel');if(!panel)return false;
    panel.hidden=false;panel.classList.remove('collapsed');T.kind=kind;
    const box=panel.querySelector('.cp-q-compose'),old=box?.querySelector('textarea[data-q="prompt"]');if(old)old.value='';
    renderComposer();refreshMarks();repaint();
    const p=box?.querySelector('textarea[data-q="prompt"]');if(p){p.value=String(prompt||'');p.focus();p.scrollIntoView({block:'center'})}
    window.ClassPointerDock?.sync?.();return true;
  }
  function seg(name,cur,choices,label){return '<div class="cp-seg" role="radiogroup" aria-label="'+esc(label)+'">'+choices.map(([k,v])=>'<label><input type="radio" name="'+name+'" value="'+k+'"'+(cur===k?' checked':'')+'><span>'+esc(v)+'</span></label>').join('')+'</div>'}
  function renderSettings(){
    const box=$('cpQPanel')?.querySelector('.cp-q-settings');if(!box)return;
    box.innerHTML='<div class="cp-text-place"><span>Where students see the questions</span>'+seg('cpQLayout',T.layout,Object.entries(Q.LAYOUTS),'Where students see the questions')+'</div>'
      +'<label class="cp-switch-row"><span>Students follow my scrolling</span><input type="checkbox" role="switch" data-q="follow"'+(T.follow?' checked':'')+'></label>'
      +(T.follow?'<p class="helper">Turn it off to let each boy move around the text on his own while he answers.</p>'
        :'<p class="helper">Each boy scrolls the text on his own. <button type="button" class="cp-q-link" data-q="catchup">Bring everyone to where I am</button></p>');
  }
  function renderComposer(){
    const box=$('cpQPanel')?.querySelector('.cp-q-compose');if(!box||!T.lesson)return;
    const kinds=lessonKinds();
    if(!kinds.some(([k])=>k===T.kind))T.kind='select';
    const keepPrompt=box.querySelector('textarea[data-q="prompt"]')?.value||'',keepWho=box.querySelector('[data-q="who"]')?.value||'',keepTo=box.querySelector('[data-q="to"]')?.value||'';
    if(T.kind==='trope')readMyTrope();
    const ks=kinds.map(([k])=>k),main=(MAIN_KINDS[T.lesson.kind]||MAIN_KINDS.chumash).filter(k=>ks.includes(k)),more=ks.filter(k=>!main.includes(k));
    let h='<h3>Ask a question</h3><div class="cp-qt-grid" role="radiogroup" aria-label="Kind of question">'+main.map(k=>kindTile(k,T.kind)).join('')+'</div>'
      +(more.length?'<details class="cp-qt-more"'+(T.moreOpen||more.includes(T.kind)?' open':'')+'><summary>More types</summary><div class="cp-qt-grid" role="radiogroup" aria-label="More kinds of question">'+more.map(k=>kindTile(k,T.kind)).join('')+'</div></details>':'');
    if(T.kind==='select')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="e.g. Which words show that Moshe was afraid?" aria-label="The question"></textarea><p class="helper">Each boy taps the first and the last word of the answer on the text.</p>';
    if(T.kind==='typed')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="e.g. Why did Moshe hide his face?" aria-label="The question"></textarea><input data-q="model" maxlength="600" placeholder="Your answer (only you see it until you show it)" aria-label="Your answer">';
    if(T.kind==='who'){
      const quote=T.draftQuote.length?'<p class="cp-q-quote" dir="rtl" lang="he">“'+esc(wordsText(T.draftQuote))+'”</p>':'';
      h+='<p class="helper">1. Choose what was said: tap its first and last word on the text (with the ↖ arrow).</p>'
        +'<button type="button" data-q="pick-quote" class="'+(T.mode?.type==='quote'?'on':'')+'">'+(T.mode?.type==='quote'?'Tap the first word, then the last…':T.draftQuote.length?'Choose other words':'Choose the words on the text')+'</button>'+quote
        +'<p class="helper">2. Who said it, and to whom?</p><div class="cp-q-pair"><input data-q="who" list="cpQPeople" maxlength="30" placeholder="Who said it" aria-label="Who said it" dir="auto"><input data-q="to" list="cpQPeople" maxlength="30" placeholder="To whom" aria-label="To whom" dir="auto"></div>'
        +'<datalist id="cpQPeople">'+[...new Set([...T.past.flatMap(p=>[p.who,p.toWhom]),...(Q.PEOPLE[T.lesson.kind]||[])])].map(p=>'<option value="'+esc(p)+'">').join('')+'</datalist>'
        +'<p class="helper">The boys choose from four answers: the right one, the other way round, and two others.</p>';
    }
    if(T.kind==='quote')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="Mark what is said (the quote) and the narration." aria-label="The question"></textarea><p class="helper">Each boy picks Quote or Narration and taps the first and last word of that part. You can mark the answer yourself.</p>';
    if(T.kind==='mark')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="e.g. Mark the words Hashem says to Moshe" aria-label="The question"></textarea><p class="helper">Each boy taps the first and last word of what fits, as many times as he needs. You can mark the answer yourself.</p>';
    if(T.kind==='match'){
      const pick=T.mode?.type==='pair';
      h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="'+(T.matchPictures?'Match each word to its picture.':'Match each word to its translation.')+'" aria-label="The question"></textarea>'
        +'<label class="cp-switch-row"><span>Pictures instead of translations (an emoji for each word)</span><input type="checkbox" role="switch" data-q="pictures"'+(T.matchPictures?' checked':'')+'></label>'
        +'<p class="helper">Choose a word on the text (tap it, or tap the first and last word of a few), write its translation and press Add. Two to eight.</p>'
        +'<button type="button" data-q="pick-pair" class="'+(pick?'on':'')+'">'+(pick?'Tap the first word, then the last…':T.draftPair?.ids?.length?'Choose other words':'Choose words on the text')+'</button>'
        +(T.draftPair?.ids?.length?'<div class="cp-q-pairnew"><span dir="rtl" lang="he">'+esc(wordsText(T.draftPair.ids,8))+'</span><input data-q="pair-text" maxlength="80" dir="auto" placeholder="'+(T.matchPictures?'Its picture, e.g. 🐍':'Its translation')+'" aria-label="'+(T.matchPictures?'Its picture (an emoji)':'Its translation')+'"><button type="button" data-q="pair-add">Add</button></div>':'')
        +(T.draftPairs.length?'<ul class="cp-q-pairs">'+T.draftPairs.map((p,i)=>'<li><span dir="rtl" lang="he">'+esc(wordsText(p.ids,8))+'</span> → <span dir="auto">'+esc(p.text)+'</span><button type="button" data-q="pair-x" data-i="'+i+'" aria-label="Take this one out">✕</button></li>').join('')+'</ul>':'');
    }
    if(T.kind==='rashi'){
      const R=T.rashi,ready=R.key===T.lesson.key&&!R.loading;if(!ready&&!R.loading)setTimeout(loadRashi);
      const segs=TX.lessonInfo?.()?.segments||[];
      h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="Mark Rashi’s question, his answer and the proof." aria-label="The question"></textarea>'
        +(!ready?'<p class="helper">Getting Rashi on these pesukim from Sefaria…</p>':R.error?'<p class="helper">Rashi could not be read: '+esc(R.error)+'. <button type="button" class="cp-q-link" data-q="rashi-again">Try again</button></p>':!R.list.length?'<p class="helper">There is no Rashi on these pesukim.</p>'
          :'<label class="cp-q-level">Which Rashi <select data-q="rashi">'+R.list.map((c,i)=>'<option value="'+i+'"'+(i===T.rashiPick?' selected':'')+'>'+esc('Pasuk '+(segs[c.seg]?.n||c.seg+1)+': '+c.dibur)+'</option>').join('')+'</select></label>'
            +'<p class="cp-q-rashi-prev" dir="rtl" lang="he">'+esc(R.list[T.rashiPick]?.he||'')+'</p>')
        +'<p class="helper">Each boy gets this Rashi in his questions window and marks its question, answer (or answers) and proof. After asking, you can mark the answer yourself.</p>';
    }
    if(T.kind==='timeline')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="e.g. Make a timeline of the makkos" aria-label="The question"></textarea><p class="helper">Each boy adds the events: the date or year, what happened, and a picture (an emoji). They are shown in date order. You mark each boy’s timeline.</p>';
    if(T.kind==='family_tree')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="e.g. Build the family tree of Moshe" aria-label="The question"></textarea>'
      +'<textarea data-q="relations" rows="3" maxlength="800" dir="auto" placeholder="Optional: who is whose child, one on each line, e.g. Moshe → Amram" aria-label="Relationships the tree must show"></textarea>'
      +'<p class="helper">Each boy adds the people and picks whose child each one is; the tree is drawn as he goes. You see how many of your relationships his tree shows, and you mark it.</p>';
    if(T.kind==='trope')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="Connect the words that go together, and mark the stops." aria-label="The question"></textarea>'
      +'<label class="cp-q-level">Stops to mark <select data-q="level">'+Object.entries(Q.TROPE_LEVELS).map(([k,v])=>'<option value="'+k+'"'+(k===(T.tropeLevel||(myTrope.saved?'mine':'2'))?' selected':'')+'>'+esc(k==='mine'?'My trope: '+myTropeNames():v)+'</option>').join('')+'</select></label>'
      +'<button type="button" class="cp-q-link" data-q="my-trope">Choose my trope stops…</button>'
      +'<p class="helper">The answer comes from the trope marks: a stop after each word with a stop at this level, and the words between two stops connected. You can change it with Mark the answer. Each boy connects the words and marks the stops on the text.</p>';
    if(T.kind==='wordbox'){
      const pick=T.mode?.type==='wbword';
      h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="Optional: e.g. Break the word into its parts and write what each part means." aria-label="The question (optional)"></textarea>'
        +'<p class="helper">Tap a word on the text: it becomes a wordbox question, named by its word. Tap more words for more wordboxes, one question for each word (up to six at a time). Tap a chosen word again to take it off.</p>'
        +'<button type="button" data-q="pick-wb" class="'+(pick?'on':'')+'">'+(pick?'Tap words on the text… (press here when done)':T.draftBoxes.length?'Choose more words':'Choose words on the text')+'</button>'
        +(T.draftBoxes.length?'<div class="cp-q-wbs">'+T.draftBoxes.map(wbEditor).join('')+'</div>':'')
        +'<p class="helper">Each boy builds the parts from letter tiles and writes what they mean. You mark each boy’s wordbox; one mark counts for every boy with the same answer.</p>';
    }
    if(T.kind==='amdat')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="Fill in the amdat table." aria-label="The question"></textarea>'
      +'<textarea data-q="rows" rows="3" maxlength="300" dir="auto" placeholder="Who says it (אומר), one on each line, e.g. בית שמאי" aria-label="The rows: who says it, one on each line"></textarea><p class="helper">Each boy writes the מקרה, דין and טעם of every row. You mark each boy’s table.</p>';
    if(T.kind==='teichen')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="Write the teichen of each line." aria-label="The question"></textarea><p class="helper">Each boy gets a box for every line of the text, as the lines are now (Change the lines in the Text panel first if you want them shorter). You mark each boy’s teichen.</p>';
    if(T.kind==='order')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="e.g. Put the signs in the order Hashem gave them" aria-label="The question"></textarea>'
      +'<textarea data-q="events" rows="4" maxlength="1200" placeholder="One on each line, in the right order" aria-label="What to put in order, in the right order" dir="auto"></textarea><p class="helper">Each boy gets them mixed up and moves them into order.</p>';
    if(T.kind==='sort')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="e.g. Who said it: Moshe or Hashem?" aria-label="The question"></textarea><div class="cp-q-cols">'
      +[1,2,3].map(n=>'<div class="cp-q-col" data-col><input data-q="col-label" maxlength="30" placeholder="Column '+n+(n===3?' (if you need it)':'')+'" aria-label="Column '+n+'" dir="auto"><textarea data-q="col-items" rows="3" maxlength="800" placeholder="What goes here, one on each line" aria-label="What goes in column '+n+'" dir="auto"></textarea></div>').join('')
      +'</div><p class="helper">Each boy gets everything mixed up and puts each one in its column.</p>';
    if(T.kind==='flow')h+='<textarea data-q="prompt" rows="2" maxlength="240" placeholder="Mark each part of the sugya with its shape." aria-label="The question"></textarea><p class="helper">Each boy picks a shape (פתיחה, קושיה, תשובה…) and taps the first and last word of that part. After asking, you can mark the answer yourself.</p>';
    h+=pkChooser();
    h+='<p class="cp-q-error" role="alert" hidden></p><div class="cp-q-ask-row"><button type="button" class="cp-q-ask" data-q="ask">Ask the class</button>'
      +'<button type="button" class="cp-q-keep" data-q="keep" title="Add it to Ready to ask: the class sees it only when you press Ask now. Save the lesson to My files to keep it for another day.">Keep for later</button></div>'
      +(window.ClassPointerWorksheet?'<button type="button" class="cp-q-link cp-q-frompdf" data-q="from-pdf">📄 Questions from a worksheet PDF…</button>':'')
      +(window.ClassPointerDailySets?'<button type="button" class="cp-q-link cp-q-frompdf" data-q="daily-sets">📅 Daily sets…</button>':'');
    box.innerHTML=h;
    const p=box.querySelector('textarea[data-q="prompt"]');if(p)p.value=keepPrompt;
    const w=box.querySelector('[data-q="who"]');if(w){w.value=keepWho;box.querySelector('[data-q="to"]').value=keepTo}
  }
  function answerText(q,a){
    if(a==null)return '';
    if(q.kind==='select')return wordsText(a);
    if(isSpan(q))return a.map(s=>(partName(s.cat)?partName(s.cat)+': ':'')+wordsText(s.ids,6)).join(' · ');
    if(q.kind==='match'){const k=q.key||{},n=Object.keys(a).length,good=Object.keys(a).filter(w=>a[w]===k[w]).length;return n+' of '+q.words.length+' matched · '+good+' right'}
    if(q.kind==='rashi')return rashiText(q,a);
    if(q.kind==='timeline')return a.length+' event'+(a.length===1?'':'s')+(a.length?': '+Q.sortTimeline(a).slice(0,3).map(e=>[e.date,e.picture,e.text].filter(Boolean).join(' ')).join(' · ')+(a.length>3?' …':''):'');
    if(q.kind==='family_tree'){const s=Q.familyScore(q,a),by=Object.fromEntries(a.map(p=>[p.id,p]));return (s.of?s.found+' of '+s.of+' relationships · ':'')+a.length+' people'+(a.length?': '+a.filter(p=>p.parent&&by[p.parent]).slice(0,3).map(p=>p.name+' ← '+by[p.parent].name).join(' · '):'')}
    if(q.kind==='trope'){const s=Q.tropeScore(q,a);return s.stops+' of '+s.of+' stops'+(s.extra?' (+'+s.extra+' extra)':'')+' · '+s.groups+' of '+s.groupsOf+' groups right'}
    if(q.kind==='wordbox'){const s=Q.wordboxParts(q,a),done=q.boxes.filter(b=>a[b.id]);return s.right+' of '+s.total+' parts right'+(done.length?': '+done.slice(0,2).map(b=>{const x=a[b.id],t=id=>b.tiles.find(y=>y.id===id)?.t||'';return x.parts.map(p=>p.map(t).join('')).join('|')+(x.meanings.some(Boolean)?' = '+x.meanings.join(' | '):'')+(x.whole?' · '+x.whole:'')}).join(' / ')+(done.length>2?' …':''):'')}
    if(q.kind==='amdat'){const n=Object.keys(a).length;return n+' of '+(q.rows.length*3)+' boxes'+(n?': '+Object.keys(a).sort().slice(0,3).map(k=>a[k]).join(' / ')+(n>3?' …':''):'')}
    if(q.kind==='teichen'){const n=Object.keys(a).length;return n+' of '+q.lines.length+' lines'+(n?': '+Object.keys(a).sort((x,y)=>x-y).slice(0,3).map(i=>a[i]).join(' / ')+(n>3?' …':''):'')}
    if(q.kind==='order')return a.map(id=>q.items.find(x=>x.id===id)?.text||'').join(' → ');
    if(q.kind==='sort'){const k=q.key||{},n=Object.keys(a).length,good=Object.keys(a).filter(id=>a[id]===k[id]).length;return n+' of '+q.items.length+' sorted · '+good+' right'}
    return String(a);
  }
  // A wordbox question is named by its word; other questions by what the teacher wrote.
  function promptHtml(q){
    if(q.segs?.length)return '<p class="cp-q-prompt">'+esc(q.prompt)+' <small class="cp-q-where">'+esc(segsLabel(q.segs))+'</small></p>';
    if(q.kind==='wordbox'&&q.boxes?.length===1)return '<p class="cp-q-prompt"><b class="cp-q-word" dir="rtl" lang="he">'+esc(q.boxes[0].text)+'</b>'+(q.prompt&&!/^Break (the|each) word/.test(q.prompt)?' · '+esc(q.prompt):'')+'</p>';
    return '<p class="cp-q-prompt">'+esc(q.prompt)+'</p>';
  }
  // The teacher's answers stay on the text (lighter than the one being marked): an eye on each question, and a bar
  // to show them all or only the one being marked (as Make an assignment in the Classroom).
  const hasTextMarks=q=>q.kind==='select'||isSpan(q)||q.kind==='trope'||q.kind==='wordbox'||q.kind==='who';
  const eyeBtn=q=>hasTextMarks(q)?'<button type="button" class="cp-q-eye'+(T.view.hidden.has(q.id)?' off':'')+'" data-q="eye" data-qid="'+q.id+'" aria-pressed="'+!T.view.hidden.has(q.id)+'" title="'+(T.view.hidden.has(q.id)?'Show this question’s answer on the text':'Hide this question’s answer on the text')+'">'
    +'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'+(T.view.hidden.has(q.id)?'<path d="M4 20L20 4"/>':'')+'</svg></button>':'';
  function marksBar(){
    if(!T.questions.some(hasTextMarks))return '';
    return '<div class="cp-q-marksbar"><span>My answers on the text</span><div class="cp-seg" role="radiogroup" aria-label="Which answers show on the text">'
      +[['all','All'],['only','Only the one I’m marking']].map(([k,v])=>'<label><input type="radio" name="cpQView" value="'+k+'"'+((T.view.only?'only':'all')===k?' checked':'')+'><span>'+v+'</span></label>').join('')+'</div></div>';
  }
  // Questions made together (wordboxes, one for each word) fold into one line.
  function grouped(list,item,isReady){
    let h='';
    for(let i=0;i<list.length;){
      const g=list[i].group;let j=i+1;
      while(g&&j<list.length&&list[j].group===g)j++;
      const run=list.slice(i,j);i=j;
      if(run.length<2){h+=item(run[0]);continue}
      const folded=T.folded.has(g),q0=run[0];
      const names=q0.kind==='wordbox'?run.map(q=>q.boxes?.[0]?.text||'').filter(Boolean).join(' · '):run.every(q=>q.segs?.length)?segsLabel([...new Set(run.flatMap(q=>q.segs))]):'';
      h+='<div class="cp-q-group'+(folded?' folded':'')+'" data-group="'+esc(g)+'"><div class="cp-q-group-head"><button type="button" class="cp-q-fold" data-q="fold-group" data-group="'+esc(g)+'" aria-expanded="'+!folded+'" title="'+(folded?'Open the group':'Fold the group into one line')+'">'+(folded?'▸':'▾')+'</button>'
        +'<span class="cp-q-group-name"><b>'+esc((SHORT_KINDS[q0.kind]||Q.KINDS[q0.kind])+' × '+run.length)+'</b>'+(names?' <span dir="rtl" lang="he">'+esc(names)+'</span>':'')+'</span>'
        +(isReady?'<button type="button" class="cp-q-ask-now" data-q="ask-group" data-group="'+esc(g)+'">Ask all now</button>':'')+'</div>'
        +(folded?'':'<div class="cp-q-group-body">'+run.map(item).join('')+'</div>')+'</div>';
    }
    return h;
  }
  function renderList(){
    const card=$('cpQPanel');if(!card)return;
    const sub=card.querySelector('.cp-q-sub'),list=card.querySelector('.cp-q-list');
    sub.textContent=summary()||'Nothing asked yet';
    const roster=students(),ready=T.questions.filter(q=>q.ready),asked=T.questions.filter(q=>!q.ready);
    list.innerHTML=marksBar()+(ready.length?'<h3 class="cp-q-ready-head">Ready to ask ('+ready.length+')</h3>'+grouped(ready,readyItem,true)+(asked.length?'<h3 class="cp-q-ready-head">Asked</h3>':''):'')
      +grouped(asked.slice().reverse(),q=>{
      const n=asked.indexOf(q)+1,answers=T.answers.get(q.id)||new Map(),marking=T.mode?.qid===q.id;
      const sigs=new Map(),sigOf=a=>Q.MARKED_KINDS.includes(q.kind)&&a?Q.answerSig(q,a.answer):'';
      for(const a of answers.values()){const g=sigOf(a);if(g)sigs.set(g,(sigs.get(g)||0)+1)}
      let body='<div class="cp-q-ans">'+(roster.length?roster.map(m=>{
        const key=keyOf(m),a=answers.get(key),onBoard=T.board.some(b=>b.key===key&&b.qid===q.id),same=sigs.get(sigOf(a))||0;
        // An open answer (typed) is marked by the teacher: ✓ right, ½ partly right, ✗ not right. The student sees it.
        const tm=Q.MARKED_KINDS.includes(q.kind)?markOf(q,key):null,ok=Q.MARKED_KINDS.includes(q.kind)?(tm==='right'?true:tm==='wrong'?false:null):a?Q.check(q,a.answer):null;
        const markBtns=Q.MARKED_KINDS.includes(q.kind)&&a?'<span class="cp-q-tmarks" role="group" aria-label="Mark '+esc(m.name)+'’s answer">'+[['right','✓','Right'],['half','½','Partly right'],['wrong','✗','Not right']].map(([v,s,t])=>'<button type="button" data-q="tmark" data-v="'+v+'" data-qid="'+q.id+'" data-key="'+esc(key)+'" class="'+(tm===v?'on '+v:v)+'" title="'+t+'" aria-pressed="'+(tm===v)+'">'+s+'</button>').join('')+'</span>':'';
        return '<div class="cp-q-row"><span class="cp-dot" style="background:'+esc(m.color||'#94a3b8')+'"></span><span class="cp-q-name">'+esc(m.name)+'</span>'
          +'<span class="cp-q-a"'+(Q.MARKED_KINDS.includes(q.kind)?'':q.kind==='order'||q.kind==='sort'||q.kind==='match'||q.kind==='trope'||q.kind==='rashi'?' dir="auto"':' dir="rtl" lang="he"')+'>'+(a?esc(answerText(q,a.answer)):'<span class="cp-q-none">no answer yet</span>')+'</span>'
          +(same>1?'<span class="cp-q-same" title="One mark counts for all of them">'+same+' the same</span>':'')
          +(Q.MARKED_KINDS.includes(q.kind)?markBtns:ok===true?'<span class="cp-q-ok" title="Right">✓</span>':ok===false?'<span class="cp-q-no" title="Not right">✗</span>':'')
          +((q.kind==='select'||isSpan(q))&&a?'<button type="button" data-q="board" data-qid="'+q.id+'" data-key="'+esc(key)+'" class="'+(onBoard?'on':'')+'">'+(onBoard?'Hide':'Show')+'</button>':'')+'</div>'}).join(''):'<p class="cp-q-none">No students have joined yet.</p>')+'</div>';
      const right=activityKey(q)||(q.kind==='who'?'<p class="cp-q-key">Right answer: <b dir="auto">'+esc(q.key)+'</b></p>':q.kind==='typed'&&q.key?'<p class="cp-q-key">Your answer: '+esc(q.key)+'</p>'
        :q.kind==='select'?'<p class="cp-q-key">'+(q.key.length?'Your answer: <span dir="rtl" lang="he">'+esc(wordsText(q.key))+'</span>':'No answer marked yet.')+'</p>'
        :isSpan(q)?'<p class="cp-q-key">'+(q.key.length?'Your marking: '+q.key.length+' part'+(q.key.length===1?'':'s'):'No answer marked yet.')+'</p>':'');
      const chips=marking&&isSpan(q)&&Q.partsFor(q.kind).length>1?'<div class="cp-q-chips">'+Q.partsFor(q.kind).map(p=>'<button type="button" data-q="cat" data-cat="'+p.id+'" class="'+(T.mode.cat===p.id?'on':'')+'" style="--pc:'+p.color+'"><span class="cp-q-chip" style="'+partStyle(p)+'">'+esc(p.he||p.label)+'</span></button>').join('')+'</div>':'';
      return '<article class="cp-q-item'+(q.open?'':' closed')+'" data-qid="'+q.id+'"><header><span class="cp-q-num" style="background:'+q.color+'">'+n+'</span><span class="cp-q-kind">'+esc(q.pictures?'Match pictures':Q.KINDS[q.kind])+(q.open?'':' · closed')+'</span>'+eyeBtn(q)+'</header>'
        +promptHtml(q)+(q.kind==='who'?'<p class="cp-q-quote" dir="rtl" lang="he">“'+esc(wordsText(q.quote))+'”</p>':'')
        +right
        +'<div class="cp-q-tools">'
        +((q.kind==='select'||isSpan(q)||q.kind==='trope'||q.kind==='rashi')?'<button type="button" data-q="mark" data-qid="'+q.id+'" class="'+(marking?'on':'')+'">'+(marking?'Done marking':'Mark the answer')+'</button>':'')
        +((q.kind!=='typed'||q.key)&&!['teichen','amdat','timeline','family_tree'].includes(q.kind)?'<button type="button" data-q="show" data-qid="'+q.id+'" class="'+(q.shown?'on':'')+'">'+(q.shown?'Hide the answer':'Show the answer')+'</button>':'')
        +'<button type="button" data-q="big" data-qid="'+q.id+'" class="cp-q-bigbtn" title="Every answer to this question, big, to see and mark">All answers ⤢</button>'
        +'<button type="button" data-q="open" data-qid="'+q.id+'">'+(q.open?'Close':'Open again')+'</button>'
        +'<button type="button" data-q="remove" data-qid="'+q.id+'" aria-label="Remove question '+n+'">Remove</button></div>'
        +(marking&&q.kind==='select'?'<p class="helper">Tap the first and last word of the answer on the text. Tap them again to take them off.</p>':'')
        +(marking&&isSpan(q)?'<p class="helper">'+pickHelp(q)+'</p>'+chips:'')
        +(marking&&q.kind==='trope'?'<p class="helper">'+TROPE_HELP+'</p>'+tropeChips(T.mode.cat,'data-q'):'')
        +(marking&&q.kind==='rashi'?'<p class="helper">Pick a part, then tap its first and last word in the Rashi above.</p>'+rashiChips(T.mode.cat,'data-q'):'')
        +'<h4>Answers ('+answers.size+')</h4>'+body+'</article>';
    });
    drawBig();
    // The questions as an assignment in the Classroom (classroom-assign.js), when the Classroom is on this page.
    const foot=card.querySelector('.cp-q-foot');
    if(foot){
      const can=!!window.ClassPointerAssign&&T.questions.length>0;foot.hidden=!can;
      if(can&&!foot.firstChild)foot.innerHTML='<button type="button" data-q="assign" class="cp-q-assign">Send as an assignment…</button><p class="helper">The class does them in the Classroom, in class or at home; you mark them and send them back.</p>';
    }
  }
  // A question prepared before class (or kept for later): the class does not see it until "Ask now".
  // Put in order / Sort into columns: the teacher's answer, for the teacher only (until Show the answer).
  function activityKey(q){
    if(q.kind==='rashi')return rashiHtml(q,q.key,T.mode?.qid===q.id)+'<p class="cp-q-key">'+(q.key.length?'Your marking: '+esc(rashiText(q,q.key)):'No answer marked yet: press Mark the answer.')+'</p>';
    if(q.kind==='timeline')return '<p class="cp-q-key">Each boy makes his own timeline. You mark it.</p>';
    if(q.kind==='family_tree')return '<p class="cp-q-key">'+(q.key?.length?'Checked: <span dir="auto">'+q.key.map(r=>esc(r.child)+' → '+esc(r.parent)).join(' · ')+'</span>':'You mark each boy’s tree.')+'</p>';
    if(q.kind==='trope')return '<p class="cp-q-key">The answer: '+q.key.stops.length+' stops, '+q.key.groups.length+' groups ('+esc((Q.TROPE_LEVELS[q.level]||'').toLowerCase())+').</p>';
    if(q.kind==='wordbox')return '<div class="cp-q-key">'+q.boxes.map(b=>{const k=q.key?.[b.id]||{parts:[],meanings:[]};return '<p><span dir="rtl" lang="he">'+esc(b.text)+': '+esc(k.parts.join(' | '))+'</span> → <span dir="auto">'+esc(k.meanings.join(' | '))+(k.whole?' · '+esc(k.whole):'')+'</span></p>'}).join('')+'</div>';
    if(q.kind==='match')return '<div class="cp-q-key">'+q.words.map(w=>'<p><span dir="rtl" lang="he">'+esc(wordsText(w.ids,8))+'</span> → <span dir="auto">'+esc(q.options.find(o=>o.id===q.key[w.id])?.text||'')+'</span></p>').join('')+'</div>';
    if(q.kind==='amdat')return '<p class="cp-q-key">Rows: <span dir="rtl">'+q.rows.map(esc).join(' · ')+'</span></p>';
    if(q.kind==='teichen')return '<p class="cp-q-key">'+q.lines.length+' lines to translate.</p>';
    if(q.kind==='order')return '<p class="cp-q-key">Right order: <span dir="auto">'+q.key.map(id=>esc(q.items.find(x=>x.id===id)?.text||'')).join(' → ')+'</span></p>';
    if(q.kind==='sort')return '<div class="cp-q-key">'+q.columns.map(c=>'<p><b dir="auto">'+esc(c.label)+':</b> <span dir="auto">'+q.items.filter(it=>q.key[it.id]===c.id).map(it=>esc(it.text)).join(', ')+'</span></p>').join('')+'</div>';
    return '';
  }
  function keyText(q){
    if(['order','sort','match','wordbox','trope','timeline','family_tree','rashi'].includes(q.kind))return activityKey(q);
    if(q.kind==='teichen')return '<p class="cp-q-key">'+q.lines.length+' lines to translate.</p>';
    if(q.kind==='amdat')return '<p class="cp-q-key">Rows: <span dir="rtl">'+q.rows.map(esc).join(' · ')+'</span></p>';
    return q.kind==='who'?'<p class="cp-q-key">Right answer: <b dir="auto">'+esc(q.key)+'</b></p>':q.kind==='typed'?(q.key?'<p class="cp-q-key">Your answer: '+esc(q.key)+'</p>':'')
      :q.kind==='select'?'<p class="cp-q-key">'+(q.key.length?'Your answer: <span dir="rtl" lang="he">'+esc(wordsText(q.key))+'</span>':'No answer marked yet.')+'</p>'
      :'<p class="cp-q-key">'+(q.key.length?'Your marking: '+q.key.length+' parts':'No answer marked yet.')+'</p>';
  }
  function readyItem(q){
    const marking=T.mode?.qid===q.id;
    const chips=marking&&isSpan(q)&&Q.partsFor(q.kind).length>1?'<div class="cp-q-chips">'+Q.partsFor(q.kind).map(p=>'<button type="button" data-q="cat" data-cat="'+p.id+'" class="'+(T.mode.cat===p.id?'on':'')+'" style="--pc:'+p.color+'"><span class="cp-q-chip" style="'+partStyle(p)+'">'+esc(p.he||p.label)+'</span></button>').join('')+'</div>':'';
    return '<article class="cp-q-item ready" data-qid="'+q.id+'"><header><span class="cp-q-num" style="background:'+q.color+'" aria-hidden="true">•</span><span class="cp-q-kind">'+esc(q.pictures?'Match pictures':Q.KINDS[q.kind])+' · ready</span>'+eyeBtn(q)+'</header>'
      +promptHtml(q)+(q.kind==='who'?'<p class="cp-q-quote" dir="rtl" lang="he">“'+esc(wordsText(q.quote))+'”</p>':'')+keyText(q)
      +'<div class="cp-q-tools"><button type="button" data-q="ask-ready" data-qid="'+q.id+'" class="cp-q-ask-now">Ask now</button>'
      +((q.kind==='select'||isSpan(q)||q.kind==='trope'||q.kind==='rashi')?'<button type="button" data-q="mark" data-qid="'+q.id+'" class="'+(marking?'on':'')+'">'+(marking?'Done marking':'Mark the answer')+'</button>':'')
      +'<button type="button" data-q="remove" data-qid="'+q.id+'">Remove</button></div>'
      +(marking&&q.kind==='select'?'<p class="helper">Tap the first and last word of the answer on the text. Tap them again to take them off.</p>':'')
      +(marking&&isSpan(q)?'<p class="helper">'+pickHelp(q)+'</p>'+chips:'')
      +(marking&&q.kind==='trope'?'<p class="helper">'+TROPE_HELP+'</p>'+tropeChips(T.mode.cat,'data-q'):'')
      +(marking&&q.kind==='rashi'?'<p class="helper">Pick a part, then tap its first and last word in the Rashi above.</p>'+rashiChips(T.mode.cat,'data-q'):'')
      +'</article>';
  }
  function onCardClick(event){
    const r=event.target.closest('[data-r]');
    if(r){const q=T.questions.find(x=>x.id===r.closest('[data-qid]')?.dataset.qid);if(!q||T.mode?.qid!==q.id)return;
      if(rAnchor?.qid!==q.id){rAnchor={qid:q.id,id:r.dataset.r};renderList();return}
      const a=rAnchor.id;rAnchor=null;q.key=Q.markSpan(q.key,Q.rashiIds(q),a,r.dataset.r,T.mode.cat);changed();return}
    const t=event.target.closest('button');if(!t)return;
    const what=t.dataset.q,q=T.questions.find(x=>x.id===t.dataset.qid);
    if(what==='fold'){$('cpQPanel').classList.toggle('collapsed');return}
    if(what==='hide'){$('cpQPanel').hidden=true;window.ClassPointerDock?.sync?.();return}
    if(what==='catchup'){for(const m of students())try{B.send(m.connection,{type:'text-q-catchup'})}catch{};B.status('Everyone is back where you are.');return}
    if(what==='pick-quote'){T.mode=T.mode?.type==='quote'?null:{type:'quote'};anchor=null;if(T.mode&&B.navigating?.()===false)B.status('Pick the ↖ arrow on the toolbar, then tap the words.');renderComposer();refreshMarks();repaint();return}
    if(what==='ask')return ask();
    if(what==='keep')return ask(true);
    if(what==='pick-pair'){T.mode=T.mode?.type==='pair'?null:{type:'pair'};anchor=null;if(T.mode&&B.navigating?.()===false)B.status('Pick the ↖ arrow on the toolbar, then tap the words.');renderComposer();refreshMarks();repaint();return}
    if(what==='pair-add'){const inp=$('cpQPanel').querySelector('[data-q="pair-text"]'),text=inp?.value.trim();if(!T.draftPair?.ids?.length||!text){inp?.focus();return}if(T.draftPairs.length>=Q.LIMITS.pairs)return;T.draftPairs.push({ids:T.draftPair.ids,text});T.draftPair=null;renderComposer();refreshMarks();repaint();return}
    if(what==='rashi-again'){T.rashi={key:null,list:null,error:'',loading:false};loadRashi();renderComposer();return}
    if(what==='pick-wb'){T.mode=T.mode?.type==='wbword'?null:{type:'wbword'};anchor=null;if(T.mode&&B.navigating?.()===false)B.status('Pick the ↖ arrow on the toolbar, then tap the words.');renderComposer();refreshMarks();repaint();return}
    if(what==='wb-x'){T.draftBoxes.splice(+t.dataset.i,1);renderComposer();refreshMarks();repaint();return}
    if(what==='wb-split'||what==='wb-join'){const b=T.draftBoxes[+t.dataset.i];if(b){wbToggleCut(b,+t.dataset.at);renderComposer()}return}
    if(what==='my-trope'){myTropeDialog();return}
    if(what==='pk-all'){const every=pkSegs().size===T.lesson.segments.length;T.pk.segs=every?new Set():new Set(T.lesson.segments.map((_,i)=>i));renderComposer();return}
    if(what==='pk-seg'){const s=new Set(pkSegs()),i=+t.dataset.i;s.has(i)?s.delete(i):s.add(i);T.pk.segs=s;renderComposer();return}
    if(what==='fold-group'){const g=t.dataset.group;if(T.folded.has(g))T.folded.delete(g);else T.folded.add(g);renderList();return}
    if(what==='ask-group'){
      const g=t.dataset.group,run=T.questions.filter(x=>x.ready&&x.group===g);if(!run.length)return;
      for(const x of run){x.ready=false;x.open=true;if(T.mode?.qid===x.id)T.mode=null}
      T.questions=[...T.questions.filter(x=>!x.ready&&!run.includes(x)),...run,...T.questions.filter(x=>x.ready)];
      changed();B.status(run.length+' questions are on the boys’ screens.');return;
    }
    if(what==='pair-x'){T.draftPairs.splice(+t.dataset.i,1);renderComposer();refreshMarks();repaint();return}
    if(what==='assign'){window.ClassPointerAssign?.open?.();return}
    if(what==='from-pdf'){window.ClassPointerWorksheet?.open?.();return}
    if(what==='daily-sets'){window.ClassPointerDailySets?.open?.();return}
    if(what==='eye'){const id=t.dataset.qid;if(T.view.hidden.has(id))T.view.hidden.delete(id);else T.view.hidden.add(id);changed();return}
    if(what==='cat'){if(T.mode)T.mode.cat=t.dataset.cat;anchor=null;renderList();return}
    if(!q)return;
    if(what==='mark'){T.mode=T.mode?.qid===q.id?null:{type:'key',qid:q.id,cat:q.kind==='trope'?'group':q.kind==='rashi'?'question':Q.partsFor(q.kind)[0]?.id||'opening'};anchor=null;if(T.mode&&B.navigating?.()===false)B.status('Pick the ↖ arrow on the toolbar, then tap the words.');changed();return}
    if(what==='show'){q.shown=!q.shown;changed();return}
    if(what==='ask-ready'){
      // Asked now: it goes after the questions already asked (their numbers stay), and the class gets it.
      q.ready=false;q.open=true;if(T.mode?.qid===q.id)T.mode=null;
      T.questions=[...T.questions.filter(x=>x!==q&&!x.ready),q,...T.questions.filter(x=>x!==q&&x.ready)];
      changed();B.status('Question '+T.questions.filter(x=>!x.ready).length+' is on the boys’ screens.');return;
    }
    if(what==='open'){q.open=!q.open;if(!q.open&&T.mode?.qid===q.id)T.mode=null;changed();return}
    if(what==='tmark'){const n=setMark(q,t.dataset.key,t.dataset.v);renderList();publish();if(n>1)B.status('Marked for all '+n+' boys with the same answer.');return}
    if(what==='remove'){if(!confirm('Remove this question and its answers?'))return;T.questions=T.questions.filter(x=>x!==q);T.answers.delete(q.id);T.marks.delete(q.id);T.verdicts.delete(q.id);T.board=T.board.filter(b=>b.qid!==q.id);if(T.mode?.qid===q.id)T.mode=null;changed();return}
    if(what==='board')toggleBoard(q,t.dataset.key);
    if(what==='big')openBig(q.id);
  }
  // A boy's answer on the board for the class (or taken off it).
  function toggleBoard(q,key){
    const i=T.board.findIndex(b=>b.key===key&&b.qid===q.id);
    if(i>=0)T.board.splice(i,1);
    else{const a=T.answers.get(q.id)?.get(key);if(a){T.board.push({key,qid:q.id,name:a.name,color:q.kind==='select'?a.color:'#2563eb',ids:q.kind==='select'?a.answer:[],spans:isSpan(q)?a.answer:[]});if(T.board.length>8)T.board.shift()}}
    changed();
  }

  // ---------- All answers, big (as the Classroom's All answers) ----------
  // Every boy's answer to one asked question on most of the screen, the same answers as one card. ✓ ½ ✗ mark a card
  // (one mark for every boy with that answer, and for a boy who gives it later); ◀ ▶ and the arrow keys go to the other
  // questions asked. New answers come in as the boys send them; the cards keep their places.
  let big=null; // {d (the dialog), qid, order: qid -> [answer signatures in the order shown]}
  const HE=/[\u0590-\u05FF]/;
  function bigAnswer(q,a){
    if(q.kind==='typed')return '<span dir="auto">'+esc(a)+'</span>';
    if(q.kind==='teichen')return '<ol class="cp-aa-lines">'+q.lines.map((ids,i)=>a[i]?'<li><span class="he" dir="rtl" lang="he">'+esc(wordsText(ids,40))+'</span> <span dir="auto">'+esc(a[i])+'</span></li>':'').join('')+'</ol>';
    if(q.kind==='amdat')return '<table class="cp-aa-amdat"><tr><th></th>'+Q.AMDAT_COLS.slice(1).map(c=>'<th>'+esc(c.he)+'</th>').join('')+'</tr>'+q.rows.map((r,i)=>'<tr><th dir="rtl">'+esc(r)+'</th>'+[1,2,3].map(c=>'<td dir="auto">'+esc(a[i+'.'+c]||'')+'</td>').join('')+'</tr>').join('')+'</table>';
    if(q.kind==='wordbox')return q.boxes.map(b=>{const x=a[b.id];if(!x)return '';const t=id=>b.tiles.find(y=>y.id===id)?.t||'';return '<p><b class="he" dir="rtl" lang="he">'+esc(x.parts.map(p=>p.map(t).join('')).join(' | '))+'</b>'+(x.meanings.some(Boolean)?' = <span dir="auto">'+esc(x.meanings.join(' | '))+'</span>':'')+(x.whole?' · <span dir="auto">'+esc(x.whole)+'</span>':'')+'</p>'}).join('');
    if(q.kind==='timeline')return '<ol class="cp-aa-lines">'+Q.sortTimeline(a).map(e=>'<li dir="auto">'+esc([e.date,e.picture,e.text].filter(Boolean).join(' '))+'</li>').join('')+'</ol>';
    const t=answerText(q,a);return '<span'+(HE.test(t)?' class="he" dir="rtl" lang="he"':' dir="auto"')+'>'+esc(t)+'</span>';
  }
  function openBig(qid){
    if(big)big.d.close();
    const d=document.createElement('dialog');d.className='cp-aa';d.setAttribute('aria-labelledby','cpAaTitle');
    document.body.appendChild(d);big={d,qid,order:new Map()};
    const onKey=e=>{if(!big||e.target.matches?.('input, textarea, select'))return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){goBig(e.key==='ArrowRight'?1:-1);e.preventDefault()}};
    document.addEventListener('keydown',onKey);
    d.addEventListener('close',()=>{document.removeEventListener('keydown',onKey);d.remove();if(big?.d===d)big=null});
    d.addEventListener('click',onBigClick);
    drawBig();d.showModal();
  }
  function goBig(step){const asked=T.questions.filter(q=>!q.ready),i=asked.findIndex(q=>q.id===big.qid)+step;if(i>=0&&i<asked.length){big.qid=asked[i].id;drawBig();big.d.querySelector('.cp-aa-grid')?.scrollTo(0,0)}}
  function drawBig(){
    if(!big)return;
    const asked=T.questions.filter(q=>!q.ready);let i=asked.findIndex(q=>q.id===big.qid);
    if(i<0){if(!asked.length){big.d.close();return}i=0;big.qid=asked[0].id}
    const q=asked[i],answers=T.answers.get(q.id)||new Map(),marked=Q.MARKED_KINDS.includes(q.kind),by=new Map();
    for(const [key,a] of answers){const sig=Q.answerSig(q,a.answer)||'k:'+key;if(!by.has(sig))by.set(sig,{a:a.answer,people:[]});by.get(sig).people.push({key,name:a.name,color:a.color})}
    const seen=big.order.get(q.id)||[],order=[...seen.filter(s=>by.has(s)),...[...by.keys()].filter(s=>!seen.includes(s)).sort((x,y)=>by.get(y).people.length-by.get(x).people.length)];
    big.order.set(q.id,order);
    const none=students().filter(m=>!answers.has(keyOf(m)));
    const cards=order.map(sig=>{
      const g=by.get(sig),k0=g.people[0].key,tm=marked?markOf(q,k0):null,ok=marked?null:Q.check(q,g.a),onBoard=T.board.some(b=>b.key===k0&&b.qid===q.id);
      return '<article class="cp-aa-card '+(marked?tm||'open':ok===true?'right':ok===false?'wrong':'open')+'">'
        +'<div class="cp-aa-text">'+bigAnswer(q,g.a)+'</div>'
        +'<div class="cp-aa-people">'+g.people.map(p=>'<span class="cp-aa-name"><span class="cp-dot" style="background:'+esc(p.color||'#94a3b8')+'"></span>'+esc(p.name)+'</span>').join('')+(g.people.length>1?'<span class="cp-q-same">'+g.people.length+' the same</span>':'')+'</div>'
        +'<div class="cp-aa-marks">'+(marked?[['right','✓','Right'],['half','½','Partly'],['wrong','✗','Not right']].map(([v,s,l])=>'<button type="button" class="cp-aa-mk '+v+(tm===v?' on':'')+'" data-aa="mark" data-v="'+v+'" data-key="'+esc(k0)+'" aria-pressed="'+(tm===v)+'"><b>'+s+'</b> '+l+'</button>').join('')
          :(ok===true?'<span class="cp-aa-auto right">✓ Right</span>':ok===false?'<span class="cp-aa-auto wrong">✗ Not right</span>':''))
          +((q.kind==='select'||isSpan(q))?'<button type="button" class="cp-aa-board'+(onBoard?' on':'')+'" data-aa="board" data-key="'+esc(k0)+'">'+(onBoard?'Hide from the class':'Show the class')+'</button>':'')+'</div>'
        +'</article>'}).join('');
    const n=asked.indexOf(q)+1,keep=big.d.querySelector('.cp-aa-grid')?.scrollTop||0;
    big.d.innerHTML='<div class="cp-aa-head"><button type="button" class="cp-aa-nav" data-aa="prev"'+(i?'':' disabled')+' aria-label="The question before">◀</button>'
      +'<span class="cp-q-num" style="background:'+q.color+'">'+n+'</span><div class="cp-aa-title"><h2 id="cpAaTitle">'+(q.kind==='wordbox'&&q.boxes?.length===1?'<span class="he" dir="rtl" lang="he">'+esc(q.boxes[0].text)+'</span>':esc(q.prompt))+(q.segs?.length?' <small class="cp-q-where">'+esc(segsLabel(q.segs))+'</small>':'')+'</h2>'
      +'<small>Question '+n+' of '+asked.length+' · '+esc(q.pictures?'Match pictures':Q.KINDS[q.kind])+' · '+answers.size+' of '+students().length+' answered'+(q.open?'':' · closed')+'</small></div>'
      +'<button type="button" class="cp-aa-nav" data-aa="next"'+(i<asked.length-1?'':' disabled')+' aria-label="The next question">▶</button><button type="button" class="cp-aa-nav" data-aa="close" aria-label="Close">✕</button></div>'
      +(marked?'<p class="cp-aa-help">Boys with the same answer are one card: one mark counts for all of them, and for a boy who gives it later.</p>':'')
      +'<div class="cp-aa-grid">'+(cards||'<p class="cp-aa-empty">No answers yet. They come in here as the boys answer.</p>')+'</div>'
      +(none.length&&answers.size?'<p class="cp-aa-none">No answer yet: '+none.map(m=>esc(m.name)).join(', ')+'</p>':'');
    const grid=big.d.querySelector('.cp-aa-grid');if(grid)grid.scrollTop=keep;
  }
  function onBigClick(event){
    const t=event.target.closest('button[data-aa]');if(!t||!big)return;
    const q=T.questions.find(x=>x.id===big.qid),what=t.dataset.aa;
    if(what==='close'){big.d.close();return}
    if(what==='prev'||what==='next'){goBig(what==='next'?1:-1);return}
    if(!q)return;
    if(what==='mark'){const n=setMark(q,t.dataset.key,t.dataset.v);renderList();publish();if(n>1)B.status('Marked for all '+n+' boys with the same answer.');return}
    if(what==='board')toggleBoard(q,t.dataset.key);
  }
  function onCardChange(event){
    const t=event.target;
    if(t.name==='cpQLayout'){T.layout=t.value;publish();return}
    if(t.name==='cpQView'){T.view.only=t.value==='only';changed();return}
    if(t.dataset.q==='level'){T.tropeLevel=t.value;return}
    if(t.dataset.q==='pk-each'){T.pk.each=t.checked;return}
    if(t.dataset.q==='follow'){T.follow=t.checked;renderSettings();publish();return}
    if(t.dataset.q==='pictures'){T.matchPictures=t.checked;renderComposer();return}
    if(t.dataset.q==='rashi'){T.rashiPick=+t.value||0;renderComposer();return}
    if(t.name==='cpQKind'){T.kind=t.value;if(T.mode?.type==='quote'||T.mode?.type==='wbword')T.mode=null;renderComposer();refreshMarks();repaint()}
  }
  function onCardInput(event){
    const t=event.target,b=T.draftBoxes[+t.dataset?.i];if(!t.dataset?.wb||!b)return;
    if(t.dataset.wb==='whole')b.whole=t.value;else if(t.dataset.wb==='meaning'){b.meanings=b.meanings||[];b.meanings[+t.dataset.p]=t.value.trim()}
  }
  function ask(keep=false){
    const box=$('cpQPanel').querySelector('.cp-q-compose'),err=box.querySelector('.cp-q-error');
    const v=sel=>box.querySelector(sel)?.value||'';
    const data={prompt:v('textarea[data-q="prompt"]'),model:v('[data-q="model"]'),quote:T.draftQuote,who:v('[data-q="who"]'),toWhom:v('[data-q="to"]'),
      pairs:T.draftPairs,pictures:T.kind==='match'&&!!T.matchPictures,boxes:T.draftBoxes,level:v('[data-q="level"]'),marks:myTrope.marks,relations:v('[data-q="relations"]'),rashi:T.kind==='rashi'?T.rashi.list?.[T.rashiPick]:null,words:T.kind==='trope'?tropeWords():[],lines:TX.lessonInfo?.()?.rows||[],rows:v('[data-q="rows"]').split('\n'),events:v('[data-q="events"]').split('\n'),columns:[...box.querySelectorAll('[data-col]')].map(c=>({label:c.querySelector('[data-q="col-label"]').value,items:c.querySelector('[data-q="col-items"]').value.split('\n')}))};
    // Wordboxes: one question for each word, named by its word, made together (they fold into one line).
    if(T.kind==='wordbox'&&T.draftBoxes.length){
      if(T.questions.length+T.draftBoxes.length>Q.LIMITS.questions){err.textContent='That is a lot of questions: remove some first.';err.hidden=false;return}
      const group=T.draftBoxes.length>1?Math.random().toString(36).slice(2,10):null,made=[];
      for(const b of T.draftBoxes){
        const q=Q.makeQuestion('wordbox',{prompt:data.prompt||'Break the word into its parts and write what each part means.',boxes:[b]},{n:T.questions.length+made.length,order:T.order,textKind:T.lesson.kind});
        if(!q){err.textContent='The parts of '+b.text+' must be its letters (one to five parts).';err.hidden=false;return}
        if(group)q.group=group;if(keep){q.ready=true;q.open=false}made.push(q);
      }
      T.questions.push(...made);T.draftBoxes=[];if(T.mode?.type==='wbword')T.mode=null;
      box.querySelectorAll('textarea,input').forEach(i=>{i.value=''});
      renderComposer();changed();
      B.status(keep?made.length+(made.length===1?' wordbox is':' wordboxes are')+' in Ready to ask.':made.length===1?'Question '+T.questions.filter(x=>!x.ready).length+' is on the boys’ screens.':made.length+' wordbox questions are on the boys’ screens.');
      return;
    }
    if(pkOn()){
      const segs=[...pkSegs()].sort((a,b)=>a-b),all=segs.length===T.lesson.segments.length;
      if(!segs.length){err.textContent='Choose the pesukim first.';err.hidden=false;return}
      const list=T.pk.each&&segs.length>1?segs.map(i=>[i]):[all?null:segs];
      if(list.length>1){
        if(T.questions.length+list.length>Q.LIMITS.questions){err.textContent='That is a lot of questions: remove some first.';err.hidden=false;return}
        const group=Math.random().toString(36).slice(2,10),made=[];
        for(const s of list){const q=Q.makeQuestion(T.kind,{...data,segs:s},{n:T.questions.length+made.length,order:T.order,textKind:T.lesson.kind});
          if(q){q.group=group;if(keep){q.ready=true;q.open=false}made.push(q)}}
        if(!made.length){err.textContent=T.kind==='trope'?'These pesukim have no trope marks to make the answer from.':'Write the question first.';err.hidden=false;return}
        T.questions.push(...made);T.pk={segs:null,each:T.pk.each};
        box.querySelectorAll('textarea,input:not([type=checkbox])').forEach(i=>{i.value=''});
        renderComposer();changed();
        B.status(keep?made.length+' questions (one for each pasuk) are in Ready to ask.':made.length+' questions, one for each pasuk, are on the boys’ screens.');
        return;
      }
      if(list[0])data.segs=list[0];
    }
    const q=Q.makeQuestion(T.kind,data,{n:T.questions.length,order:T.order,textKind:T.lesson.kind,past:T.past});
    const badBox=T.kind==='wordbox'?T.draftBoxes.find(b=>!Q.wordParts(b.parts,b.text)):null;
    if(!q){err.textContent=T.kind==='rashi'?'Choose a Rashi first (wait for it to come from Sefaria).':T.kind==='trope'?'This text has no trope marks to make the answer from.':T.kind==='wordbox'?(badBox?'The parts of '+badBox.text+' must be its letters, with | between them (one to five parts).':'Choose at least one word on the text.'):T.kind==='match'?'Add at least two words with their translations.':T.kind==='amdat'?'Write who says it (אומר), one on each line.':T.kind==='teichen'?'This text has no lines to translate.':T.kind==='order'?'Write at least two things, one on each line.':T.kind==='sort'?'Name two columns and write what goes in each.':T.kind==='who'?(!T.draftQuote.length?'Choose the words on the text first.':'Write who said it and to whom (two different people).'):'Write the question first.';err.hidden=false;return}
    if(T.questions.length>=Q.LIMITS.questions){err.textContent='That is a lot of questions: remove some first.';err.hidden=false;return}
    if(keep){q.ready=true;q.open=false}
    T.questions.push(q);
    if(q.kind==='who'){T.past.push({who:q.who,toWhom:q.toWhom});T.draftQuote=[]}
    if(T.mode?.type==='quote'||T.mode?.type==='pair'||T.mode?.type==='wbword')T.mode=null;
    if(q.kind==='match'){T.draftPairs=[];T.draftPair=null}
    if(q.kind==='wordbox')T.draftBoxes=[];
    if(q.segs)T.pk.segs=null;
    box.querySelectorAll('textarea,input:not([type=checkbox])').forEach(i=>{i.value=''});
    renderComposer();changed();
    B.status(keep?'Kept in Ready to ask. The class does not see it until you press Ask now.':'Question '+T.questions.filter(x=>!x.ready).length+' is on the boys’ screens.');
  }

  // ---------- student ----------
  const S={questions:[],mine:{},marked:{},layout:'side',follow:true,board:[],lessonId:null,mode:null,wbPart:{}};
  function fromTeacher(m){
    if(isTeacher)return false;
    if(m.type==='text-q-catchup'){window.ClassPointerPdf?.catchUp?.();return true}
    const st=Q.cleanStudentState(m);if(!st)return true;
    if(st.lessonId!==S.lessonId){S.mode=null;anchor=null}
    Object.assign(S,{questions:st.questions,mine:st.mine,marked:st.marked,layout:st.layout,follow:st.follow,board:st.board,lessonId:st.lessonId});
    if(S.mode&&!S.questions.some(q=>q.id===S.mode.qid&&q.open))S.mode=null;
    syncStudentPane();refreshMarks();repaint();
    return true;
  }
  let sendTimers={};
  function answer(q,a){
    S.mine[q.id]=a;refreshMarks();repaint();renderStudentCard(q);
    clearTimeout(sendTimers[q.id]);sendTimers[q.id]=setTimeout(()=>TX.send({type:'text-q-answer',lessonId:S.lessonId,qid:q.id,answer:a}),q.kind==='typed'?500:60);
  }
  function pane(){
    let p=$('cpQuestions');
    if(!p){
      p=el('section','cp-q-pane');p.id='cpQuestions';p.setAttribute('aria-label','Questions');
      p.innerHTML='<div class="cp-q-bar" role="separator" tabindex="0" aria-label="Drag to give the text or the questions more room"><span></span></div><div class="cp-q-scroll"><h2>Questions</h2><div class="cp-q-cards"></div></div>';
      p.addEventListener('click',onPaneClick);p.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-a="wbslot"]')){e.preventDefault();e.target.click()}});p.addEventListener('change',onPaneChange);p.addEventListener('input',onPaneInput);
      for(const type of ['pointerdown','pointerup','pointermove','wheel','keydown'])p.addEventListener(type,e=>{if(!e.target.closest('.cp-q-bar'))e.stopPropagation()});
      dragBar(p.querySelector('.cp-q-bar'));
    }
    return p;
  }
  const PREF='cpQSplit';
  let split=(()=>{try{return JSON.parse(localStorage.getItem(PREF))||{}}catch{return {}}})();
  function saveSplit(){try{localStorage.setItem(PREF,JSON.stringify(split))}catch{}}
  function dragBar(bar){
    let drag=null;
    bar.addEventListener('pointerdown',e=>{const wrap=bar.closest('.cp-q-wrap');if(!wrap)return;drag={id:e.pointerId,r:wrap.getBoundingClientRect()};bar.setPointerCapture(e.pointerId);e.preventDefault()});
    bar.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;
      if(S.layout==='side')split.side=Math.round(Math.min(640,Math.max(260,drag.r.right-e.clientX)));
      else split.below=Math.min(.8,Math.max(.2,(e.clientY-drag.r.top)/drag.r.height));
      layoutPane()});
    const end=()=>{if(drag){drag=null;saveSplit();window.dispatchEvent(new Event('resize'))}};
    bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',end);
    bar.addEventListener('keydown',e=>{
      const d=['ArrowLeft','ArrowUp'].includes(e.key)?1:['ArrowRight','ArrowDown'].includes(e.key)?-1:0;if(!d)return;e.preventDefault();
      if(S.layout==='side')split.side=Math.min(640,Math.max(260,(split.side||360)+d*20));else split.below=Math.min(.8,Math.max(.2,(split.below||.55)-d*.05));
      saveSplit();layoutPane();window.dispatchEvent(new Event('resize'));
    });
  }
  let stageHeight='';
  function syncStudentPane(){
    const stage=$('stage');if(!stage)return;
    const show=S.questions.length>0&&TX.isOn();
    let wrap=stage.parentElement?.classList.contains('cp-q-wrap')?stage.parentElement:null;
    if(!show){
      if(wrap){wrap.classList.remove('cp-q-on','cp-q-side','cp-q-below');$('cpQuestions')&&($('cpQuestions').hidden=true);if(stageHeight!==null){stage.style.height=stageHeight;stageHeight=null}window.dispatchEvent(new Event('resize'))}
      window.ClassPointerPdf?.setOwnScroll?.(false);S.mode=null;
      return;
    }
    if(!wrap){wrap=el('div','cp-q-wrap');stage.before(wrap);wrap.append(stage,pane())}
    const p=pane();if(p.parentElement!==wrap)wrap.append(p);
    const was=wrap.className;
    if(stageHeight===null||stageHeight==='')stageHeight=stage.style.height||'';
    wrap.classList.add('cp-q-on');wrap.classList.toggle('cp-q-side',S.layout==='side');wrap.classList.toggle('cp-q-below',S.layout==='below');
    p.hidden=false;
    layoutPane();renderStudentCards();
    window.ClassPointerPdf?.setOwnScroll?.(!S.follow);
    if(wrap.className!==was){window.dispatchEvent(new Event('resize'));if(!was.includes('cp-q-on'))wrap.scrollIntoView?.({block:'start',behavior:'smooth'})}
  }
  function layoutPane(){
    const stage=$('stage'),wrap=stage?.parentElement;if(!wrap?.classList.contains('cp-q-wrap'))return;
    const full=document.body.classList.contains('lesson-expanded');
    wrap.style.setProperty('--cp-q-w',(split.side||360)+'px');
    // The text and the questions together fill one screen (as in the Classroom app's split windows).
    const h=Math.max(480,innerHeight-24);
    if(full){wrap.style.height='';stage.style.height=''}
    else if(S.layout==='below'){wrap.style.height=h+'px';stage.style.height=Math.round((h-18)*(split.below||.55))+'px'}
    else{wrap.style.height=h+'px';stage.style.height=h+'px'}
    window.dispatchEvent(new Event('resize'));
  }
  let lastH=0;addEventListener('resize',()=>{if(!isTeacher&&$('cpQuestions')&&!$('cpQuestions').hidden&&innerHeight!==lastH){lastH=innerHeight;layoutPane()}});
  // A teichen's Hebrew lines are written from the page: when the card came before the page, they are filled in once it is there.
  function fillLines(){if(!TX.inner()?.querySelector('.w[data-w]'))return;for(const td of pane().querySelectorAll('.cp-q-teichen td.he[data-ids], .cp-q-match .he[data-ids]'))if(!td.textContent.trim())td.textContent=wordsText(td.dataset.ids.split(' '),40)}
  function renderStudentCards(){
    const box=pane().querySelector('.cp-q-cards');
    const ids=S.questions.map(q=>q.id).join(',');
    if(box.dataset.ids!==ids){box.dataset.ids=ids;box.innerHTML=S.questions.map(q=>'<article class="cp-q-card" data-qid="'+q.id+'"></article>').join('')}
    S.questions.forEach(renderStudentCard);fillLines();setTimeout(fillLines,800);
  }
  function renderStudentCard(q){
    const card=pane().querySelector('.cp-q-card[data-qid="'+q.id+'"]');if(!card)return;
    const n=S.questions.indexOf(q)+1,a=S.mine[q.id],marking=S.mode?.qid===q.id;
    const focus=document.activeElement&&card.contains(document.activeElement)&&/^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
    // Shown or closed since it was drawn: drawn again, and the box he was typing in keeps his cursor.
    const same=card.dataset.shown===String(q.shown)&&card.dataset.open===String(q.open);
    const was=focus?{sel:['data-a','data-i','data-k'].filter(x=>document.activeElement.hasAttribute(x)).map(x=>'['+x+'="'+document.activeElement.getAttribute(x)+'"]').join(''),b:document.activeElement.closest('.cp-wb')?.dataset.b,at:document.activeElement.selectionStart}:null;
    if(focus&&same&&Q.MARKED_KINDS.includes(q.kind)){
      // Keep typing undisturbed: only the teacher's mark under the box changes.
      const mk=S.marked[q.id];let p=card.querySelector('.cp-q-tmark');
      if(!mk){p?.remove();return}
      if(!p){p=el('p');card.querySelector('textarea, .cp-q-teichen, .cp-q-amdat, .cp-wbs, .cp-q-acts')?.after(p)}
      p.className='cp-q-tmark '+mk;p.textContent='Your teacher: '+({right:'✓ Right',half:'½ Partly right',wrong:'✗ Not right'})[mk];
      return;
    }
    let h='<header><span class="cp-q-num" style="background:'+q.color+'">'+n+'</span><strong class="cp-q-prompt">'+esc(q.prompt)+(q.where?' <small class="cp-q-where">'+esc(q.where)+'</small>':'')+'</strong></header>';
    if(!q.open)h+='<p class="cp-q-closed">Your teacher closed this question.</p>';
    if(q.kind==='select'){
      h+=(a?.length?'<p class="cp-q-mine" dir="rtl" lang="he">'+esc(wordsText(a))+'</p>':'')
        +(q.open?'<div class="cp-q-tools"><button type="button" data-a="mark" class="'+(marking?'on':'')+'">'+(marking?'Tap the first word, then the last…':a?.length?'Choose more words':'Answer on the text')+'</button>'+(a?.length?'<button type="button" data-a="clear">Clear</button>':'')+'</div>':'');
      if(q.shown)h+='<p class="cp-q-key">The answer is outlined in green on the text.'+(a?.length?(Q.check(q,a)?' <b class="cp-q-ok">✓ You got it.</b>':''):'')+'</p>';
    }
    if(q.kind==='who'){
      h+='<p class="cp-q-quote" dir="rtl" lang="he">“'+esc(wordsText(q.quote))+'”</p><div class="cp-q-choices">'
        +q.choices.map(c=>'<label class="'+(q.shown&&q.key===c?'right':q.shown&&a===c?'wrong':'')+'"><input type="radio" name="cpQ'+q.id+'" value="'+esc(c)+'"'+(a===c?' checked':'')+(q.open?'':' disabled')+'><span dir="auto">'+esc(c)+'</span></label>').join('')+'</div>'
        +(q.shown?'<p class="cp-q-key">'+(a===q.key?'<b class="cp-q-ok">✓ Right.</b> ':'')+'The answer: <b dir="auto">'+esc(q.key)+'</b></p>':'');
    }
    if(q.kind==='amdat'){
      const mine=a&&typeof a==='object'?a:{};
      h+='<table class="cp-q-amdat" dir="rtl" lang="he"><thead><tr>'+Q.AMDAT_COLS.map(c=>'<th>'+c.he+'<small dir="ltr">'+c.en+'</small></th>').join('')+'</tr></thead><tbody>'
        +q.rows.map((r,ri)=>'<tr><th>'+esc(r)+'</th>'+[1,2,3].map(ci=>'<td><textarea data-a="acell" data-k="'+ri+'.'+ci+'" rows="2" maxlength="200" dir="auto" aria-label="'+esc(r)+': '+Q.AMDAT_COLS[ci].en+'"'+(q.open?'':' disabled')+'>'+esc(mine[ri+'.'+ci]||'')+'</textarea></td>').join('')+'</tr>').join('')+'</tbody></table>'
        +(S.marked[q.id]?'<p class="cp-q-tmark '+S.marked[q.id]+'">Your teacher: '+({right:'✓ Right',half:'½ Partly right',wrong:'✗ Not right'})[S.marked[q.id]]+'</p>':'');
    }
    if(q.kind==='teichen'){
      const mine=a&&typeof a==='object'?a:{};
      h+='<table class="cp-q-teichen"><tbody>'+q.lines.map((ids,i)=>'<tr><td class="he" dir="rtl" lang="he" data-ids="'+esc(ids.join(' '))+'">'+esc(wordsText(ids,40))+'</td><td><input data-a="tline" data-i="'+i+'" maxlength="200" dir="auto" value="'+esc(mine[i]||'')+'" aria-label="Teichen of line '+(i+1)+'"'+(q.open?'':' disabled')+'></td></tr>').join('')+'</tbody></table>'
        +(S.marked[q.id]?'<p class="cp-q-tmark '+S.marked[q.id]+'">Your teacher: '+({right:'✓ Right',half:'½ Partly right',wrong:'✗ Not right'})[S.marked[q.id]]+'</p>':'');
    }
    if(q.kind==='rashi'){
      const cat=S.mode?.qid===q.id?S.mode.cat:null,mine=Array.isArray(a)?a:[];
      h+=(q.open?'<p class="cp-q-help">Pick a part, then tap its first and last word in the Rashi. Tap them again to take them off.</p>'+rashiChips(cat,'data-a'):'')
        +rashiHtml(q,mine,q.open&&!!cat)
        +(q.shown?'<p class="cp-q-key">'+(Q.check(q,mine)?'<b class="cp-q-ok">✓ All right.</b> ':'')+'Your teacher’s marking:</p>'+rashiHtml(q,q.key||[],false):'');
    }
    if(q.kind==='timeline'){
      const list=Array.isArray(a)?a:[],dis=q.open?'':' disabled';
      h+='<ul class="cp-q-acts">'+list.map((e,i)=>'<li><input data-a="tl" data-k="date" data-i="'+i+'" maxlength="20" class="cp-q-date" placeholder="Year or date" aria-label="Date of event '+(i+1)+'" value="'+esc(e.date)+'"'+dis+'>'
        +'<input data-a="tl" data-k="text" data-i="'+i+'" maxlength="120" dir="auto" placeholder="What happened" aria-label="Event '+(i+1)+'" value="'+esc(e.text)+'"'+dis+'>'
        +'<input data-a="tl" data-k="picture" data-i="'+i+'" maxlength="8" class="cp-q-pic" placeholder="🖼️" aria-label="Picture for event '+(i+1)+' (an emoji)" value="'+esc(e.picture)+'"'+dis+'>'
        +(q.open?'<button type="button" data-a="tl-x" data-i="'+i+'" aria-label="Take out event '+(i+1)+'">✕</button>':'')+'</li>').join('')+'</ul>'
        +(q.open&&list.length<Q.LIMITS.events?'<div class="cp-q-tools"><button type="button" data-a="tl-add">＋ Event</button></div>':'')
        +timelineHtml(list)
        +(S.marked[q.id]?'<p class="cp-q-tmark '+S.marked[q.id]+'">Your teacher: '+({right:'✓ Right',half:'½ Partly right',wrong:'✗ Not right'})[S.marked[q.id]]+'</p>':'');
    }
    if(q.kind==='family_tree'){
      const list=Array.isArray(a)?a:[],dis=q.open?'':' disabled';
      h+='<ul class="cp-q-acts">'+list.map((p,i)=>'<li><input data-a="ft-name" data-i="'+i+'" maxlength="30" dir="auto" placeholder="Name" aria-label="Person '+(i+1)+'" value="'+esc(p.name)+'"'+dis+'>'
        +'<label class="cp-q-childof">child of <select data-a="ft-parent" data-i="'+i+'"'+dis+'><option value="">(top of the tree)</option>'+list.filter(o=>o.id!==p.id).map(o=>'<option value="'+esc(o.id)+'"'+(p.parent===o.id?' selected':'')+'>'+esc(o.name||'?')+'</option>').join('')+'</select></label>'
        +(q.open?'<button type="button" data-a="ft-x" data-i="'+i+'" aria-label="Take out '+esc(p.name||'this person')+'">✕</button>':'')+'</li>').join('')+'</ul>'
        +(q.open&&list.length<Q.LIMITS.people?'<div class="cp-q-tools"><button type="button" data-a="ft-add">＋ Person</button></div>':'')
        +'<div class="cp-q-tree" dir="auto">'+treeHtml(Q.buildTree(list))+'</div>'
        +(S.marked[q.id]?'<p class="cp-q-tmark '+S.marked[q.id]+'">Your teacher: '+({right:'✓ Right',half:'½ Partly right',wrong:'✗ Not right'})[S.marked[q.id]]+'</p>':'');
    }
    if(q.kind==='trope'){
      const cat=S.mode?.qid===q.id?S.mode.cat:null,mine=Q.cleanTrope(a),s=q.shown?Q.tropeScore(q,mine):null;
      h+=(q.open?'<p class="cp-q-help">'+TROPE_HELP+'</p>'+tropeChips(cat,'data-a'):'')
        +'<p class="cp-q-count">'+mine.groups.length+' group'+(mine.groups.length===1?'':'s')+' connected · '+mine.stops.length+' stop'+(mine.stops.length===1?'':'s')+'</p>'
        +(q.open&&!Q.tropeEmpty(mine)?'<div class="cp-q-tools"><button type="button" data-a="clear">Clear</button></div>':'')
        +(s?'<p class="cp-q-key">'+(Q.check(q,mine)?'<b class="cp-q-ok">✓ All right.</b> ':s.stops+' of '+s.of+' stops'+(s.extra?' (and '+s.extra+' extra)':'')+' and '+s.groups+' of '+s.groupsOf+' groups right. ')+'The answer is in green on the text.</p>':'');
    }
    if(q.kind==='wordbox'){
      // Each word: its part boxes (the one he fills is lit), the letter tiles, a meaning under each part and the whole word.
      const mine=a&&typeof a==='object'?a:{},key=q.shown&&q.key?q.key:null;
      h+=(q.open?'<p class="cp-q-help">Tap a box, then tap letters to put them in it. Tap a letter in a box to take it out.</p>':'')+'<div class="cp-wbs">'
        +q.boxes.map(b=>{
          const m=mine[b.id]||{},parts=Array.from({length:b.count},(_,i)=>m.parts?.[i]||[]),used=new Set(parts.flat()),on=S.wbPart[q.id+b.id]||0,k=key?.[b.id];
          const tile=id=>b.tiles.find(t=>t.id===id)?.t||'';
          return '<div class="cp-wb" data-b="'+b.id+'"><div class="cp-wb-word" dir="rtl" lang="he">'+esc(b.text)+'</div>'
            +'<div class="cp-wb-slots" dir="rtl">'+parts.map((p,i)=>'<div class="cp-wb-slot'+(q.open&&i===on?' on':'')+(k?(Q.sameLetters(p.map(tile).join(''),k.parts[i])?' right':' wrong'):'')+'" data-a="wbslot" data-i="'+i+'" role="button" tabindex="0" aria-pressed="'+(i===on)+'" aria-label="Part '+(i+1)+'">'
              +(p.map(id=>'<button type="button" class="cp-wb-tile" data-a="wbback" data-t="'+id+'" lang="he" aria-label="Take out '+esc(tile(id))+'"'+(q.open?'':' disabled')+'>'+esc(tile(id))+'</button>').join('')||'<span class="cp-wb-empty" aria-hidden="true"></span>')+'</div>').join('')+'</div>'
            +(q.open?'<div class="cp-wb-tiles" dir="rtl">'+b.tiles.filter(t=>!used.has(t.id)).map(t=>'<button type="button" class="cp-wb-tile" data-a="wbtile" data-t="'+t.id+'" lang="he">'+esc(t.t)+'</button>').join('')+'</div>':'')
            +'<div class="cp-wb-means" dir="rtl">'+parts.map((_,i)=>'<input data-a="wbmean" data-i="'+i+'" maxlength="40" dir="auto" placeholder="meaning" aria-label="Meaning of part '+(i+1)+'" value="'+esc(m.meanings?.[i]||'')+'"'+(q.open?'':' disabled')+'>').join('')+'</div>'
            +'<input class="cp-wb-whole" data-a="wbwhole" maxlength="80" dir="auto" placeholder="Meaning of the whole word" aria-label="Meaning of '+esc(b.text)+'" value="'+esc(m.whole||'')+'"'+(q.open?'':' disabled')+'>'
            +(k?'<p class="cp-q-key"><span dir="rtl" lang="he">'+esc(k.parts.join(' | '))+'</span> → <span dir="auto">'+esc(k.meanings.join(' | '))+(k.whole?' · '+esc(k.whole):'')+'</span></p>':'')+'</div>';
        }).join('')+'</div>'
        +(S.marked[q.id]?'<p class="cp-q-tmark '+S.marked[q.id]+'">Your teacher: '+({right:'✓ Right',half:'½ Partly right',wrong:'✗ Not right'})[S.marked[q.id]]+'</p>':'');
    }
    if(q.kind==='typed'){
      h+='<textarea rows="3" maxlength="600" data-a="typed" aria-label="Your answer"'+(q.open?'':' disabled')+'>'+esc(a||'')+'</textarea>'
        +(S.marked[q.id]?'<p class="cp-q-tmark '+S.marked[q.id]+'">Your teacher: '+({right:'✓ Right',half:'½ Partly right',wrong:'✗ Not right'})[S.marked[q.id]]+'</p>':'')
        +(q.shown&&q.key?'<p class="cp-q-key">Your teacher’s answer: '+esc(q.key)+'</p>':'');
    }
    if(q.kind==='order'){
      const cur=Array.isArray(a)&&a.length===q.items.length?a:q.items.map(x=>x.id),key=q.shown?q.key||[]:null;
      h+='<ol class="cp-q-order">'+cur.map((id,i)=>'<li class="'+(key?(key[i]===id?'right':'wrong'):'')+'"><span dir="auto">'+esc(q.items.find(x=>x.id===id)?.text||'')+'</span>'
        +(q.open?'<button type="button" data-a="up" data-i="'+i+'" aria-label="Move up"'+(i===0?' disabled':'')+'>↑</button><button type="button" data-a="down" data-i="'+i+'" aria-label="Move down"'+(i===cur.length-1?' disabled':'')+'>↓</button>':'')+'</li>').join('')+'</ol>'
        +(key?'<p class="cp-q-key">'+(Q.check(q,cur)?'<b class="cp-q-ok">✓ The right order.</b>':'Green: in the right place.')+'</p>':'');
    }
    if(q.kind==='match'){
      const mine=a&&typeof a==='object'?a:{},key=q.shown?q.key||{}:null;
      h+='<div class="cp-q-match'+(q.pictures?' pics':'')+'">'+q.words.map(w=>'<label class="cp-q-matchrow'+(key&&mine[w.id]?(mine[w.id]===key[w.id]?' right':' wrong'):'')+'"><span class="he" dir="rtl" lang="he" data-ids="'+esc(w.ids.join(' '))+'">'+esc(wordsText(w.ids,8))+'</span>'
        +'<select data-a="match" data-w="'+w.id+'"'+(q.open?'':' disabled')+'><option value="">Choose…</option>'+q.options.map(o=>'<option value="'+o.id+'"'+(mine[w.id]===o.id?' selected':'')+'>'+esc(o.text)+'</option>').join('')+'</select></label>').join('')+'</div>'
        +(key?'<p class="cp-q-key">'+(Q.check(q,mine)?'<b class="cp-q-ok">✓ All right.</b>':'Green: right. Red: another translation.')+'</p>':'');
    }
    if(q.kind==='sort'){
      const mine=a&&typeof a==='object'?a:{},key=q.shown?q.key||{}:null;
      h+='<div class="cp-q-sort">'+q.items.map(it=>'<div class="cp-q-sortrow'+(key&&mine[it.id]?(mine[it.id]===key[it.id]?' right':' wrong'):'')+'"><span dir="auto">'+esc(it.text)+'</span><span class="cp-q-sortcols">'
        +q.columns.map(c=>'<button type="button" data-a="col" data-item="'+it.id+'" data-col="'+c.id+'" class="'+(mine[it.id]===c.id?'on':'')+'" aria-pressed="'+(mine[it.id]===c.id)+'"'+(q.open?'':' disabled')+' dir="auto">'+esc(c.label)+'</button>').join('')+'</span></div>').join('')+'</div>'
        +(key?'<p class="cp-q-key">'+(Q.check(q,mine)?'<b class="cp-q-ok">✓ All right.</b>':'Green: right. Red: the other column.')+'</p>':'');
    }
    if(isSpan(q)){
      const cat=S.mode?.qid===q.id?S.mode.cat:null,set=Q.partsFor(q.kind);
      h+=(q.open?'<p class="cp-q-help">'+pickHelp(q)+'</p>'+(set.length>1
        ?'<div class="cp-q-chips">'+set.map(p=>'<button type="button" data-a="cat" data-cat="'+p.id+'" class="'+(cat===p.id?'on':'')+'" title="'+esc(p.label)+'"><span class="cp-q-chip" style="'+partStyle(p)+'">'+esc(p.he||p.label)+'</span></button>').join('')+'</div>'
        // One part (Mark words): one button, as for Select the words.
        :'<div class="cp-q-tools"><button type="button" data-a="cat" data-cat="'+set[0].id+'" class="'+(cat?'on':'')+'">'+(cat?'Tap the first word, then the last…':(a||[]).length?'Mark more words':'Answer on the text')+'</button></div>'):'')
        +((a||[]).length?'<ul class="cp-q-parts">'+a.map((s,i)=>{const p=Q.PART[s.cat];return '<li><span class="cp-q-chip" style="'+partStyle(p)+'">'+esc(p.he||p.label)+'</span> <span dir="rtl" lang="he">'+esc(wordsText(s.ids,6))+'</span>'+(q.open?'<button type="button" data-a="unpart" data-i="'+i+'" aria-label="Take off this part">✕</button>':'')+'</li>'}).join('')+'</ul>':'')
        +(q.shown?'<p class="cp-q-key">Your teacher’s marking is outlined in green on the text.'+(Q.check(q,a||[])?' <b class="cp-q-ok">✓ All right.</b>':'')+'</p>':'');
    }
    card.innerHTML=h;card.classList.toggle('closed',!q.open);card.style.setProperty('--qc',q.color);card.dataset.shown=String(q.shown);card.dataset.open=String(q.open);
    if(was?.sel){const back=card.querySelector((was.b?'.cp-wb[data-b="'+was.b+'"] ':'')+was.sel);if(back&&!back.disabled){back.focus();try{back.setSelectionRange(was.at,was.at)}catch{}}}
  }
  // Timeline (in date order) and family tree, drawn from what he has written so far.
  const timelineHtml=list=>'<ol class="cp-q-timeline">'+Q.sortTimeline(list.filter(e=>e.date||e.text)).map(e=>'<li><b>'+esc(e.date)+'</b>'+(e.picture?'<span class="cp-q-picshow">'+esc(e.picture)+'</span>':'')+'<span dir="auto">'+esc(e.text)+'</span></li>').join('')+'</ol>';
  const treeHtml=nodes=>nodes.length?'<ul>'+nodes.map(n=>'<li><span class="cp-q-node">'+esc(n.name||'?')+'</span>'+treeHtml(n.children)+'</li>').join('')+'</ul>':'';
  // Typing: kept and sent after a moment (the card is not drawn again, so the cursor stays); the picture of it is.
  function later(q,list){S.mine[q.id]=list;clearTimeout(sendTimers[q.id]);sendTimers[q.id]=setTimeout(()=>TX.send({type:'text-q-answer',lessonId:S.lessonId,qid:q.id,answer:S.mine[q.id]}),500)}
  // A boy's wordbox, changed: fn gets a copy of that box ({parts, meanings, whole}).
  function wbChange(q,bid,fn,later){
    const b=q.boxes.find(x=>x.id===bid);if(!b)return;
    const all={...(S.mine[q.id]||{})},m=all[bid]||{};
    const box={parts:Array.from({length:b.count},(_,i)=>[...(m.parts?.[i]||[])]),meanings:Array.from({length:b.count},(_,i)=>m.meanings?.[i]||''),whole:m.whole||''};
    fn(box,b);all[bid]=box;
    if(!later){answer(q,all);return}
    S.mine[q.id]=all;clearTimeout(sendTimers[q.id]);sendTimers[q.id]=setTimeout(()=>TX.send({type:'text-q-answer',lessonId:S.lessonId,qid:q.id,answer:S.mine[q.id]}),500);
  }
  function onPaneClick(event){
    const t=event.target.closest('button,[data-a="wbslot"],[data-r]');if(!t)return;
    const card=t.closest('.cp-q-card'),q=S.questions.find(x=>x.id===card?.dataset.qid);if(!q)return;
    if(t.dataset.a==='mark'){S.mode=S.mode?.qid===q.id?null:{qid:q.id};anchor=null;refreshMarks();repaint();renderStudentCards();return}
    if(t.dataset.a==='clear'){S.mode=null;anchor=null;answer(q,[]);renderStudentCards();return}
    if(t.dataset.a==='cat'){S.mode={qid:q.id,cat:t.dataset.cat};anchor=null;refreshMarks();repaint();renderStudentCards();return}
    if(t.dataset.a==='up'||t.dataset.a==='down'){
      const cur=(Array.isArray(S.mine[q.id])&&S.mine[q.id].length===q.items.length?S.mine[q.id]:q.items.map(x=>x.id)).slice(),i=+t.dataset.i,j=t.dataset.a==='up'?i-1:i+1;
      if(j<0||j>=cur.length)return;[cur[i],cur[j]]=[cur[j],cur[i]];answer(q,cur);return;
    }
    if(t.dataset.a==='col'){answer(q,{...(S.mine[q.id]||{}),[t.dataset.item]:t.dataset.col});return}
    if(q.open&&(t.dataset.a==='tl-add'||t.dataset.a==='tl-x')){const list=(Array.isArray(S.mine[q.id])?S.mine[q.id]:[]).map(e=>({...e}));if(t.dataset.a==='tl-add')list.push({date:'',text:'',picture:''});else list.splice(+t.dataset.i,1);answer(q,list);if(t.dataset.a==='tl-add')pane().querySelector('.cp-q-card[data-qid="'+q.id+'"] .cp-q-acts li:last-child input')?.focus();return}
    if(q.open&&(t.dataset.a==='ft-add'||t.dataset.a==='ft-x')){let list=(Array.isArray(S.mine[q.id])?S.mine[q.id]:[]).map(p=>({...p}));
      if(t.dataset.a==='ft-add')list.push({id:'p'+Math.random().toString(36).slice(2,8),name:'',parent:null});
      else{const [gone]=list.splice(+t.dataset.i,1);list=list.map(p=>p.parent===gone.id?{...p,parent:gone.parent??null}:p)}
      answer(q,list);if(t.dataset.a==='ft-add')pane().querySelector('.cp-q-card[data-qid="'+q.id+'"] .cp-q-acts li:last-child input')?.focus();return}
    const bid=t.closest('.cp-wb')?.dataset.b;
    if(q.kind==='wordbox'&&bid&&q.open){
      if(t.dataset.a==='wbslot'){S.wbPart[q.id+bid]=+t.dataset.i;renderStudentCard(q);pane().querySelector('.cp-q-card[data-qid="'+q.id+'"] .cp-wb[data-b="'+bid+'"] .cp-wb-tiles button')?.focus();return}
      if(t.dataset.a==='wbtile'){const on=S.wbPart[q.id+bid]||0;wbChange(q,bid,box=>{box.parts[on].push(t.dataset.t)});pane().querySelector('.cp-q-card[data-qid="'+q.id+'"] .cp-wb[data-b="'+bid+'"] .cp-wb-tiles button')?.focus();return}
      if(t.dataset.a==='wbback'){wbChange(q,bid,box=>{box.parts=box.parts.map(p=>p.filter(id=>id!==t.dataset.t))});return}
    }
    if(t.dataset.r&&q.kind==='rashi'){if(!q.open||S.mode?.qid!==q.id)return;
      if(rAnchor?.qid!==q.id){rAnchor={qid:q.id,id:t.dataset.r};renderStudentCard(q);return}
      const a0=rAnchor.id;rAnchor=null;answer(q,Q.markSpan(S.mine[q.id]||[],Q.rashiIds(q),a0,t.dataset.r,S.mode.cat));return}
    if(t.dataset.a==='unpart'){const list=(S.mine[q.id]||[]).slice();list.splice(+t.dataset.i,1);answer(q,list);return}
  }
  function onPaneChange(event){
    const t=event.target,card=t.closest('.cp-q-card'),q=S.questions.find(x=>x.id===card?.dataset.qid);if(!q)return;
    if(q.kind==='who'&&t.type==='radio')answer(q,t.value);
    if(q.kind==='family_tree'&&t.dataset.a==='ft-parent'){const list=(S.mine[q.id]||[]).map(p=>({...p}));list[+t.dataset.i].parent=t.value||null;answer(q,list);return}
    // A name, once written: the other boxes' choices and the tree have it.
    if(q.kind==='family_tree'&&t.dataset.a==='ft-name'){const p=(S.mine[q.id]||[])[+t.dataset.i];if(p)card.querySelectorAll('select[data-a="ft-parent"] option[value="'+p.id+'"]').forEach(o=>{o.textContent=p.name||'?'});return}
    if(q.kind==='match'&&t.dataset.a==='match'){const m={...(S.mine[q.id]||{})};if(t.value)m[t.dataset.w]=t.value;else delete m[t.dataset.w];answer(q,m)}
  }
  function onPaneInput(event){
    const t=event.target,card=t.closest('.cp-q-card'),q=S.questions.find(x=>x.id===card?.dataset.qid);if(!q)return;
    if(q.kind==='amdat'&&t.dataset.a==='acell'){const m={...(S.mine[q.id]||{})};if(t.value.trim())m[t.dataset.k]=t.value;else delete m[t.dataset.k];S.mine[q.id]=m;clearTimeout(sendTimers[q.id]);sendTimers[q.id]=setTimeout(()=>TX.send({type:'text-q-answer',lessonId:S.lessonId,qid:q.id,answer:S.mine[q.id]}),500);return}
    if(q.kind==='teichen'&&t.dataset.a==='tline'){const m={...(S.mine[q.id]||{})};if(t.value.trim())m[t.dataset.i]=t.value;else delete m[t.dataset.i];S.mine[q.id]=m;clearTimeout(sendTimers[q.id]);sendTimers[q.id]=setTimeout(()=>TX.send({type:'text-q-answer',lessonId:S.lessonId,qid:q.id,answer:S.mine[q.id]}),500);return}
    if(q.kind==='timeline'&&t.dataset.a==='tl'){const list=(S.mine[q.id]||[]).map(e=>({...e}));if(!list[+t.dataset.i])return;list[+t.dataset.i][t.dataset.k]=t.value;later(q,list);const ol=card.querySelector('.cp-q-timeline');if(ol)ol.outerHTML=timelineHtml(list);return}
    if(q.kind==='family_tree'&&t.dataset.a==='ft-name'){const list=(S.mine[q.id]||[]).map(p=>({...p}));if(!list[+t.dataset.i])return;list[+t.dataset.i].name=t.value;later(q,list);const tr=card.querySelector('.cp-q-tree');if(tr)tr.innerHTML=treeHtml(Q.buildTree(list));return}
    if(q.kind==='wordbox'&&(t.dataset.a==='wbmean'||t.dataset.a==='wbwhole')){const bid=t.closest('.cp-wb')?.dataset.b;wbChange(q,bid,box=>{if(t.dataset.a==='wbwhole')box.whole=t.value;else box.meanings[+t.dataset.i]=t.value},true);return}
    if(q.kind==='typed'&&t.dataset.a==='typed'){S.mine[q.id]=t.value;clearTimeout(sendTimers[q.id]);sendTimers[q.id]=setTimeout(()=>TX.send({type:'text-q-answer',lessonId:S.lessonId,qid:q.id,answer:t.value}),500)}
  }
  // Full screen on a student's screen: keep the questions on screen beside or below the lesson.
  new MutationObserver(()=>{if(!isTeacher&&S.questions.length)layoutPane()}).observe(document.body,{attributes:true,attributeFilter:['class']});
})();
