const escapeText = text => String(text).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function createWritingDesk(playWord) {
  let word = '';
  let position = 0;
  let guided = true;
  let compare = false;
  let pages = [];
  let canvas;
  let observer;
  let pointer = null;

  function close() {
    observer?.disconnect();
    observer = null;
    pointer = null;
    canvas = null;
  }

  function open(term, node, context='') {
    close();
    const letters = [...term];
    if (word !== term) {
      word = term;
      position = 0;
      pages = letters.map(() => []);
      guided = true;
      compare = false;
    }
    return `<section class="writing-desk" aria-label="พื้นที่ฝึกเขียน">
      <div class="desk-head"><a class="desk-exit" href="#word/${encodeURIComponent(term)}${context}" aria-label="กลับไปที่รายละเอียดคำ">‹ <span>กลับ</span></a>
        <h1>ฝึกเขียน</h1><span class="desk-count">ตัวที่ ${position+1} / ${letters.length}</span></div>
      <div class="desk-info">${guided?'<div><strong lang="zh-Hans">'+escapeText(term)+'</strong><i>'+escapeText(node.pinyin)+'</i></div>':'<b>คำใบ้</b>'}
        <p>${escapeText(guided ? node.thai : node.thai.replace(/[\p{Script=Han}⺀-⿟]+/gu,'…'))}</p>${guided?'':'<button class="pill" data-desk-audio>ฟังเสียงคำ</button>'}</div>
      <div class="desk-work"><div class="tracing-frame"><span class="tracing-letter" lang="zh-Hans" aria-hidden="true" ${guided||compare?'':'hidden'}>${escapeText(letters[position])}</span>
        <canvas aria-label="พื้นที่เขียนตัวที่ ${position+1}"></canvas></div></div>
      <div class="desk-controls"><div class="desk-tools">
        <button data-desk="guide" aria-pressed="${!guided}">${guided?'เขียนจากคำใบ้':'กลับไปคัดตาม'}</button>
        ${guided?'':'<button data-desk="compare" aria-pressed="'+compare+'">'+(compare?'ซ่อนต้นแบบ':'เทียบต้นแบบ')+'</button>'}
        <button data-desk="undo">ย้อนขีด</button><button data-desk="clear">ล้างตัวนี้</button></div>
        <div class="desk-bottom"><button class="secondary" data-desk="previous" ${position===0?'disabled':''}>ตัวก่อนหน้า</button>
        ${position+1<letters.length?'<button class="primary" data-desk="next">ตัวถัดไป</button>':'<a class="primary" href="#word/'+encodeURIComponent(term)+context+'">เสร็จแล้ว</a>'}</div></div>
    </section>`;
  }

  function paint() {
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(3, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(bounds.width * scale));
    const height = Math.max(1, Math.round(bounds.height * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(width,0,0,height,0,0);
    ctx.clearRect(0,0,1,1);
    ctx.fillStyle = ctx.strokeStyle = '#172e50';
    ctx.lineWidth = .016;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const stroke of pages[position]) {
      const start = stroke[0];
      ctx.beginPath();
      ctx.arc(start.x,start.y,.008,0,Math.PI*2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(start.x,start.y);
      for (const point of stroke.slice(1)) ctx.lineTo(point.x,point.y);
      ctx.stroke();
    }
  }

  function bind(redrawView) {
    canvas = document.querySelector('.tracing-frame canvas');
    if (!canvas) return;
    const point = e => {
      const box = canvas.getBoundingClientRect();
      return {x:(e.clientX-box.left)/box.width, y:(e.clientY-box.top)/box.height};
    };
    const tools = document.querySelector('.desk-controls');
    const audio = document.querySelector('[data-desk-audio]');
    if(audio)audio.onclick=()=>playWord(word);
    function update() {
      const empty = !pages[position].length;
      if(empty && compare){compare=false;redrawView();return}
      const compareButton=tools.querySelector('[data-desk="compare"]');
      if(compareButton)compareButton.disabled=empty;
      for (const action of ['undo','clear']) tools.querySelector('[data-desk="'+action+'"]').disabled = empty;
    }
    canvas.onpointerdown = e => {
      if (pointer!==null || (e.pointerType==='mouse' && e.button!==0)) return;
      pointer = e.pointerId;
      canvas.setPointerCapture(pointer);
      pages[position].push([point(e)]);
      paint(); update();
    };
    canvas.onpointermove = e => {
      if (pointer!==e.pointerId) return;
      const points = e.getCoalescedEvents?.() || [];
      for (const part of points.length ? points : [e]) pages[position].at(-1).push(point(part));
      paint();
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = e => { if(pointer===e.pointerId) pointer=null; };
    tools.onclick = e => {
      const button = e.target.closest('[data-desk]');
      if (!button) return;
      switch (button.dataset.desk) {
        case 'guide':
          guided = !guided;
          compare = false;
          redrawView();
          break;
        case 'compare':
          compare = !compare;
          redrawView();
          break;
        case 'undo': pages[position].pop(); paint(); update(); break;
        case 'clear': pages[position] = []; paint(); update(); break;
        case 'previous': position--; compare=false; redrawView(); break;
        case 'next': position++; compare=false; redrawView(); break;
      }
    };
    observer = new ResizeObserver(paint);
    observer.observe(canvas);
    paint(); update();
  }
  return {open, bind, close};
}
