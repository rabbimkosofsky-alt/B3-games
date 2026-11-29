'use strict';
// Live Test: the rules shared by the teacher's page, the student's page and the tests.
// Question types, grading with partial credit, what a student may see of a question, and the results table.
// The grading follows the B5 WT class site's lib/grade.js (Shluchim-Online-School-Boys/B5WT-MDrelich), used with the
// author's permission. Nothing here touches the network or storage.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.LiveTestCore=api})(typeof window!=='undefined'?window:null,function(){
  const QUESTION_TYPES=['mc','multi','tf','short','number','order','match','open'];
  const TYPE_LABELS={mc:'Multiple choice',multi:'Pick all that are right',tf:'True or false',short:'Short answer',number:'Number',order:'Put in order',match:'Match the words',open:'Open answer (you mark it)'};
  const REVEAL={teacher:'When I show the answers',after:'Right after handing in',instant:'After each question (Check button)'};
  // Hebrew nekudos and trope, punctuation, case and extra spaces do not matter in short answers.
  const norm=s=>String(s??'').normalize('NFKD').replace(/[֑-ׇ̀-ͯ]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const round=x=>Math.round(x*100)/100;
  const pointsOf=q=>Number(q.points)||1;

  // The points earned for one answer, or null when the teacher has to mark it.
  function grade(q,answer){
    const pts=pointsOf(q);
    if(answer===null||answer===undefined||answer==='')return 0;
    switch(q.type){
      case 'mc':return Number(answer)===Number(q.answer)?pts:0;
      case 'tf':return Boolean(answer)===Boolean(q.answer)?pts:0;
      case 'multi':{
        const key=new Set((q.answer||[]).map(Number)),picked=Array.isArray(answer)?[...new Set(answer.map(Number))]:[];
        if(!key.size)return 0;
        const right=picked.filter(i=>key.has(i)).length,wrong=picked.length-right;
        return round(Math.max(0,(right-wrong)/key.size)*pts);
      }
      case 'short':{
        // Only a one-word key is marked by itself (yes, no, כן, a name). A longer answer can be right in other words.
        const keys=(q.answer||[]).map(norm).filter(Boolean);
        if(!keys.length||keys.some(k=>k.includes(' ')))return null;
        return keys.includes(norm(answer))?pts:0;
      }
      case 'number':{const n=Number(answer),v=Number(q.answer?.value),tol=Math.abs(Number(q.answer?.tol)||0);return Number.isFinite(n)&&Math.abs(n-v)<=tol?pts:0}
      case 'order':{
        // answer: the items' first places, in the student's order; the right order is 0, 1, 2…
        const n=(q.options||[]).length;if(!Array.isArray(answer)||!n)return 0;
        return round(answer.filter((v,i)=>Number(v)===i).length/n*pts);
      }
      case 'match':{
        // answer: for each word, the first place of the meaning the student paired with it (or null). Same meaning text counts.
        const words=q.options||[],means=Array.isArray(q.answer)?q.answer:[];
        if(!Array.isArray(answer)||!words.length)return 0;
        const right=words.filter((_,i)=>answer[i]!=null&&means[Number(answer[i])]!=null&&norm(means[Number(answer[i])])===norm(means[i])).length;
        return round(right/words.length*pts);
      }
      case 'open':return null;
      default:return 0;
    }
  }
  const maxScore=questions=>questions.reduce((s,q)=>s+pointsOf(q),0);

  // A seeded shuffle, so a student gets the same order each time (and a different one from his neighbour).
  function shuffle(arr,seed){
    let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);
    const rnd=()=>((h=Math.imul(h^(h>>>15),2246822507)>>>0)/4294967296);
    const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
    if(a.length>1&&a.every((x,i)=>x.i===i))a.push(a.shift());   // never hand out the right order
    return a;
  }
  // What a student may see of a question: never the answer key.
  function publicQuestion(q,seed){
    const out={id:q.id,type:q.type,prompt:q.prompt,points:pointsOf(q),...(q.section?{section:q.section}:{})};
    if(q.type==='mc'||q.type==='multi')out.options=q.options;
    if(q.type==='order')out.items=shuffle(q.options.map((text,i)=>({i,text})),seed+q.id);
    if(q.type==='match'){out.words=q.options;out.means=shuffle(q.answer.map((text,i)=>({i,text})),seed+q.id)}
    return out;
  }
  function answerKey(q){
    switch(q.type){
      case 'mc':return q.options[q.answer]??'';
      case 'multi':return (q.answer||[]).map(i=>q.options[i]).join(', ');
      case 'tf':return q.answer?'True':'False';
      case 'short':return (q.answer||[])[0]||'';
      case 'number':return String(q.answer?.value??'')+(Number(q.answer?.tol)?' (±'+q.answer.tol+')':'');
      case 'order':return q.options.join(' → ');
      case 'match':return q.options.map((w,i)=>w+' = '+q.answer[i]).join(' · ');
      case 'open':return q.guide||'';
      default:return '';
    }
  }
  // How a student's answer reads (in the grid, the review and the spreadsheet).
  function answerText(q,a){
    if(a==null||a==='')return '';
    switch(q.type){
      case 'mc':return q.options[Number(a)]??'';
      case 'multi':return (Array.isArray(a)?a:[]).map(i=>q.options[Number(i)]).filter(Boolean).join(', ');
      case 'tf':return a?'True':'False';
      case 'order':return (Array.isArray(a)?a:[]).map(i=>q.options[Number(i)]).join(' → ');
      case 'match':return q.options.map((w,i)=>w+' = '+(Array.isArray(a)&&a[i]!=null?q.answer[Number(a[i])]:'…')).join(' · ');
      default:return String(a);
    }
  }

  // Check and clean the teacher's questions.
  function cleanQuestions(list){
    const str=(v,max)=>typeof v==='string'?v.slice(0,max):'';
    return (Array.isArray(list)?list.slice(0,100):[]).map((q,n)=>{
      const type=QUESTION_TYPES.includes(q?.type)?q.type:'mc';
      const options=(Array.isArray(q?.options)?q.options.slice(0,10):[]).map(o=>str(o,300).trim()).filter(Boolean);
      const out={id:(str(q?.id,20).replace(/[^\w-]/g,''))||'q'+n+Date.now().toString(36),type,prompt:str(q?.prompt,2000),
        points:Math.min(100,Math.max(0.5,Number(q?.points)||1)),options:['mc','multi','order'].includes(type)?options:[]};
      if(type==='match'){
        const means=Array.isArray(q?.answer)?q.answer:[];
        const pairs=(Array.isArray(q?.options)?q.options:[]).slice(0,10).map((w,i)=>[str(w,300).trim(),str(means[i],300).trim()]).filter(([w,m])=>w&&m);
        out.options=pairs.map(p=>p[0]);out.answer=pairs.map(p=>p[1]);
      }
      if(type==='mc')out.answer=Math.min(Math.max(0,Number(q?.answer)||0),Math.max(0,options.length-1));
      if(type==='multi')out.answer=(Array.isArray(q?.answer)?q.answer:[]).map(Number).filter(i=>i>=0&&i<options.length);
      if(type==='tf')out.answer=Boolean(q?.answer);
      if(type==='short')out.answer=(Array.isArray(q?.answer)?q.answer:[]).map(a=>str(a,300).trim()).filter(Boolean).slice(0,20);
      if(type==='number')out.answer={value:Number(q?.answer?.value)||0,tol:Math.abs(Number(q?.answer?.tol)||0)};
      if(str(q?.guide,1000).trim())out.guide=str(q.guide,1000).trim();
      if(str(q?.section,60).trim())out.section=str(q.section,60).trim();
      return out;
    });
  }
  // A question is ready to give when it has what it needs.
  function problems(q){
    if(!String(q.prompt||'').trim()&&q.type!=='match'&&q.type!=='order')return 'Write the question.';
    if((q.type==='mc'||q.type==='multi')&&q.options.length<2)return 'Give at least 2 choices.';
    if(q.type==='multi'&&!q.answer.length)return 'Tick at least one right choice.';
    if(q.type==='order'&&q.options.length<2)return 'Give at least 2 items, in the right order.';
    if(q.type==='match'&&q.options.length<2)return 'Give at least 2 pairs.';
    if(q.type==='short'&&!q.answer.length)return 'Give at least one accepted answer.';
    return '';
  }

  // A student's answer as it arrives: only the shapes each type allows.
  function cleanAnswer(q,a){
    if(a===null||a===undefined)return null;
    switch(q.type){
      case 'mc':return Number.isInteger(a)&&a>=0&&a<q.options.length?a:null;
      case 'multi':return Array.isArray(a)?[...new Set(a.filter(i=>Number.isInteger(i)&&i>=0&&i<q.options.length))].slice(0,10):null;
      case 'tf':return typeof a==='boolean'?a:null;
      case 'short':case 'open':return typeof a==='string'?a.slice(0,q.type==='open'?3000:300):null;
      case 'number':return typeof a==='string'||typeof a==='number'?String(a).slice(0,40):null;
      case 'order':{const n=q.options.length;return Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(i=>Number.isInteger(i)&&i>=0&&i<n)?a:null}
      case 'match':{const n=q.options.length;return Array.isArray(a)&&a.length===n&&a.every(i=>i===null||(Number.isInteger(i)&&i>=0&&i<n))?a:null}
      default:return null;
    }
  }

  // A perek test has parts, each with its own grade.
  const GRADE_GROUPS=['Translation','Comprehension','Rashi'];
  const gradeGroupOf=section=>/rashi/i.test(section||'')?'Rashi':/translat|dikduk|taitch/i.test(section||'')?'Translation':'Comprehension';
  function gradeGroups(questions){
    if(!questions.some(q=>q.section))return [];
    return GRADE_GROUPS.map(name=>({name,qs:questions.filter(q=>gradeGroupOf(q.section)===name)})).filter(g=>g.qs.length);
  }

  // A student's score: marks the teacher set win over the automatic ones. pending = answers still to mark by hand.
  function scoreOf(questions,answers,marks){
    let got=0,pending=0;const per={};
    for(const q of questions){
      const a=answers?.[q.id],m=marks?.[q.id];
      const s=m!=null?m:grade(q,a);
      if(s==null&&a!=null&&a!=='')pending++;
      per[q.id]=s;got+=s||0;
    }
    const max=maxScore(questions),groups=gradeGroups(questions).map(g=>({name:g.name,got:round(g.qs.reduce((t,q)=>t+(per[q.id]||0),0)),max:maxScore(g.qs)}));
    return{got:round(got),max,pct:max?Math.round(got/max*100):0,pending,per,groups};
  }
  // ✓ ½ ✗ ? or nothing, for a grid cell.
  function cellMark(q,answer,score){
    if(answer==null||answer==='')return '';
    if(score==null)return '?';
    const max=pointsOf(q);return score>=max?'✓':score>0?'½':'✗';
  }

  // ---- Chumash drills → test questions (chumash-drills-data.js) ----
  // Who said it / word builder → multiple choice; put in order → order; taitch → match; Chidon and Rashi → open answer.
  function fromDrills(sets,where,kinds,rand){
    const pick=k=>!kinds||kinds.includes(k),out=[],r=rand||Math.random;
    const mix=(right,wrong)=>{const opts=[right,...(wrong||[])].filter(Boolean);for(let i=opts.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[opts[i],opts[j]]=[opts[j],opts[i]]}return{options:opts,answer:opts.indexOf(right)}};
    let n=0;const id=()=>'d'+(n++).toString(36)+Math.floor(r()*1e6).toString(36);
    if(pick('words'))for(const it of sets.words||[]){const m=mix(it.a,it.x);out.push({id:id(),type:'mc',section:'Translation & dikduk',points:1,prompt:(it.root?'What is the shoresh of “':'What does “')+it.w+(it.root?'”?':'” mean?')+' ('+where+' '+it.p+')',...m,guide:it.why||''})}
    if(pick('taitch'))for(const it of sets.taitch||[])out.push({id:id(),type:'match',section:'Translation & dikduk',points:Math.min(10,it.pairs.length),prompt:'Match the words of '+where+' '+it.p+' to their meaning.',options:it.pairs.map(p=>p[0]),answer:it.pairs.map(p=>p[1])});
    if(pick('who'))for(const it of sets.who||[]){const m=mix(it.a,it.x);out.push({id:id(),type:'mc',section:'Comprehension',points:1,prompt:'Who said it, and to whom? “'+it.q+'” ('+where+' '+it.p+')',...m})}
    if(pick('order'))for(const it of sets.order||[])out.push({id:id(),type:'order',section:'Comprehension',points:Math.min(10,it.items.length),prompt:'Put in order ('+where+' '+it.p+')',options:it.items.slice()});
    if(pick('questions'))for(const it of sets.questions||[])out.push({id:id(),type:'open',section:it.r?'Rashi':'Comprehension',points:2,prompt:it.q+' ('+where+' '+it.p+')',guide:it.a});
    return cleanQuestions(out);
  }

  // ---- results as a spreadsheet (CSV, opens in Excel or Google Sheets) ----
  function csvCell(v){const s=String(v??'');return /[",\n\r]/.test(s)||/^[=+\-@]/.test(s)?'"'+(/^[=+\-@]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"':s}
  function resultsCsv(test,students){
    const qs=test.questions,groups=gradeGroups(qs);
    const head=['Student','Handed in','Score','Out of','%',...groups.map(g=>g.name+' %'),...qs.map((q,i)=>'Q'+(i+1)+' ('+pointsOf(q)+')')];
    const rows=students.map(s=>{
      const sc=scoreOf(qs,s.answers,s.marks);
      return [s.name,s.handedIn?'yes':'no',sc.got,sc.max,sc.pct,...sc.groups.map(g=>g.max?Math.round(g.got/g.max*100):''),...qs.map(q=>sc.per[q.id]==null?(s.answers?.[q.id]!=null?'to mark':''):sc.per[q.id])];
    });
    const answerRows=students.map(s=>[s.name+' (answers)','','','','',...groups.map(()=>''),...qs.map(q=>answerText(q,s.answers?.[q.id]))]);
    return [head,...rows,[],['Right answers','','','','',...groups.map(()=>''),...qs.map(answerKey)],...answerRows].map(r=>r.map(csvCell).join(',')).join('\r\n');
  }

  return{QUESTION_TYPES,TYPE_LABELS,REVEAL,norm,grade,maxScore,shuffle,publicQuestion,answerKey,answerText,cleanQuestions,problems,cleanAnswer,
    GRADE_GROUPS,gradeGroupOf,gradeGroups,scoreOf,cellMark,fromDrills,resultsCsv,pointsOf};
});
