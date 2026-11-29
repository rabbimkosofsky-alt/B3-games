'use strict';
// Live Test, the student's page: join with the teacher's link or code, answer one question at a time
// (every answer goes to the teacher's page at once), hand in, and see the answers when the teacher allows.
(function(){
  const T=window.LiveTestCore,AUTH=window.LiveTestAuth;
  const app=document.getElementById('app');
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  const btn=(text,fn,cls,title)=>{const b=el('button',cls||'',text);b.type='button';b.addEventListener('click',fn);if(title)b.title=title;return b};
  const params=new URL(location.href).searchParams;
  let code=(params.get('room')||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12);
  let test=null,at=0,status='',refused='',saved=new Set(),feedback={},peer=null,conn=null,retry=null;
  // Answers are also kept on this page, so nothing is lost if the connection drops for a moment.
  const store=()=>'liveTestAnswers:'+code;
  let mine={};try{mine=JSON.parse(sessionStorage.getItem(store())||'{}')}catch{}
  const keep=()=>{try{sessionStorage.setItem(store(),JSON.stringify(mine))}catch{}};

  function askCode(){
    app.replaceChildren();
    const box=el('div','lt-join-box');box.append(el('h1',null,'📋 Live Test'),el('p',null,'Type the code your teacher gave you.'));
    const input=el('input','lt-code-in');input.maxLength=12;input.autocomplete='off';input.setAttribute('aria-label','Code');
    const go=btn('Join',()=>{code=input.value.toLowerCase().replace(/[^a-z0-9]/g,'');if(code.length>=4){history.replaceState(null,'','?room='+code);try{mine=JSON.parse(sessionStorage.getItem(store())||'{}')}catch{mine={}}connect()}},'primary');
    input.addEventListener('keydown',e=>{if(e.key==='Enter')go.click()});
    box.append(input,go);app.append(box);input.focus();
  }

  // ---------- connection ----------
  async function connect(){
    clearTimeout(retry);
    if(!AUTH.ready){status='';refused=AUTH.why+' Ask your teacher.';return render()}
    status='Connecting to your teacher…';render();
    if(!window.Peer){status='Could not load the connection. Check your internet and reload.';return render()}
    if(!peer||peer.destroyed){peer=new Peer('live-test-student-'+crypto.randomUUID());peer.on('error',e=>{if(e.type==='peer-unavailable'){status='The test with that code is not open. Check the code, or wait for your teacher.';render();later()}});peer.on('disconnected',()=>{try{peer.reconnect()}catch{}})}
    if(!peer.open){peer.once('open',connect);return}
    let proof;
    try{proof=(await AUTH.student({room:'live-test-'+code,peerId:peer.id})).proof}catch(e){refused=e.message||'You could not be signed in.';status='';return render()}
    const c=peer.connect('live-test-'+code,{reliable:true});conn=c;
    c.on('open',()=>{if(conn!==c)return;c.send({type:'lt-hello',proof,session:test?.session||mine.__session||null,answers:mine})});
    c.on('data',m=>{if(conn===c)receive(m)});
    c.on('close',()=>{if(conn!==c)return;conn=null;if(!refused&&!closed){status='Connection lost. Trying again…';render();later()}});
  }
  const later=()=>{clearTimeout(retry);retry=setTimeout(connect,3000)};
  let closed=false;
  const send=m=>{try{if(conn?.open){conn.send(m);return true}}catch{}return false};

  function receive(m){
    if(!m||typeof m!=='object')return;
    if(m.type==='lt-refused'){refused=String(m.why||'Your teacher’s page did not let you in.').slice(0,200);status='';return render()}
    if(m.type==='lt-closed'){closed=true;test=null;status='';refused='';app.replaceChildren(el('div','lt-join-box',''));app.firstChild.append(el('h1',null,'📋 Live Test'),el('p',null,'Your teacher closed the test. Thank you!'));return}
    if(m.type==='lt-saved'){saved.add(m.qid);return drawSaved()}
    if(m.type==='lt-feedback'){feedback[m.qid]=m;return render()}
    if(m.type!=='lt-test'||!Array.isArray(m.questions))return;
    const fresh=!test||test.session!==m.session;
    if(fresh){at=0;if(mine.__session!==m.session){mine={__session:m.session}}}
    test=m;status='';refused='';
    // The answers on the teacher's page are the ones that count: they replace what this page kept.
    for(const [k,v] of Object.entries(m.answers||{}))mine[k]=v;
    mine.__session=m.session;keep();
    for(const k of Object.keys(m.answers||{}))saved.add(k);
    if(m.feedback)feedback={...m.feedback};
    render();
  }

  // ---------- answering ----------
  let typing=null;
  function answer(q,value,later){
    if(value==null||value==='')delete mine[q.id];else mine[q.id]=value;keep();saved.delete(q.id);
    clearTimeout(typing);
    const go=()=>{send({type:'lt-answer',session:test.session,qid:q.id,answer:mine[q.id]??null});drawSaved()};
    if(later)typing=setTimeout(go,600);else{go();render()}
  }
  const answered=q=>mine[q.id]!=null&&mine[q.id]!=='';
  const locked=q=>!test.open||test.handedIn||(test.checked||[]).includes(q.id)||!!feedback[q.id];

  function render(){
    if(!code)return askCode();
    if(refused){app.replaceChildren(msgBox('🔒 '+refused));return}
    if(!test){app.replaceChildren(msgBox(status||'Waiting for your teacher…'));return}
    if(test.handedIn)return renderDone();
    const qs=test.questions,q=qs[Math.min(at,qs.length-1)];
    app.replaceChildren();
    const head=el('div','lt-s-head');head.append(el('strong',null,test.title),el('span','lt-sub',(test.name?test.name+' · ':'')+qs.filter(answered).length+' of '+qs.length+' answered'));
    if(status)head.append(el('span','lt-warn-inline',status));
    if(!test.open)head.append(el('span','lt-warn-inline','Your teacher paused the test.'));
    app.append(head);
    const dots=el('nav','lt-dots');qs.forEach((x,i)=>{const d=btn(String(i+1),()=>{at=i;render()},'lt-dot-btn'+(i===at?' lt-here':'')+(answered(x)?' lt-answered':''),'Question '+(i+1));dots.append(d)});app.append(dots);
    const card=el('section','lt-s-q');
    card.append(el('p','lt-sub','Question '+(at+1)+' of '+qs.length+(q.section?' · '+q.section:'')+' · '+q.points+(q.points===1?' point':' points')));
    if(q.prompt)card.append(el('h2','lt-s-prompt',q.prompt));
    card.lastChild&&(card.lastChild.dir='auto');
    card.append(inputFor(q));
    const st=el('p','lt-saved');st.id='ltSaved';card.append(st);
    if(test.reveal==='instant'&&!locked(q)&&answered(q))card.append(btn('Check',()=>{send({type:'lt-check',session:test.session,qid:q.id})},'primary','See if it is right (then it cannot be changed)'));
    const fb=feedback[q.id];if(fb)card.append(feedbackBox(fb,q));
    app.append(card);
    const nav=el('div','lt-row lt-s-nav');
    nav.append(btn('← Back',()=>{at=Math.max(0,at-1);render()},'',''));
    if(at<qs.length-1)nav.append(btn('Next →',()=>{at++;render()},'primary'));
    nav.append(btn('Hand in',handIn,at===qs.length-1?'primary':''));
    app.append(nav);drawSaved();
  }
  function drawSaved(){const s=document.getElementById('ltSaved');if(!s||!test)return;const q=test.questions[at];s.textContent=answered(q)?(saved.has(q.id)?'✓ Saved':'Saving…'):''}
  const msgBox=text=>{const b=el('div','lt-join-box');b.append(el('h1',null,'📋 Live Test'),el('p',null,text));return b};
  function handIn(){
    const left=test.questions.filter(q=>!answered(q)).length;
    if(!confirm(left?'You did not answer '+left+(left===1?' question':' questions')+'. Hand in anyway?':'Hand in your test?'))return;
    send({type:'lt-handin',session:test.session});
  }
  function feedbackBox(fb,q){
    const full=fb.score!=null&&fb.score>=fb.max,part=fb.score>0&&!full,box=el('div','lt-fb '+(fb.score==null?'lt-fb-wait':full?'lt-fb-ok':part?'lt-fb-half':'lt-fb-no'));
    box.append(el('strong',null,fb.score==null?'Your teacher will mark this one.':full?'✓ Right!':part?'Partly right':'✗ Not this time'));
    if(!full&&fb.key)box.append(el('p',null,'Right answer: '+fb.key));
    if(fb.why){const w=el('p','lt-sub lt-why',fb.why);w.dir='ltr';box.append(w)}
    return box;
  }
  function inputFor(q){
    const box=el('div','lt-s-input'),dis=locked(q),cur=mine[q.id];
    if(q.type==='mc'||q.type==='multi'){
      q.options.forEach((o,i)=>{
        const on=q.type==='mc'?cur===i:Array.isArray(cur)&&cur.includes(i);
        const b=btn(o,()=>{if(q.type==='mc')answer(q,i);else{const s=new Set(Array.isArray(cur)?cur:[]);s.has(i)?s.delete(i):s.add(i);answer(q,[...s].sort((a,b)=>a-b))}},'lt-choice'+(on?' lt-on':''));
        b.dir='auto';b.disabled=dis;b.setAttribute('aria-pressed',String(on));box.append(b);
      });
      if(q.type==='multi')box.append(el('p','lt-sub','Pick every right answer.'));
    }else if(q.type==='tf'){
      for(const [v,label] of [[true,'True ✓'],[false,'False ✗']]){const b=btn(label,()=>answer(q,v),'lt-choice'+(cur===v?' lt-on':''));b.disabled=dis;b.setAttribute('aria-pressed',String(cur===v));box.append(b)}
    }else if(q.type==='short'||q.type==='number'||q.type==='open'){
      const i=el(q.type==='open'?'textarea':'input','lt-text');i.dir='auto';i.value=cur??'';i.disabled=dis;
      if(q.type==='open')i.rows=5;if(q.type==='number')i.inputMode='decimal';i.placeholder='Your answer';
      i.addEventListener('input',()=>answer(q,i.value,true));box.append(i);
    }else if(q.type==='order'){
      const order=Array.isArray(cur)?cur.map(n=>q.items.find(x=>x.i===n)).filter(Boolean):q.items.slice();
      const list=el('ol','lt-order');
      order.forEach((item,k)=>{
        const li=el('li');const t=el('span',null,item.text);t.dir='auto';li.append(t);
        const move=d=>{const o=order.map(x=>x.i);[o[k],o[k+d]]=[o[k+d],o[k]];answer(q,o)};
        const up=btn('▲',()=>move(-1),'lt-icon','Move up'),down=btn('▼',()=>move(1),'lt-icon','Move down');up.disabled=dis||k===0;down.disabled=dis||k===order.length-1;
        li.append(up,down);list.append(li);
      });
      box.append(list);
      if(!Array.isArray(cur)&&!dis)box.append(btn('This order is my answer',()=>answer(q,order.map(x=>x.i))));
    }else if(q.type==='match'){
      const picked=Array.isArray(cur)?cur:q.words.map(()=>null),tbl=el('div','lt-match');
      q.words.forEach((w,k)=>{
        const row=el('label','lt-match-row'),word=el('span','lt-match-w',w);word.dir='auto';
        const sel=el('select');sel.disabled=dis;sel.append(el('option',null,'— pick the meaning —'));sel.firstChild.value='';
        for(const m of q.means){const o=el('option',null,m.text);o.value=String(m.i);if(picked[k]===m.i)o.selected=true;sel.append(o)}
        sel.addEventListener('change',()=>{const next=picked.slice();next[k]=sel.value===''?null:Number(sel.value);answer(q,next)});
        row.append(word,sel);tbl.append(row);
      });
      box.append(tbl);
    }
    return box;
  }
  function renderDone(){
    app.replaceChildren();
    const box=el('div','lt-join-box lt-done');box.append(el('h1',null,'📋 '+test.title));
    const r=test.result;
    if(!r){box.append(el('p',null,'✓ Handed in. '+(test.reveal==='teacher'?'Your teacher will show the answers.':'')));app.append(box);return}
    const ring=el('div','lt-ring');ring.style.setProperty('--p',String(r.pct));ring.append(el('strong',null,r.pct+'%'),el('span',null,r.got+' / '+r.max));
    box.append(ring,el('p',null,r.pct>=90?'Excellent!':r.pct>=75?'Well done!':r.pct>=50?'Good try. Look over the answers below.':'Look over the answers below and learn them well.'));
    if(r.pending)box.append(el('p','lt-sub',r.pending+(r.pending===1?' answer is':' answers are')+' still to be marked by your teacher.'));
    if(r.groups?.length){const g=el('div','lt-row');for(const x of r.groups)g.append(el('span','lt-pill',x.name+': '+(x.max?Math.round(x.got/x.max*100):0)+'%'));box.append(g)}
    const list=el('ol','lt-review');
    test.questions.forEach((q,i)=>{
      const rv=r.review.find(x=>x.id===q.id)||{},li=el('li','lt-rv '+(rv.score==null?'lt-fb-wait':rv.score>=rv.max?'lt-fb-ok':rv.score>0?'lt-fb-half':'lt-fb-no'));
      const p=el('p','lt-rv-q',q.prompt||T.TYPE_LABELS[q.type]);p.dir='auto';li.append(p);
      li.append(el('p',null,'Your answer: '+(rv.yours||'(none)')));
      if(rv.score==null||rv.score<rv.max)li.append(el('p',null,(q.type==='open'?'A good answer: ':'Right answer: ')+(rv.key||'')));
      if(rv.why){const w=el('p','lt-sub lt-why',rv.why);w.dir='ltr';li.append(w)}
      li.append(el('p','lt-sub',rv.score==null?'To be marked':rv.score+' / '+rv.max));
      list.append(li);
    });
    box.append(list);app.append(box);
  }

  if(code)connect();else askCode();
  window.LiveTestStudent={get test(){return test}};
})();
