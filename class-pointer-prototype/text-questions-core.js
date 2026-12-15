/* Questions on the text, made by the teacher during class (rules only; the screens are text-questions.js).
   The kinds come from the Classroom app's work types (school-classroom, worktypes/core.mjs and advanced.mjs):
   - select: a question; each student selects the words that answer it (taps the first and the last word).
   - who:    "Who said it, and to whom?" The teacher picks the quote on the text and the two people; students choose.
   - typed:  a question; each student types an answer.
   - flow:   shakla v'tarya (Gemara): students mark each part of the sugya with its Gemara Brura shape.
   - trope:  (Chumash) each student connects the words that go together and marks the stops; the answer comes from
             the trope marks (as the Classroom's "Marking trope"), at the level the teacher picks.
   - rashi:  (Chumash) the teacher picks a Rashi on the pesukim (from Sefaria); each student marks its question, answers
             and proof on it, in his questions window (as the Classroom's Rashi).
   - timeline: each student adds the events (date or year, what happened, a picture); the teacher marks it.
   - family_tree: each student adds the people and who is whose child; the teacher's relationships (if any) are checked.
   - wordbox: the teacher taps words on the text and splits each into its parts; each student builds the parts from
             letter tiles and writes what each part, and the whole word, means. The teacher marks them.
   The teacher's screen is authoritative: everything a student sends is checked here before it is kept. */
(function(root,factory){
  const api=factory();
  root.ClassPointerQuestionsCore=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const KINDS={select:'Select the words',who:'Who said it to whom',typed:'Typed answer',flow:'Shakla v’tarya',quote:'Quote and narration',mark:'Mark words',order:'Put in order',sort:'Sort into columns',teichen:'Teichen',amdat:'Amdat',match:'Match translations',wordbox:'Wordboxes',trope:'Trope',timeline:'Timeline',family_tree:'Family tree',rashi:'Rashi'};
  // Amdat (Mishnayos), as in the Classroom app: אומר (the row's name) · מקרה · דין · טעם.
  const AMDAT_COLS=[{id:'omer',he:'אומר',en:'Who says it'},{id:'mikre',he:'מקרה',en:'Case'},{id:'din',he:'דין',en:'Ruling'},{id:'taam',he:'טעם',en:'Reason'}];
  // The Gemara Brura legend, as in the Classroom app's Gemara flowchart (its shapes, colors and Hebrew names).
  const SUGYA_PARTS=[
    {id:'opening',he:'פתיחה',label:'Opening',color:'#111827',text:'#fff'},
    {id:'completion',he:'השלמה',label:'Completion',color:'#d4a017',text:'#111'},
    {id:'clarify',he:'שאלת בירור',label:'Question: clarifying',color:'#7e22ce',text:'#fff'},
    {id:'difficulty',he:'קושיה',label:'Question: difficulty',color:'#1d4ed8',text:'#fff'},
    {id:'contradiction',he:'סתירה',label:'Question: contradiction',color:'#9333ea',text:'#fff'},
    {id:'explain',he:'תשובה מבארת',label:'Answer: explaining',color:'#166534',text:'#fff'},
    {id:'ukimta',he:'אוקימתא',label:'Answer: אוקימתא',color:'#86efac',text:'#111'},
    {id:'support',he:'סיוע',label:'Support',color:'#2563eb',text:'#fff'},
    {id:'conclusion',he:'מסקנה',label:'Conclusion',color:'#ea580c',text:'#fff'}
  ];
  // Quote and narration, and Mark words: the Classroom app's kinds (worktypes/core.mjs QUOTE_CATS, reading.mjs mark), with its colors.
  const QUOTE_PARTS=[{id:'quote',he:'Quote',label:'Quote: what someone says',color:'#f9a8d4',text:'#111'},{id:'narration',he:'Narration',label:'Narration: the Torah telling the story',color:'#93c5fd',text:'#111'}];
  const MARK_PARTS=[{id:'mark',he:'',label:'Mark',color:'#fca5a5',text:'#111'}];
  // Rashi: the Classroom's parts and colors (worktypes/core.mjs RASHI_CATS).
  const RASHI_PARTS=[{id:'question',he:'Question',label:'Rashi’s question',color:'#7c3aed',text:'#fff'},{id:'answer1',he:'Answer 1',label:'His answer',color:'#059669',text:'#fff'},
    {id:'answer2',he:'Answer 2',label:'A second answer',color:'#0284c7',text:'#fff'},{id:'answer3',he:'Answer 3',label:'A third answer',color:'#d97706',text:'#fff'},{id:'proof',he:'Proof',label:'The proof',color:'#dc2626',text:'#fff'}];
  // Kinds where each student marks parts of the text (a part is a category and its words).
  const PART_SETS={flow:SUGYA_PARTS,quote:QUOTE_PARTS,mark:MARK_PARTS},SPAN_KINDS=Object.keys(PART_SETS);
  const partsFor=kind=>PART_SETS[kind]||[];
  const DEFAULT_PROMPT={flow:'Mark each part of the sugya with its shape.',quote:'Mark what is said (the quote) and the narration.'};
  const PART=Object.fromEntries([...SUGYA_PARTS,...QUOTE_PARTS,...MARK_PARTS,...RASHI_PARTS].map(p=>[p.id,p]));
  // One color per question (as in the Classroom app's "select the words" questions).
  const COLORS=['#1d4ed8','#c2410c','#15803d','#7e22ce','#be123c','#0e7490','#a16207','#4338ca'];
  const LAYOUTS={side:'Beside the text',below:'Below the text'};
  const MARKS={right:'Right',half:'Partly right',wrong:'Not right'};
  const LIMITS={questions:30,prompt:240,choice:80,typed:600,words:300,spans:40,name:30,events:12,columns:4,items:16,item:80,column:30,lines:80,line:200,rows:6,cell:200,pairs:8,boxes:6,parts:5,part:12,meaning:40,whole:80,tiles:14,groups:120,events:12,date:20,event:120,picture:8,people:20,person:30,relations:12,rashiWords:250,rashiWord:40,rashiText:2000};
  // Kinds the teacher marks by hand (right, partly right, not right): a typed answer, and a teichen.
  const MARKED_KINDS=['typed','teichen','amdat','wordbox','timeline','family_tree'];
  const cleanRows=rows=>(Array.isArray(rows)?rows:[]).map(r=>line(r,LIMITS.name)).filter(Boolean).slice(0,LIMITS.rows);
  // A boy's amdat: {"row.col": text} for the columns he writes (1 מקרה, 2 דין, 3 טעם).
  function cleanAmdat(answer,rows){const out={};if(!answer||typeof answer!=='object'||Array.isArray(answer))return out;for(const [k,v] of Object.entries(answer)){const m=/^(\d)\.([123])$/.exec(k),t=line(v,LIMITS.cell);if(m&&+m[1]<(rows||[]).length&&t)out[k]=t}return out}
  const cleanLines=(lines,known)=>(Array.isArray(lines)?lines:[]).map(l=>cleanIds(l,known)).filter(l=>l.length).slice(0,LIMITS.lines);
  function cleanTeichen(answer,lines){const out={};if(!answer||typeof answer!=='object'||Array.isArray(answer))return out;for(const [k,v] of Object.entries(answer)){const i=Number(k);const t=line(v,LIMITS.line);if(Number.isInteger(i)&&i>=0&&i<(lines||[]).length&&t)out[i]=t}return out}
  const PEOPLE={chumash:['ה׳','מֹשֶׁה','אַהֲרֹן','פַּרְעֹה','בְּנֵי יִשְׂרָאֵל','אַבְרָהָם','יַעֲקֹב','יוֹסֵף'],mishna:['תַּנָּא קַמָּא','רַבִּי מֵאִיר','רַבִּי יְהוּדָה','חֲכָמִים'],gemara:['אַבַּיֵי','רָבָא','רַב','שְׁמוּאֵל','רַבִּי יוֹחָנָן']};

  const line=(v,n)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);
  const idOk=id=>/^\d{1,4}:\d{1,4}$/.test(String(id));
  // Questions set for pesukim (select, quote, mark, trope): segs are the lesson's pesukim (0 is its first). Words in
  // other pesukim are not part of the question: they cannot be marked, and they are dropped from an answer.
  const SEG_KINDS=['select','quote','mark','trope'];
  const segOf=id=>+String(id).split(':')[0];
  const cleanSegs=list=>{if(!Array.isArray(list))return undefined;const out=[...new Set(list.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<1000))].sort((a,b)=>a-b).slice(0,200);return out.length?out:undefined};
  const inSegs=(q,id)=>!q?.segs?.length||q.segs.includes(segOf(id));
  const segKnown=(q,known)=>q?.segs?.length?{has:id=>(!known||known.has(id))&&inSegs(q,id)}:known;
  const cleanIds=(list,known)=>Array.isArray(list)?[...new Set(list.map(String).filter(id=>idOk(id)&&(!known||known.has(id))))].slice(0,LIMITS.words):[];
  // The words from a to b (either order) in reading order. order: every word id of the text in reading order.
  function rangeIds(order,a,b){
    const i=order.indexOf(a),j=order.indexOf(b);if(i<0||j<0)return [];
    return order.slice(Math.min(i,j),Math.max(i,j)+1);
  }
  // Add the words a..b to a set of ids, or take them out when they were all in it already (tap again to undo).
  function toggleRange(ids,order,a,b){
    const range=rangeIds(order,a,b),set=new Set(ids||[]);
    if(range.length&&range.every(id=>set.has(id)))range.forEach(id=>set.delete(id));else range.forEach(id=>set.add(id));
    return order.filter(id=>set.has(id));
  }
  // ---------- Wordboxes (as in the Classroom app, worktypes/core.mjs: the same letter tiles and the same first guess) ----------
  // A word as written in a box: no trope or punctuation (its nekudos stay).
  const wordOnly=s=>line(String(s??'').replace(/[\u0591-\u05AF\u05C0\u05C3]/g,'').replace(/[.,:;?!\u05BE]/g,''),30);
  const TROPE_VOWELS=/[\u0591-\u05BD\u05AF]/g;
  // The letters of a word as tiles: a letter with its shin/sin dot is one tile (as the Classroom's tiles).
  function graphemes(word){
    const out=[];
    for(const ch of String(word??'').replace(TROPE_VOWELS,'').replace(/[\u05C3\u05C0\u05BE.,:;?!]/g,'')){if(/[\u05D0-\u05EA]/.test(ch)||!out.length)out.push(ch);else out[out.length-1]+=ch}
    return out.filter(g=>/[\u05D0-\u05EA]/.test(g));
  }
  const FINALS={'\u05DA':'\u05DB','\u05DD':'\u05DE','\u05DF':'\u05E0','\u05E3':'\u05E4','\u05E5':'\u05E6'};
  // The bare letters (final letters as the ordinary ones), to compare parts however they were typed.
  const letters=s=>graphemes(s).map(g=>FINALS[g[0]]||g[0]).join('');
  const sameLetters=(a,b)=>!!letters(a)&&letters(a)===letters(b);
  const WB_PREFIX={'\u05D5':'and','\u05D4':'the','\u05D1':'in','\u05DB':'like','\u05DC':'to','\u05DE':'from','\u05E9':'that'};
  const WB_SUFFIXES=[['\u05D9\u05D4\u05DD',['\u05D9','\u05D4\u05DD'],['S','their']],['\u05D9\u05D4\u05DF',['\u05D9','\u05D4\u05DF'],['S','their']],['\u05D9\u05DB\u05DD',['\u05D9','\u05DB\u05DD'],['S','your']],['\u05D9\u05E0\u05D5',['\u05D9','\u05E0\u05D5'],['S','our']],
    ['\u05D9\u05D4',['\u05D9','\u05D4'],['S','her']],['\u05D9\u05D5',['\u05D9','\u05D5'],['S','his']],['\u05D9\u05DA',['\u05D9','\u05DA'],['S','your']],['\u05D4\u05DD',['\u05D4\u05DD'],['their']],['\u05DB\u05DD',['\u05DB\u05DD'],['your']],
    ['\u05E0\u05D5',['\u05E0\u05D5'],['our']],['\u05D9\u05DD',['\u05D9\u05DD'],['S']],['\u05D5\u05EA',['\u05D5\u05EA'],['S']]];
  // The first guess at the parts: prefixes and suffixes only. The teacher always checks and fixes it.
  function suggestWordbox(word){
    const g=graphemes(word),ls=g.map(x=>x[0]),parts=[],meanings=[];
    let start=0,end=g.length;
    while(start<2&&end-start>3&&WB_PREFIX[ls[start]]){parts.push(g[start]);meanings.push(WB_PREFIX[ls[start]]);start++}
    const tail=[],rest=ls.slice(start,end).join('');
    for(const [suf,split,mean] of WB_SUFFIXES){
      if(rest.length-suf.length>=2&&rest.endsWith(suf)){
        let cut=end;
        const pieces=split.map(p=>p.length).reverse().map(len=>{const piece=g.slice(cut-len,cut).join('');cut-=len;return piece}).reverse();
        end=cut;tail.push(...pieces.map((p,i)=>[p,mean[i]]));break;
      }
    }
    parts.push(g.slice(start,end).join(''));meanings.push('');
    for(const [p,m] of tail){parts.push(p);meanings.push(m)}
    return {parts,meanings,whole:''};
  }
  // The tiles a boy gets: the word's own letters and a few others, mixed up.
  function wordTiles(word,extra=3,rnd=Math.random){
    const own=graphemes(word).slice(0,LIMITS.tiles-extra);
    const pool='\u05D0\u05D1\u05D2\u05D3\u05D4\u05D5\u05D6\u05D7\u05D8\u05D9\u05DB\u05DC\u05DE\u05E0\u05E1\u05E2\u05E4\u05E6\u05E7\u05E8\u05E9\u05EA'.split('').filter(l=>!own.some(g=>g[0]===l));
    const extras=Array.from({length:extra},()=>pool.splice(Math.floor(rnd()*pool.length),1)[0]).filter(Boolean);
    return shuffled([...own.map((t,i)=>({id:'t'+i,t})),...extras.map((t,i)=>({id:'x'+i,t}))],rnd);
  }
  // The teacher's parts for a word: one to five, together exactly its letters. null when they are not.
  function wordParts(parts,text){
    const list=(Array.isArray(parts)?parts:[]).map(p=>line(p,LIMITS.part)).filter(Boolean);
    return list.length&&list.length<=LIMITS.parts&&letters(list.join(''))===letters(text)?list:null;
  }
  const cleanTiles=list=>(Array.isArray(list)?list:[]).filter(t=>t&&/^[tx]\d{1,2}$/.test(String(t.id))&&/^[\u05D0-\u05EA][\u05B0-\u05C2]{0,3}$/.test(String(t.t))).map(t=>({id:String(t.id),t:String(t.t)})).slice(0,LIMITS.tiles);
  function cleanBoxes(list,known){
    const out=[],seen=new Set();
    for(const b of Array.isArray(list)?list:[]){
      if(out.length>=LIMITS.boxes)break;
      const id=String(b?.id??''),word=String(b?.word??''),text=wordOnly(b?.text),tiles=cleanTiles(b?.tiles),count=Math.floor(Number(b?.count));
      if(!/^b[1-6]$/.test(id)||seen.has(id)||!idOk(word)||(known&&!known.has(word))||!letters(text)||!(count>=1&&count<=LIMITS.parts)||tiles.length<count)continue;
      seen.add(id);out.push({id,word,text,count,tiles});
    }
    return out;
  }
  function cleanWbKey(key,boxes){
    const out={};
    for(const b of boxes||[]){const k=key?.[b.id];if(!k)continue;const parts=Array.from({length:b.count},(_,i)=>line(k.parts?.[i],LIMITS.part));out[b.id]={parts,meanings:Array.from({length:b.count},(_,i)=>line(k.meanings?.[i],LIMITS.meaning)),whole:line(k.whole,LIMITS.whole)}}
    return out;
  }
  // A boy's wordboxes: {b1:{parts:[[tile ids]…], meanings:[…], whole}}; each tile in one part at most.
  function cleanWordboxes(answer,boxes){
    const out={};if(!answer||typeof answer!=='object'||Array.isArray(answer))return out;
    for(const b of boxes||[]){
      const a=answer[b.id];if(!a||typeof a!=='object')continue;
      const ids=new Set(b.tiles.map(t=>t.id)),used=new Set();
      const parts=Array.from({length:b.count},(_,i)=>(Array.isArray(a.parts?.[i])?a.parts[i]:[]).map(String).filter(id=>ids.has(id)&&!used.has(id)&&!!used.add(id)));
      const meanings=Array.from({length:b.count},(_,i)=>line(a.meanings?.[i],LIMITS.meaning)),whole=line(a.whole,LIMITS.whole);
      if(used.size||meanings.some(Boolean)||whole)out[b.id]={parts,meanings,whole};
    }
    return out;
  }
  // How many parts a boy built with the right letters (the meanings are the teacher's to mark).
  function wordboxParts(q,answer){
    let right=0,total=0;
    for(const b of q.boxes||[]){const a=answer?.[b.id],k=q.key?.[b.id];for(let i=0;i<b.count;i++){total++;const t=(a?.parts?.[i]||[]).map(id=>b.tiles.find(x=>x.id===id)?.t||'').join('');if(k&&sameLetters(t,k.parts[i]))right++}}
    return {right,total};
  }
  // ---------- Trope (as the Classroom's "Marking trope", worktypes/core.mjs suggestTrope and its grading) ----------
  // The stops at each level, strongest first. 1: sof pasuk and etnachta. 2: also segol, shalshelet, zakef, tipcha, revia. 3: every disjunctive.
  const TROPE_LEVELS={1:'Sof pasuk and etnachta',2:'Main stops (also zakef, segol, shalshelet, tipcha, revia)',3:'Every stop (each disjunctive)',mine:'My trope (the stops I chose)'};
  // The teacher's own choice of stops ("My trope"), as the Classroom's account setting (worktypes/core.mjs TROPE_MARKS).
  const TROPE_MARKS=[['etnachta','אתנחתא','Etnachta','\u0591'],['segol','סגול','Segol','\u0592'],['shalshelet','שלשלת','Shalshelet','\u0593'],['zakef_katan','זקף קטן','Zakef katan','\u0594'],
    ['zakef_gadol','זקף גדול','Zakef gadol','\u0595'],['tipcha','טפחא','Tipcha','\u0596'],['revia','רביע','Revia','\u0597'],['zarka','זרקא','Zarka','\u0598\u05AE'],['pashta','פשטא','Pashta','\u0599'],
    ['yetiv','יתיב','Yetiv','\u059A'],['tevir','תביר','Tevir','\u059B'],['geresh','גרש','Geresh','\u059C\u059D'],['gershayim','גרשיים','Gershayim','\u059E'],['pazer','פזר','Pazer','\u05A1'],
    ['karnei_para','קרני פרה','Karnei para','\u059F'],['telisha_gedola','תלישא גדולה','Telisha gedola','\u05A0']].map(([id,he,en,ch])=>({id,he,en,ch}));
  const DEFAULT_TROPE_MARKS=['etnachta','segol','shalshelet','zakef_katan','zakef_gadol','tipcha','revia'];
  const cleanTropeMarks=list=>Array.isArray(list)?TROPE_MARKS.map(m=>m.id).filter(id=>list.includes(id)):DEFAULT_TROPE_MARKS.slice();
  const tropeLevel=v=>v==='mine'?'mine':TROPE_LEVELS[v]?+v:2;
  const TROPE_RE={1:/[\u0591]/,2:/[\u0591\u0596\u0592\u0593\u0594\u0595\u0597]/,3:/[\u0591-\u05A1\u05AD\u05AE]/};
  // words: [{id, seg, text (with its trope)}] in reading order. A stop after each word with a stop at that level (and at the
  // end of each pasuk); the words between two stops are one group.
  function tropeKey(words,level=2,marks){
    const stops=[],groups=[];let cur=[];
    // My trope: sof pasuk, and a stop after each word with one of the marks the teacher chose.
    const re=level==='mine'?(()=>{const chs=TROPE_MARKS.filter(m=>cleanTropeMarks(marks).includes(m.id)).map(m=>m.ch).join('');return chs?new RegExp('['+chs+']'):null})():TROPE_RE[level];
    (words||[]).forEach((w,i,all)=>{
      cur.push(w.id);
      const last=i===all.length-1||all[i+1].seg!==w.seg;
      if(last||re?.test(w.text)){stops.push(w.id);groups.push(cur);cur=[]}
    });
    return {stops,groups};
  }
  // A boy's (or the teacher's) marking: {groups:[[ids]…] (no word in two), stops:[ids]}.
  function cleanTrope(answer,known){
    const taken=new Set(),groups=[];
    for(const g of Array.isArray(answer?.groups)?answer.groups:[]){
      if(groups.length>=LIMITS.groups)break;
      const ids=cleanIds(g,known).filter(id=>!taken.has(id));if(!ids.length)continue;
      ids.forEach(id=>taken.add(id));groups.push(ids);
    }
    return {groups,stops:cleanIds(answer?.stops,known)};
  }
  const tropeEmpty=a=>!a||(!a.groups?.length&&!a.stops?.length);
  // Connect the words a..b: one group (taken out of any other); the same words again: the group comes off.
  function tropeGroup(answer,order,a,b){
    const range=rangeIds(order,a,b),cur=cleanTrope(answer);if(!range.length)return cur;
    const same=cur.groups.some(g=>g.length===range.length&&g.every(id=>range.includes(id)));
    const groups=cur.groups.map(g=>g.filter(id=>!range.includes(id))).filter(g=>g.length);
    if(!same)groups.push(range);
    groups.sort((x,y)=>order.indexOf(x[0])-order.indexOf(y[0]));
    return {groups,stops:cur.stops};
  }
  // A stop after this word, or taken off when it is there.
  function tropeStop(answer,order,id){
    const cur=cleanTrope(answer),set=new Set(cur.stops);
    if(set.has(id))set.delete(id);else set.add(id);
    return {groups:cur.groups,stops:order.filter(x=>set.has(x))};
  }
  // As the Classroom marks it: stops found (half a point off for each extra), and groups exactly right.
  function tropeScore(q,answer){
    const key=q.key||{stops:[],groups:[]},mine=new Set(answer?.stops||[]),ks=new Set(key.stops);
    const hits=key.stops.filter(id=>mine.has(id)).length,extra=[...mine].filter(id=>!ks.has(id)).length;
    const groups=key.groups.filter(g=>(answer?.groups||[]).some(a=>a.length===g.length&&a.every(id=>g.includes(id)))).length;
    return {stops:hits,extra,of:key.stops.length,groups,groupsOf:key.groups.length};
  }
  // ---------- Timeline and Family tree (as the Classroom's, worktypes/activities.mjs) ----------
  // A boy's timeline: [{date, text, picture}] (a picture is an emoji or two).
  function cleanTimeline(list){
    return (Array.isArray(list)?list:[]).slice(0,LIMITS.events).map(e=>({date:line(e?.date,LIMITS.date),text:line(e?.text,LIMITS.event),picture:line(e?.picture,LIMITS.picture)}));
  }
  // In date order (numbers or years first, then the rest), as the Classroom shows it.
  function sortTimeline(events){
    const n=d=>{const m=/-?\d+/.exec(String(d??''));return m?+m[0]:Infinity};
    return (events||[]).slice().sort((a,b)=>n(a.date)-n(b.date)||String(a.date).localeCompare(String(b.date)));
  }
  // A boy's family tree: [{id, name, parent (another person's id, or null)}].
  function cleanPeople(list){
    const out=(Array.isArray(list)?list:[]).filter(p=>p&&/^p[a-z0-9]{1,8}$/.test(String(p.id))).slice(0,LIMITS.people).map(p=>({id:String(p.id),name:line(p.name,LIMITS.person),parent:p.parent==null?null:String(p.parent)}));
    const ids=new Set(out.map(p=>p.id));
    return out.filter((p,i)=>out.findIndex(x=>x.id===p.id)===i).map(p=>({...p,parent:ids.has(p.parent)&&p.parent!==p.id?p.parent:null}));
  }
  // The tree to draw: people with their children; a loop is broken at the first repeat.
  function buildTree(people){
    const by=new Map(),ids=new Set(people.map(p=>p.id));
    for(const p of people){const k=p.parent&&ids.has(p.parent)&&p.parent!==p.id?p.parent:null;if(!by.has(k))by.set(k,[]);by.get(k).push(p)}
    const seen=new Set(),walk=p=>{if(seen.has(p.id))return null;seen.add(p.id);return {...p,children:(by.get(p.id)||[]).map(walk).filter(Boolean)}};
    const roots=(by.get(null)||[]).map(walk).filter(Boolean);
    for(const p of people)if(!seen.has(p.id))roots.push(walk(p));
    return roots.filter(Boolean);
  }
  // The teacher's relationships: "child → parent", one on each line (-> or => work too).
  function parseRelations(text){
    return String(text??'').split('\n').map(l=>l.split(/\s*(?:→|->|=>)\s*/)).filter(x=>x.length===2).map(([c,p])=>({child:line(c,LIMITS.person),parent:line(p,LIMITS.person)})).filter(r=>r.child&&r.parent).slice(0,LIMITS.relations);
  }
  const cleanRelations=list=>(Array.isArray(list)?list:[]).map(r=>({child:line(r?.child,LIMITS.person),parent:line(r?.parent,LIMITS.person)})).filter(r=>r.child&&r.parent).slice(0,LIMITS.relations);
  const personName=s=>String(s??'').replace(/[\u0591-\u05C7]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
  // How many of the teacher's relationships a boy's tree shows (names compared without nekudos, case or spaces).
  function familyScore(q,people){
    const by=Object.fromEntries((people||[]).map(p=>[p.id,p]));
    const have=new Set((people||[]).filter(p=>p.parent&&by[p.parent]).map(p=>personName(p.name)+'<'+personName(by[p.parent].name)));
    const key=q.key||[];
    return {found:key.filter(r=>have.has(personName(r.child)+'<'+personName(r.parent))).length,of:key.length};
  }
  // ---------- Rashi ----------
  // Its words as the Classroom splits them (a maqaf ends a word), each with the id r:<n>.
  const rashiWords=he=>String(he??'').split(/\s+/).flatMap(t=>t.split(/(?<=\u05BE)/)).filter(Boolean);
  // {seg (which pasuk of the lesson), he} → {seg, he, words}; null when there is nothing.
  function cleanRashi(r){
    const he=line(String(r?.he??'').replace(/<[^>]+>/g,''),LIMITS.rashiText),seg=Math.floor(Number(r?.seg));
    const words=Array.isArray(r?.words)&&!he?r.words.map(w=>line(w,LIMITS.rashiWord)).filter(Boolean):rashiWords(he).map(w=>w.slice(0,LIMITS.rashiWord));
    return words.length&&seg>=0&&seg<1000?{seg,he,words:words.slice(0,LIMITS.rashiWords)}:null;
  }
  const rashiIds=q=>(q?.rashi?.words||[]).map((_,i)=>'r:'+i);
  // Parts marked on a Rashi: [{cat, ids:['r:3',…]}], one part per word (a later one takes the word over).
  function cleanRashiSpans(spans,n){
    if(!Array.isArray(spans))return [];
    const ok=id=>{const m=/^r:(\d{1,3})$/.exec(String(id));return !!m&&+m[1]<n},taken=new Set(),out=[];
    for(let i=spans.length-1;i>=0;i--){
      const s=spans[i];if(!s||!RASHI_PARTS.some(p=>p.id===s.cat)||!Array.isArray(s.ids))continue;
      const ids=[...new Set(s.ids.map(String))].filter(id=>ok(id)&&!taken.has(id));if(!ids.length)continue;
      ids.forEach(id=>taken.add(id));out.unshift({cat:s.cat,ids});
    }
    return out.slice(-LIMITS.spans);
  }
  function shuffled(list,rnd=Math.random){const a=list.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
  // "Who said it, and to whom?" choices: the right one, the other way round, then other pairs (earlier questions, then
  // people who often speak in this kind of text). Four at most.
  function whoChoices(who,toWhom,{kind='chumash',past=[],rnd}={}){
    who=line(who,LIMITS.name);toWhom=line(toWhom,LIMITS.name);
    if(!who||!toWhom||who===toWhom)return null;
    const pair=(a,b)=>line(a+' to '+b,LIMITS.choice),right=pair(who,toWhom),wrong=[pair(toWhom,who)];
    const add=c=>{if(wrong.length<3&&c!==right&&!wrong.includes(c))wrong.push(c)};
    for(const p of past)if(p&&p.who&&p.toWhom&&p.who!==p.toWhom)add(pair(p.who,p.toWhom));
    const people=[...new Set([...past.flatMap(p=>[p?.who,p?.toWhom]),...(PEOPLE[kind]||PEOPLE.chumash)].map(p=>line(p,LIMITS.name)).filter(p=>p&&p!==who&&p!==toWhom))];
    for(const p of people){add(pair(who,p));add(pair(p,toWhom))}
    return {choices:shuffled([right,...wrong],rnd),right};
  }
  // A new question from the teacher's form. Returns null when something needed is missing.
  // n: how many questions there were before (for its color). order: the lesson's word ids (checks the quote).
  function makeQuestion(kind,data,{n=0,order=[],textKind='chumash',past=[],rnd}={}){
    if(!KINDS[kind])return null;
    if(kind==='flow'&&textKind!=='gemara')return null;
    const id=Math.random().toString(36).slice(2,10),color=COLORS[n%COLORS.length];
    const prompt=line(data?.prompt,LIMITS.prompt),segs=SEG_KINDS.includes(kind)?cleanSegs(data?.segs):undefined,withSegs=q=>q&&segs?{...q,segs}:q;
    if(kind==='select'||kind==='typed'){if(!prompt)return null;return withSegs({id,kind,prompt,color,open:true,shown:false,key:kind==='select'?[]:line(data?.model,LIMITS.typed)})}
    if(kind==='match'){
      const known=order.length?new Set(order):null,seen=new Set(),pairs=[];
      for(const p of Array.isArray(data?.pairs)?data.pairs:[]){const ids=cleanIds(p?.ids,known),text=line(p?.text,LIMITS.item);if(ids.length&&text&&!seen.has(text)&&pairs.length<LIMITS.pairs){seen.add(text);pairs.push({ids,text})}}
      if(pairs.length<2)return null;
      const tag=()=>Math.random().toString(36).slice(2,7),words=pairs.map((p,i)=>({id:'w'+(i+1),ids:p.ids})),opts=pairs.map(p=>({id:'o'+tag(),text:p.text})),key={};
      words.forEach((w,i)=>{key[w.id]=opts[i].id});
      // pictures: each word's match is a picture (an emoji), as the Classroom's Match pictures.
      const pictures=!!data?.pictures;
      return {id,kind,prompt:prompt||(pictures?'Match each word to its picture.':'Match each word to its translation.'),color,open:true,shown:false,words,options:shuffled(opts,rnd),key,pictures};
    }
    if(kind==='rashi'){if(textKind!=='chumash')return null;const rashi=cleanRashi(data?.rashi);return rashi?{id,kind,prompt:prompt||'Mark Rashi’s question, his answer and the proof.',color,open:true,shown:false,rashi,key:[]}:null}
    if(kind==='timeline')return {id,kind,prompt:prompt||'Make a timeline: the date or year of each event, what happened, and a picture.',color,open:true,shown:false,key:''};
    if(kind==='family_tree')return {id,kind,prompt:prompt||'Build the family tree.',color,open:true,shown:false,key:Array.isArray(data?.relations)?cleanRelations(data.relations):parseRelations(data?.relations)};
    if(kind==='trope'){
      // data.words: the text's words with their trope ({id, seg, text}); data.level: which stops (1–3).
      if(textKind!=='chumash')return null;
      const level=tropeLevel(data?.level),marks=level==='mine'?cleanTropeMarks(data?.marks):null,known=order.length?new Set(order):null;
      const words=(Array.isArray(data?.words)?data.words:[]).filter(w=>w&&idOk(w.id)&&(!known||known.has(String(w.id)))).map(w=>({id:String(w.id),seg:Number(w.seg),text:String(w.text??'')})).filter(w=>!segs||segs.includes(w.seg));
      const key=tropeKey(words,level,marks);
      return key.stops.length?withSegs({id,kind,prompt:prompt||'Connect the words that go together, and mark the stops.',color,open:true,shown:false,level,...(marks?{marks}:{}),key}):null;
    }
    if(kind==='wordbox'){
      // data.boxes: [{word (its id on the text), text, parts:[…], meanings:[…], whole}]. Every word's parts must be its letters.
      const known=order.length?new Set(order):null,boxes=[],key={},seen=new Set();
      for(const b of Array.isArray(data?.boxes)?data.boxes:[]){
        if(boxes.length>=LIMITS.boxes)break;
        const word=String(b?.word??''),text=wordOnly(b?.text);
        if(!idOk(word)||(known&&!known.has(word))||seen.has(word)||!letters(text))continue;
        const parts=wordParts(b?.parts,text);if(!parts)return null;
        seen.add(word);const bid='b'+(boxes.length+1);
        boxes.push({id:bid,word,text,count:parts.length,tiles:wordTiles(text,3,rnd)});
        key[bid]={parts,meanings:parts.map((_,i)=>line(b?.meanings?.[i],LIMITS.meaning)),whole:line(b?.whole,LIMITS.whole)};
      }
      return boxes.length?{id,kind,prompt:prompt||'Break each word into its parts and write what each part means.',color,open:true,shown:false,boxes,key}:null;
    }
    if(kind==='amdat'){if(textKind!=='mishna')return null;const rows=cleanRows(data?.rows);return rows.length?{id,kind,prompt:prompt||'Fill in the amdat table.',color,open:true,shown:false,key:'',rows}:null}
    if(kind==='teichen'){const lines=cleanLines(data?.lines,order.length?new Set(order):null);return lines.length?{id,kind,prompt:prompt||'Write the teichen of each line.',color,open:true,shown:false,key:'',lines}:null}
    if(kind==='order'||kind==='sort'){const act=makeActivity(kind,data,rnd);return act?{id,kind,prompt:prompt||(kind==='order'?'Put these in order.':'Sort each one into its column.'),color,open:true,shown:false,...act}:null}
    if(SPAN_KINDS.includes(kind)){if(!prompt&&!DEFAULT_PROMPT[kind])return null;return withSegs({id,kind,prompt:prompt||DEFAULT_PROMPT[kind],color,open:true,shown:false,key:[]})}
    const quote=cleanIds(data?.quote,new Set(order));if(!quote.length)return null;
    const c=whoChoices(data?.who,data?.toWhom,{kind:textKind,past,rnd});if(!c)return null;
    return {id,kind,prompt:prompt||'Who said it, and to whom?',color,open:true,shown:false,quote,choices:c.choices,key:c.right,who:line(data.who,LIMITS.name),toWhom:line(data.toWhom,LIMITS.name)};
  }
  // Put in order: data.events (the right order, one per line); Sort into columns: data.columns [{label, items:[text]}].
  // Students get the items shuffled (ids that do not give the answer away); the key stays with the teacher.
  function makeActivity(kind,data,rnd){
    const tag=()=>Math.random().toString(36).slice(2,7);
    if(kind==='order'){
      const events=[...new Set((Array.isArray(data?.events)?data.events:[]).map(e=>line(e,LIMITS.item)).filter(Boolean))].slice(0,LIMITS.events);
      if(events.length<2)return null;
      const list=events.map(text=>({id:'e'+tag(),text}));let items=shuffled(list,rnd);
      if(items.every((e,i)=>e.id===list[i].id))items=[...items.slice(1),items[0]];
      return {items,key:list.map(e=>e.id)};
    }
    const columns=[],key={},all=[];
    for(const c of Array.isArray(data?.columns)?data.columns:[]){
      const label=line(c?.label,LIMITS.column),its=(Array.isArray(c?.items)?c.items:[]).map(t=>line(t,LIMITS.item)).filter(Boolean);
      if(!label||!its.length||columns.length>=LIMITS.columns)continue;
      const col={id:'c'+(columns.length+1),label};columns.push(col);
      for(const text of its)if(all.length<LIMITS.items&&!all.some(x=>x.text===text)){const it={id:'t'+tag(),text};all.push(it);key[it.id]=col.id}
    }
    if(columns.length<2||all.length<2)return null;
    return {columns,items:shuffled(all,rnd),key};
  }
  const cleanItems=(list,max)=>(Array.isArray(list)?list:[]).filter(x=>x&&/^[a-z0-9]{1,8}$/.test(String(x.id))).map(x=>({id:String(x.id),text:line(x.text,LIMITS.item)})).filter(x=>x.text).slice(0,max);
  const cleanColumns=list=>(Array.isArray(list)?list:[]).filter(c=>c&&/^c[1-4]$/.test(String(c.id))).map(c=>({id:String(c.id),label:line(c.label,LIMITS.column)})).slice(0,LIMITS.columns);
  function cleanOrder(ids,items){const all=(items||[]).map(x=>x.id);if(!Array.isArray(ids))return undefined;const list=ids.map(String);return list.length===all.length&&all.every(id=>list.includes(id))?list:undefined}
  // Match translations: each word is {id, ids} (its words on the text).
  const cleanWordItems=(list,known)=>(Array.isArray(list)?list:[]).filter(x=>x&&/^w[1-8]$/.test(String(x.id))).map(x=>({id:String(x.id),ids:cleanIds(x.ids,known)})).filter(x=>x.ids.length).slice(0,LIMITS.pairs);
  function cleanPlace(place,items,columns){const out={};if(!place||typeof place!=='object')return out;const cols=new Set((columns||[]).map(c=>c.id));for(const it of items||[]){const c=place[it.id];if(cols.has(c))out[it.id]=c}return out}
  // What students get: no answer until the teacher shows it.
  function forStudents(q){
    const out={id:q.id,kind:q.kind,prompt:q.prompt,color:q.color,open:q.open,shown:q.shown};
    if(q.segs?.length)out.segs=q.segs;
    if(q.kind==='who'){out.quote=q.quote;out.choices=q.choices}
    if(q.kind==='order'||q.kind==='sort')out.items=q.items;
    if(q.kind==='sort')out.columns=q.columns;
    if(q.kind==='teichen')out.lines=q.lines;
    if(q.kind==='amdat')out.rows=q.rows;
    if(q.kind==='match'){out.words=q.words;out.options=q.options;out.pictures=!!q.pictures}
    if(q.kind==='wordbox')out.boxes=q.boxes;
    if(q.kind==='trope')out.level=q.level;
    if(q.kind==='rashi')out.rashi={seg:q.rashi.seg,he:'',words:q.rashi.words};
    if(q.shown)out.key=q.key;
    return out;
  }
  // A student's answer, checked against the question. Returns the clean answer, or undefined when it is not allowed.
  function cleanAnswer(q,answer,known){
    if(!q||!q.open)return undefined;
    known=segKnown(q,known);
    if(q.kind==='select')return cleanIds(answer,known);
    if(q.kind==='typed')return line(answer,LIMITS.typed);
    if(q.kind==='who')return q.choices.includes(answer)?answer:undefined;
    if(q.kind==='teichen')return cleanTeichen(answer,q.lines);
    if(q.kind==='amdat')return cleanAmdat(answer,q.rows);
    if(q.kind==='wordbox')return cleanWordboxes(answer,q.boxes);
    if(q.kind==='trope')return cleanTrope(answer,known);
    if(q.kind==='rashi')return cleanRashiSpans(answer,q.rashi?.words?.length||0);
    if(q.kind==='timeline')return cleanTimeline(answer);
    if(q.kind==='family_tree')return cleanPeople(answer);
    if(q.kind==='match')return cleanPlace(answer,q.words,(q.options||[]).map(o=>({id:o.id})));
    if(q.kind==='order')return cleanOrder(answer,q.items);
    if(q.kind==='sort')return cleanPlace(answer,q.items,q.columns);
    if(SPAN_KINDS.includes(q.kind))return cleanSpans(answer,known,q.kind);
    return undefined;
  }
  // Shakla v'tarya marks: [{cat, ids}], one part per word (a later mark takes the word over).
  // kind: only that kind's parts (flow: the sugya shapes, quote: quote or narration, mark: one part).
  function cleanSpans(spans,known,kind){
    if(!Array.isArray(spans))return [];
    const taken=new Set(),out=[];
    for(let i=spans.length-1;i>=0;i--){
      const s=spans[i];if(!s||!PART[s.cat]||(kind&&!partsFor(kind).some(p=>p.id===s.cat)))continue;
      const ids=cleanIds(s.ids,known).filter(id=>!taken.has(id));if(!ids.length)continue;
      ids.forEach(id=>taken.add(id));out.unshift({cat:s.cat,ids});
    }
    return out.slice(-LIMITS.spans);
  }
  // Mark a part: the words a..b become cat (taken out of any other part); the same words again with the same cat erase them.
  function markSpan(spans,order,a,b,cat){
    const range=rangeIds(order,a,b);if(!range.length)return spans||[];
    const same=(spans||[]).some(s=>s.cat===cat&&range.every(id=>s.ids.includes(id)));
    const out=(spans||[]).map(s=>({cat:s.cat,ids:s.ids.filter(id=>!range.includes(id))})).filter(s=>s.ids.length);
    if(!same&&PART[cat])out.push({cat,ids:range});
    return out;
  }
  // Right / wrong when the teacher gave an answer (select: the same words; who: the right pair; flow: every marked word
  // has the teacher's part). null: nothing to compare with (typed, or no answer yet).
  function check(q,answer){
    if(answer==null)return null;
    if(q.kind==='who')return answer===q.key;
    if(q.kind==='order')return Array.isArray(answer)&&answer.join()===(q.key||[]).join();
    if(q.kind==='rashi'){if(!q.key?.length||!answer.length)return null;const key=new Map(q.key.flatMap(s=>s.ids.map(id=>[id,s.cat])));return answer.every(s=>s.ids.every(id=>key.get(id)===s.cat))&&[...key.keys()].every(id=>answer.some(s=>s.ids.includes(id)))}
    if(q.kind==='trope'){if(tropeEmpty(answer))return null;const s=tropeScore(q,answer);return s.stops===s.of&&!s.extra&&s.groups===s.groupsOf&&answer.groups.length===s.groupsOf}
    if(q.kind==='sort'||q.kind==='match'){const k=q.key||{},ids=Object.keys(k);return ids.length>0&&ids.every(id=>answer?.[id]===k[id])}
    if(q.kind==='select'){if(!q.key?.length)return null;const a=new Set(answer);return a.size===q.key.length&&q.key.every(id=>a.has(id))}
    if(SPAN_KINDS.includes(q.kind)){
      if(!q.key?.length||!answer.length)return null;
      const key=new Map(q.key.flatMap(s=>s.ids.map(id=>[id,s.cat])));
      return answer.every(s=>s.ids.every(id=>key.get(id)===s.cat))&&[...key.keys()].every(id=>answer.some(s=>s.ids.includes(id)));
    }
    return null;
  }
  // A signature of an answer: two boys with the same signature gave the same answer. '' when there is none.
  function answerSig(q,a){
    if(a==null)return '';
    const norm=s=>String(s??'').normalize('NFC').toLocaleLowerCase().replace(/[.,;:!?"'״׳()\[\]-]/g,' ').replace(/\s+/g,' ').trim();
    if(q.kind==='typed'){const t=norm(a);return t?'t:'+t:''}
    if(q.kind==='wordbox'){
      const out=(q.boxes||[]).map(b=>{const x=a[b.id];if(!x)return '';return (x.parts||[]).map(p=>letters(p.map(id=>b.tiles.find(t=>t.id===id)?.t||'').join(''))).join('|')+'='+(x.meanings||[]).map(norm).join('|')+'='+norm(x.whole)});
      return out.some(Boolean)?'w:'+out.join('/'):'';
    }
    if(q.kind==='select')return Array.isArray(a)&&a.length?'s:'+[...a].sort().join(' '):'';
    try{const s=JSON.stringify(a,(k,v)=>typeof v==='string'?norm(v):v);return s&&s!=='{}'&&s!=='[]'?'j:'+s:''}catch{return ''}
  }
  // ---------- Questions kept with a text lesson in My files ----------
  // Only the question itself (with the teacher's answer): never who answered, marks or what was on the board.
  function forFile(q){
    const out={id:q.id,kind:q.kind,prompt:q.prompt,color:q.color,key:q.key};
    if(q.group)out.group=q.group;
    if(q.segs?.length)out.segs=q.segs;
    if(q.kind==='who')Object.assign(out,{quote:q.quote,choices:q.choices,who:q.who,toWhom:q.toWhom});
    if(q.kind==='order'||q.kind==='sort')out.items=q.items;
    if(q.kind==='sort')out.columns=q.columns;
    if(q.kind==='teichen')out.lines=q.lines;
    if(q.kind==='amdat')out.rows=q.rows;
    if(q.kind==='match'){out.words=q.words;out.options=q.options;out.pictures=!!q.pictures}
    if(q.kind==='wordbox')out.boxes=q.boxes;
    if(q.kind==='trope'){out.level=q.level;if(q.marks)out.marks=q.marks}
    if(q.kind==='rashi')out.rashi=q.rashi;
    return out;
  }
  // Questions from a saved file, checked against this text (known: its word ids). They come back ready to ask:
  // students see a question only when the teacher asks it.
  function cleanSaved(list,{known:knownAll,textKind='chumash'}={}){
    const out=[],seen=new Set();let known=knownAll;
    for(const q of Array.isArray(list)?list:[]){
      if(out.length>=LIMITS.questions)break;
      if(!q||typeof q!=='object'||!KINDS[q.kind]||(q.kind==='flow'&&textKind!=='gemara'))continue;
      let id=String(q.id??'');if(!/^[a-z0-9]{1,12}$/.test(id)||seen.has(id))id=Math.random().toString(36).slice(2,10);
      const base={id,kind:q.kind,prompt:line(q.prompt,LIMITS.prompt),color:COLORS.includes(q.color)?q.color:COLORS[out.length%COLORS.length],open:false,shown:false,ready:true};
      if(typeof q.group==='string'&&/^[a-z0-9]{1,12}$/.test(q.group))base.group=q.group;
      const segs=SEG_KINDS.includes(q.kind)?cleanSegs(q.segs):undefined;if(segs)base.segs=segs;known=segKnown(base,knownAll);
      if(q.kind==='select'||q.kind==='typed'){if(!base.prompt)continue;base.key=q.kind==='select'?cleanIds(q.key,known):line(q.key,LIMITS.typed)}
      if(q.kind==='match'){const words=cleanWordItems(q.words,known),options=cleanItems(q.options,LIMITS.pairs),key=cleanPlace(q.key,words,options);if(words.length<2||Object.keys(key).length!==words.length)continue;Object.assign(base,{prompt:base.prompt||(q.pictures?'Match each word to its picture.':'Match each word to its translation.'),words,options,key,pictures:q.pictures===true})}
      if(q.kind==='rashi'){const rashi=cleanRashi(q.rashi);if(!rashi||textKind!=='chumash')continue;Object.assign(base,{prompt:base.prompt||'Mark Rashi’s question, his answer and the proof.',rashi,key:cleanRashiSpans(q.key,rashi.words.length)})}
      if(q.kind==='timeline'){base.prompt=base.prompt||'Make a timeline: the date or year of each event, what happened, and a picture.';base.key=''}
      if(q.kind==='family_tree'){base.prompt=base.prompt||'Build the family tree.';base.key=cleanRelations(q.key)}
      if(q.kind==='trope'){const key=cleanTrope(q.key,known);if(textKind!=='chumash'||!key.stops.length)continue;Object.assign(base,{prompt:base.prompt||'Connect the words that go together, and mark the stops.',level:tropeLevel(q.level),key});if(base.level==='mine')base.marks=cleanTropeMarks(q.marks)}
      if(q.kind==='wordbox'){const boxes=cleanBoxes(q.boxes,known),key=cleanWbKey(q.key,boxes);if(!boxes.length||Object.keys(key).length!==boxes.length)continue;Object.assign(base,{prompt:base.prompt||'Break each word into its parts and write what each part means.',boxes,key})}
      if(q.kind==='amdat'){const rows=cleanRows(q.rows);if(!rows.length||textKind!=='mishna')continue;Object.assign(base,{prompt:base.prompt||'Fill in the amdat table.',rows,key:''})}
      if(q.kind==='teichen'){const lines=cleanLines(q.lines,known);if(!lines.length)continue;Object.assign(base,{prompt:base.prompt||'Write the teichen of each line.',lines,key:''})}
      if(q.kind==='order'){const items=cleanItems(q.items,LIMITS.events),key=cleanOrder(q.key,items);if(items.length<2||!key)continue;Object.assign(base,{prompt:base.prompt||'Put these in order.',items,key})}
      if(q.kind==='sort'){const items=cleanItems(q.items,LIMITS.items),columns=cleanColumns(q.columns),key=cleanPlace(q.key,items,columns);if(columns.length<2||items.length<2||Object.keys(key).length!==items.length)continue;Object.assign(base,{prompt:base.prompt||'Sort each one into its column.',items,columns,key})}
      if(SPAN_KINDS.includes(q.kind)){base.prompt=base.prompt||DEFAULT_PROMPT[q.kind]||'';if(!base.prompt)continue;base.key=cleanSpans(q.key,known,q.kind)}
      if(q.kind==='who'){
        const quote=cleanIds(q.quote,known),choices=[...new Set((Array.isArray(q.choices)?q.choices:[]).map(c=>line(c,LIMITS.choice)).filter(Boolean))].slice(0,4),key=line(q.key,LIMITS.choice);
        if(!quote.length||choices.length<2||!choices.includes(key))continue;
        Object.assign(base,{prompt:base.prompt||'Who said it, and to whom?',quote,choices,key,who:line(q.who,LIMITS.name),toWhom:line(q.toWhom,LIMITS.name)});
      }
      seen.add(id);out.push(base);
    }
    return out;
  }
  // What students may send and the teacher shows: checks a whole state message on a student's screen.
  function cleanStudentState(m){
    if(!m||m.type!=='text-q-state')return null;
    const qs=(Array.isArray(m.questions)?m.questions:[]).slice(0,LIMITS.questions).filter(q=>q&&typeof q.id==='string'&&q.id.length<=12&&KINDS[q.kind]).map(q=>{
      const out={id:q.id,kind:q.kind,prompt:line(q.prompt,LIMITS.prompt),color:COLORS.includes(q.color)?q.color:COLORS[0],open:q.open===true,shown:q.shown===true};
      const segs=SEG_KINDS.includes(q.kind)?cleanSegs(q.segs):undefined;if(segs){out.segs=segs;out.where=line(q.where,60)}
      if(q.kind==='who'){out.quote=cleanIds(q.quote);out.choices=(Array.isArray(q.choices)?q.choices:[]).map(c=>line(c,LIMITS.choice)).filter(Boolean).slice(0,4)}
      if(q.kind==='teichen')out.lines=cleanLines(q.lines);
      if(q.kind==='amdat')out.rows=cleanRows(q.rows);
      if(q.kind==='match'){out.words=cleanWordItems(q.words);out.options=cleanItems(q.options,LIMITS.pairs);out.pictures=q.pictures===true}
      if(q.kind==='order')out.items=cleanItems(q.items,LIMITS.events);
      if(q.kind==='wordbox')out.boxes=cleanBoxes(q.boxes);
      if(q.kind==='trope')out.level=tropeLevel(q.level);
      if(q.kind==='rashi')out.rashi=cleanRashi({seg:q.rashi?.seg,words:q.rashi?.words})||{seg:0,he:'',words:[]};
      if(q.kind==='sort'){out.items=cleanItems(q.items,LIMITS.items);out.columns=cleanColumns(q.columns)}
      if(out.shown&&'key' in q)out.key=q.kind==='select'?cleanIds(q.key):SPAN_KINDS.includes(q.kind)?cleanSpans(q.key,null,q.kind):q.kind==='match'?cleanPlace(q.key,out.words,out.options):q.kind==='wordbox'?cleanWbKey(q.key,out.boxes):q.kind==='trope'?cleanTrope(q.key):q.kind==='rashi'?cleanRashiSpans(q.key,out.rashi.words.length):q.kind==='order'?(cleanOrder(q.key,out.items)||[]):q.kind==='sort'?cleanPlace(q.key,out.items,out.columns):line(q.key,q.kind==='typed'?LIMITS.typed:LIMITS.choice);
      return out;
    });
    const mine={};for(const q of qs){const a=m.mine?.[q.id];if(a!==undefined){const c=cleanAnswer({...q,open:true,choices:q.choices||[],boxes:q.boxes||[],rashi:q.rashi||{words:[]}},a);if(c!==undefined)mine[q.id]=c}}
    const shownWords=(Array.isArray(m.board)?m.board:[]).slice(0,8).map(b=>({name:line(b?.name,40),color:/^#[0-9a-f]{6}$/i.test(b?.color||'')?b.color:'#2563eb',ids:cleanIds(b?.ids),spans:cleanSpans(b?.spans)}));
    // The teacher's marks on open answers: right, partly right or not right.
    const marked={};for(const q of qs){const v=m.marked?.[q.id];if(MARKS[v])marked[q.id]=v}
    return {lessonId:typeof m.lessonId==='string'?m.lessonId.slice(0,40):null,questions:qs,mine,marked,layout:LAYOUTS[m.layout]?m.layout:'side',follow:m.follow!==false,board:shownWords};
  }
  // Daily sets: the kinds of work for every day (with their wording), kept without anything tied to one passage
  // (no words, rows, items or answers). The teacher opens the day's pesukim and the set's questions come ready to ask.
  const SET_LIMITS={sets:30,name:60,questions:20};
  function dailySetFrom(questions){
    return (Array.isArray(questions)?questions:[]).filter(q=>Object.prototype.hasOwnProperty.call(KINDS,q?.kind)).slice(0,SET_LIMITS.questions).map(q=>({kind:q.kind,prompt:line(q.prompt,LIMITS.prompt)}));
  }
  // A teacher's saved sets ({sets:[{id,name,questions,savedAt}]}), checked: bad ones are left out.
  function cleanDailySets(raw){
    const out=[],seen=new Set();
    for(const set of Array.isArray(raw?.sets)?raw.sets:[]){
      if(out.length>=SET_LIMITS.sets)break;
      const id=typeof set?.id==='string'&&/^[a-z0-9]{4,20}$/.test(set.id)?set.id:null,name=line(set?.name,SET_LIMITS.name),questions=dailySetFrom(set?.questions);
      if(!id||!name||!questions.length||seen.has(id))continue;
      seen.add(id);out.push({id,name,questions,savedAt:Math.max(0,Math.floor(Number(set.savedAt))||0)});
    }
    return out;
  }
  return {SEG_KINDS,segOf,cleanSegs,inSegs,TROPE_MARKS,DEFAULT_TROPE_MARKS,cleanTropeMarks,tropeLevel,answerSig,RASHI_PARTS,cleanRashi,rashiIds,cleanRashiSpans,cleanTimeline,sortTimeline,cleanPeople,buildTree,parseRelations,familyScore,TROPE_LEVELS,tropeKey,cleanTrope,tropeEmpty,tropeGroup,tropeStop,tropeScore,wordOnly,graphemes,letters,sameLetters,suggestWordbox,wordTiles,wordParts,cleanWordboxes,wordboxParts,SET_LIMITS,dailySetFrom,cleanDailySets,AMDAT_COLS,MARKED_KINDS,makeActivity,SPAN_KINDS,partsFor,QUOTE_PARTS,MARK_PARTS,forFile,cleanSaved,MARKS,KINDS,SUGYA_PARTS,PART,COLORS,LAYOUTS,LIMITS,PEOPLE,idOk,cleanIds,rangeIds,toggleRange,whoChoices,makeQuestion,forStudents,cleanAnswer,cleanSpans,markSpan,check,cleanStudentState};
});
