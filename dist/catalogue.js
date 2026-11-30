const normalize = text => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\s’']/g,'');
const batch = 24;
export function createCatalogue(dialog, getContent, pickRoot, pickWord, getNetwork, pickNetwork) {
  const input = dialog.querySelector('input');
  const title = dialog.querySelector('h2');
  const matches = dialog.querySelector('#matches');
  const count = dialog.querySelector('#matchCount');
  const pager = dialog.querySelector('#pages');
  let mode = 'all', category = '', page = 0, matchesNow = [];
  function refresh() {
    const data = getContent();
    const net=mode==='network' ? getNetwork() : null;
    const lookup=term=>net?net.entries.get(term):data.nodes[term];
    const q = normalize(input.value.trim());
    const terms = mode === 'roots' ? Object.keys(data.roots).sort((a,b)=>data.roots[a].kangxi-data.roots[b].kangxi)
      : net ? [...net.neighbors.keys()] : mode === 'category' ? data.graph[category].words : Object.keys(data.nodes);
    matchesNow = terms.filter(term => {
      const entry = lookup(term), meta = data.roots[term];
      const fields = [term, entry.thai, entry.pinyin];
      if (mode === 'roots') fields.push(meta.traditional, String(meta.kangxi),...data.graph[term].paths.filter(path=>data.nodes[path[1]]?.kind==='variant').map(path=>path[1]));
      return fields.some(field => normalize(field).includes(q));
    });
    const start = page * batch;
    count.textContent = matchesNow.length ? `แสดง ${start+1}–${Math.min(start+batch,matchesNow.length)} จาก ${matchesNow.length} รายการ` : 'ไม่พบรายการ ลองค้นหาด้วยตัวจีน พินอิน หรือคำไทย';
    matches.replaceChildren();
    for (const term of matchesNow.slice(start,start+batch)) {
      const entry = lookup(term), button = document.createElement('button');
      button.className = 'catalogue-row';
      button.type='button';
      const glyph = document.createElement('b'); glyph.lang='zh-Hans'; glyph.textContent=term;
      const pron = document.createElement('i'); pron.textContent=entry.pinyin;
      const gloss = document.createElement('span'); gloss.textContent=entry.thai;
      button.append(glyph,pron,gloss);
      button.onclick=()=>{dialog.close();if(mode==='roots')pickRoot(term);else if(net)pickNetwork(term);else pickWord(term, mode==='category')};
      matches.append(button);
    }
    matches.scrollTop = 0;
    pager.hidden = matchesNow.length<=batch;
    pager.querySelector('[data-page="-1"]').disabled = page === 0;
    pager.querySelector('[data-page="1"]').disabled = start+batch>=matchesNow.length;
    pager.querySelector('output').textContent = (page+1)+' / '+Math.max(1,Math.ceil(matchesNow.length/batch));
  }
  input.oninput = ()=>{page=0; refresh()};
  pager.onclick=e=>{const button=e.target.closest('[data-page]');if(button){page+=Number(button.dataset.page);refresh()}};
  function open(which='all', current='') {
    mode=which; category=current; page=0; input.value='';
    title.textContent = which==='roots'?'เลือกหมวดอักษร':which==='network'?'เริ่มเครือข่ายจากอักษรหรือคำ':which==='category'?'คำในหมวด '+current:'ค้นหาคำศัพท์';
    if (!dialog.open) dialog.showModal();
    refresh();
    if(matchMedia('(pointer:fine)').matches) input.focus();
    else title.focus();
  }
  return {open};
}
