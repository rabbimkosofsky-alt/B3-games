/* How each boy is doing on the questions, at a glance (teacher only).
   - Student Screens: each boy's tile glows red (has not started), purple (nothing new for 2 minutes while a question
     is still open) or orange (a wrong answer), red before purple before orange, and shows his score in the corner.
   - The questions card: the same colors and scores in a strip of names, also when no one is sharing a screen.
   The states come from the questions module (text-questions.js, ClassPointerQuestions.status()). The tiles are made
   by student-boards.js; this file only adds a class and a small badge to them (matched by the boy's name), so that
   file is left as it is. */
(function(){
  'use strict';
  const B=window.ClassPointerBridge;
  if(!B?.isTeacher)return;
  const WORDS={red:'Has not started',purple:'No answer for 2 minutes',orange:'Has a wrong answer'};
  const norm=s=>String(s||'').replace(/\s+/g,' ').trim().toLocaleLowerCase();
  function paintTiles(list){
    const byName=new Map(list.map(s=>[norm(s.name),s]));
    for(const tile of document.querySelectorAll('.board-tile')){
      const s=byName.get(norm(tile.querySelector('.board-name')?.textContent));
      const state=s?.state||'';
      if((tile.dataset.cpGlow||'')!==state){if(state)tile.dataset.cpGlow=state;else delete tile.dataset.cpGlow}
      let badge=tile.querySelector('.cp-tile-pct');
      if(!s){badge?.remove();continue}
      if(!badge){badge=document.createElement('span');badge.className='cp-tile-pct';tile.appendChild(badge)}
      const text=s.pct+'%';if(badge.textContent!==text)badge.textContent=text;
      badge.title=s.name+': '+s.pct+'% on '+s.asked+' question'+(s.asked===1?'':'s')+(state?' · '+WORDS[state]:'');
    }
  }
  function paintStrip(list){
    const card=document.getElementById('cpQPanel');if(!card)return;
    let strip=card.querySelector('.cp-q-class');
    if(!list.length){strip?.remove();return}
    if(!strip){strip=document.createElement('div');strip.className='cp-q-class';strip.setAttribute('aria-label','How each student is doing');card.querySelector('.cp-text-body')?.prepend(strip)}
    const counts={red:0,purple:0,orange:0};list.forEach(s=>{if(s.state)counts[s.state]++});
    const html='<p class="cp-q-class-sum">'+Object.entries(counts).filter(([,n])=>n).map(([k,n])=>'<span class="cp-q-dot '+k+'"></span>'+n+' '+WORDS[k].toLowerCase()).join(' · ')+(Object.values(counts).some(Boolean)?'':'Everyone is working')+'</p>'
      +'<ul>'+list.map(s=>'<li class="'+(s.state||'ok')+'" title="'+esc(s.name)+(s.state?': '+WORDS[s.state]:'')+'"><span>'+esc(s.name)+'</span><b>'+s.pct+'%</b></li>').join('')+'</ul>';
    if(strip.innerHTML!==html)strip.innerHTML=html;
  }
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function tick(){
    let list=[];try{list=window.ClassPointerQuestions?.status?.()||[]}catch{list=[]}
    paintTiles(list);paintStrip(list);
  }
  setInterval(tick,1500);
  window.ClassPointerGlow={refresh:tick};
})();
