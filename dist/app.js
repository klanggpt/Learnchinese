import {loadVocabulary,mergeVocabulary} from './vocabulary.js';
import {chooseDestination} from './destinations.js';
import {buildNetwork,startNetwork,expandNetwork,renderNetwork} from './network.js';
import {gradeReply} from './learning.js';
import {endpoint,publishableKey} from './config.js';
import {puzzles} from './composition.js';
import {createWritingDesk} from './writing.js';
import {createCatalogue} from './catalogue.js';
import {createReader} from './readings.js';
const desk = createWritingDesk(w=>play(w,wordFile(w)));
let reader;
let atlasPronunciations={examples:{},pieces:{}};
let articles, originStory='', originLine=0, lastMapUrl='', tappedNode='', compositionIndex=0;
function originQuery(){
  return originStory?'?from='+encodeURIComponent(originStory)+'&line='+originLine:'';
}
function returnLink(){
  return originStory?'<a class="reader-return" href="#read/'+originStory+'/'+originLine+'">‹ กลับไปประโยคที่ '+(originLine+1)+'</a>':'';
}
function rootsFor(w){
  return Object.entries(content.graph).filter(([r,g])=>r===w || g.words.includes(w) || g.paths.some(chain=>chain.includes(w))).map(([r])=>r);
}
function familyLinks(w){
  const roots=rootsFor(w);
  return roots.length?'<div class="family-links"><span>สำรวจหมวด</span>'+roots.map(r=>'<a class="pill" href="#map/'+encodeURIComponent(r)+'/'+encodeURIComponent(w)+originQuery()+'">'+zh(r)+' '+escapeHtml(content.roots[r].thai)+'</a>').join('')+'</div>':'';
}
function showFamily(r,w,destination){
  selectRoot(r);
  const chosen=content.graph[r].paths.findIndex(path=>path.at(-1)===destination);
  if(chosen>=0){
    route='parts';selectComposition(chosen);
    if(content.graph[r].paths[chosen].includes(w)){selected=w;tappedNode=w}
    return;
  }
  if(!w || !content.nodes[w])return;
  const g=content.graph[r],index=g.words.indexOf(w);
  if(index>=0){selected=w;wordPage=Math.floor(index/wordPageSize)}
  else if(g.paths.some(path=>path.includes(w))){route='parts';selected=w}
  tappedNode=selected;compositionIndex=Math.max(0,g.paths.findIndex(chain=>chain.includes(w)));
}
function pronunciation(term){
  return content.nodes[term]?.pinyin || atlasPronunciations.pieces[term] || '';
}
function withReading(term){
  const py=pronunciation(term);
  return py?'<ruby class="atlas-ruby" lang="zh-Hans">'+escapeHtml(term)+'<rt lang="zh-Latn">'+escapeHtml(py)+'</rt></ruby>':zh(term);
}
function exampleReading(example){
  const py=atlasPronunciations.examples[example];
  return py?'<small class="example-reading" lang="zh-Latn">'+escapeHtml(py)+'</small>':'';
}
function formula(w){
  const parts=puzzles[w];
  if(!parts)return '';
  return '<p class="formula">'+withReading(parts[0])+' + '+withReading(parts[1])+' = '+withReading(w)+'</p>';
}
function inlineWord(w){
  if(tappedNode!==w)return '';
  const n=content.nodes[w];
  return '<div class="node-preview"><b>'+escapeHtml(n.thai)+'</b>'+(route==='parts'?formula(w):'')+'<span lang="zh-Hans">'+escapeHtml(n.example)+'</span>'+exampleReading(n.example)+'<small>'+escapeHtml(n.translation)+'</small><a href="#word/'+encodeURIComponent(w)+originQuery()+'">ดูคำนี้</a></div>';
}
let wordPage = 0;
const wordPageSize = 4;
let lastView = '';
let compositionView='network';
let network,networkState,networkCamera;
const motionOK=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;

function openNetwork(term,saved){
  networkState=startNetwork(network,term,saved);
  networkCamera=null;
}
function moveCamera(port,anchor,animate=false){
  const world=port.querySelector('.net-world');
  port.scrollTo({
    left:world.offsetLeft+anchor.x-Number(world.dataset.left)-port.clientWidth/2,
    top:world.offsetTop+anchor.y-Number(world.dataset.top)-port.clientHeight/2,
    behavior:animate && motionOK()?'smooth':'instant'
  });
}
function centerSelection(port,animate=true){
  if(port)moveCamera(port,networkState.points.get(selected),animate);
}
function captureNetwork(port){
  if(!port?.isConnected)return;
  const world=port.querySelector('.net-world');
  networkCamera={
    x:port.scrollLeft+port.clientWidth/2-world.offsetLeft+Number(world.dataset.left),
    y:port.scrollTop+port.clientHeight/2-world.offsetTop+Number(world.dataset.top)
  };
}
function sizeNetworkPort(port){
  port.style.setProperty('--gutter-x',port.clientWidth/2+'px');
  port.style.setProperty('--gutter-y',port.clientHeight/2+'px');
}
const networkResize=new ResizeObserver(entries=>{
  for(const {target:port} of entries){
    if(!port.isConnected)continue;
    if(port.style.getPropertyValue('--gutter-x')===port.clientWidth/2+'px' &&
       port.style.getPropertyValue('--gutter-y')===port.clientHeight/2+'px')continue;
    sizeNetworkPort(port);
    centerSelection(port,false);
  }
});
function positionNetwork(){
  networkResize.disconnect();
  const port=document.querySelector('.net-port');
  if(!port)return;
  sizeNetworkPort(port);
  moveCamera(port,networkCamera||networkState.points.get(selected));
  port.onscroll=()=>captureNetwork(port);
  networkResize.observe(port);
}
function exploreNode(term,more=false,fromList=false){
  captureNetwork(document.querySelector('.net-port'));
  const known=new Set(networkState.points.keys());
  selected=term;
  networkState.term=term;
  networkState.edgeLabel='';
  expandNetwork(network,networkState);
  rememberPath();render();
  const port=document.querySelector('.net-port');
  const button=port.querySelector('[aria-pressed="true"]');
  centerSelection(port);
  if(fromList)port.scrollIntoView({block:'nearest',behavior:motionOK()?'smooth':'instant'});
  if(motionOK()){
    for(const neighbor of port.querySelectorAll('.net-node[data-near="true"]')){
      if(!known.has(neighbor.dataset.term))neighbor.classList.add('net-enter');
    }
    button.classList.add('net-arrive');
  }
  (more && document.querySelector('.net-more') || button).focus({preventScroll:true});
}

const $=s=>document.querySelector(s);
const el=$('#app'), search=$('#searchDialog');
const paths={read:'<path d="M3 4h13v15H3zM16 7h5v13H6m1-12h5m-5 4h5"/>',map:'<circle cx="5" cy="12" r="2.5"/><circle cx="17" cy="5" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m7 11 8-5m-8 7 9 4"/>',book:'<path d="M12 6c-3-2-7-3-10-2v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2Zm0 0v15"/>',review:'<path d="M4 11a8 8 0 1 1 1 6M4 5v6h6m2-3v5l3 2"/>',saved:'<path d="M6 3h12v18l-6-4-6 4z"/>',search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',sound:'<path d="m3 9 4 0 5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',chev:'<path d="m9 5 7 7-7 7"/>',pen:'<path d="m4 16-1 5 5-1L20 8l-4-4zM14 6l4 4"/>',check:'<path d="m4 12 5 5L20 6"/>',mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/>'};
function icon(n){return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+paths[n]+'</svg>'}
const escapeHtml=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const zh=s=>'<span lang="zh-Hans">'+escapeHtml(s)+'</span>';
const labels={map:'แผนที่อักษร',book:'บทเรียน',read:'ห้องอ่าน',review:'ทบทวน',saved:'คำที่บันทึก'};
const storage='learnchinese.progress.1';
function read(){try{return JSON.parse(localStorage.getItem(storage))||{}}catch{return {}}}
let state=read();state.saved??=[];state.review??={};state.completed??={};state.readings??={};
function save(){try{localStorage.setItem(storage,JSON.stringify(state))}catch{notify('พื้นที่จัดเก็บเต็ม ผลรอบนี้จะเก็บไว้จนปิดหน้า')}}
let content,root='人',route='words',selected='家人',activeLesson='',step=0,result=null,hint=false,translated=new Set(),review=null,toastTimer,playing,recorder,recordUrl,recordPending=false;
function notify(t){$('#toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',3400)}
function act(a,label,cls='secondary',extra=''){return '<button class="'+cls+'" data-action="'+a+'" '+extra+'>'+label+'</button>'}
function wordFile(w){return 'word-'+Array.from(w,c=>c.codePointAt(0).toString(16)).join('-')}
function play(text,file){playing?.pause();playing=null;window.speechSynthesis?.cancel();
const card=content?.nodes[text],isWord=file===wordFile(text);
const native=()=>{if(!('speechSynthesis' in window)){notify('อุปกรณ์นี้เล่นเสียงไม่ได้');return}const u=new SpeechSynthesisUtterance(text);u.lang='zh-CN';u.rate=.85;const v=speechSynthesis.getVoices().find(v=>/^zh[-_](CN|Hans)/i.test(v.lang));if(v)u.voice=v;u.onerror=e=>{if(e.error!=='interrupted'&&e.error!=='canceled')notify('เล่นเสียงไม่ได้ ลองอีกครั้ง')};speechSynthesis.speak(u)};if(!file || (isWord && card?.deviceAudio && !card.audioUrl)){native();return}const audio=new Audio(isWord && card?.audioUrl?card.audioUrl:'audio/'+encodeURIComponent(file)+'.mp3');playing=audio;audio.play().catch(()=>{if(playing===audio)native()})}
function hear(w,label,file){return act('audio',icon('sound')+label,'secondary compact','data-text="'+escapeHtml(w)+'" data-file="'+escapeHtml(file||wordFile(w))+'"')}
function track(key,mode,success,help=false){const k=mode+'|'+key,old=state.review[k]||{level:0};const level=success&&!help?Math.min(4,old.level+1):0;state.review[k]={...old,key,mode,level,lastAttempt:success?(help?'hint':'correct'):'wrong',due:Date.now()+[0,1,3,7,14][level]*86400000};save()}
function recordState(){if(recordUrl)URL.revokeObjectURL(recordUrl);recordUrl=null;if(recorder&&recorder.state==='recording'){recorder.onstop=null;recorder.stop();recorder.stream.getTracks().forEach(t=>t.stop())}recorder=null}
function stopMedia(){if(playing){playing.pause();playing=null}window.speechSynthesis?.cancel();recordState()}
function page(){return (location.hash.slice(1).split('/')[0]||'map')}
function navigate(hash){if(location.hash==='#'+hash)render();else location.hash=hash}
function selectRoot(w){root=w;wordPage=0;compositionIndex=0;networkState=null;networkCamera=null;tappedNode='';const g=content.graph[root];route=g.words.length?'words':'parts';selected=g.words[0]||g.paths[0]?.[1]||root}
const initialQuiz={人:'休',口:'入口',水:'河',手:'打',木:'林',车:'车站'};
let buildQuiz=null;
function quizFor(w){const pool=[w,...puzzles[w].slice(3)];for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}return {w,pool,answer:null}}
function quizPage(w){if(buildQuiz?.w!==w)buildQuiz=quizFor(w);const q=buildQuiz,f=puzzles[w],ok=q.answer===w;return '<section class="task stack"><a href="#map" class="sub">‹ แผนที่อักษร</a>'+intro('ลองประกอบอักษรและคำ','ลองนึกจากส่วนที่เห็น แล้วเลือกผลลัพธ์')+'<div class="sheet stack"><p class="word-big" lang="zh-Hans">'+withReading(f[0])+' + '+withReading(f[1])+'</p><h2>'+ (Array.from(w).length===1?'ประกอบเป็นอักษรตัวไหน':'รวมกันแล้วได้คำไหน')+'</h2>'+q.pool.map(v=>act('combine',withReading(v),'option','data-word="'+v+'" '+(ok?'disabled':''))).join('')+(q.answer?'<div class="message '+(ok?'':'error')+'" role="status">'+(ok?'ถูกต้อง · '+escapeHtml(f[2]):'ลองดูตำแหน่งของส่วนประกอบอีกครั้ง')+'</div>':'')+(ok?act('moreQuiz','ลองข้ออื่น','primary')+' '+act('lookup','เปิดคำนี้','secondary','data-word="'+w+'"'):'')+'</div></section>'}
function markBtn(w){const b=state.saved.includes(w);return act('bookmark',icon(b?'check':'saved')+(b?'บันทึกแล้ว':'บันทึกคำ'),'secondary compact','data-word="'+w+'" aria-pressed="'+b+'"')}
function detail(w){const n=content.nodes[w];const form=puzzles[w];return '<section class="detail sheet" aria-label="รายละเอียดคำ"><div class="spread detail-top"><div><strong class="word-big" lang="zh-Hans">'+w+'</strong><i class="pron">'+escapeHtml(n.pinyin)+'</i></div>'+markBtn(w)+'</div><h3>'+escapeHtml(n.thai)+'</h3>'+(n.note?'<p class="sub usage-note">'+escapeHtml(n.note)+'</p>':'')+(n.example?'<div class="example"><p lang="zh-Hans">'+escapeHtml(n.example)+'</p>'+exampleReading(n.example)+'<p>'+escapeHtml(n.translation)+'</p></div>':(n.kind==='variant'?'<p class="tiny">ใช้เป็นส่วนประกอบในตัวอักษรจีน</p>':''))+(form?'<div class="example">'+formula(w)+'<p>'+escapeHtml(form[2])+'</p></div>':'')+'<div class="actions">'+hear(w,'ฟังเสียง')+act('write',icon('pen')+'ฝึกเขียน','secondary compact','data-word="'+w+'"')+'</div>'+familyLinks(w)+'</section>'}
function lessonLinks(){return '<div class="lessons">'+content.lessons.map(l=>'<a href="#book/'+l.id+'" class="lessonlink sheet"><span class="tile" lang="zh-Hans">'+l.root+'</span><span><strong>'+l.title+'</strong><small>'+(state.completed[l.id]?'เรียนจบแล้ว · ฝึกซ้ำ':'ฟัง · อ่าน · เขียน')+'</small></span></a>').join('')+'</div>'}
function node(w){const n=content.nodes[w];return act('node','<span><strong lang="zh-Hans">'+w+'</strong><small>'+escapeHtml(n.pinyin)+'</small></span><span class="gloss">'+escapeHtml(n.thai)+'</span>','node','aria-pressed="'+(w===selected)+'" data-word="'+w+'"')}
function graph(){const g=content.graph[root];if(route==='words')return '<div class="tree"><div class="origin"><strong lang="zh-Hans">'+root+'</strong><small>'+escapeHtml(content.nodes[root].pinyin)+'</small></div><div class="branches">'+g.words.slice(wordPage*wordPageSize,(wordPage+1)*wordPageSize).map(w=>'<div class="branch">'+node(w)+inlineWord(w)+'</div>').join('')+'</div></div>'+wordControls(g.words);
return compositionGraph(g.paths);
}

function selectComposition(index){
  const path=content.graph[root].paths[index];
  if(!path)return;
  compositionIndex=index;
  selected=path.slice(1).find(w=>content.nodes[w].kind!=='variant') || path.at(-1);
  tappedNode='';
}

function rememberPath(){
  const params=new URLSearchParams(originQuery());
  const targetPath=content.graph[root].paths[compositionIndex];
  if(route==='parts' && targetPath)params.set('path',targetPath.at(-1));
  if(route==='parts' && compositionView==='network')params.set('view','network');
  const query=params.toString();
  const hash='#map/'+encodeURIComponent(root)+'/'+encodeURIComponent(selected)+(query?'?'+query:'');
  history.replaceState({...history.state,atlasNetwork:route==='parts' && compositionView==='network' && networkState?{points:[...networkState.points]}:null},'',hash);
  lastMapUrl=location.hash;
}

function compositionGraph(paths){
  const path=paths[compositionIndex] || paths[0];
  const end=path?.at(-1), entry=content.nodes[end];
  const modeButton=(id,label)=>act('compositionView',icon(id==='network'?'map':'book')+label,'atlas-view','data-view="'+id+'" aria-pressed="'+(compositionView===id)+'"');
  const modes='<div class="atlas-views" role="group" aria-label="มุมมองการประกอบอักษร">'+(path?modeButton('path','เส้นทาง'):'')+modeButton('network','เครือข่าย')+'</div>';
  const picker=paths.length<2?'':act('destinations','<span class="destination-current"><small>คำปลายทาง</small><span>'+withReading(end)+'<span>'+escapeHtml(entry.thai)+'</span></span></span><span class="destination-change">เปลี่ยนคำ '+icon('chev')+'</span>','destination-trigger','id="composition-path" aria-haspopup="dialog" aria-controls="destination-dialog"');
  if(compositionView==='network' || !path){
    if(!networkState || networkState.term!==selected)openNetwork(selected);
    return modes+renderNetwork(network,networkState,escapeHtml);
  }
  const steps=path.map((term,i)=>{
    const n=content.nodes[term], last=i===path.length-1;
    const role=i===0?'หมวดตั้งต้น':n.kind==='variant'?'รูปแปรของหมวด':[...term].length===1?'ประกอบเป็นอักษร':'ใช้ในคำ';
    const copy='<span class="step-term"><small lang="zh-Latn">'+escapeHtml(n.pinyin)+'</small><strong lang="zh-Hans">'+escapeHtml(term)+'</strong></span>'
      +'<span class="step-copy"><small>'+role+'</small><span>'+escapeHtml(n.thai)+'</span></span>';
    return '<li class="path-step'+(last?' last-step':'')+'">'+act('node',copy,'step-button','aria-pressed="'+(term===selected)+'" data-word="'+escapeHtml(term)+'"')+inlineWord(term)+'</li>';
  }).join('');
  return '<div class="path-study">'+modes+picker+'<ol class="character-path" aria-label="เส้นทางประกอบอักษร">'+steps+'</ol></div>';
}

const destinationDialog=document.querySelector('#destination-dialog');
destinationDialog.addEventListener('click',event=>{
  if(event.target!==destinationDialog)return;
  const box=destinationDialog.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)destinationDialog.close();
});

function showDestinations(){
  const paths=content.graph[root].paths;
  chooseDestination(destinationDialog,paths,content.nodes,compositionIndex,index=>{
    selectComposition(index);
    rememberPath();render();
    document.querySelector('#composition-path')?.focus({preventScroll:true});
  },icon);
}

function intro(title,sub){return '<div class="intro"><h1>'+title+'</h1><p>'+sub+'</p></div>'}
function wordControls(words){
  const pages = Math.ceil(words.length/wordPageSize);
  return '<div class="word-controls">'+(pages>1?'<div class="page-controls">'+act('wordPage','‹','secondary compact','aria-label="คำชุดก่อนหน้า" data-delta="-1" '+(wordPage===0?'disabled':''))+'<span>ชุด '+(wordPage+1)+' / '+pages+'</span>'+act('wordPage','›','secondary compact','aria-label="คำชุดถัดไป" data-delta="1" '+(wordPage+1===pages?'disabled':''))+'</div>':'')+act('category','ดูคำในหมวด ('+words.length+')','text-button')+'</div>';
}
function quizTarget(){
  if(route==='parts')return content.graph[root].paths[compositionIndex]?.slice(1).find(w=>puzzles[w]);
  return initialQuiz[root] || content.graph[root].paths.flat().find(w=>w!==root && puzzles[w]) || content.graph[root].words.find(w=>puzzles[w]);
}
function mapPage(){
  const meta=content.roots[root], n=content.nodes[root], quiz=quizTarget();
  return returnLink()+intro('แผนที่อักษร','เริ่มจากหมวดอักษรหนึ่งตัว แล้วตามไปหาคำที่ใช้ได้จริง')
    +'<section class="hero"><img class="land" src="landscape.webp" alt=""><div class="glyphbox" lang="zh-Hans">'+root+'</div><div class="hero-info"><i class="pron">'+escapeHtml(n.pinyin)+'</i><h2>หมวด'+escapeHtml(meta.thai)+'</h2><p class="meta">'+meta.strokes+' ขีด · หมวดคังซีที่ '+meta.kangxi+'</p><div class="hero-actions">'+hear(root,'ฟังเสียง')+act('write',icon('pen')+'ฝึกเขียน','secondary compact','data-word="'+root+'"')+'</div></div></section>'
    +'<div class="atlas-tools"><div><strong>หมวดอักษร</strong><small>'+Object.keys(content.roots).length+' หมวดในคลัง</small></div>'+act('roots',icon('search')+'เลือกหมวดอักษร','secondary')+'</div>'
    +'<div class="section-title"><h2>'+icon('map')+'เส้นทางของ '+zh(root)+'</h2></div><div class="workgrid"><section class="graph-card sheet"><div class="switcher">'+act('route','อยู่ในคำไหน','','data-route="words" '+(content.graph[root].words.length?'':'disabled')+' aria-pressed="'+(route==='words')+'"')+act('route','ประกอบเป็นอักษร','','data-route="parts" aria-pressed="'+(route==='parts')+'"')+'</div>'+graph()+(quiz?'<div class="quizlink">'+act('quiz',icon('pen')+'ลองประกอบอักษรและคำ','secondary compact','data-word="'+quiz+'"')+'</div>':'')+'</section><div id="detail">'+(content.nodes[selected]?detail(selected):'')+'</div></div><h2 class="sectiongap">ลองใช้ในสถานการณ์จริง</h2>'+lessonLinks();
}
function listWords(words){return words.map(w=>act('lookup','<b lang="zh-Hans">'+w+'</b><i>'+escapeHtml(content.nodes[w].pinyin)+'</i><span>'+escapeHtml(content.nodes[w].thai)+'</span>','dictrow','data-word="'+w+'"')).join('')}
function resetLesson(id){stopMedia();activeLesson=id;step=0;result=null;hint=false;translated=new Set()}
function notice(){return result?'<div class="message '+(result.ok?'':'error')+'" role="status">'+escapeHtml(result.text)+'</div>':''}
function choices(items,name){const locked=name==='reviewAnswer'?review?.done:result?.ok;return items.map((x,i)=>act(name,escapeHtml(x),'option','data-index="'+i+'" '+(locked?'disabled':''))).join('')}
function lessonPage(l){const back='<a class="sub" href="#book">‹ บทเรียนทั้งหมด</a>';const st=['ฟังคำถาม','ลองพูดตอบ','อ่านเรื่องสั้น','เขียนตอบ'];if(step===4)return '<section class="task stack">'+back+intro('จบบทเรียนแล้ว',l.title)+'<div class="sheet stack"><h2>กลับมาใช้คำนี้อีกครั้ง</h2><p>คำและทักษะที่ฝึกอยู่ในหน้าทบทวน</p><a class="primary" href="#review">เปิดหน้าทบทวน</a> '+act('restart','ฝึกบทนี้อีกครั้ง')+'</div></section>';
let body='';
if(step===0)body='<h2>ฟังแล้วเลือกความหมาย</h2>'+hear(l.line,'ฟังประโยค',l.id)+' '+act('hint',hint?l.line+' · '+l.pinyin:'ดูคำใบ้','secondary compact')+choices(l.answers,'answer');
if(step===1)body='<h2>ลองตอบด้วยเสียงของคุณ</h2><div class="word-big" lang="zh-Hans">'+l.reply+'</div>'+(l.replyPy?'<i class="pron" lang="zh-Latn">'+escapeHtml(l.replyPy)+'</i>':'')+'<p>'+l.replyThai+'</p><div class="row wrap">'+hear(l.reply,'ฟังตัวอย่าง',l.id+'-reply')+act('record',icon('mic')+(recorder?.state==='recording'?'หยุดอัดเสียง':'อัดเสียงตัวเอง'),'secondary compact')+'</div>'+(recordUrl?'<audio controls src="'+recordUrl+'"></audio>':'')+'<p class="tiny">ฟังเทียบกับตัวอย่างได้ เสียงที่อัดจะอยู่ในหน้านี้จนกดไปต่อ</p>';
if(step===2) body='<h2>อ่านเรื่องที่'+l.location.replace(/^ที่/,'')+'</h2><p class="tiny">แตะประโยคเพื่อดูความหมาย</p>'+l.story.map(([z,t],i)=>'<div class="row">'+act('translate','<span lang="zh-Hans">'+z+'</span>'+(translated.has(i)?exampleReading(z)+'<small>'+t+'</small>':''),'storyline','data-index="'+i+'" aria-expanded="'+translated.has(i)+'"')+act('audio',icon('sound'),'iconbtn','aria-label="ฟังประโยคที่ '+(i+1)+'" data-text="'+z+'" data-file="'+l.id+'-story-'+i+'"')+'</div>').join('')+act('gloss','ดูคำว่า '+zh(l.tap),'pill')+(hint?'<div class="lookup">'+zh(l.tap)+' · '+escapeHtml(content.nodes[l.tap].pinyin)+' · '+escapeHtml(content.nodes[l.tap].thai)+'</div>':'')+'<h3>'+l.question+'</h3>'+choices(l.choices,'answer');
if(step===3)body='<h2>'+l.prompt+'</h2><form id="typed"><input aria-label="คำตอบภาษาจีน" autocomplete="off" placeholder="พิมพ์ภาษาจีน" required><div class="row wrap"><button class="primary" '+(result?.ok?'disabled':'')+'>ตรวจคำตอบ</button>'+act('solution','ดูตัวอย่างคำตอบ','secondary','type="button"')+'</div></form>'+(hint?'<div class="message">ลองพิมพ์ '+zh(l.solution)+'</div>':'');
return '<section class="task">'+back+intro(l.title,'ขั้นที่ '+(step+1)+' จาก 4 · '+st[step])+'<div class="stage">'+st.map((_,i)=>'<span class="'+(i<=step?'on':'')+'"></span>').join('')+'</div><article class="sheet stack">'+body+notice()+((result?.ok||step===1)?act('next',step===3?'จบบทเรียน':'ไปต่อ','primary'):'')+'</article></section>'}
function getLesson(){return content.lessons.find(l=>l.id===activeLesson)}
const names={listen:'ฟัง',read:'อ่าน',write:'เขียน',word:'ความหมาย',form:'ประกอบอักษรและคำ'};
function allDue(){return Object.values(state.review).filter(x=>x.due<=Date.now() && (x.mode==='word'?Object.hasOwn(content.nodes,x.key):x.mode==='form'?Object.hasOwn(puzzles,x.key):true)).sort((a,b)=>a.due-b.due)}
function pickNewWord(){
  const candidates=[...new Set([...state.saved,...Object.keys(content.nodes).filter(w=>content.nodes[w].live),...Object.values(content.graph).flatMap(g=>[...g.words,...g.paths.map(path=>path.at(-1))])])]
    .filter(w=>content.nodes[w] && !state.review['word|'+w]);
  return candidates.length?{key:candidates[Math.floor(Math.random()*candidates.length)],mode:'word',fresh:true}:null;
}
function reviewPage(){
  const due=allDue();
  if(!review && due.length)review={...due[0]};
  const lead=intro('ทบทวนคำ','ลองนึกคำตอบด้วยตัวเองก่อนเปิดคำใบ้');
  if(!review)return lead+'<section class="sheet detail stack"><h2>ยังไม่มีคำถึงรอบทบทวน</h2><div class="row wrap">'+act('startNew','ฝึกคำใหม่','primary')+'<a class="secondary" href="#book">ไปเรียนต่อ</a></div></section>';
  const r=review,l=content.lessons.find(item=>item.id===r.key);let body='';
if(r.mode==='form'){const f=puzzles[r.key];r.options??=quizFor(r.key).pool;body='<div class="word-big" lang="zh-Hans">'+f[0]+' + '+f[1]+'</div><h3>รวมกันเป็นตัวไหนหรือคำไหน</h3>'+choices(r.options,'reviewAnswer')}else if(r.mode==='word'){const n=content.nodes[r.key];if(!r.options){const others=[...new Set(Object.values(content.nodes).map(v=>v.thai))].filter(th=>th!==n.thai);const first=others.splice(Math.floor(Math.random()*others.length),1)[0];r.options=[first,others[Math.floor(Math.random()*others.length)]];r.options.splice(Math.floor(Math.random()*3),0,n.thai)}body='<div class="word-big" lang="zh-Hans">'+r.key+'</div><h3>คำนี้หมายถึงอะไร</h3>'+choices(r.options,'reviewAnswer');}
else if(l){body=r.mode==='listen'?'<h2>ฟังแล้วเลือกความหมาย</h2>'+hear(l.line,'ฟังเสียง',l.id)+choices(l.answers,'reviewAnswer'):r.mode==='read'?'<h2>'+l.question+'</h2><p lang="zh-Hans">'+l.story.map(p=>p[0]).join('')+'</p>'+choices(l.choices,'reviewAnswer'):'<h2>'+l.prompt+'</h2><form id="reviewTyped"><input required aria-label="พิมพ์คำตอบ"><button class="primary">ตรวจคำตอบ</button></form>'}
return lead+'<div class="task sheet detail stack"><p class="tiny">'+(r.fresh?'ฝึกคำใหม่':('ถึงรอบทบทวน '+due.length+' รายการ'))+' · '+names[r.mode]+({wrong:' · ครั้งก่อนตอบผิด',hint:' · ครั้งก่อนใช้คำใบ้',saved:' · คำที่บันทึกไว้'}[r.lastAttempt]||'')+(l?' · '+l.title:reviewOrigin(r.key))+'</p>'+body+(r.feedback?'<div class="message" role="status">'+escapeHtml(r.feedback)+'</div>':'')+(r.done?act('newReview','ข้อต่อไป','primary'):'')+'</div>'}
function reviewOrigin(w){
  const story=articles.find(s=>s.id===review?.sourceStory) || articles.find(s=>s.vocab.some(v=>v.zh===w));
  if(story)return ' · พบในเรื่อง '+escapeHtml(story.title);
  const r=rootsFor(w)[0];return r?' · หมวด '+r:'';
}
function reviewCheck(ok,solution){if(review.done)return;review.done=true;review.feedback=ok?'ถูกต้อง':'คำตอบคือ '+solution;track(review.key,review.mode,ok);render()}
function render(){if(!content)return;const [path,query='']=location.hash.slice(1).split('?');
const [tab,param='',fragment='']=path.split('/');
let item='',target='';try{item=decodeURIComponent(param);target=decodeURIComponent(fragment)}catch{}
const params=new URLSearchParams(query);
const origin=articles.find(story=>story.id===params.get('from'));
originStory=origin?.id||'';originLine=Math.min(Math.max(parseInt(params.get('line'),10)||0,0),(origin?.lines.length||1)-1);
if(tab==='map' && Object.hasOwn(content.roots,item) && lastMapUrl!==location.hash){
  showFamily(item,target,params.get('path'));
  const requested=params.get('view');
  compositionView=requested==='network'||requested==='branches'||!params.has('path')?'network':'path';
  if(requested==='network'||requested==='branches'){
    route='parts';
    selected=network.neighbors.has(target)?target:root;
    openNetwork(selected,history.state?.atlasNetwork);
  }
  lastMapUrl=location.hash;
}
if(tab!=='map')lastMapUrl='';
const writing=tab==='write'&&Object.hasOwn(content.nodes,item);
document.body.classList.toggle('is-writing',writing);
if(!writing)desk.close();
const navTab=tab==='word'||tab==='write'||!labels[tab]?'map':tab;$('#nav').innerHTML=Object.entries(labels).map(([k,v])=>'<a href="#'+k+'" '+(navTab===k?'aria-current="page"':'')+'>'+icon(k)+v+'</a>').join('');document.title='รอยจีน · '+labels[navTab];if(tab==='book'){const l=content.lessons.find(l=>l.id===item);if(l&&activeLesson!==l.id)resetLesson(l.id);el.innerHTML=l?lessonPage(l):intro('บทเรียน','เลือกสถานการณ์ที่อยากนำไปใช้วันนี้')+lessonLinks()}
else if(tab==='read')el.innerHTML=reader.render(item);else if(tab==='quiz'&&Object.hasOwn(puzzles,item))el.innerHTML=quizPage(item);else if(tab==='saved')el.innerHTML=intro('คำที่บันทึก','กลับมาอ่าน ฟัง และฝึกเขียนคำที่เลือกเก็บไว้')+(state.saved.length?'<div class="sheet detail">'+listWords(state.saved.filter(w=>content.nodes[w]))+'</div>':'<p>ยังไม่มีคำที่บันทึก เปิดแผนที่แล้วแตะ “บันทึกคำ” ที่คำที่สนใจ</p><a class="secondary" href="#map">เปิดแผนที่อักษร</a>');
else if(tab==='review')el.innerHTML=reviewPage();else if(tab==='word'&&Object.hasOwn(content.nodes,item))el.innerHTML='<section class="task stack">'+(returnLink()||'<a class="sub" href="#map">‹ แผนที่อักษร</a>')+detail(item)+'</section>';else if(tab==='write'&&Object.hasOwn(content.nodes,item)){el.innerHTML=desk.open(item,content.nodes[item],originQuery());desk.bind(render)}else el.innerHTML=mapPage();
const view=[tab,item,tab==='map'||!tab?root:'',tab==='book'?step:''].join('/');
if(lastView!==view&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const target=el.querySelector('.hero,.reading-list,.reader-title,.tracing-frame,.task .sheet,.lessons,.detail');target?.animate([{opacity:.45,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'})}
lastView=view;
positionNetwork();
}
const catalogue=createCatalogue(search,()=>content,
  term=>{selectRoot(term);lastMapUrl='';navigate('map/'+encodeURIComponent(term)+originQuery())},
  (term, inCategory)=>{if(inCategory){selected=term;tappedNode=term;wordPage=Math.floor(content.graph[root].words.indexOf(term)/wordPageSize);render();document.querySelector('#detail')?.scrollIntoView({block:'nearest'})}else navigate('word/'+encodeURIComponent(term))},
  ()=>network,term=>{
    selected=term;openNetwork(term);rememberPath();render();
    document.querySelector('.net-node[aria-pressed=true]')?.focus({preventScroll:true});
  });
async function record(){if(recorder?.state==='recording'){recorder.stop();return}if(recordPending)return;if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){notify('เบราว์เซอร์นี้ไม่รองรับการอัดเสียง ลองพูดตามเสียงตัวอย่างได้');return}recordPending=true;const hash=location.hash;try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(hash!==location.hash||step!==1){stream.getTracks().forEach(t=>t.stop());return}recordState();const r=new MediaRecorder(stream);recorder=r;const chunks=[];r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};r.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(recorder!==r)return;recordUrl=URL.createObjectURL(new Blob(chunks,{type:r.mimeType}));render()};r.start();render()}catch{notify('เปิดไมโครโฟนไม่ได้ ลองอนุญาตไมค์หรือฝึกพูดตามตัวอย่าง')}finally{recordPending=false}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||!content)return;const a=b.dataset.action,w=b.dataset.word,l=getLesson(),i=Number(b.dataset.index);
switch(a){
case 'destinations':showDestinations();return;
case 'closeDestinations':destinationDialog.close();return;
case 'compositionView':
  compositionView=b.dataset.view;
  if(compositionView==='network')openNetwork(selected);
  else if(!content.graph[root].paths[compositionIndex]?.includes(selected))selectComposition(compositionIndex);
  rememberPath();render();
  document.querySelector('.atlas-view[aria-pressed="true"]')?.focus({preventScroll:true});
  return;
case 'netSearch':catalogue.open('network');return;
case 'netNode':exploreNode(b.dataset.term,false,!!b.closest('.net-links'));return;
case 'netMore':exploreNode(selected,true);return;
case 'netCenter':centerSelection(document.querySelector('.net-port'));return;
case 'netEdge':{
  const edge=network.edges.get(b.dataset.key);
  if(edge){
    networkState.edgeLabel=edge.label;
    document.querySelector('.net-message').textContent=edge.label;
  }
  return;
}
case 'quiz':buildQuiz=null;navigate('quiz/'+encodeURIComponent(w));return;case 'combine':{const old=buildQuiz.answer;buildQuiz.answer=w;track(buildQuiz.w,'form',w===buildQuiz.w,!!old);break}case 'moreQuiz':{const candidates=Object.keys(puzzles).filter(k=>k!==buildQuiz.w);const next=candidates[Math.floor(Math.random()*candidates.length)];buildQuiz=null;navigate('quiz/'+encodeURIComponent(next));return}case 'audio':play(b.dataset.text,b.dataset.file);return;case 'roots':catalogue.open('roots');return;case 'category':catalogue.open('category',root);return;
case 'wordPage':wordPage+=Number(b.dataset.delta);selected=content.graph[root].words[wordPage*wordPageSize];break;case 'route':tappedNode='';route=b.dataset.route;wordPage=0;if(route==='parts'){if(content.graph[root].paths.length)selectComposition(compositionIndex);else{compositionView='network';selected=root}if(compositionView==='network')openNetwork(selected)}else selected=content.graph[root].words[0];rememberPath();break;case 'node':selected=w;tappedNode=w;if(route==='parts')rememberPath();render();{
 const preview=Array.from(document.querySelectorAll('.node-preview')).find(n=>n.offsetParent);
 if(preview){preview.scrollIntoView({block:'nearest'});preview.querySelector('a')?.focus({preventScroll:true})}
 else document.querySelector('.step-button[aria-pressed="true"]')?.focus({preventScroll:true});
 }return;case 'bookmark':{
  if(state.saved.includes(w)){state.saved=state.saved.filter(k=>k!==w);if(state.review['word|'+w]?.lastAttempt==='saved')delete state.review['word|'+w]}
  else {
    state.saved.push(w);
    state.review['word|'+w]??={key:w,mode:'word',level:0,due:Date.now(),lastAttempt:'saved',sourceStory:originStory};
  }
  save();break;
}case 'write':hint=false;navigate('write/'+encodeURIComponent(w)+originQuery());return;case 'lookup':if(search.open)search.close();navigate('word/'+encodeURIComponent(w));return;case 'search':catalogue.open();return;case 'closeSearch':search.close();return;case 'hint':case 'gloss':case 'solution':hint=true;break;case 'record':record();return;case 'restart':resetLesson(l.id);break;case 'next':stopMedia();step++;hint=false;result=null;if(step===4){state.completed[l.id]=true;save()}break;case 'translate':translated.has(i)?translated.delete(i):translated.add(i);break;case 'answer':{const ok=i===(step===0?l.correct:l.answer);track(l.id,step===0?'listen':'read',ok,hint||!!result||translated.size>0);result={ok,text:ok?'ถูกต้อง · '+(step===0?l.line+' · '+l.pinyin+' · '+l.meaning:l.choices[l.answer]):'ลองอีกครั้ง ดูคำใบ้หรือย้อนกลับไปฟังและอ่านได้'};break}case 'startNew':review=pickNewWord();if(!review)notify('ฝึกคำในคลังนี้ครบแล้ว');break;
case 'newReview':{const wasNew=review?.fresh;review=null;if(wasNew && !allDue().length)review=pickNewWord();break}case 'reviewAnswer':{const lesson=content.lessons.find(l=>l.id===review.key);const opts=['word','form'].includes(review.mode)?review.options:review.mode==='listen'?lesson.answers:lesson.choices;const solution=review.mode==='form'?review.key:review.mode==='word'?content.nodes[review.key].thai:review.mode==='listen'?lesson.meaning:lesson.choices[lesson.answer];reviewCheck(opts[i]===solution,solution);return}default:return}render()});
document.addEventListener('submit',e=>{if(!['typed','reviewTyped'].includes(e.target.id))return;e.preventDefault();const field=e.target.querySelector('input'),l=e.target.id==='typed'?getLesson():content.lessons.find(l=>l.id===review.key);const ok=gradeReply(l,field.value);if(e.target.id==='reviewTyped'){reviewCheck(ok,l.solution);return}track(l.id,'write',ok,hint||!!result);result={ok,text:ok?(l.id==='restaurant'?'ถูกต้อง · ตอบพนักงานสั้น ๆ ได้ว่า 三位。':'ถูกต้อง · '+l.solution):'ลองอีกครั้ง หรือเปิดตัวอย่างคำตอบ'};const val=field.value;render();$('#typed input').value=val;if(!ok)$('#typed input').focus()});
function restoreSentence(){
 const match=location.hash.match(/^#read\/[a-z0-9-]+\/(\d+)$/);
 const line=match && document.getElementById('sentence-'+Number(match[1]));
 if(line){line.scrollIntoView({block:'center'});line.focus({preventScroll:true});return true}
 return false;
}
function restoreMapOrSentence(){
  const params=new URLSearchParams(location.hash.split('?')[1]);
  if(page()==='map' && ['network','branches'].includes(params.get('view'))){
    const modes=document.querySelector('.atlas-views');
    if(modes){modes.scrollIntoView({block:'start'});return true}
  }
  return restoreSentence();
}
window.addEventListener('hashchange',()=>{if(page()!=='review')review=null;stopMedia();if(destinationDialog.open)destinationDialog.close();if(!location.hash.startsWith('#book/'))activeLesson='';hint=false;render();if(!restoreMapOrSentence())window.scrollTo(0,0)});document.addEventListener('click',e=>reader?.click(e,render));$('.search-icon').innerHTML=icon('search');
function populatePuzzles(data){
  for (const group of Object.values(data.graph)) {
    for (const w of group.words) {
      const chars=[...w];
      if(chars.length!==2||puzzles[w])continue;
      const pool=[...new Set([...group.words,...Object.keys(data.graph)])].filter(v=>v!==w);
      puzzles[w]=[...chars, w+' แปลว่า '+data.nodes[w].thai, ...pool.slice(0,2)];
    }
  }
}
async function start(){
  try {
    const [local,library,pronunciations,index,rows,edition]=await Promise.all([
      fetch('content.json').then(r=>r.json()),fetch('readings.json').then(r=>r.json()),
      fetch('atlas-pronunciations.json').then(r=>r.json()),fetch('reference/characters.json').then(r=>r.json()),
      loadVocabulary(endpoint,publishableKey),
      fetch(endpoint+'/rest/v1/learning_editions?slug=eq.thai-ren-01&select=payload',{
        headers:{apikey:publishableKey},signal:AbortSignal.timeout(3500)
      }).then(r=>r.ok?r.json():[]).then(list=>list[0]?.payload).catch(()=>null)
    ]);
    content=edition?.version===local.version && edition.nodes && edition.graph && edition.roots && edition.lessons?edition:local;
    articles=content.readings||library;
    atlasPronunciations=pronunciations;
    const extra=mergeVocabulary(content,atlasPronunciations,puzzles,rows,index);
    reader=createReader({articles,icon,play,progress:state.readings,save});
    populatePuzzles(content);network=buildNetwork(content,puzzles,extra);render();restoreMapOrSentence();
  }catch{el.innerHTML='<p>โหลดบทเรียนไม่ได้ กรุณารีเฟรชหน้าเพื่อลองอีกครั้ง</p>'}
}
start();
