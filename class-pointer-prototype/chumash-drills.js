'use strict';
// Chumash drills in the Text panel, from the B5 WT class site's skill sets and question sets (chumash-drills-data.js,
// used with the author's permission). When the open text is a perek that has them (Shemos 1–13), the teacher can:
//   Who said it? / Word builder  → a ready poll (the class answers; the teacher sees who answered what)
//   Put in order / Questions     → a card on every screen; the answer shows when the teacher says so
//   Match the words (taitch)     → the translation lines split as the taitch pieces, meanings shown one by one
//   Questions                    → also onto the quiz board: opening a tile asks one
// The pure parts are exported for tests; the panel calls panelHtml() and run().
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.ClassPointerDrills=api})(typeof window!=='undefined'?window:null,function(){
  const HEB={'א':1,'ב':2,'ג':3,'ד':4,'ה':5,'ו':6,'ז':7,'ח':8,'ט':9,'י':10,'כ':20,'ך':20,'ל':30,'מ':40,'ם':40,'נ':50,'ן':50,'ס':60,'ע':70,'פ':80,'ף':80,'צ':90,'ץ':90,'ק':100,'ר':200,'ש':300,'ת':400};
  function heVal(s){let n=0;for(const c of String(s||''))n+=HEB[c]||0;return n}
  // "יד" → [14,14]; "א–ד" → [1,4]
  function pasukRange(p){const [a,b]=String(p||'').split(/\s*[–—-]\s*/),from=heVal(a),to=b?heVal(b):from;return from?[from,Math.max(from,to)]:null}
  const BOOK_HE={shemos:'שמות'};
  function setsFor(data,book,chapter){
    const he=BOOK_HE[book],s=data?.SKILL_SETS?.[he]?.[chapter],q=data?.QUESTION_SETS?.[he]?.[chapter];
    if(!s&&!q)return null;
    return{who:s?.who||[],order:s?.order||[],words:s?.words||[],taitch:s?.taitch||[],questions:q||[]};
  }
  // Only the items about these pesukim (an item about a range counts when it touches them).
  function forPesukim(sets,from,to){
    if(!sets)return null;
    const keep=item=>{const r=pasukRange(item.p);return !!r&&r[0]<=to&&r[1]>=from};
    const out={};for(const k of Object.keys(sets))out[k]=sets[k].filter(keep);return out;
  }
  const count=sets=>sets?Object.values(sets).reduce((n,list)=>n+list.length,0):0;

  // ---- taitch pieces → lines of the translation table ----
  // Sefaria's text has nekudos, trope and the Name in full; the class sheets write ה׳ and אֱלֹקִים. Compare the plain letters.
  // Words joined by a maqaf (־) are two words, as in the text lessons (text-lesson-core.js).
  const words=text=>String(text??'').split(/\s+/).flatMap(t=>t.split(/(?<=־)/)).filter(Boolean);
  function norm(w){
    return String(w).replace(/[֑-ֽֿ-ׇ׳״'"׳״,.;:!?]/g,'')
      .replace(/יהוה/g,'ה').replace(/אלה(?=ים|ינו|יך|יכם|יו|י(?:$|־))/g,'אלק');
  }
  const sameWord=(a,b)=>a===b||a.replace(/ה$/,'')===b.replace(/ה$/,'')&&Math.abs(a.length-b.length)<=1;
  // Where each piece starts in the pasuk, and the lines that makes: {splits:[word index, …], rows:[{row, meaning}]}. null if a piece is not found.
  function taitchPlan(he,pairs){
    // Marks that stand as words of their own (a paseq ׀) are skipped, but word numbers stay those of the table.
    const all=words(he),ws=all.map((w,i)=>({w:norm(w),i})).filter(x=>x.w);let cur=0;const pieces=[];
    for(const [piece,meaning] of pairs||[]){
      const pw=words(piece).map(norm).filter(Boolean);if(!pw.length)continue;
      let at=-1;
      for(let k=cur;k+pw.length<=ws.length&&at<0;k++)if(pw.every((w,i)=>sameWord(ws[k+i].w,w)))at=k;
      if(at<0)return null;
      pieces.push({start:ws[at].i,end:ws[at+pw.length-1].i+1,meaning:String(meaning||'')});cur=at+pw.length;
    }
    if(!pieces.length)return null;
    const cuts=new Set();
    for(const p of pieces){if(p.start>0)cuts.add(p.start);if(p.end<all.length)cuts.add(p.end)}
    const splits=[...cuts].sort((a,b)=>a-b);
    return{splits,rows:pieces.map(p=>({row:splits.filter(s=>s<=p.start).length,meaning:p.meaning}))};
  }

  // ---- polls and cards ----
  const shuffle=(list,rand=Math.random)=>{const a=list.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const clip=(s,n)=>{s=String(s||'').trim();return s.length>n?s.slice(0,n-1)+'…':s};
  function whoPoll(item,where){return{question:clip('Who said it, and to whom? “'+item.q+'” ('+where+' '+item.p+')',240),answers:shuffle([item.a,...(item.x||[])].map(a=>clip(a,80))),right:clip(item.a,80)}}
  function wordPoll(item,where){return{question:clip((item.root?'What is the shoresh of “':'What does “')+item.w+(item.root?'”?':'” mean?')+' ('+where+' '+item.p+')',240),answers:shuffle([item.a,...(item.x||[])].map(a=>clip(a,80))),right:clip(item.a,80),why:item.why||''}}
  function orderCard(item,where){return{kind:'order',title:'Put in order ('+where+' '+item.p+')',prompt:'Put these in the right order.',items:shuffle(item.items),answerItems:item.items.slice()}}
  function questionCard(item,where){return{kind:'question',title:(item.r?'Rashi question':'Question')+' ('+where+' '+item.p+')',prompt:item.q,answer:item.a}}

  // ---- the Text panel section ----
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const SECTIONS=[['who','Who said it?','Ask as a poll'],['words','Word builder','Ask as a poll'],['order','Put in order','Show'],['taitch','Match the words (taitch)','Lines'],['questions','Questions (Chidon and Rashi)','Show']];
  function rowText(kind,item){
    if(kind==='who')return '<span dir="rtl">'+esc(item.q)+'</span>';
    if(kind==='words')return '<span dir="rtl">'+esc(item.w)+'</span> · '+esc(item.root?'shoresh':item.a);
    if(kind==='order')return esc(item.items.length+' events');
    if(kind==='taitch')return esc(item.pairs.length+' pieces');
    return (item.r?'<b>Rashi</b> ':'')+esc(item.q);
  }
  function panelHtml(sets,state){
    if(!sets)return '';
    const n=count(sets);
    let h='<details class="cp-drills"'+(state.open?' open':'')+'><summary>📚 Drills for this perek <span class="cp-text-val">'+n+'</span></summary>';
    h+='<label class="cp-text-check"><input type="checkbox" data-drill-all'+(state.whole?' checked':'')+'> The whole perek (not only these pesukim)</label>';
    if(!n)h+='<p class="helper">No drills for these pesukim. Tick “The whole perek”.</p>';
    for(const [kind,label,action] of SECTIONS){
      const list=sets[kind];if(!list.length)continue;
      h+='<details class="cp-drill-kind"'+(state.kind===kind?' open':'')+' data-drill-kind="'+kind+'"><summary>'+label+' <span class="cp-text-val">'+list.length+'</span></summary><ol>';
      list.forEach((item,i)=>{h+='<li><span class="cp-drill-p">'+esc(item.p)+'</span><span class="cp-drill-t">'+rowText(kind,item)+'</span><button type="button" data-drill="'+kind+':'+i+'">'+action+'</button></li>'});
      h+='</ol>';
      if(kind==='taitch')h+='<p class="helper">Lines: the translation lines follow the taitch pieces. Then <b>Next meaning</b> writes them in one at a time.</p>';
      if(kind==='questions')h+='<button type="button" data-drill="quiz:all">🏆 Use these on the quiz board</button>';
      h+='</details>';
    }
    if(state.taitchLeft)h+='<div class="cp-text-row2"><button type="button" class="on" data-drill="taitch:next">Next meaning ('+state.taitchLeft+' left)</button><button type="button" data-drill="taitch:rest">All</button></div>';
    h+='<p class="helper">From the B5 WT class site, used with the author’s permission.</p></details>';
    return h;
  }
  return{heVal,pasukRange,setsFor,forPesukim,count,norm,taitchPlan,shuffle,whoPoll,wordPoll,orderCard,questionCard,panelHtml};
});
