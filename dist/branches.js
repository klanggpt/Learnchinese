// Keep each common prefix once so, for example, 人 → 亻 can lead to both 休 and 你.
export function buildBranches(paths) {
  const root = {term:paths[0][0], key:paths[0][0], children:[], routes:[]};
  for (const [index, path] of paths.entries()) {
    let node = root;
    node.routes.push(index);
    for (const term of path.slice(1)) {
      let child = node.children.find(entry=>entry.term===term);
      if (!child) {
        child = {term, key:node.key+'/'+term, children:[], routes:[]};
        node.children.push(child);
      }
      child.routes.push(index);
      node = child;
    }
  }
  return root;
}

export function expandTrail(expanded,path,term) {
  let prefix='';
  for (const part of path) {
    if (part===term) break;
    prefix = prefix ? prefix+'/'+part : part;
    expanded.add(prefix);
  }
}

export function renderBranches({tree,nodes,expanded,selected,escapeHtml}) {
  function draw(node) {
    const entry=nodes[node.term], hasChildren=node.children.length>0;
    const open=hasChildren && expanded.has(node.key);
    const active=node.key===selected;
    const role=node===tree?'หมวดตั้งต้น':entry.kind==='variant'?'รูปแปร':[...node.term].length===1?'อักษร':'คำ';
    const target=escapeHtml(node.key);
    const info=escapeHtml(entry.thai);
    return `<li><div class="kg-box" data-kind="${role}" data-active="${active}">
      <button class="kg-term" data-action="inspectBranch" data-key="${target}" aria-pressed="${active}" aria-label="${escapeHtml(node.term+' '+entry.pinyin+' · '+role+' · '+entry.thai)}">
        <span lang="zh-Latn">${escapeHtml(entry.pinyin)}</span><strong lang="zh-Hans">${escapeHtml(node.term)}</strong><small>${info}</small>
      </button>
      ${hasChildren?`<button class="kg-toggle" data-action="toggleBranch" data-key="${target}" aria-expanded="${open}" aria-label="${open?'ย่อ':'ขยาย'}กิ่ง ${escapeHtml(node.term)}"><span aria-hidden="true">${open?'−':'+'}</span> ${node.children.length} กิ่ง</button>`:''}</div>
      ${open?'<ul>'+node.children.map(draw).join('')+'</ul>':''}</li>`;
  }
  return `<div class="kg-scroll" tabindex="0" role="region" aria-label="แผนผังอักษร เลื่อนดูแต่ละกิ่ง"><ul class="kg-tree">${draw(tree)}</ul></div>`;
}

export function chooseDestination(dialog, paths, nodes, current, choose, icon) {
  const list=dialog.querySelector('.destinations');
  list.replaceChildren();
  for (const [index,path] of paths.entries()) {
    const term=path.at(-1), data=nodes[term], active=current===index;
    const option=document.createElement('button');
    option.type='button';
    option.className='destination-option';
    option.setAttribute('aria-pressed',String(active));
    option.dataset.index=String(index);
    const glyph=document.createElement('strong');
    glyph.lang='zh-Hans'; glyph.textContent=term;
    const copy=document.createElement('span');
    const pinyin=document.createElement('i');
    pinyin.lang='zh-Latn'; pinyin.textContent=data.pinyin;
    const gloss=document.createElement('span');
    gloss.textContent=data.thai; copy.append(pinyin,gloss);
    option.append(glyph,copy);
    if(active)option.insertAdjacentHTML('beforeend',icon('check'));
    option.onclick=()=>{dialog.close();choose(index)};
    list.append(option);
  }
  list.onkeydown=event=>{
    const keys=['ArrowDown','ArrowUp','Home','End'];
    if(!keys.includes(event.key))return;
    event.preventDefault();
    const buttons=Array.from(list.children),i=buttons.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
    buttons[next].focus();
  };
  dialog.showModal();
  list.children[current]?.focus();
}
