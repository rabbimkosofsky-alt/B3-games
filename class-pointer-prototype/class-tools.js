'use strict';
// Class tools in the top bar's Menu: ⏱ Timer, 🎡 Wheel of names and 🏆 Quiz board.
// The teacher's page decides everything and sends what to show (class-tools-core.js checks it on a student's page).
// Students only watch: nothing goes back to the teacher, and nothing is saved except the quiz board in the
// teacher's own browser (so a reload does not lose the scores).
(function(){
  const B=window.ClassPointerBridge,C=window.ClassPointerToolsCore;if(!B||!C)return;
  const teacher=!!B.isTeacher,ICONS=window.ClassPointerIcons||{};
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  const button=(text,fn,cls,title)=>{const b=el('button',cls||'',text);b.type='button';b.addEventListener('click',fn);if(title)b.title=title;return b};
  const svg=(tag,attrs)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs)n.setAttribute(k,attrs[k]);return n};
  const random=n=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n};
  // Only students on this classroom page get class tools (students inside an activity: see the proposal notes).
  const listeners=()=>[...(B.members?.().values()||[])].filter(m=>m.admitted&&m.connection);
  function sendAll(message){if(teacher)for(const m of listeners())try{B.send(m.connection,message)}catch{}}
  // Keep pointer and drawing clicks on our cards from reaching the lesson under them.
  const shield=node=>{for(const type of ['pointerdown','pointerup','pointermove','click','wheel','keydown'])node.addEventListener(type,e=>e.stopPropagation());return node};

  // A small card with a title bar that can be dragged, folded and closed.
  function card(cls,title,onClose){
    const root=shield(el('section','cp-tool-card '+cls)),head=el('div','cp-tool-head'),h=el('strong',null,title),body=el('div','cp-tool-body');
    const fold=button('▾',()=>{root.classList.toggle('cp-folded');fold.textContent=root.classList.contains('cp-folded')?'▸':'▾'},'cp-tool-x','Fold');
    const x=button('✕',()=>onClose(),'cp-tool-x','Close');
    head.append(h,fold,x);root.append(head,body);root.hidden=true;document.body.append(root);
    let drag=null;
    head.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=root.getBoundingClientRect();drag={dx:e.clientX-r.left,dy:e.clientY-r.top};head.setPointerCapture(e.pointerId)});
    head.addEventListener('pointermove',e=>{if(!drag)return;Object.assign(root.style,{left:Math.max(0,Math.min(innerWidth-80,e.clientX-drag.dx))+'px',top:Math.max(0,Math.min(innerHeight-40,e.clientY-drag.dy))+'px',right:'auto',bottom:'auto',transform:'none'})});
    head.addEventListener('pointerup',()=>{drag=null});
    return{root,body,title:h};
  }

  // ======================= ⏱ Timer =======================
  // Teacher: timer={running,endsAt,left,total,label}. Student: the same, with endsAt on his own clock.
  let timer=null,timerTick=null,rang=false;
  let ring=true;try{ring=localStorage.getItem('cpTimerRing')!=='0'}catch{}
  const chip=shield(el('div','cp-timer-chip'));chip.hidden=true;chip.setAttribute('role','timer');
  const chipLabel=el('span','cp-timer-label'),chipTime=el('strong','cp-timer-time'),chipBar=el('i','cp-timer-bar');
  chip.append(chipLabel,chipTime,chipBar);document.body.append(chip);
  if(teacher){chip.title='Open the timer';chip.addEventListener('click',()=>openTimer())}
  function chime(){
    if(!ring)return;
    try{const A=window.AudioContext||window.webkitAudioContext,a=new A();
      [0,.28,.56].forEach((t,i)=>{const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.value=i===2?988:784;o.connect(g);g.connect(a.destination);
        g.gain.setValueAtTime(.0001,a.currentTime+t);g.gain.exponentialRampToValueAtTime(.22,a.currentTime+t+.02);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+t+.24);o.start(a.currentTime+t);o.stop(a.currentTime+t+.26)});
      setTimeout(()=>a.close(),1400)}catch{}
  }
  function drawTimer(){
    if(!timer){chip.hidden=true;clearInterval(timerTick);timerTick=null;return}
    const left=C.timerLeft(timer,Date.now());
    chip.hidden=false;chipLabel.textContent=timer.label||'';chipLabel.hidden=!timer.label;
    chip.classList.toggle('cp-timer-paused',!timer.running&&left>0);
    chip.classList.toggle('cp-timer-low',left>0&&left<=10000);
    chip.classList.toggle('cp-timer-done',left<=0);
    chipTime.textContent=left>0?C.mmss(left)+(timer.running?'':' ⏸'):'⏰ Time’s up!';
    chipBar.style.width=Math.max(0,Math.min(100,100*left/timer.total))+'%';
    if(left<=0&&!rang){rang=true;chime();if(teacher&&timer.running){timer.running=false;timer.left=0;sendAll(C.timerWire(timer,Date.now()));if(timerCard)renderTimerCard()}}
    if(!timerTick)timerTick=setInterval(drawTimer,250);
  }
  function setTimer(next){
    timer=next;rang=!!next&&C.timerLeft(next,Date.now())<=0;
    if(teacher){sendAll(C.timerWire(timer,Date.now()));if(timerCard)renderTimerCard()}
    drawTimer();
  }
  let timerCard=null;
  function startTimer(ms,label){ms=Math.min(C.TIMER_MAX,Math.max(1000,ms));setTimer({running:true,endsAt:Date.now()+ms,left:ms,total:ms,label:C.cleanText(label,60)})}
  function renderTimerCard(){
    const b=timerCard.body;b.replaceChildren();
    const label=el('input');label.maxLength=60;label.placeholder='What for? (optional) e.g. Read the pasuk';label.value=timer?.label||'';label.setAttribute('aria-label','What the timer is for');
    label.addEventListener('change',()=>{if(timer){timer.label=C.cleanText(label.value,60);setTimer(timer)}});
    b.append(el('label','cp-tool-field','Label'),label);
    if(timer){
      const left=C.timerLeft(timer,Date.now()),row=el('div','cp-tool-row');
      if(left>0)row.append(timer.running
        ?button('⏸ Pause',()=>{timer={...timer,running:false,left:C.timerLeft(timer,Date.now())};setTimer(timer)})
        :button('▶ Go on',()=>{timer={...timer,running:true,endsAt:Date.now()+timer.left};setTimer(timer)},'primary'));
      row.append(button('+1 min',()=>{const l=C.timerLeft(timer,Date.now())+60000;timer={...timer,total:Math.max(timer.total,l),left:l,endsAt:Date.now()+l,running:timer.running||left<=0};setTimer(timer)}),
        button('↺ Again',()=>startTimer(timer.total,timer.label)),
        button('Stop timer',()=>setTimer(null),'danger'));
      b.append(row);
    }
    b.append(el('p','cp-tool-small',timer?'New timer:':'Start a timer the whole class sees:'));
    const presets=el('div','cp-tool-row');
    for(const m of [1,2,3,5,10])presets.append(button(m+' min',()=>startTimer(m*60000,label.value)));
    const custom=el('div','cp-tool-row'),mm=el('input'),ss=el('input');
    for(const [i,max,name] of [[mm,99,'Minutes'],[ss,59,'Seconds']]){i.type='number';i.min='0';i.max=String(max);i.value=name==='Minutes'?'4':'0';i.className='cp-tool-num';i.setAttribute('aria-label',name)}
    custom.append(mm,el('span',null,'min'),ss,el('span',null,'sec'),button('Start',()=>startTimer((C.clampInt(mm.value,0,99,0)*60+C.clampInt(ss.value,0,59,0))*1000,label.value),'primary'));
    const ringBox=el('label','cp-tool-check'),ringIn=el('input');ringIn.type='checkbox';ringIn.checked=ring;
    ringIn.addEventListener('change',()=>{ring=ringIn.checked;try{localStorage.setItem('cpTimerRing',ring?'1':'0')}catch{}});
    ringBox.append(ringIn,document.createTextNode(' Ring when the time is up'));
    b.append(presets,custom,ringBox);
  }
  function openTimer(){
    if(!timerCard)timerCard=card('cp-timer-card','⏱ Timer',()=>{timerCard.root.hidden=true});
    renderTimerCard();timerCard.root.hidden=false;
  }

  // ======================= 🎡 Wheel of names =======================
  const SLICE_COLORS=['#f59e0b','#3b82f6','#ef4444','#10b981','#8b5cf6','#ec4899','#14b8a6','#f97316','#6366f1','#84cc16'];
  let wheel=null;           // teacher: {names,spin,removePicked}; student: what arrived
  let wheelRot=0,wheelTimer=null,shownSpin='';
  let wheelCard=null,wheelSvg=null,wheelGroup=null,wheelResult=null,wheelControls=null;
  function ensureWheelCard(){
    if(wheelCard)return;
    wheelCard=card('cp-wheel-card','🎡 Wheel of names',()=>{if(teacher)closeWheel();else wheelCard.root.hidden=true});
    wheelSvg=svg('svg',{viewBox:'-110 -118 220 228','class':'cp-wheel-svg',role:'img','aria-label':'Wheel of names'});
    wheelGroup=svg('g',{'class':'cp-wheel-spin'});
    const hub=svg('circle',{r:'14',fill:'#fff',stroke:'#1f2937','stroke-width':'3'});
    const pointer=svg('path',{d:'M-11 -114 L11 -114 L0 -92 Z',fill:'#1f2937',stroke:'#fff','stroke-width':'2'});
    wheelSvg.append(wheelGroup,hub,pointer);
    wheelResult=el('p','cp-wheel-result');wheelResult.setAttribute('role','status');
    wheelControls=el('div','cp-wheel-controls');
    wheelCard.body.append(wheelSvg,wheelResult,wheelControls);
  }
  function drawSlices(names,winner){
    wheelGroup.replaceChildren();
    const n=names.length,slice=360/n,r=100,font=n>24?7:n>14?9:n>8?11:13;
    names.forEach((name,i)=>{
      const a0=(i*slice-90)*Math.PI/180,a1=((i+1)*slice-90)*Math.PI/180,large=slice>180?1:0;
      const d=n===1?'M0 -100 A100 100 0 1 1 -0.01 -100 Z':`M0 0 L${r*Math.cos(a0)} ${r*Math.sin(a0)} A${r} ${r} 0 ${large} 1 ${r*Math.cos(a1)} ${r*Math.sin(a1)} Z`;
      const path=svg('path',{d,fill:SLICE_COLORS[i%SLICE_COLORS.length],stroke:'#fff','stroke-width':'1.5'});
      if(winner===i)path.setAttribute('class','cp-wheel-win');
      const mid=(i+0.5)*slice,t=svg('text',{x:'58',y:'0',transform:`rotate(${mid-90})`,'text-anchor':'middle','dominant-baseline':'middle','font-size':String(font),fill:'#fff','font-weight':'700'});
      t.textContent=name.length>16?name.slice(0,15)+'…':name;
      wheelGroup.append(path,t);
    });
  }
  function setRotation(deg,ms){wheelGroup.style.transition=ms?`transform ${ms}ms cubic-bezier(.12,.7,.1,1)`:'none';wheelGroup.style.transform=`rotate(${deg}deg)`;wheelRot=deg}
  // Draw what `w` says. A new spin turns the wheel (unless it already finished: then it just stands at the name).
  function showWheel(w){
    ensureWheelCard();clearTimeout(wheelTimer);
    const s=w.spin;
    if(!s){drawSlices(w.names,null);setRotation(wheelRot%360,0);wheelResult.textContent=w.names.length?'':'Add some names.';shownSpin='';return}
    if(s.id===shownSpin&&!s.done)return;
    const target=C.wheelAngle(s.winner,w.names.length,s.turns,s.jitter);
    if(s.done||s.id===shownSpin){drawSlices(w.names,s.winner);setRotation(target%360,0);wheelResult.textContent='🎉 '+w.names[s.winner];shownSpin=s.id;return}
    shownSpin=s.id;drawSlices(w.names,null);wheelResult.textContent='…';
    setRotation(wheelRot%360,0);void wheelGroup.getBoundingClientRect();
    requestAnimationFrame(()=>setRotation(target,s.ms));
    wheelTimer=setTimeout(()=>{drawSlices(w.names,s.winner);wheelResult.textContent='🎉 '+w.names[s.winner];if(teacher)spinDone(s.id)},s.ms+60);
  }
  const wheelWire=()=>wheel?{type:'tools-wheel',on:true,names:wheel.names,spin:wheel.spin}:{type:'tools-wheel',on:false};
  function classNames(){return C.cleanNames(listeners().map(m=>m.name))}
  let namesBox=null;
  function renderWheelControls(){
    wheelControls.replaceChildren();
    namesBox=el('textarea','cp-wheel-names');namesBox.rows=5;namesBox.value=wheel.names.join('\n');namesBox.setAttribute('aria-label','Names on the wheel, one on each line');
    namesBox.addEventListener('change',()=>{wheel.names=C.cleanNames(namesBox.value.split('\n'));wheel.spin=null;namesBox.value=wheel.names.join('\n');showWheel(wheel);sendAll(wheelWire())});
    const remove=el('label','cp-tool-check'),rm=el('input');rm.type='checkbox';rm.checked=wheel.removePicked;rm.addEventListener('change',()=>{wheel.removePicked=rm.checked});
    remove.append(rm,document.createTextNode(' Take the name off after it is picked'));
    const row=el('div','cp-tool-row');
    row.append(button('🎡 Spin',spin,'primary'),button('Use the students in class',()=>{wheel.names=classNames();wheel.spin=null;renderWheelControls();showWheel(wheel);sendAll(wheelWire())},'','Everyone connected to this class now'));
    wheelControls.append(el('label','cp-tool-field','Names (one on each line)'),namesBox,remove,row);
  }
  function spin(){
    if(!wheel)return;
    if(wheel.spin&&!wheel.spin.done)return;
    if(namesBox){wheel.names=C.cleanNames(namesBox.value.split('\n'))}
    if(!wheel.names.length){wheelResult.textContent='Add some names first.';return}
    wheel.spin={id:Math.random().toString(36).slice(2,10),winner:random(wheel.names.length),turns:5+random(3),jitter:(random(70)-35)/100,ms:4800,done:false};
    sendAll(wheelWire());showWheel(wheel);
  }
  function spinDone(id){
    if(!wheel?.spin||wheel.spin.id!==id)return;
    wheel.spin.done=true;sendAll(wheelWire());
    // The picked name comes off for next time; the wheel keeps showing it until the next spin.
    if(wheel.removePicked){const picked=wheel.names[wheel.spin.winner];if(namesBox)namesBox.value=wheel.names.filter(n=>n!==picked).join('\n')}
  }
  function openWheel(){
    ensureWheelCard();
    if(!wheel)wheel={names:classNames(),spin:null,removePicked:true};
    renderWheelControls();showWheel(wheel);wheelCard.root.hidden=false;sendAll(wheelWire());
  }
  function closeWheel(){wheel=null;shownSpin='';if(wheelCard)wheelCard.root.hidden=true;sendAll(wheelWire())}

  // ======================= 🏆 Quiz board =======================
  let board=null,quizOn=false,pending=null; // pending: {tile, team} while choosing who is stolen from / swapped with
  const QUIZ_KEY='cpQuizBoard';
  function saveBoard(){try{if(board)localStorage.setItem(QUIZ_KEY,JSON.stringify(board))}catch{}}
  function savedBoard(){try{const b=JSON.parse(localStorage.getItem(QUIZ_KEY)||'null');return b&&Array.isArray(b.tiles)&&Array.isArray(b.teams)?b:null}catch{return null}}
  const quiz=shield(el('section','cp-quiz'));quiz.hidden=true;quiz.setAttribute('aria-label','Quiz board');document.body.append(quiz);
  let quizSmall=false;
  function quizView(){return teacher?C.cleanQuiz(C.quizWire(board)):studentQuiz}
  let studentQuiz=null;
  function tileFace(t,i){
    const b=el('button','cp-quiz-tile');b.type='button';
    if(t.open){
      const k=C.KINDS[t.kind];b.classList.add('cp-open');
      b.append(el('span','cp-quiz-icon',k.icon),el('span','cp-quiz-prize',C.prizeText(t)));
      if(t.by!=null){const team=quizView().teams[t.by];b.style.borderColor=team.color;b.append(el('span','cp-quiz-by',team.name))}
      else b.append(el('span','cp-quiz-by','Nobody'));
      b.disabled=true;
    }else{
      b.textContent=String(i+1);
      if(teacher)b.addEventListener('click',()=>{board.openTile=i;pending=null;quizChanged()});else b.disabled=true;
    }
    return b;
  }
  function scoresRow(v){
    const row=el('div','cp-quiz-scores');
    const best=Math.max(...v.teams.map(t=>t.score));
    v.teams.forEach(t=>{const s=el('div','cp-quiz-team');s.style.setProperty('--team',t.color);s.append(el('span',null,t.name),el('strong',null,String(t.score)));if(t.score===best&&best>0)s.classList.add('cp-lead');row.append(s)});
    return row;
  }
  function renderQuiz(){
    const v=quizView();
    if(!v||!v.on||!quizOn){quiz.hidden=true;return}
    quiz.hidden=false;quiz.classList.toggle('cp-quiz-small',quizSmall);quiz.replaceChildren();
    const head=el('div','cp-quiz-head');head.append(el('strong','cp-quiz-title','🏆 Quiz board'),scoresRow(v));
    const tools=el('div','cp-quiz-tools');
    if(teacher&&!quizSmall)tools.append(button('↶ Undo',()=>{if(C.undo(board)){pending=null;quizChanged()}},'',"Take back the last tile's points"),button('New board',()=>{quizOn=false;quizChanged();openQuizSetup()}));
    tools.append(button(quizSmall?'▴ Open':'▾ Small',()=>{quizSmall=!quizSmall;renderQuiz()}));
    if(teacher)tools.append(button('✕',()=>{quizOn=false;quizChanged()},'','Close the board for everyone (the scores are kept)'));
    head.append(tools);quiz.append(head);
    if(quizSmall)return;
    const grid=el('div','cp-quiz-grid');grid.style.setProperty('--cols',String(Math.ceil(Math.sqrt(v.tiles.length*1.6))));
    v.tiles.forEach((t,i)=>grid.append(tileFace(t,i)));
    quiz.append(grid);
    // The tile the teacher opened: its prize, big, and (for the teacher) who got it.
    if(v.openTile!=null){
      const t=v.tiles[v.openTile],k=C.KINDS[t.kind],pop=el('div','cp-quiz-pop');
      // A tile with a question (Chumash drills): the question first; the answer guide only on the teacher's screen.
      if(t.q){
        pop.classList.add('cp-quiz-has-q');
        pop.append(el('div','cp-quiz-q-head',(t.rashi?'Rashi question':'Question')+(t.qp?' · '+t.qp:'')),el('div','cp-quiz-q',t.q));
        const guide=teacher?board.tiles[v.openTile]?.a:'';
        if(guide)pop.append(el('p','cp-quiz-answer','Answer (only you see this): '+guide));
        pop.append(el('div','cp-quiz-q-prize',k.icon+' '+C.prizeText(t)));
      }else pop.append(el('div','cp-quiz-pop-icon',k.icon),el('div','cp-quiz-pop-prize',C.prizeText(t)));
      if(k.help)pop.append(el('p',null,k.help));
      if(teacher){
        const ask=el('div','cp-tool-row cp-quiz-who');
        if(pending){
          pop.append(el('p','cp-quiz-ask',C.KINDS[t.kind].label+': from which team?'));
          board.teams.forEach((team,i)=>{if(i!==pending.team)ask.append(teamButton(team,()=>award(pending.team,i)))});
          ask.append(button('Back',()=>{pending=null;renderQuiz()}));
        }else{
          pop.append(el('p','cp-quiz-ask','Who got it right?'));
          board.teams.forEach((team,i)=>ask.append(teamButton(team,()=>C.needsOther(t.kind)?(pending={team:i},renderQuiz()):award(i,null))));
          ask.append(button('Nobody',()=>award(null,null)),button('Not yet',()=>{board.openTile=null;quizChanged()},'','Close the tile again'));
        }
        pop.append(ask);
      }
      quiz.append(pop);
    }else if(v.tiles.every(t=>t.open)){
      const best=Math.max(...v.teams.map(t=>t.score)),winners=v.teams.filter(t=>t.score===best).map(t=>t.name);
      const pop=el('div','cp-quiz-pop cp-quiz-end');pop.append(el('div','cp-quiz-pop-icon','🏆'),el('div','cp-quiz-pop-prize',winners.length>1?'A tie: '+winners.join(' and '):winners[0]+' wins!'));
      quiz.append(pop);
    }
  }
  function teamButton(team,fn){const b=button(team.name,fn,'cp-quiz-teambtn');b.style.setProperty('--team',team.color);return b}
  function award(team,other){if(board.openTile==null)return;if(C.award(board,board.openTile,team,other)){pending=null;quizChanged()}}
  function quizChanged(){saveBoard();sendAll(quizOn&&board?C.quizWire(board):{type:'tools-quiz',on:false});renderQuiz()}
  let setupCard=null;
  // questions: [{q,a,p,r}] from the Chumash drills, with a label (e.g. the perek) – each tile then asks one.
  let setupQuestions=null;
  function openQuizSetup(){
    if(!setupCard)setupCard=card('cp-quiz-setup','🏆 Quiz board',()=>{setupCard.root.hidden=true});
    const b=setupCard.body;b.replaceChildren(el('p','cp-tool-small','Teams take turns: ask a question (out loud, or from the text). Open a tile and choose who got it. Some tiles hide surprises: Double, Steal, Swap, Oops, Bonus.'));
    const useQ=el('input');useQ.type='checkbox';useQ.checked=!!setupQuestions?.list.length;
    if(setupQuestions?.list.length){const l=el('label','cp-tool-check');l.append(useQ,document.createTextNode(' Each tile asks a question: '+setupQuestions.label+' ('+setupQuestions.list.length+')'));b.append(l)}
    const teams=el('select');for(let i=2;i<=6;i++){const o=el('option',null,i+' teams');o.value=String(i);teams.append(o)}
    const names=el('div','cp-quiz-names');
    const drawNames=()=>{const keep=[...names.querySelectorAll('input')].map(i=>i.value);names.replaceChildren();for(let i=0;i<Number(teams.value);i++){const n=el('input');n.maxLength=24;n.placeholder='Team '+(i+1);n.value=keep[i]||'';n.setAttribute('aria-label','Name of team '+(i+1));names.append(n)}};
    teams.addEventListener('change',drawNames);drawNames();
    const tiles=el('select');for(const n of [12,16,20,24]){const o=el('option',null,n+' tiles');o.value=String(n);if(n===16)o.selected=true;tiles.append(o)}
    const sur=el('label','cp-tool-check'),surIn=el('input');surIn.type='checkbox';surIn.checked=true;sur.append(surIn,document.createTextNode(' Surprise tiles'));
    const row=el('div','cp-tool-row');row.append(teams,tiles);
    const go=el('div','cp-tool-row');
    go.append(button('Start the board',()=>{board=C.newBoard({tiles:Number(tiles.value),teams:Number(teams.value),names:[...names.querySelectorAll('input')].map(i=>i.value),surprises:surIn.checked,seed:random(2**31),questions:useQ.checked?setupQuestions?.list:null});start()},'primary'));
    const old=savedBoard();
    if(old&&old.tiles.some(t=>!t.open))go.append(button('Go on with the last board',()=>{board=old;start()}));
    b.append(row,names,sur,go);setupCard.root.hidden=false;
    function start(){setupCard.root.hidden=true;quizOn=true;quizSmall=false;pending=null;quizChanged()}
  }
  function openQuiz(){if(board&&quizOn){quizSmall=false;renderQuiz()}else openQuizSetup()}

  // ======================= 📋 Card: a question or "put in order" on every screen =======================
  let qcard=null,qcardBox=null;
  function ensureCard(){if(!qcardBox)qcardBox=card('cp-qcard','📋 Card',()=>{if(teacher)closeCard();else qcardBox.root.hidden=true})}
  function renderCard(v){
    ensureCard();
    if(!v||!v.on){qcardBox.root.hidden=true;return}
    const b=qcardBox.body;qcardBox.title.textContent='📋 '+(v.title||'Card');b.replaceChildren();
    if(v.prompt)b.append(el('p','cp-qcard-prompt',v.prompt));
    if(v.items.length){const ol=el('ol','cp-qcard-items'+(v.kind==='order'?' cp-qcard-letters':''));v.items.forEach(x=>ol.append(el('li',null,x)));b.append(ol)}
    if(v.shown){
      const box=el('div','cp-qcard-answer');box.append(el('strong',null,v.kind==='order'?'The right order':'Answer'));
      if(v.answerItems.length){const ol=el('ol');v.answerItems.forEach(x=>ol.append(el('li',null,x)));box.append(ol)}
      if(v.answer)box.append(el('p',null,v.answer));
      b.append(box);
    }
    if(teacher){
      if(!v.shown){
        const guide=el('div','cp-qcard-guide');guide.append(el('strong',null,'Only you see this:'));
        if(qcard.answerItems?.length){const ol=el('ol');qcard.answerItems.forEach(x=>ol.append(el('li',null,x)));guide.append(ol)}
        if(qcard.answer)guide.append(el('p',null,qcard.answer));
        b.append(guide);
      }
      const row=el('div','cp-tool-row');
      if(!v.shown)row.append(button('Show the class the answer',()=>{qcard.shown=true;cardChanged()},'primary'));
      row.append(button('Close',closeCard));b.append(row);
    }
    qcardBox.root.hidden=false;
  }
  const cardView=()=>C.cleanCard(C.cardWire(qcard));
  function cardChanged(){sendAll(C.cardWire(qcard));renderCard(cardView())}
  function closeCard(){qcard=null;cardChanged()}

  // ======================= messages =======================
  window.ClassPointerTools={
    open(kind){if(!teacher)return;if(kind==='timer')openTimer();else if(kind==='wheel')openWheel();else if(kind==='quiz')openQuiz()},
    // Teacher: show a card {kind:'question'|'order', title, prompt, items, answer, answerItems} to the class.
    card(c){if(!teacher||!c)return;qcard={...c,id:Math.random().toString(36).slice(2,10),shown:false};cardChanged()},
    // Teacher: open the quiz board's setup with these questions ready ([{q,a,p,r}], label).
    quizQuestions(list,label){if(!teacher)return;setupQuestions={list:Array.isArray(list)?list:[],label:String(label||'')};quizOn=false;if(board)quizChanged();openQuizSetup()},
    // Student: what the teacher sent. True when it was a class-tools message.
    fromTeacher(message){
      if(teacher||!message||typeof message.type!=='string'||!message.type.startsWith('tools-'))return false;
      if(message.type==='tools-timer'){const t=C.cleanTimer(message);if(t){timer=t.on?{running:t.running,endsAt:Date.now()+t.left,left:t.left,total:t.total,label:t.label}:null;rang=!!timer&&t.left<=0;drawTimer()}}
      else if(message.type==='tools-wheel'){const w=C.cleanSpin(message);if(w){if(!w.on){wheel=null;shownSpin='';if(wheelCard)wheelCard.root.hidden=true}else{const first=!wheel||wheelCard?.root.hidden;wheel=w;showWheel(w);if(first||w.spin&&!w.spin.done)wheelCard.root.hidden=false}}}
      else if(message.type==='tools-quiz'){const q=C.cleanQuiz(message);if(q){studentQuiz=q;quizOn=q.on;renderQuiz()}}
      else if(message.type==='tools-card'){const c=C.cleanCard(message);if(c)renderCard(c)}
      return true;
    },
    // Teacher: a student who comes in late sees what is on (a finished spin stands still at its name).
    studentJoined(member){
      if(!teacher||!member?.connection)return;
      const send=m=>{try{B.send(member.connection,m)}catch{}};
      if(timer)send(C.timerWire(timer,Date.now()));
      if(wheel)send({...wheelWire(),spin:wheel.spin?{...wheel.spin,done:true}:null});
      if(board&&quizOn)send(C.quizWire(board));
      if(qcard)send(C.cardWire(qcard));
    },
    reset(){timer=null;drawTimer();if(qcardBox)qcardBox.root.hidden=true;wheel=null;shownSpin='';if(wheelCard)wheelCard.root.hidden=true;studentQuiz=null;quizOn=false;renderQuiz()}
  };
})();
