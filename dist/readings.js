const clean = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function dateThai(iso) {
  return new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'}).format(new Date(iso+'T12:00:00Z'));
}
function wordLink(term, storyId, index) {
  return '<a class="reading-word" lang="zh-Hans" href="#word/'+encodeURIComponent(term)+'?from='+encodeURIComponent(storyId)+'&amp;line='+index+'" data-reading-index="'+index+'">'+clean(term)+'</a>';
}
function linkedLine(story, line, index) {
  const terms = story.vocab.map(v=>v.zh).sort((a,b)=>b.length-a.length);
  let html='', offset=0;
  while(offset<line.length) {
    const word=terms.find(term=>line.startsWith(term,offset));
    if(word){html+=wordLink(word,story.id,index);offset+=word.length}
    else html+=clean(line[offset++]);
  }
  return html;
}
export function createReader({articles,icon,play,progress,save}) {
  let filter='all', active='', showPy=false, translations=new Set(), response=null;
  function shelf() {
    active='';
    const cards=articles.filter(s=>filter==='all'||s.type===filter);
    return `<div class="intro"><h1>ห้องอ่าน</h1><p>อ่านจีนทีละประโยค แล้วลองตอบจากเรื่องที่เพิ่งอ่าน</p></div>
      <div class="shelf-tabs" aria-label="ประเภทเรื่อง">${[['all','ทั้งหมด'],['story','นิทาน'],['news','ข่าว']].map(([f,t])=>`<button data-reader-filter="${f}" aria-pressed="${filter===f}">${t}</button>`).join('')}</div>
      <div class="reading-list">${cards.map(s=>`<a href="#read/${s.id}" class="reading-card ${s.type}"><div class="reading-cover" aria-hidden="true"><span lang="zh-Hans">${clean(s.zhTitle)}</span></div><div><div class="reading-meta">${s.type==='story'?'นิทาน':'ข่าว · '+dateThai(s.date)} · ${clean(s.level)}</div><h2>${clean(s.title)}</h2><p>${clean(s.summary)}</p>${progress[s.id]?'<small>✓ อ่านและตอบคำถามแล้ว</small>':''}</div></a>`).join('')}</div>`;
  }
  function article(s) {
    if(active!==s.id){active=s.id;showPy=false;translations=new Set();response=null}
    const source=s.type==='news' && /^https:\/\//.test(s.source.url) ? `<p class="source">ข่าวอ่านง่ายจาก <a href="${clean(s.source.url)}" target="_blank" rel="noopener noreferrer">${clean(s.source.name)}</a> · เหตุการณ์วันที่ ${dateThai(s.date)}</p>`:'';
    return `<article class="reader-body"><a class="backlink" href="#read">‹ ห้องอ่าน</a>
      <div class="reader-title"><h1>${clean(s.title)}</h1><p lang="zh-Hans">${clean(s.zhTitle)}</p><p>${s.type==='news'?'ข่าว':'นิทาน'} · ${clean(s.level)} · ${s.lines.length} ประโยค</p></div>
      ${source}<div class="reader-controls"><span>แตะคำที่ขีดเส้นเพื่อสำรวจ</span><button data-reader="pinyin" class="pill" aria-pressed="${showPy}">${showPy?'ซ่อนพินอิน':'แสดงพินอิน'}</button></div>
      <div class="reading-lines">${s.lines.map((line,i)=>`<div class="reading-line" id="sentence-${i}" tabindex="-1"><div class="reading-text"><span lang="zh-Hans">${linkedLine(s,line.zh,i)}</span>${showPy?'<i>'+clean(line.py)+'</i>':''}${translations.has(i)?'<span class="line-thai">'+clean(line.th)+'</span>':''}<button class="translation-toggle" data-reader="line" data-i="${i}" aria-expanded="${translations.has(i)}">${translations.has(i)?'ซ่อนคำแปล':'ดูคำแปล'}</button></div><button class="iconbtn" data-reader="listen" data-i="${i}" aria-label="ฟังประโยคที่ ${i+1}">${icon('sound')}</button></div>`).join('')}</div>
      <details class="reader-vocab"><summary>ศัพท์จากเรื่อง · ${s.vocab.length} คำ</summary>${s.vocab.map((v,i)=>`<div>${wordLink(v.zh,s.id,s.lines.findIndex(line=>line.zh.includes(v.zh)))} <i>${clean(v.py)}</i><span>${clean(v.th)}</span><button class="iconbtn" data-reader="word" data-i="${i}" aria-label="ฟังเสียง ${clean(v.zh)}">${icon('sound')}</button></div>`).join('')}</details>
      <section class="reader-question"><h2>ลองตอบจากเรื่อง</h2><p>${clean(s.quiz.prompt)}</p>${s.quiz.choices.map((c,i)=>`<button class="option" data-reader="answer" data-i="${i}" ${response===s.quiz.answer?'disabled':''}>${clean(c)}</button>`).join('')}
      ${response===null?'':`<p class="message ${response===s.quiz.answer?'':'error'}" role="status">${response===s.quiz.answer?'ถูกต้อง · '+clean(s.quiz.why):'ลองอ่านอีกครั้ง แล้วเลือกคำตอบใหม่'}</p>`}
      ${response===s.quiz.answer?'<a class="secondary" href="#read">เลือกเรื่องถัดไป</a>':''}</section></article>`;
  }
  function render(id){const selected=articles.find(s=>s.id===id);return selected?article(selected):shelf()}
  function click(event, refresh) {
    const link=event.target.closest('[data-reading-index]');
    if(link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey){
      history.replaceState(history.state,'','#read/'+active+'/'+link.dataset.readingIndex);
      return;
    }
    const filterButton=event.target.closest('[data-reader-filter]');
    if(filterButton){filter=filterButton.dataset.readerFilter;refresh();return}
    const b=event.target.closest('[data-reader]');if(!b)return;
    const s=articles.find(s=>s.id===active),i=Number(b.dataset.i);
    if(b.dataset.reader==='word'){const term=s.vocab[i].zh;play(term,'word-'+Array.from(term,c=>c.codePointAt(0).toString(16)).join('-'));return}
    if(b.dataset.reader==='listen'){play(s.lines[i].zh,'read-'+s.id+'-'+i);return}
    if(b.dataset.reader==='line'){if(translations.has(i))translations.delete(i);else translations.add(i)}
    if(b.dataset.reader==='pinyin')showPy=!showPy;
    if(b.dataset.reader==='answer'){response=i;if(i===s.quiz.answer){progress[s.id]=true;save()}}
    const reopen=document.querySelector('.reader-vocab')?.open;
    const focusSelector='[data-reader="'+b.dataset.reader+'"]'+(b.dataset.i===undefined?'':'[data-i="'+i+'"]');
    refresh();
    if(reopen)document.querySelector('.reader-vocab').open=true;
    document.querySelector(focusSelector)?.focus({preventScroll:true});
  }
  return {render,click};
}
