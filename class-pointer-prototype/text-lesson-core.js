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
      return {ref:b.sefaria+' '+n+m[2],title:b.name+' '+n+m[2],heTitle:b.he+' '+hebNum(n)+(m[2]==='a'?'.':':'),kind:b.kind,book:b,first:1,daf:n+m[2]};
    }
    const c=Number(choice.chapter);if(!Number.isInteger(c)||c<1||c>b.chapters)return null;
    const from=Number(choice.from)||0,to=Number(choice.to)||0;
    const range=from>0?(':'+from+(to>from?'-'+to:'')):'';
    const label=from>0?(':'+from+(to>from?'–'+to:'')):'';
    return {chapter:c,ref:b.sefaria+' '+c+range,title:(b.kind==='mishna'?'Mishnah ':'')+b.name+' '+c+label,heTitle:(b.kind==='mishna'?'משנה ':'')+b.he+' '+hebNum(c),kind:b.kind,book:b,first:from>0?from:1};
  }
  // The tzuras hadaf: the Vilna Shas page (Romm, 1880-86; public-domain scans from the National Library of Israel), as Sefaria serves it.
  const LAYOUTS={text:'Text',daf:'Tzuras hadaf',both:'Both'};
  function dafImage(bookKey,daf){
    const b=book(bookKey),m=/^(\d{1,3})([ab])$/.exec(String(daf||''));
    if(!b||b.kind!=='gemara'||!m||+m[1]<b.firstDaf||+m[1]>b.lastDaf)return null;
    return 'https://manuscripts.sefaria.org/vilna-romm/'+b.sefaria.replace(/ /g,'_')+'_'+(+m[1])+m[2]+'.jpg';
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
  // Words joined by a maqaf (־) are two words: the maqaf stays on the first; joinWords puts them back without a space.
  const words=text=>String(text??'').split(/\s+/).flatMap(t=>t.split(/(?<=־)/)).filter(Boolean);
  const joinWords=list=>list.reduce((out,w,i)=>out+(i&&!/־$/.test(list[i-1])?' ':'')+w,'');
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
  const TRANSLATION={shown:'Show the translation',lines:'Line by line: each line of the table has its own translation',fill:'Blank lines: I fill in the translation during class',hidden:'Hide the translation'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const FILL_MAX=300;
  const cleanFill=v=>String(v??'').replace(/\s+/g,' ').trim().slice(0,FILL_MAX);
  // lesson: {title, heTitle, kind, segments:[{n,he,en}], credits, translation, splits:{seg:[...]}, fills:{"seg.row":text}}
  // ---------- how the text looks (the teacher's choices; the same on every screen) ----------
  // Fonts come from Google Fonts (as on other Fun Torah Tools pages) or this folder (fonts/). "Local" names are used
  // when that computer has the font; the next name in the list is the free look-alike every computer gets.
  const HE_FONTS={
    frank:{label:'Frank Ruehl',css:"'Frank Ruhl Libre','Frank Ruehl CLM'",google:'Frank+Ruhl+Libre:wght@400;700'},
    david:{label:'David',css:"'David Libre','David CLM'",google:'David+Libre:wght@400;700'},
    noto:{label:'Noto Serif Hebrew',css:"'Noto Serif Hebrew'",google:'Noto+Serif+Hebrew:wght@400;700'},
    stam:{label:'STaM (Ashkenaz)',css:"'Stam Ashkenaz CLM'",file:'StamAshkenazCLM.ttf'},
    rashi:{label:'Rashi script',css:"'Noto Rashi Hebrew'",google:'Noto+Rashi+Hebrew:wght@400;700'},
    heebo:{label:'Heebo (plain)',css:"'Heebo'",google:'Heebo:wght@400;700'},
    times:{label:'Times New Roman',css:"'Times New Roman',Tinos",google:'Tinos:wght@400;700'}
  };
  const EN_FONTS={
    times:{label:'Times New Roman',css:"'Times New Roman',Tinos",google:'Tinos:wght@400;700'},
    calibri:{label:'Calibri',css:"Calibri,Carlito",google:'Carlito:wght@400;700'},
    abadi:{label:'Abadi',css:"Abadi,'Abadi MT','Nunito Sans'",google:'Nunito+Sans:wght@400;700'},
    arial:{label:'Arial',css:"Arial,Arimo",google:'Arimo:wght@400;700'},
    georgia:{label:'Georgia',css:"Georgia,Gelasio",google:'Gelasio:wght@400;700'},
    system:{label:'Plain (system)',css:'system-ui,"Segoe UI",sans-serif'}
  };
  // Where a narrower text sits on the page: on the left leaves room to write beside it.
  const ALIGNS={left:'Left',center:'Middle',right:'Right'};
  const BACKGROUNDS={cream:'Cream',white:'Plain white',parchment:'Parchment',color:'A color'};
  const LOOK_DEFAULT={heFont:'frank',enFont:'system',heSize:34,enSize:22,background:'cream',color:'#fffdf8',width:1000,plain:false,align:'center',heShare:60};
  const LOOK_LIMITS={heSize:[20,64],enSize:[12,40],width:[520,1000],heShare:[30,80]};
  const clampNum=(v,[lo,hi],d)=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):d};
  function cleanLook(look={}){
    const d=LOOK_DEFAULT;
    return {heFont:HE_FONTS[look.heFont]?look.heFont:d.heFont,enFont:EN_FONTS[look.enFont]?look.enFont:d.enFont,
      heSize:clampNum(look.heSize,LOOK_LIMITS.heSize,d.heSize),enSize:clampNum(look.enSize,LOOK_LIMITS.enSize,d.enSize),
      background:BACKGROUNDS[look.background]?look.background:d.background,color:/^#[0-9a-f]{6}$/i.test(look.color||'')?look.color.toLowerCase():d.color,
      width:clampNum(look.width,LOOK_LIMITS.width,d.width),plain:look.plain===true,align:ALIGNS[look.align]?look.align:d.align,heShare:clampNum(look.heShare,LOOK_LIMITS.heShare,d.heShare)};
  }
  // Without nekudos and trope (for STaM, or for reading practice). The maqaf and sof pasuk stay.
  const plainText=he=>String(he).replace(/[֑-ֽֿ-ׂׄ-ׇ]/g,'');
  // CSS for the look. fontBase: the address of the fonts/ folder (fonts load from the site, like pictures).
  function lookCss(look,fontBase){
    const L=cleanLook(look),he=HE_FONTS[L.heFont],en=EN_FONTS[L.enFont];
    const google=[he.google,en.google].filter(Boolean);
    const imports=google.length?"@import url('https://fonts.googleapis.com/css2?"+google.map(f=>'family='+f).join('&')+"&display=block');":'';
    const face=he.file&&/^https?:\/\//.test(fontBase||'')?"@font-face{font-family:"+he.css.split(',')[0]+";src:url('"+fontBase.replace(/'/g,'')+he.file+"')}":'';
    const bg=L.background==='white'?'#ffffff':L.background==='color'?L.color:L.background==='cream'?'#fdfbf4'
      :'radial-gradient(ellipse at 18% 12%,#fbf4de 0,transparent 55%),radial-gradient(ellipse at 85% 80%,#e9d3a2 0,transparent 60%),radial-gradient(ellipse at 60% 40%,#f6eacb 0,transparent 70%),linear-gradient(#f4e6c3,#ecd8a8)';
    return imports+face
      +'html{background:#f4f6f4}html,body{margin:0;color:#1d2a23}body{width:1000px;min-height:100vh;padding:26px 0 30px;box-sizing:border-box;font-family:'+he.css+',"Times New Roman",serif;'
      +'background:radial-gradient(circle,#d3dbd6 1.1px,transparent 1.4px) 0 0/22px 22px,#f4f6f4}'
      +'.page{max-width:'+(L.width-88)+'px;margin:'+(L.align==='left'?'0 auto 0 44px':L.align==='right'?'0 44px 0 auto':'0 auto')+';box-sizing:border-box;padding:34px 44px 24px;border-radius:24px;background:'+bg+';box-shadow:0 1px 2px #1028180f,0 14px 36px #10281812}'
      +'h1{font-size:'+Math.round(L.heSize*1.1)+'px;margin:0;text-align:center;color:#1f2b25}'
      +'.sub{font:600 15px system-ui,"Segoe UI",sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#5f6f66;text-align:center;margin:4px 0 26px;direction:ltr}'
      +'.sub::after{content:"";display:block;width:118px;height:3px;margin:14px auto 0;border-radius:2px;background:linear-gradient(90deg,#dde3df 0 44px,transparent 44px 50px,#2f7d4f 50px 68px,transparent 68px 74px,#dde3df 74px)}'
      +'.grid{width:100%;border-collapse:collapse;table-layout:fixed;border-top:1px solid #e5e1d5}.grid td{box-sizing:border-box;border:0;border-bottom:1px dashed #e3ded0;padding:10px 20px;vertical-align:middle}.grid tr.first td{border-top:1px solid #e5e1d5}.grid td.he{border-left:1px solid #e5e1d5}.grid td.en[rowspan]{border-bottom:0}'
      +'.he{width:'+L.heShare+'%;font-size:'+L.heSize+'px;line-height:1.55;text-align:right}'
      +'.en{direction:ltr;text-align:left;font-family:'+en.css+';font-size:'+L.enSize+'px;line-height:1.65;color:#34433b;vertical-align:top!important;padding-top:14px!important}'
      +'.en.fill.line{color:#34433b}'
      +'.en.fill{color:#1d4ed8;vertical-align:middle!important;padding-top:6px!important;min-height:1.4em}.n{font-size:.8em;color:#7c6a46;font-family:'+he.css+',serif}'
      +'.flow{font-size:'+Math.round(L.heSize*1.06)+'px;line-height:2;text-align:justify;margin:0}.w{border-radius:5px;padding:0 1px}'
      +'.daf{display:block;width:100%;height:auto;margin:0 auto 22px;border-radius:6px;box-shadow:0 0 0 1px #e5e1d5}'
      +'.credits{direction:ltr;font:12px system-ui,sans-serif;color:#94a3b8;margin-top:18px}';
  }

  function lessonHtml(lesson){
    const t=TRANSLATION[lesson.translation]?lesson.translation:'shown';
    const kind=lesson.kind,splits=lesson.splits||{},fills=lesson.fills||{},look=cleanLook(lesson.look);
    const num=s=>kind==='gemara'?'':'<b class="n">'+esc(hebNum(s.n))+'</b> ';
    const shown=w=>look.plain?plainText(w):w;
    // A word ending in a maqaf is joined to the next one with no space (they are two words, printed as one).
    const wordSpans=(s,i,a,b)=>{const list=words(s.he).slice(a,b+1);return list.map((w,k)=>'<span class="w" data-w="'+wordId(i,a+k)+'">'+esc(shown(w))+'</span>'+(k<list.length-1&&!/־$/.test(w)?' ':'')).join('')};
    const daf=lesson.kind==='gemara'&&LAYOUTS[lesson.layout]&&lesson.layout!=='text'?dafImage(lesson.book,lesson.daf):null;
    let body;
    if(daf&&lesson.layout==='daf'){
      body='';
    }else if(t==='hidden'){
      body='<p class="flow">'+lesson.segments.map((s,i)=>'<span class="seg">'+num(s)+wordSpans(s,i,0,words(s.he).length-1)+'</span>').join(' ')+'</p>';
    }else{
      body='<table class="grid"><tbody>'+lesson.segments.map((s,i)=>{
        const rows=textRows(s.he,kind,splits[i]);
        return rows.map(([a,b],pi)=>'<tr class="'+(pi===0?'first':'')+'" data-seg="'+i+'" data-row="'+pi+'"><td class="he">'+(pi===0?num(s):'')+wordSpans(s,i,a,b)+'</td>'
          +(t==='fill'||t==='lines'?'<td class="en fill'+(t==='lines'?' line':'')+'" data-fill="'+i+'.'+pi+'">'+esc(cleanFill(fills[i+'.'+pi]))+'</td>'
            :pi===0?'<td class="en" rowspan="'+rows.length+'">'+esc(s.en)+'</td>':'')+'</tr>').join('');
      }).join('')+'</tbody></table>';
    }
    if(daf)body='<img class="daf" src="'+esc(daf)+'" alt="'+esc(lesson.title)+': the page of the Vilna Shas">'+body;
    const credits=(lesson.credits||[]).map(c=>esc(c.title)+(c.license?' · '+esc(c.license):'')).join('<br>');
    return '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>'+lookCss(look,lesson.fontBase)
      +'</style></head><body><div class="page"><h1>'+esc(lesson.heTitle)+'</h1><p class="sub">'+esc(lesson.title)+'</p>'+body
      +'<p class="credits">'+(daf?'Page: Vilna Shas (Romm, 1880–86), scan from the National Library of Israel, via Sefaria.'+(lesson.layout==='both'?'<br>':''):'')+(daf&&lesson.layout==='daf'?'':'Text from Sefaria: '+credits)+'</p></div></body></html>';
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

  // ---------- the translation by line ----------
  // A first guess (a rule, not AI: an AI guess needs a server): the pasuk's translation is cut into as many pieces as
  // the Hebrew has lines, in proportion to the lines' words, each cut moved to the nearest natural pause (a comma,
  // "and", "that"…) when there is one close by. The teacher checks it and changes any line.
  const PAUSE_AFTER=/[,;:.!?”"’)—–]$/;
  const PAUSE_BEFORE=/^(and|that|to|for|because|saying|when|who|which|but|so|then|from|with|in|on|of|before|after|like|as)$/i;
  function guessLineTranslations(en,counts){
    const ws=String(en??'').replace(/\s+/g,' ').trim().split(' ').filter(Boolean),n=counts.length;
    if(n<=1||!ws.length)return n?[ws.join(' '),...Array(Math.max(0,n-1)).fill('')]:[];
    const total=counts.reduce((a,b)=>a+b,0)||n;
    const score=i=>(PAUSE_AFTER.test(ws[i-1])?3:0)+(PAUSE_BEFORE.test(ws[i].replace(/^[“"‘(]/,''))?2:0);
    const cuts=[];let cum=0;
    for(let k=0;k<n-1;k++){
      cum+=counts[k];
      const target=Math.round(cum/total*ws.length),lo=Math.max((cuts.at(-1)??0)+1,1),hi=ws.length-(n-1-k);
      let best=Math.min(hi,Math.max(lo,target)),bestScore=-1;
      for(let i=Math.max(lo,target-3);i<=Math.min(hi,target+3);i++){const sc=score(i)*10-Math.abs(i-target)*4;if(score(i)>0&&sc>bestScore){best=i;bestScore=sc}}
      cuts.push(best);
    }
    const out=[];let at=0;for(const c of [...cuts,ws.length]){out.push(ws.slice(at,c).join(' '));at=c}
    return out;
  }
  // The guess for every line of the lesson: {"seg.row": text}.
  function guessFills(lesson){
    const out={};
    (lesson?.segments||[]).forEach((s,i)=>{
      const rows=textRows(s.he,lesson.kind,lesson.splits?.[i]);
      guessLineTranslations(s.en,rows.map(([a,b])=>b-a+1)).forEach((t,r)=>{const v=cleanFill(t);if(v)out[i+'.'+r]=v});
    });
    return out;
  }
  // A teichen table read from the teacher's PDF, lined up with the text (the Classroom's alignRows: [{words:["seg:i"], given}])
  // → the lines (where each row starts) and each line's translation.
  function teichenToLesson(lines,segCount){
    const splits={},fills={},rowOf={};
    for(const line of lines||[]){
      const ids=(line.words||[]).filter(id=>/^\d+:\d+$/.test(id));if(!ids.length)continue;
      const [s,w]=ids[0].split(':').map(Number);if(s>=segCount)continue;
      if(w>0)(splits[s]=splits[s]||[]).push(w);
      rowOf[s]=(rowOf[s]??-1)+1;
      const v=cleanFill(line.given);if(v)fills[s+'.'+rowOf[s]]=v;
    }
    for(const s of Object.keys(splits))splits[s]=[...new Set(splits[s])].sort((a,b)=>a-b);
    return {splits,fills};
  }

  const api={guessLineTranslations,guessFills,teichenToLesson,LAYOUTS,dafImage,ALIGNS,BOOKS,KIND_NAMES,TRANSLATION,POLICIES,LIMITS,HE_FONTS,EN_FONTS,BACKGROUNDS,LOOK_DEFAULT,LOOK_LIMITS,cleanLook,lookCss,plainText,book,refFor,apiUrl,clean,fromSefaria,hebNum,words,joinWords,wordId,phrases,textRows,toggleSplit,remapFills,lessonHtml,mayChooseWords,cleanWords,cleanFill,cleanFills};
  root.ClassPointerTextCore=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
