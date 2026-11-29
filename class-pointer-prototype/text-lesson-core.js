/* Text lessons in Class Pointer: pure helpers (tested in tests/class-pointer-text-lesson.test.cjs).
   A teacher opens a Chumash / Mishna / Gemara text as the lesson. It is a page made in the teacher's browser and sent to
   the class like a webpage (pdf-mode.js openHtml), so pointers and drawings work as on any lesson. Added on top:
   - the translation as a table, one row per phrase (shown, hidden, or blank lines the teacher fills in during class);
   - the teacher's own split of the rows (splits);
   - a separate "Select words" permission, and choosing one student to select words.
   Ported from the School Classroom (simchacohen1/school-classroom, public/classroom/texts.mjs and live.mjs). */
(function(root){
  'use strict';
  // ---------- library: what can be opened (texts come from Sefaria's API, https://www.sefaria.org/api/v3/texts/) ----------
  const TORAH={heV:'Miqra according to the Masorah',enV:['Metsudah Chumash, Metsudah Publications, 2009']};
  const MISHNAH={heV:'Torat Emet 357',enV:['William Davidson Edition - English','Mishnah Yomit by Dr. Joshua Kulp']};
  const BAVLI={heV:'William Davidson Edition - Vocalized Aramaic',enV:['William Davidson Edition - English']};
  const ONES=['','א','ב','ג','ד','ה','ו','ז','ח','ט'],TENS=['','י','כ','ל','מ','נ','ס','ע','פ','צ'],HUNDREDS=['','ק','ר','ש','ת'];
  function hebNum(n){
    n=Number(n);if(!Number.isInteger(n)||n<=0||n>=500)return String(n);
    const h=HUNDREDS[Math.floor(n/100)],r=n%100;
    return h+(r===15?'טו':r===16?'טז':TENS[Math.floor(r/10)]+ONES[r%10]);
  }
  const torah=(key,name,he,sefaria,chapters)=>({kind:'chumash',key,name,he,sefaria,chapters,...TORAH});
  const mishna=(key,name,he,sefaria,chapters)=>({kind:'mishna',key,name,he,sefaria,chapters,...MISHNAH});
  const BOOKS=[
    torah('bereishis','Bereishis','בראשית','Genesis',50),torah('shemos','Shemos','שמות','Exodus',40),
    torah('vayikra','Vayikra','ויקרא','Leviticus',27),torah('bamidbar','Bamidbar','במדבר','Numbers',36),torah('devarim','Devarim','דברים','Deuteronomy',34),
    mishna('m-berachos','Berachos','ברכות','Mishnah Berakhot',9),mishna('m-shabbos','Shabbos','שבת','Mishnah Shabbat',24),
    mishna('m-rosh-hashana','Rosh Hashana','ראש השנה','Mishnah Rosh Hashanah',4),mishna('m-taanis','Taanis','תענית','Mishnah Taanit',4),
    mishna('m-sukka','Sukka','סוכה','Mishnah Sukkah',5),mishna('m-sanhedrin','Sanhedrin','סנהדרין','Mishnah Sanhedrin',11),
    {kind:'gemara',key:'berachos',name:'Berachos','he':'ברכות',sefaria:'Berakhot',firstDaf:2,lastDaf:64,...BAVLI},
    {kind:'gemara',key:'bava-metzia',name:'Bava Metzia','he':'בבא מציעא',sefaria:'Bava Metzia',firstDaf:2,lastDaf:119,...BAVLI}
  ];
  const KIND_NAMES={chumash:'Chumash',mishna:'Mishnayos',gemara:'Gemara'};
  const book=key=>BOOKS.find(b=>b.key===key)||null;
  // A Sefaria reference for the choice: perek (and pesukim / mishnayos), or one amud of Gemara ("21a").
  function refFor(choice){
    const b=book(choice?.book);if(!b)return null;
    if(b.kind==='gemara'){
      const m=/^(\d{1,3})([ab])$/.exec(String(choice.daf||'').trim());if(!m)return null;
      const n=Number(m[1]);if(n<b.firstDaf||n>b.lastDaf)return null;
      return {ref:b.sefaria+' '+n+m[2],title:b.name+' '+n+m[2],heTitle:b.he+' '+hebNum(n)+(m[2]==='a'?'.':':'),kind:b.kind,book:b,first:1};
    }
    const c=Number(choice.chapter);if(!Number.isInteger(c)||c<1||c>b.chapters)return null;
    const from=Number(choice.from)||0,to=Number(choice.to)||0;
    const range=from>0?(':'+from+(to>from?'-'+to:'')):'';
    const label=from>0?(':'+from+(to>from?'–'+to:'')):'';
    return {ref:b.sefaria+' '+c+range,title:(b.kind==='mishna'?'Mishnah ':'')+b.name+' '+c+label,heTitle:(b.kind==='mishna'?'משנה ':'')+b.he+' '+hebNum(c),kind:b.kind,book:b,first:from>0?from:1};
  }
  const apiUrl=(ref,lang,title)=>'https://www.sefaria.org/api/v3/texts/'+encodeURIComponent(ref)+'?version='+lang+(title?'|'+encodeURIComponent(title):'')+'&return_format=default';
  // Sefaria text (HTML with footnotes) as plain text.
  function clean(html){
    return String(html??'')
      .replace(/<sup class="footnote-marker">.*?<\/sup>/g,'').replace(/<i class="footnote">[\s\S]*?<\/i>/g,'')
      .replace(/<br\s*\/?>/g,' ').replace(/<[^>]+>/g,'')
      .replace(/\s*&thinsp;\s*׀\s*&thinsp;\s*/g,'׀ ').replace(/&thinsp;/g,' ')
      .replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n))
      .replace(/\{[פס]\}/g,'').replace(/\s+/g,' ').trim();
  }
  const flat=t=>Array.isArray(t)?t.flatMap(flat):[t];
  // Hebrew and English versions (Sefaria API answers) → {segments:[{n,he,en}], credits:[...]}.
  function fromSefaria(info,heVersion,enVersion){
    const he=flat(heVersion?.text??[]).map(clean),en=flat(enVersion?.text??[]).map(clean);
    const segments=he.map((h,i)=>({n:info.first+i,he:h,en:en[i]||''})).filter(s=>s.he);
    const credit=v=>v?{title:v.versionTitle||'',license:v.license||'',source:v.versionSource||''}:null;
    return {segments,credits:[credit(heVersion),credit(enVersion)].filter(Boolean)};
  }

  // ---------- words and rows ----------
  const words=text=>String(text??'').split(/\s+/).filter(Boolean);
  const wordId=(seg,i)=>seg+':'+i;
  // Where a row ends: Chumash at the main dividing trope; Mishna and Gemara at punctuation. [[first,last],...]
  const MAIN_STOPS=/[֑֒֓֔֕]/,MINOR_STOPS=/[֖֗]/,PUNCT=/[.,:;?!׃]["'”’)\]]*$/;
  function phrases(he,kind='chumash',max=9){
    const ws=words(he),out=[];let start=0;
    ws.forEach((w,i)=>{
      const len=i-start+1,last=i===ws.length-1;
      const end=last||(kind==='chumash'?MAIN_STOPS.test(w)||(len>=5&&MINOR_STOPS.test(w)):PUNCT.test(w))||len>=max+3;
      if(end&&(len>=2||last)){out.push([start,i]);start=i+1}
    });
    if(out.length>1&&out[out.length-1][1]===out[out.length-1][0]){const [,e]=out.pop();out[out.length-1][1]=e}
    return out;
  }
  // The teacher's split (word indexes that start a row), or the phrases.
  function textRows(he,kind,splits){
    const n=words(he).length;
    if(!Array.isArray(splits)||!n)return phrases(he,kind);
    const starts=[...new Set([0,...splits.filter(i=>Number.isInteger(i)&&i>0&&i<n)])].sort((a,b)=>a-b);
    return starts.map((s,k)=>[s,(starts[k+1]??n)-1]);
  }
  // Tap a word: it starts a new row; tap the first word of a row: it joins the row above.
  function toggleSplit(he,kind,splits,wordIndex){
    const starts=textRows(he,kind,splits).map(r=>r[0]);
    if(wordIndex<=0)return starts.slice(1);
    return (starts.includes(wordIndex)?starts.filter(s=>s!==wordIndex):[...starts,wordIndex]).filter(s=>s>0).sort((a,b)=>a-b);
  }
  // Keep each typed translation on the row that starts at the same word.
  function remapFills(fills,seg,before,after){
    const out={...fills},byStart=new Map();
    before.forEach(([a],pi)=>{const k=seg+'.'+pi;if(k in out){byStart.set(a,out[k]);delete out[k]}});
    after.forEach(([a],pi)=>{if(byStart.has(a))out[seg+'.'+pi]=byStart.get(a)});
    return out;
  }

  // ---------- the lesson page ----------
  const TRANSLATION={shown:'Show the translation',fill:'Blank lines: I fill in the translation during class',hidden:'Hide the translation'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const FILL_MAX=300;
  const cleanFill=v=>String(v??'').replace(/\s+/g,' ').trim().slice(0,FILL_MAX);
  // lesson: {title, heTitle, kind, segments:[{n,he,en}], credits, translation, splits:{seg:[...]}, fills:{"seg.row":text}}
  function lessonHtml(lesson){
    const t=TRANSLATION[lesson.translation]?lesson.translation:'shown';
    const kind=lesson.kind,splits=lesson.splits||{},fills=lesson.fills||{};
    const num=s=>kind==='gemara'?'':'<b class="n">'+esc(hebNum(s.n))+'</b> ';
    const wordSpans=(s,i,a,b)=>words(s.he).slice(a,b+1).map((w,k)=>'<span class="w" data-w="'+wordId(i,a+k)+'">'+esc(w)+'</span>').join(' ');
    let body;
    if(t==='hidden'){
      body='<p class="flow">'+lesson.segments.map((s,i)=>'<span class="seg">'+num(s)+wordSpans(s,i,0,words(s.he).length-1)+'</span>').join(' ')+'</p>';
    }else{
      body='<table class="grid"><tbody>'+lesson.segments.map((s,i)=>{
        const rows=textRows(s.he,kind,splits[i]);
        return rows.map(([a,b],pi)=>'<tr class="'+(pi===0?'first':'')+'" data-seg="'+i+'" data-row="'+pi+'"><td class="he">'+(pi===0?num(s):'')+wordSpans(s,i,a,b)+'</td>'
          +(t==='fill'?'<td class="en fill" data-fill="'+i+'.'+pi+'">'+esc(cleanFill(fills[i+'.'+pi]))+'</td>'
            :pi===0?'<td class="en" rowspan="'+rows.length+'">'+esc(s.en)+'</td>':'')+'</tr>').join('');
      }).join('')+'</tbody></table>';
    }
    const credits=(lesson.credits||[]).map(c=>esc(c.title)+(c.license?' · '+esc(c.license):'')).join('<br>');
    return '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>'
      +'html,body{margin:0;background:#fffdf8;color:#1b2733}body{width:1000px;padding:28px 44px 24px;box-sizing:border-box;font-family:"David Libre","SBL Hebrew","Times New Roman",serif}'
      +'h1{font-size:34px;margin:0 0 2px;text-align:center}.sub{font:15px system-ui,sans-serif;color:#64748b;text-align:center;margin:0 0 16px;direction:ltr}'
      +'.grid{width:100%;border-collapse:collapse;table-layout:fixed}.grid td{border:1px solid #d6ccb4;padding:6px 14px;vertical-align:middle}.grid tr.first td{border-top:2px solid #9b8b68}'
      +'.he{width:56%;font-size:34px;line-height:1.55;text-align:right}.en{direction:ltr;text-align:left;font:22px/1.4 system-ui,"Segoe UI",sans-serif;color:#33475b;vertical-align:top!important;padding-top:10px!important}'
      +'.en.fill{color:#1d4ed8;vertical-align:middle!important;padding-top:6px!important;min-height:1.4em}.n{font-size:.8em;color:#7c6a46}'
      +'.flow{font-size:36px;line-height:2;text-align:justify;margin:0}.w{border-radius:5px;padding:0 1px}'
      +'.credits{direction:ltr;font:12px system-ui,sans-serif;color:#94a3b8;margin-top:18px}'
      +'</style></head><body><h1>'+esc(lesson.heTitle)+'</h1><p class="sub">'+esc(lesson.title)+'</p>'+body
      +'<p class="credits">Text from Sefaria: '+credits+'</p></body></html>';
  }

  // ---------- the Select words permission (its own, beside Pointer / Highlight / Pen) ----------
  const POLICIES={nobody:'Nobody',selected:'Selected students',everyone:'Everyone'};
  const LIMITS={wordsPerStudent:120};
  // state: {policy, selected:[key], turn:key|null}. key: the student's account id, else his name (stays the same on reconnect).
  function mayChooseWords(state,key){
    if(!state||!key)return false;
    if(state.turn&&state.turn===key)return true;
    return state.policy==='everyone'||(state.policy==='selected'&&Array.isArray(state.selected)&&state.selected.includes(key));
  }
  // Word ids of this lesson only, no repeats, within the limit.
  function cleanWords(list,lesson){
    if(!lesson||!Array.isArray(list))return [];
    const ok=id=>{const m=/^(\d+):(\d+)$/.exec(String(id));if(!m)return false;const s=lesson.segments[+m[1]];return !!s&&+m[2]<words(s.he).length};
    return [...new Set(list.filter(ok))].slice(0,LIMITS.wordsPerStudent);
  }
  function cleanFills(fills){
    const out={};
    for(const [k,v] of Object.entries(fills||{}))if(/^\d+\.\d+$/.test(k)&&cleanFill(v))out[k]=cleanFill(v);
    return out;
  }

  const api={BOOKS,KIND_NAMES,TRANSLATION,POLICIES,LIMITS,book,refFor,apiUrl,clean,fromSefaria,hebNum,words,wordId,phrases,textRows,toggleSplit,remapFills,lessonHtml,mayChooseWords,cleanWords,cleanFill,cleanFills};
  root.ClassPointerTextCore=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
