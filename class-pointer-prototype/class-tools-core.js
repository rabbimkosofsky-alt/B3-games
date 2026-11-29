'use strict';
// Class tools (class-tools.js): a class timer, a wheel of names and a team quiz board.
// The teacher's page decides everything (time, the name the wheel lands on, points) and sends what to show;
// a student's page only checks and draws what arrives. Nothing here is saved anywhere but the teacher's own browser.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.ClassPointerToolsCore=api})(typeof window!=='undefined'?window:null,function(){
  const clampInt=(v,lo,hi,fallback)=>{v=Math.round(Number(v));return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):fallback};
  const cleanText=(s,max)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
  const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};

  // ---------- Timer ----------
  // running: counts down to endsAt (teacher's clock); paused: `left` ms stay. On the wire the time left goes, not a clock time,
  // because the teacher's and a student's clocks differ.
  const TIMER_MAX=99*60*1000;
  function timerLeft(t,now){if(!t)return 0;return t.running?Math.max(0,t.endsAt-now):Math.max(0,t.left)}
  function timerWire(t,now){return t?{type:'tools-timer',on:true,running:!!t.running,left:timerLeft(t,now),total:t.total,label:t.label||''}:{type:'tools-timer',on:false}}
  function cleanTimer(m){
    if(!m||m.type!=='tools-timer'||typeof m.on!=='boolean')return null;
    if(!m.on)return{on:false};
    const left=Number(m.left),total=Number(m.total);
    if(!Number.isFinite(left)||!Number.isFinite(total)||left<0||total<=0||left>TIMER_MAX||total>TIMER_MAX)return null;
    return{on:true,running:m.running===true,left,total,label:cleanText(m.label,60)};
  }

  // ---------- Wheel of names ----------
  const WHEEL_MAX=40;
  function cleanNames(list){
    const seen=new Set(),out=[];
    for(const raw of Array.isArray(list)?list:[]){const n=cleanText(raw,32);if(n&&!seen.has(n.toLowerCase())){seen.add(n.toLowerCase());out.push(n)}if(out.length>=WHEEL_MAX)break}
    return out;
  }
  // Where the wheel stops: slice `winner` of `count` under the pointer at the top, after `turns` whole turns.
  // The slice's middle, nudged by `jitter` (−0.35..0.35 of a slice) so it does not always stop dead centre.
  function wheelAngle(winner,count,turns,jitter){
    const slice=360/count,mid=(winner+0.5+(jitter||0))*slice;
    return turns*360+(360-mid);
  }
  function cleanSpin(m){
    if(!m||m.type!=='tools-wheel')return null;
    if(m.on===false)return{on:false};
    const names=cleanNames(m.names);
    if(names.length<1||names.length!==(Array.isArray(m.names)?m.names.length:-1))return null;
    const out={on:true,names,spin:null};
    if(m.spin!=null){
      const s=m.spin;
      if(typeof s.id!=='string'||s.id.length>40||!Number.isInteger(s.winner)||s.winner<0||s.winner>=names.length)return null;
      const turns=clampInt(s.turns,3,12,6),jitter=Math.max(-0.35,Math.min(0.35,Number(s.jitter)||0)),ms=clampInt(s.ms,1000,10000,5000);
      out.spin={id:s.id,winner:s.winner,turns,jitter,ms,done:s.done===true};
    }
    return out;
  }

  // ---------- Team quiz board ----------
  // Tiles hide a prize. The teacher asks a question (out loud, or from the text), opens a tile and says which team got it.
  const KINDS={
    points:{icon:'⭐',label:'Points'},
    double:{icon:'✖️2',label:'Double!',help:'The team’s points double'},
    steal:{icon:'🦊',label:'Steal 20',help:'Take 20 points from another team'},
    swap:{icon:'🔄',label:'Swap',help:'Swap points with another team'},
    oops:{icon:'💥',label:'Oops −10',help:'The team loses 10 points'},
    bonus:{icon:'🎁',label:'Bonus 50',help:'50 points!'}
  };
  const TEAM_COLORS=['#2563eb','#dc2626','#16a34a','#9333ea','#ea580c','#0891b2'];
  // A small seeded random, so a board can be made again from its seed (and tests are steady).
  function rng(seed){let a=seed>>>0||1;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
  function newBoard({tiles=16,teams=2,names=[],surprises=true,seed=Date.now(),questions=null}={}){
    tiles=clampInt(tiles,6,30,16);teams=clampInt(teams,2,6,2);
    const r=rng(seed),list=[];
    // About one tile in four is a surprise; the rest are 10–50 points.
    const extra=surprises?['double','steal','swap','oops','bonus','steal','double'].slice(0,Math.max(2,Math.round(tiles/4))):[];
    for(let i=0;i<tiles;i++)list.push(i<extra.length?{kind:extra[i],value:extra[i]==='bonus'?50:extra[i]==='steal'?20:extra[i]==='oops'?10:0}:{kind:'points',value:10*(1+Math.floor(r()*5))});
    for(let i=list.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
    // Questions go on the tiles in a shuffled order (as many as there are tiles; more tiles than questions: some tiles have none).
    const qs=Array.isArray(questions)?questions.filter(x=>x&&typeof x.q==='string'&&x.q.trim()).map(x=>({q:cleanText(x.q,300),a:cleanText(x.a,400),p:cleanText(x.p,12),r:!!x.r})):[];
    for(let i=qs.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[qs[i],qs[j]]=[qs[j],qs[i]]}
    list.forEach((t,i)=>{if(qs[i])Object.assign(t,{q:qs[i].q,a:qs[i].a,qp:qs[i].p,rashi:qs[i].r})});
    return{id:'q'+seed.toString(36),teams:Array.from({length:teams},(_,i)=>({name:cleanText(names[i],24)||'Team '+(i+1),score:0,color:TEAM_COLORS[i]})),
      tiles:list.map(t=>({...t,open:false,by:null})),openTile:null,history:[]};
  }
  // Does this prize need a second team (steal from, swap with)?
  const needsOther=kind=>kind==='steal'||kind==='swap';
  // The team `team` got tile `tile` (null: nobody did). `other`: the team stolen from / swapped with.
  function award(board,tile,team,other){
    const t=board.tiles[tile];if(!t||t.open)return false;
    if(team!=null&&!board.teams[team])return false;
    if(team!=null&&needsOther(t.kind)&&(other==null||other===team||!board.teams[other]))return false;
    board.history.push({tile,scores:board.teams.map(x=>x.score)});
    t.open=true;t.by=team;board.openTile=null;
    if(team==null)return true;
    const T=board.teams,me=T[team];
    if(t.kind==='points'||t.kind==='bonus')me.score+=t.value;
    else if(t.kind==='double')me.score=me.score?me.score*2:20;
    else if(t.kind==='oops')me.score=Math.max(0,me.score-t.value);
    else if(t.kind==='steal'){const took=Math.min(t.value,T[other].score);T[other].score-=took;me.score+=took}
    else if(t.kind==='swap'){[me.score,T[other].score]=[T[other].score,me.score]}
    return true;
  }
  function undo(board){
    const last=board.history.pop();if(!last)return false;
    board.teams.forEach((x,i)=>{x.score=last.scores[i]});
    Object.assign(board.tiles[last.tile],{open:false,by:null});board.openTile=null;return true;
  }
  // What students get: closed tiles stay secret, the one the teacher just opened is shown.
  function quizWire(board){
    if(!board)return{type:'tools-quiz',on:false};
    return{type:'tools-quiz',on:true,id:board.id,openTile:board.openTile,
      teams:board.teams.map(t=>({name:t.name,score:t.score,color:t.color})),
      tiles:board.tiles.map((t,i)=>t.open||board.openTile===i?{open:t.open,kind:t.kind,value:t.value,by:t.by,...(board.openTile===i&&t.q?{q:t.q,qp:t.qp||'',rashi:!!t.rashi}:{})}:{open:false})};
  }
  function cleanQuiz(m){
    if(!m||m.type!=='tools-quiz')return null;
    if(m.on===false)return{on:false};
    if(typeof m.id!=='string'||m.id.length>40||!Array.isArray(m.teams)||m.teams.length<2||m.teams.length>6||!Array.isArray(m.tiles)||m.tiles.length<6||m.tiles.length>30)return null;
    const teams=m.teams.map((t,i)=>({name:cleanText(t?.name,24)||'Team '+(i+1),score:clampInt(t?.score,0,1e6,0),color:TEAM_COLORS[i]}));
    const tiles=m.tiles.map(t=>{
      if(!t||!KINDS[t.kind])return{open:false};
      const q=cleanText(t.q,300);
      return{open:t.open===true,kind:t.kind,value:clampInt(t.value,0,1000,0),by:Number.isInteger(t.by)&&t.by>=0&&t.by<teams.length?t.by:null,...(q?{q,qp:cleanText(t.qp,12),rashi:t.rashi===true}:{})};
    });
    const openTile=Number.isInteger(m.openTile)&&m.openTile>=0&&m.openTile<tiles.length?m.openTile:null;
    return{on:true,id:m.id,teams,tiles,openTile};
  }
  // ---------- Card ----------
  function cardWire(c){
    if(!c)return{type:'tools-card',on:false};
    return{type:'tools-card',on:true,id:c.id,kind:c.kind,title:c.title,prompt:c.prompt||'',items:c.items||[],shown:!!c.shown,
      ...(c.shown?{answer:c.answer||'',answerItems:c.answerItems||[]}:{})};
  }
  function cleanCard(m){
    if(!m||m.type!=='tools-card')return null;
    if(m.on===false)return{on:false};
    if(typeof m.id!=='string'||m.id.length>40||(m.kind!=='order'&&m.kind!=='question'))return null;
    const list=v=>Array.isArray(v)?v.slice(0,12).map(x=>cleanText(x,200)).filter(Boolean):[];
    return{on:true,id:m.id,kind:m.kind,title:cleanText(m.title,120),prompt:cleanText(m.prompt,400),items:list(m.items),shown:m.shown===true,
      answer:m.shown===true?cleanText(m.answer,400):'',answerItems:m.shown===true?list(m.answerItems):[]};
  }
  const prizeText=t=>t.kind==='points'?t.value+' points':KINDS[t.kind].label;

  return{mmss,clampInt,cleanText,timerLeft,timerWire,cleanTimer,TIMER_MAX,cleanNames,wheelAngle,cleanSpin,WHEEL_MAX,
    KINDS,TEAM_COLORS,newBoard,needsOther,award,undo,quizWire,cleanQuiz,prizeText,cardWire,cleanCard};
});
