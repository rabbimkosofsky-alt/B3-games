'use strict';
// Live Test, the teacher's page: make tests (kept in this browser), give one live, watch the answers come in,
// mark by hand what needs it, show the answers, and take the results as a spreadsheet.
// Students connect straight to this page (PeerJS, like Class Pointer). Nothing is saved on a server.
(function(){
  const T=window.LiveTestCore,AUTH=window.LiveTestAuth;
  const app=document.getElementById('app');
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  const btn=(text,fn,cls,title)=>{const b=el('button',cls||'',text);b.type='button';b.addEventListener('click',fn);if(title)b.title=title;return b};
  const KEY='liveTests',LIVE_KEY='liveTestLive';
  const uid=()=>Math.random().toString(36).slice(2,10);
  const code=()=>{const a='abcdefghjkmnpqrstuvwxyz23456789',r=new Uint32Array(6);crypto.getRandomValues(r);return [...r].map(x=>a[x%a.length]).join('')};

  // ---------- my tests (this browser) ----------
  const loadTests=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v:[]}catch{return []}};
  let tests=loadTests();
  function saveTests(){try{localStorage.setItem(KEY,JSON.stringify(tests))}catch{alert('This browser could not keep your tests (storage full?).')}}
  const find=id=>tests.find(t=>t.id===id);

  let view='list',editing=null;
  function render(){
    if(view==='edit')renderEditor();else if(view==='live')renderLive();else renderList();
  }

  // ---------- the list ----------
  function renderList(){
    app.replaceChildren();
    const head=el('div','lt-head');head.append(el('h1',null,'📋 Live Test'),el('p','lt-sub','Make a test, give it live, and see every answer as it comes in. Your tests stay in this browser.'));
    app.append(head);
    if(!AUTH.ready)app.append(el('p','lt-warn','⚠ '+AUTH.why+' You can make tests now; students can join once it is set up.'));
    const saved=savedLive();
    if(saved){const b=el('div','lt-banner');b.append(el('span',null,'A live test is still going: '+saved.title+'. '),btn('Go back to it',()=>resumeLive(saved),'primary'),btn('End it',()=>{if(confirm('End that test? Its answers will be lost unless you took the spreadsheet.')){clearLive();render()}}));app.append(b)}
    const row=el('div','lt-row');row.append(btn('＋ New test',()=>{const t={id:uid(),title:'New test',questions:[]};tests.unshift(t);saveTests();edit(t.id)},'primary'),btn('📚 From Chumash drills',openDrills));app.append(row);
    if(!tests.length){app.append(el('p','lt-empty','No tests yet.'));return}
    const list=el('div','lt-tests');
    for(const t of tests){
      const qs=T.cleanQuestions(t.questions),bad=qs.filter(q=>T.problems(q)).length,card=el('div','lt-test');
      const info=el('div','lt-test-info');info.append(el('strong',null,t.title||'Untitled'),el('span','lt-sub',qs.length+' questions · '+T.maxScore(qs)+' points'+(bad?' · ⚠ '+bad+' not ready':'')));
      const acts=el('div','lt-row');
      acts.append(btn('▶ Give live',()=>startDialog(t),'primary'),btn('Edit',()=>edit(t.id)),btn('Copy',()=>{tests.unshift({...structuredClone(t),id:uid(),title:t.title+' (copy)'});saveTests();render()}),
        btn('Delete',()=>{if(confirm('Delete “'+t.title+'”?')){tests=tests.filter(x=>x!==t);saveTests();render()}},'danger'));
      card.append(info,acts);list.append(card);
    }
    app.append(list);
  }

  // ---------- the editor ----------
  function edit(id){editing=id;view='edit';render()}
  const blank=type=>({id:'q'+uid(),type,prompt:'',points:1,options:type==='mc'||type==='multi'?['','']:type==='order'?['','','']:type==='match'?['','']:[],answer:type==='multi'?[]:type==='short'?[]:type==='tf'?true:type==='number'?{value:0,tol:0}:type==='match'?['','']:0});
  function renderEditor(){
    const t=find(editing);if(!t){view='list';return render()}
    const keepY=window.scrollY;app.replaceChildren();
    const head=el('div','lt-head lt-edit-head'),title=el('input','lt-title');title.value=t.title;title.maxLength=120;title.setAttribute('aria-label','Name of the test');
    title.addEventListener('input',()=>{t.title=title.value;saveTests()});
    head.append(btn('← My tests',()=>{view='list';render()}),title,btn('▶ Give live',()=>startDialog(t),'primary'));
    app.append(head);
    const qs=t.questions;
    qs.forEach((q,i)=>app.append(questionCard(t,q,i)));
    const add=el('div','lt-row lt-add');add.append(el('span','lt-sub','Add a question:'));
    for(const type of T.QUESTION_TYPES)add.append(btn(T.TYPE_LABELS[type].replace(' (you mark it)',''),()=>{qs.push(blank(type));saveTests();render();setTimeout(()=>window.scrollTo(0,document.body.scrollHeight),0)}));
    app.append(add);
    window.scrollTo(0,keepY);
  }
  function questionCard(t,q,i){
    const card=el('section','lt-q'),qs=t.questions,changed=()=>saveTests(),redraw=()=>{saveTests();render()};
    const top=el('div','lt-q-top');
    const type=el('select');for(const k of T.QUESTION_TYPES){const o=el('option',null,T.TYPE_LABELS[k]);o.value=k;if(k===q.type)o.selected=true;type.append(o)}
    type.addEventListener('change',()=>{const n=blank(type.value);n.id=q.id;n.prompt=q.prompt;n.points=q.points;n.section=q.section;qs[i]=n;redraw()});
    const pts=el('input','lt-num');pts.type='number';pts.min='0.5';pts.max='100';pts.step='0.5';pts.value=q.points;pts.title='Points';pts.addEventListener('input',()=>{q.points=Number(pts.value)||1;changed()});
    const sec=el('input','lt-sec');sec.placeholder='Part (optional): Translation, Comprehension, Rashi';sec.value=q.section||'';sec.maxLength=60;sec.addEventListener('input',()=>{q.section=sec.value;changed()});
    top.append(el('strong',null,'Q'+(i+1)),type,el('span','lt-sub','points'),pts,sec,
      btn('▲',()=>{if(i>0){[qs[i-1],qs[i]]=[qs[i],qs[i-1]];redraw()}},'lt-icon','Move up'),btn('▼',()=>{if(i<qs.length-1){[qs[i+1],qs[i]]=[qs[i],qs[i+1]];redraw()}},'lt-icon','Move down'),
      btn('⧉',()=>{qs.splice(i+1,0,{...structuredClone(q),id:'q'+uid()});redraw()},'lt-icon','Copy'),btn('🗑',()=>{qs.splice(i,1);redraw()},'lt-icon','Delete'));
    card.append(top);
    const prompt=el('textarea','lt-prompt');prompt.rows=2;prompt.dir='auto';prompt.placeholder=q.type==='match'?'Instructions (optional), e.g. Match the words to their meaning':'The question';prompt.value=q.prompt||'';
    prompt.addEventListener('input',()=>{q.prompt=prompt.value;changed()});card.append(prompt);
    card.append(answerEditor(q,changed,redraw));
    const guide=el('textarea','lt-guide');guide.rows=1;guide.dir='auto';guide.value=q.guide||'';
    guide.placeholder=q.type==='open'?'Answer guide: what a good answer says (only you see it)':'Why (optional): shown with the right answer';
    guide.addEventListener('input',()=>{q.guide=guide.value;changed()});card.append(guide);
    const problem=T.problems(T.cleanQuestions([q])[0]);if(problem)card.append(el('p','lt-problem','⚠ '+problem));
    return card;
  }
  function answerEditor(q,changed,redraw){
    const box=el('div','lt-answer');
    const text=(value,on,ph)=>{const i=el('input');i.value=value||'';i.dir='auto';i.placeholder=ph||'';i.maxLength=300;i.addEventListener('input',()=>{on(i.value);changed()});return i};
    if(q.type==='mc'||q.type==='multi'){
      q.options.forEach((o,k)=>{
        const r=el('label','lt-opt'),mark=el('input');mark.type=q.type==='mc'?'radio':'checkbox';mark.name='right-'+q.id;
        mark.checked=q.type==='mc'?Number(q.answer)===k:(q.answer||[]).includes(k);mark.title='The right answer';
        mark.addEventListener('change',()=>{if(q.type==='mc')q.answer=k;else{const s=new Set(q.answer||[]);mark.checked?s.add(k):s.delete(k);q.answer=[...s]}changed()});
        r.append(mark,text(o,v=>{q.options[k]=v},'Choice '+(k+1)),btn('✕',()=>{q.options.splice(k,1);if(q.type==='mc'&&q.answer>=q.options.length)q.answer=0;if(q.type==='multi')q.answer=(q.answer||[]).filter(x=>x!==k).map(x=>x>k?x-1:x);redraw()},'lt-icon','Remove'));
        box.append(r);
      });
      if(q.options.length<10)box.append(btn('＋ Choice',()=>{q.options.push('');redraw()}));
      box.append(el('p','lt-sub',q.type==='mc'?'Pick the right answer with the round button.':'Tick every right answer. Wrong picks take points off.'));
    }else if(q.type==='tf'){
      for(const [v,label] of [[true,'True'],[false,'False']]){const r=el('label','lt-opt'),m=el('input');m.type='radio';m.name='tf-'+q.id;m.checked=Boolean(q.answer)===v;m.addEventListener('change',()=>{q.answer=v;changed()});r.append(m,document.createTextNode(' '+label+' is right'));box.append(r)}
    }else if(q.type==='short'){
      const a=el('textarea');a.rows=2;a.dir='auto';a.value=(q.answer||[]).join('\n');a.placeholder='Accepted answers, one on each line';a.addEventListener('input',()=>{q.answer=a.value.split('\n');changed()});
      box.append(a,el('p','lt-sub','A one-word answer is marked by itself (nekudos and capitals do not matter). Longer answers you mark by hand.'));
    }else if(q.type==='number'){
      const v=el('input','lt-num'),tol=el('input','lt-num');v.type=tol.type='number';v.value=q.answer?.value??0;tol.value=q.answer?.tol??0;
      v.addEventListener('input',()=>{q.answer={...q.answer,value:Number(v.value)};changed()});tol.addEventListener('input',()=>{q.answer={...q.answer,tol:Number(tol.value)};changed()});
      box.append(el('span',null,'Answer '),v,el('span',null,' give or take '),tol);
    }else if(q.type==='order'){
      q.options.forEach((o,k)=>{const r=el('div','lt-opt');r.append(el('span','lt-sub',(k+1)+'.'),text(o,v=>{q.options[k]=v},'Item '+(k+1)),btn('✕',()=>{q.options.splice(k,1);redraw()},'lt-icon','Remove'));box.append(r)});
      if(q.options.length<10)box.append(btn('＋ Item',()=>{q.options.push('');redraw()}));
      box.append(el('p','lt-sub','Write the items in the RIGHT order. Each student gets them mixed up.'));
    }else if(q.type==='match'){
      q.options.forEach((o,k)=>{const r=el('div','lt-opt lt-pair');r.append(text(o,v=>{q.options[k]=v},'Word'),el('span',null,'='),text(q.answer?.[k],v=>{q.answer[k]=v},'Meaning'),btn('✕',()=>{q.options.splice(k,1);q.answer.splice(k,1);redraw()},'lt-icon','Remove'));box.append(r)});
      if(q.options.length<10)box.append(btn('＋ Pair',()=>{q.options.push('');q.answer.push('');redraw()}));
    }else box.append(el('p','lt-sub','Students write their answer; you mark it in the live grid.'));
    return box;
  }

  // ---------- a test from the Chumash drills ----------
  function openDrills(){
    const data=window.ClassPointerDrillsData,D=window.ClassPointerDrills;if(!data||!D){alert('The Chumash drills did not load.');return}
    const dlg=el('dialog','lt-dialog'),form=el('form');form.method='dialog';
    form.append(el('h2',null,'📚 A test from the Chumash drills'),el('p','lt-sub','Shemos, perakim 1–13 (from the B5 WT class site, with the author’s permission). You can change every question afterwards.'));
    const perek=el('select');for(let c=1;c<=13;c++){const o=el('option',null,'Shemos perek '+c);o.value=String(c);perek.append(o)}
    const from=el('input','lt-num'),to=el('input','lt-num');from.type=to.type='number';from.min=to.min='1';from.placeholder='all';to.placeholder='all';
    const r1=el('div','lt-row');r1.append(perek,el('span',null,'pesukim'),from,el('span',null,'to'),to);form.append(r1);
    const kinds=[['words','Word builder (translation & dikduk)'],['taitch','Match the words (taitch)'],['who','Who said it, and to whom?'],['order','Put in order'],['questions','Chidon and Rashi questions (you mark them)']];
    for(const [k,label] of kinds){const l=el('label','lt-opt'),c=el('input');c.type='checkbox';c.value=k;c.checked=true;l.append(c,document.createTextNode(' '+label));form.append(l)}
    const go=el('div','lt-row');go.append(btn('Make the test',()=>{
      const c=Number(perek.value),all=D.setsFor(data,'shemos',c),a=Number(from.value)||0,b=Number(to.value)||a;
      const sets=a?D.forPesukim(all,a,Math.max(a,b)):all,picked=[...form.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);
      const qs=T.fromDrills(sets,'שמות '+['א','ב','ג','ד','ה','ו','ז','ח','ט','י','יא','יב','יג'][c-1],picked);
      if(!qs.length){alert('No questions for that choice.');return}
      const t={id:uid(),title:'Shemos perek '+c+(a?' : '+a+(b>a?'–'+b:''):'')+' test',questions:qs};tests.unshift(t);saveTests();dlg.close();dlg.remove();edit(t.id);
    },'primary'),btn('Cancel',()=>{dlg.close();dlg.remove()}));
    form.append(go);dlg.append(form);document.body.append(dlg);dlg.showModal();
  }

  // ---------- giving a test live ----------
  let live=null,peer=null;
  function startDialog(t){
    const qs=T.cleanQuestions(t.questions),bad=qs.map((q,i)=>T.problems(q)?'Q'+(i+1)+': '+T.problems(q):'').filter(Boolean);
    if(!qs.length){alert('Add some questions first.');return}
    if(bad.length&&!confirm('Some questions are not ready:\n'+bad.slice(0,6).join('\n')+'\n\nGive the test anyway?'))return;
    if(live&&!confirm('A test is live now. End it and give this one?'))return;
    const dlg=el('dialog','lt-dialog'),form=el('form');form.method='dialog';
    form.append(el('h2',null,'▶ Give “'+t.title+'” live'),el('p','lt-sub','When do students see the right answers?'));
    for(const [k,label] of Object.entries(T.REVEAL)){const l=el('label','lt-opt'),r=el('input');r.type='radio';r.name='reveal';r.value=k;r.checked=k==='teacher';l.append(r,document.createTextNode(' '+label));form.append(l)}
    const go=el('div','lt-row');go.append(btn('Start',()=>{const reveal=form.querySelector('input[name=reveal]:checked').value;dlg.close();dlg.remove();startLive(t,qs,reveal)},'primary'),btn('Cancel',()=>{dlg.close();dlg.remove()}));
    form.append(go);dlg.append(form);document.body.append(dlg);dlg.showModal();
  }
  function startLive(t,qs,reveal){
    stopPeer();
    live={code:code(),session:uid(),testId:t.id,title:t.title,questions:qs,reveal,open:true,showAnswers:false,startedAt:Date.now(),students:new Map()};
    view='live';saveLive();openRoom();render();
  }
  const roomOf=c=>'live-test-'+c;
  function openRoom(tries=0){
    if(!window.Peer){live.net='Could not load the connection library.';render();return}
    peer=new Peer(roomOf(live.code));
    peer.on('open',()=>{live.net='';render()});
    peer.on('connection',receive);
    peer.on('error',e=>{
      // Coming back after a reload: the old connection may hold the room for a few seconds.
      if(e.type==='unavailable-id'&&tries<6){stopPeer();setTimeout(()=>openRoom(tries+1),2500);live.net='Getting the room back…';render();return}
      live.net='Connection trouble ('+(e.type||'error')+'). Students may not be able to join.';render();
    });
    peer.on('disconnected',()=>{try{peer.reconnect()}catch{}});
  }
  function stopPeer(){try{peer?.destroy()}catch{}peer=null}
  const send=(conn,m)=>{try{if(conn?.open)conn.send(m)}catch{}};

  function receive(conn){
    let who=null;
    conn.on('data',async m=>{
      if(!m||typeof m!=='object'||!live)return;
      if(!who){
        if(m.type!=='lt-hello')return;
        const v=await AUTH.verify(m.proof,conn.peer,roomOf(live.code)).catch(()=>null);
        if(!v||!v.studentId){send(conn,{type:'lt-refused',why:AUTH.ready?'Your teacher’s page could not check who you are. Sign in again and use the link.':AUTH.why});setTimeout(()=>conn.close(),400);return}
        who=v.studentId;
        let s=live.students.get(who);
        if(!s){s={name:String(v.studentName||'Student').slice(0,40),answers:{},marks:{},checked:{},handedIn:false};live.students.set(who,s)}
        if(s.conn&&s.conn!==conn)try{s.conn.close()}catch{}
        s.conn=conn;s.connected=true;
        // Answers his page kept while the connection was down (only where this page has none).
        if(live.open&&!s.handedIn&&m.session===live.session&&m.answers&&typeof m.answers==='object')
          for(const q of live.questions){if(s.answers[q.id]==null&&m.answers[q.id]!=null&&!s.checked[q.id]){const a=T.cleanAnswer(q,m.answers[q.id]);if(a!=null)s.answers[q.id]=a}}
        sendTest(who);saveLive();renderSoon();return;
      }
      const s=live.students.get(who);if(!s||s.conn!==conn)return;
      if(m.session!==live.session){sendTest(who);return}
      const q=live.questions.find(x=>x.id===m.qid);
      if(m.type==='lt-answer'&&q){
        if(!live.open||s.handedIn||s.checked[q.id]){sendTest(who);return}
        const a=m.answer===null?null:T.cleanAnswer(q,m.answer);if(m.answer!==null&&a==null)return;
        if(a==null)delete s.answers[q.id];else s.answers[q.id]=a;
        delete s.marks[q.id];   // a changed answer is marked again
        send(conn,{type:'lt-saved',qid:q.id});saveLiveSoon();renderSoon();
      }else if(m.type==='lt-check'&&q&&live.reveal==='instant'&&live.open&&!s.handedIn){
        s.checked[q.id]=true;send(conn,{type:'lt-feedback',qid:q.id,...feedback(q,s)});saveLiveSoon();renderSoon();
      }else if(m.type==='lt-handin'){
        if(live.open&&!s.handedIn){s.handedIn=true;sendTest(who);saveLive();renderSoon()}
      }
    });
    conn.on('close',()=>{if(!who||!live)return;const s=live.students.get(who);if(s&&s.conn===conn){s.conn=null;s.connected=false;renderSoon()}});
  }
  function feedback(q,s){const sc=s.marks[q.id]!=null?s.marks[q.id]:T.grade(q,s.answers[q.id]);return{score:sc,max:T.pointsOf(q),key:T.answerKey(q),why:q.type==='open'?'':(q.guide||'')}}
  const mayReview=s=>s.handedIn&&(live.reveal!=='teacher'||live.showAnswers);
  function sendTest(id){
    const s=live.students.get(id);if(!s?.conn)return;
    const out={type:'lt-test',session:live.session,title:live.title,name:s.name,open:live.open,handedIn:s.handedIn,reveal:live.reveal,
      questions:live.questions.map(q=>T.publicQuestion(q,id)),answers:s.answers,checked:Object.keys(s.checked)};
    if(live.reveal==='instant')out.feedback=Object.fromEntries(Object.keys(s.checked).map(qid=>{const q=live.questions.find(x=>x.id===qid);return q?[qid,feedback(q,s)]:null}).filter(Boolean));
    if(mayReview(s)){
      const sc=T.scoreOf(live.questions,s.answers,s.marks);
      out.result={got:sc.got,max:sc.max,pct:sc.pct,pending:sc.pending,groups:sc.groups,
        review:live.questions.map(q=>({id:q.id,score:sc.per[q.id],max:T.pointsOf(q),key:T.answerKey(q),why:q.type==='open'?'':(q.guide||''),yours:T.answerText(q,s.answers[q.id])}))};
    }
    send(s.conn,out);
  }
  const sendAll=()=>{for(const id of live.students.keys())sendTest(id)};

  // ---------- keeping the live test across a reload (this browser only) ----------
  function saveLive(){
    if(!live)return;
    const snap={code:live.code,session:live.session,testId:live.testId,title:live.title,questions:live.questions,reveal:live.reveal,open:live.open,showAnswers:live.showAnswers,startedAt:live.startedAt,
      students:[...live.students].map(([id,s])=>[id,{name:s.name,answers:s.answers,marks:s.marks,checked:s.checked,handedIn:s.handedIn}])};
    try{localStorage.setItem(LIVE_KEY,JSON.stringify(snap))}catch{}
  }
  let saveTimer=null;const saveLiveSoon=()=>{clearTimeout(saveTimer);saveTimer=setTimeout(saveLive,500)};
  function savedLive(){try{const s=JSON.parse(localStorage.getItem(LIVE_KEY)||'null');return s&&s.code&&Array.isArray(s.questions)?s:null}catch{return null}}
  function clearLive(){try{localStorage.removeItem(LIVE_KEY)}catch{}}
  function resumeLive(snap){
    stopPeer();
    live={...snap,questions:T.cleanQuestions(snap.questions),students:new Map((snap.students||[]).map(([id,s])=>[id,{...s,checked:s.checked||{},connected:false,conn:null}]))};
    view='live';openRoom();render();
  }

  // ---------- the live grid ----------
  let renderTimer=null;const renderSoon=()=>{if(view!=='live')return;clearTimeout(renderTimer);renderTimer=setTimeout(render,150)};
  let detail=null;   // {student, qid} or {qid, byQuestion:true}
  function renderLive(){
    if(!live){view='list';return render()}
    app.replaceChildren();
    const link=new URL('index.html?room='+live.code,location.href).href;
    const head=el('div','lt-head lt-live-head');
    head.append(el('h1',null,'📋 '+live.title),el('span','lt-pill '+(live.open?'lt-open':'lt-closed'),live.open?'Live':'Ended'));
    app.append(head);
    if(!AUTH.ready)app.append(el('p','lt-warn','⚠ '+AUTH.why+' Students cannot join yet.'));
    if(live.net)app.append(el('p','lt-warn',live.net));
    const join=el('div','lt-join');
    const linkBox=el('input','lt-link');linkBox.readOnly=true;linkBox.value=link;linkBox.setAttribute('aria-label','Link for students');
    join.append(el('span',null,'Students open'),linkBox,btn('Copy link',async()=>{try{await navigator.clipboard.writeText(link)}catch{linkBox.select();document.execCommand?.('copy')}}),
      el('span',null,'or type the code'),el('strong','lt-code',live.code));
    app.append(join);
    const ctl=el('div','lt-row');
    ctl.append(live.open?btn('■ End the test',endTest,'danger','Hands in everyone who started'):btn('↺ Open it again',()=>{live.open=true;sendAll();saveLive();render()}));
    if(live.reveal==='teacher')ctl.append(btn(live.showAnswers?'🙈 Hide the answers':'👁 Show students their answers',()=>{live.showAnswers=!live.showAnswers;sendAll();saveLive();render()},live.showAnswers?'':'primary'));
    else ctl.append(el('span','lt-sub','Students see the answers '+T.REVEAL[live.reveal].toLowerCase()+'.'));
    ctl.append(btn('⬇ Spreadsheet',exportCsv,'','Every score and answer (opens in Excel or Google Sheets)'),btn('Close',closeLive,'','Back to My tests'));
    app.append(ctl);
    const qs=live.questions,list=[...live.students].sort((a,b)=>a[1].name.localeCompare(b[1].name));
    const scores=list.map(([,s])=>T.scoreOf(qs,s.answers,s.marks));
    const handed=list.filter(([,s])=>s.handedIn).length,working=list.filter(([,s])=>!s.handedIn&&s.connected).length,toMark=scores.reduce((n,s)=>n+s.pending,0);
    const avg=handed?Math.round(list.reduce((t,[,s],i)=>t+(s.handedIn?scores[i].pct:0),0)/handed):null;
    app.append(el('p','lt-stats','Handed in '+handed+' of '+list.length+' · working '+working+(avg!=null?' · average '+avg+'%':'')+(toMark?' · '+toMark+' answers to mark':'')));
    const wrap=el('div','lt-grid-wrap'),table=el('table','lt-grid'),thead=el('thead'),hr=el('tr');
    hr.append(el('th',null,'Student'),el('th',null,'Score'));
    qs.forEach((q,i)=>{const th=el('th');th.append(btn('Q'+(i+1),()=>{detail={qid:q.id,byQuestion:true};render()},'lt-qhead',T.TYPE_LABELS[q.type]+': '+String(q.prompt||'').slice(0,120)+' — click to mark by question'));hr.append(th)});
    thead.append(hr);
    // How the class did on each question.
    const pr=el('tr','lt-pct');pr.append(el('td',null,'Class'),el('td'));
    qs.forEach(q=>{const got=list.map(([,s])=>{const sc=s.marks[q.id]!=null?s.marks[q.id]:T.grade(q,s.answers[q.id]);return s.answers[q.id]!=null&&sc!=null?sc/T.pointsOf(q):null}).filter(x=>x!=null);pr.append(el('td',null,got.length?Math.round(got.reduce((a,b)=>a+b,0)/got.length*100)+'%':''))});
    thead.append(pr);table.append(thead);
    const tb=el('tbody');
    list.forEach(([id,s],r)=>{
      const tr=el('tr'),name=el('td','lt-name');
      name.append(el('span','lt-dot '+(s.handedIn?'lt-st-done':s.connected?'lt-st-on':'lt-st-off'),'●'),el('span',null,' '+s.name));
      if(s.handedIn)name.append(btn('Hand back',()=>{s.handedIn=false;sendTest(id);saveLive();render()},'lt-small','Let him change his answers'));
      tr.append(name,el('td','lt-score',scores[r].got+' / '+scores[r].max+(scores[r].pending?' ?':'')));
      for(const q of qs){
        const a=s.answers[q.id],sc=scores[r].per[q.id],mark=T.cellMark(q,a,sc),td=el('td','lt-cell lt-m'+({'✓':'ok','½':'half','✗':'no','?':'todo'}[mark]||'none'));
        const b=btn(mark,()=>{detail={student:id,qid:q.id};render()},'lt-cellbtn',s.name+', Q'+(qs.indexOf(q)+1));td.append(b);tr.append(td);
      }
      tb.append(tr);
    });
    if(!list.length){const tr=el('tr'),td=el('td','lt-empty',AUTH.ready?'Nobody has joined yet. Give the students the link or the code.':'Students can join once sign-in is set up.');td.colSpan=qs.length+2;tr.append(td);tb.append(tr)}
    table.append(tb);wrap.append(table);app.append(wrap);
    if(detail)app.append(detailPanel());
  }
  function setMark(s,q,v){if(v==null)delete s.marks[q.id];else s.marks[q.id]=Math.max(0,Math.min(T.pointsOf(q),v))}
  function detailPanel(){
    const q=live.questions.find(x=>x.id===detail.qid);if(!q){detail=null;return el('span')}
    const panel=el('aside','lt-detail'),max=T.pointsOf(q),n=live.questions.indexOf(q)+1;
    panel.append(btn('✕',()=>{detail=null;render()},'lt-icon lt-x','Close'),el('h3',null,'Q'+n+' · '+T.TYPE_LABELS[q.type]),el('p','lt-qtext',q.prompt||''),el('p','lt-key','Right answer: '+T.answerKey(q)));
    const markBtns=(apply)=>{const r=el('div','lt-row');r.append(btn('✓ Full ('+max+')',()=>apply(max),'ok'),btn('½ Half',()=>apply(max/2)),btn('✗ 0',()=>apply(0),'danger'));const other=el('input','lt-num');other.type='number';other.min='0';other.max=String(max);other.step='0.5';other.placeholder='…';other.title='Any score';other.addEventListener('change',()=>apply(Number(other.value)));r.append(other);return r};
    const after=()=>{saveLive();sendAll();render()};
    if(detail.byQuestion){
      // Mark by question: the same answer from several students is marked once.
      panel.append(el('p','lt-sub','Students with the same answer are marked together.'));
      const groups=new Map();
      for(const [id,s] of live.students){const a=s.answers[q.id];if(a==null||a==='')continue;const text=T.answerText(q,a),k=T.norm(text)||text;if(!groups.has(k))groups.set(k,{text,ids:[]});groups.get(k).ids.push(id)}
      if(!groups.size)panel.append(el('p','lt-empty','No answers yet.'));
      for(const g of groups.values()){
        const box=el('div','lt-group'),first=live.students.get(g.ids[0]),sc=first.marks[q.id]!=null?first.marks[q.id]:T.grade(q,first.answers[q.id]);
        box.append(el('p','lt-ans',g.text),el('p','lt-sub',g.ids.length+' · '+g.ids.map(id=>live.students.get(id).name).join(', ')+(sc==null?' · to mark':' · '+sc+'/'+max)));
        box.append(markBtns(v=>{for(const id of g.ids)setMark(live.students.get(id),q,v);after()}));panel.append(box);
      }
      return panel;
    }
    const s=live.students.get(detail.student);if(!s){detail=null;return el('span')}
    const a=s.answers[q.id],auto=T.grade(q,a);
    panel.append(el('p','lt-who',s.name),el('p','lt-ans',a==null||a===''?'(no answer)':T.answerText(q,a)));
    panel.append(el('p','lt-sub',auto==null?(a==null?'':'This one needs your mark.'):'Marked by itself: '+auto+' of '+max+(s.marks[q.id]!=null?' · your mark: '+s.marks[q.id]:'')));
    panel.append(markBtns(v=>{setMark(s,q,v);after()}));
    if(s.marks[q.id]!=null)panel.append(btn('Use the automatic mark',()=>{setMark(s,q,null);after()}));
    return panel;
  }
  function endTest(){
    if(!confirm('End the test? Everyone who started is handed in.'))return;
    live.open=false;
    for(const s of live.students.values())if(Object.keys(s.answers).length)s.handedIn=true;
    sendAll();saveLive();render();
  }
  function exportCsv(){
    const students=[...live.students.values()].sort((a,b)=>a.name.localeCompare(b.name));
    const csv='﻿'+T.resultsCsv({questions:live.questions},students);
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download=(live.title||'Live test').replace(/[\\/:*?"<>|]+/g,' ').trim()+' – results.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }
  function closeLive(){
    if(live.open&&!confirm('The test is still open. Close it here? Students will not be able to hand in.'))return;
    if(!confirm('Did you take the spreadsheet? The answers are not kept after you close.'))return;
    for(const s of live.students.values())send(s.conn,{type:'lt-closed'});
    stopPeer();live=null;detail=null;clearLive();view='list';render();
  }
  window.addEventListener('beforeunload',e=>{if(live){saveLive();e.preventDefault();e.returnValue=''}});

  render();
  window.LiveTestTeacher={get live(){return live},get tests(){return tests}};   // for the page's own checks
})();
