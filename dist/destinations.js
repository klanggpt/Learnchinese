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
