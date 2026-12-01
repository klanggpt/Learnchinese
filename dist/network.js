// Glosses for graph-only pieces that do not yet have a full dictionary entry.
const pieces={
  丨:['gǔn','ขีดตั้ง'], 民:['mín','ประชาชน'], 本:['běn','ตัวเอง · รากฐาน'], 别:['bié','อื่น · แยก'],
  唐:['táng','ราชวงศ์ถัง · แซ่ถัง'], 分:['fēn','แบ่ง'], 占:['zhān','ทำนาย (อีกรูปเสียงหนึ่งคือ zhàn)'], 长:['cháng','ยาว'], 冬:['dōng','ฤดูหนาว'], 约:['yuē','นัดหมาย'], 采:['cǎi','เก็บ · เด็ด'], 寸:['cùn','หน่วยวัดความยาวของจีน'], 牛:['niú','วัว'], 巳:['sì','ลำดับที่หกของกิ่งดินจีน'], 户:['hù','ครัวเรือน'], 丙:['bǐng','ลำดับที่สามของก้านฟ้าจีน'],
  休假:['xiūjià','ลาพัก'], 假:['jià','วันลา (ในคำว่า 休假)'], 息:['xī','พัก · ลมหายใจ'], 好:['hǎo','ดี'],
  可:['kě','สามารถ'], 丁:['dīng','ลำดับที่สี่ในชุดก้านฟ้าของจีน'], 两:['liǎng','สอง'], 亡:['wáng','สูญเสีย · ตาย'],
  青:['qīng','เขียวอมฟ้า'], 者:['zhě','ผู้ที่…'], 也:['yě','ก็ · ด้วย'], 鸟:['niǎo','นก'],
  彐:['jì','ส่วนประกอบรูป 彐'], 小:['xiǎo','เล็ก'], 反:['fǎn','ตรงข้าม · กลับด้าน'],
  戋:['jiān','ส่วนประกอบบอกเสียงใน 钱'], 包:['bāo','ห่อ · กระเป๋า'], 艮:['gèn','ส่วนประกอบรูป 艮'],
  总:['zǒng','รวม'], 力:['lì','แรง'], 皮:['pí','ผิว · หนัง'], 毛:['máo','ขน'], 奇:['qí','แปลก']
};
const verbs={variant:'มีรูปแปรเป็น',part:'เป็นส่วนประกอบของ',word:'ใช้ในคำว่า',sound:'เป็นส่วนบอกเสียงใน'};
// These are phonetic components in the character, not pronunciation rules.
const phonetics={糖:'唐',粉:'分',菜:'采',病:'丙',房:'方',河:'可',打:'丁',忙:'亡',晴:'青',妈:'马',请:'青',饭:'反',钱:'戋',跑:'包',破:'皮',骑:'奇',被:'皮'};

export function buildNetwork(data,puzzles,{extraPieces={},extraEdges=[]}={}){
  const entries=new Map(Object.entries(data.nodes));
  for(const [term,[pinyin,thai]] of Object.entries(pieces)){
    if(!entries.has(term))entries.set(term,{pinyin,thai});
  }
  for(const [term,entry] of Object.entries(extraPieces))if(!entries.has(term))entries.set(term,entry);
  const edges=new Map(), neighbors=new Map();
  function connect(a,b,type){
    if(a===b || !entries.has(a) || !entries.has(b))return;
    const key=a+'/'+b;
    if(edges.has(key))return;
    const edge={a,b,type,label:a+' '+verbs[type]+' '+b};
    edges.set(key,edge);
    for(const term of [a,b]){
      if(!neighbors.has(term))neighbors.set(term,[]);
      neighbors.get(term).push(edge);
    }
  }
  // Link both sides of this everyday word, so the two routes meet at one node.
  connect('亻','休','part');connect('亻','假','part');
  connect('休','休假','word');connect('假','休假','word');
  for(const [result,parts] of Object.entries(puzzles)){
    if([...result].length!==1)continue;
    for(const component of parts.slice(0,2))connect(component,result,phonetics[result]===component?'sound':'part');
  }
  for(const group of Object.values(data.graph)){
    for(const path of group.paths){
      for(let i=1;i<path.length;i++){
        const [a,b]=path.slice(i-1,i+1);
        connect(a,b,entries.get(b)?.kind==='variant'?'variant':[...b].length>1?'word':'part');
      }
    }
  }
  for(const [a,b,type] of extraEdges)connect(a,b,type);
  for(const term of entries.keys()){
    if([...term].length>1)for(const character of term)connect(character,term,'word');
  }
  return {entries,edges,neighbors};
}

const batch=5;
const other=(edge,term)=>edge.a===term?edge.b:edge.a;

export function startNetwork(graph,term,saved){
  // Use world coordinates: once placed, a node keeps its position as the map grows.
  const points=new Map();
  for(const [word,pos] of saved?.points||[]){
    if(graph.neighbors.has(word) && Number.isFinite(pos?.x) && Number.isFinite(pos?.y))points.set(word,pos);
  }
  if(!points.has(term))points.set(term,{x:0,y:0});
  const state={points,term};
  if(!saved?.points?.length)expandNetwork(graph,state);
  return state;
}

export function expandNetwork(graph,state){
  const {term,points}=state, origin=points.get(term);
  const hidden=(graph.neighbors.get(term)||[]).map(e=>other(e,term)).filter(w=>!points.has(w)).slice(0,batch);
  for(const [index,w] of hidden.entries()){
    const adjacent=(graph.neighbors.get(w)||[]).map(e=>points.get(other(e,w))).filter(Boolean);
    const ideal=-Math.PI/2+2*Math.PI*index/hidden.length;
    let best,score=Infinity;
    for(let ring=1;!best;ring++){
      for(let i=0;i<24;i++){
        const angle=ideal+2*Math.PI*i/24;
        const x=Math.round(origin.x+ring*100*Math.cos(angle)),y=Math.round(origin.y+ring*91*Math.sin(angle));
        if([...points.values()].some(p=>Math.abs(p.x-x)<86 && Math.abs(p.y-y)<63))continue;
        const cost=adjacent.reduce((sum,p)=>sum+Math.hypot(p.x-x,p.y-y),0)+24*(1-Math.cos(angle-ideal));
        if(cost<score){score=cost;best={x,y}}
      }
    }
    points.set(w,best);
  }
}

export function renderNetwork(graph,state,esc){
  const {points,term}=state, edges=graph.neighbors.get(term)||[], entry=graph.entries.get(term);
  const positions=[...points.values()], margin=48;
  const minX=Math.min(...positions.map(p=>p.x))-margin,minY=Math.min(...positions.map(p=>p.y))-margin;
  const width=Math.max(...positions.map(p=>p.x))-minX+margin,height=Math.max(...positions.map(p=>p.y))-minY+margin;
  const connected=new Set(edges.map(e=>other(e,term)));
  const visible=edges.filter(e=>points.has(other(e,term))),remaining=edges.length-visible.length;
  const lines=[],activeLines=[];
  for(const e of graph.edges.values()){
    const a=points.get(e.a),b=points.get(e.b);
    if(!a||!b)continue;
    const active=e.a===term||e.b===term;
    const coords='x1="'+(a.x-minX)+'" y1="'+(a.y-minY)+'" x2="'+(b.x-minX)+'" y2="'+(b.y-minY)+'"';
    (active?activeLines:lines).push('<g class="net-edge '+e.type+(active?' active':'')+'"><line '+coords+'/><line class="hit" '+coords+' data-action="netEdge" data-key="'+esc(e.a+'/'+e.b)+'"/></g>');
  }
  const buttons=[...points].map(([w,p])=>{
    const n=graph.entries.get(w),active=w===term;
    return '<button class="net-node" data-action="netNode" data-term="'+esc(w)+'" data-near="'+connected.has(w)+'" aria-pressed="'+active+'" aria-label="'+esc(w+' '+n.pinyin+' '+n.thai)+'" style="left:'+(p.x-minX)+'px;top:'+(p.y-minY)+'px"><small lang="zh-Latn">'+esc(n.pinyin)+'</small><strong lang="zh-Hans">'+esc(w)+'</strong></button>';
  }).join('');
  const relations=visible.map(e=>'<button data-action="netNode" data-term="'+esc(other(e,term))+'">'+esc(e.label)+' <span aria-hidden="true">›</span></button>').join('');
  return '<section class="net" aria-label="เครือข่ายอักษร"><div class="net-tools"><button data-action="netSearch">ค้นจุดเริ่มต้น</button><button data-action="netCenter">กลับมาที่จุดที่เลือก</button></div>'
    +'<div class="net-port" tabindex="0" role="region" aria-label="พื้นที่เลื่อนเครือข่าย แตะจุดเพื่อสำรวจหรือแตะเส้นเพื่อดูความสัมพันธ์"><div class="net-space"><div class="net-world" data-left="'+minX+'" data-top="'+minY+'" style="width:'+width+'px;height:'+height+'px"><svg width="'+width+'" height="'+height+'" aria-hidden="true">'+lines.concat(activeLines).join('')+'</svg>'+buttons+'</div></div></div>'
    +'<p class="net-hint">แตะจุดเพื่อสำรวจต่อ · แตะเส้นเพื่อดูความสัมพันธ์</p><div class="net-info"><div class="net-heading"><strong lang="zh-Hans">'+esc(term)+'</strong><span lang="zh-Latn">'+esc(entry.pinyin)+'</span><b>'+esc(entry.thai)+'</b></div><p class="net-message" role="status">'+esc(state.edgeLabel||'')+'</p><div class="net-links" aria-label="ความสัมพันธ์ของจุดที่เลือก">'+relations+'</div>'
    +(remaining?'<button class="net-more" data-action="netMore">แสดงอีก '+Math.min(batch,remaining)+' ความสัมพันธ์</button>':'')+'</div></section>';
}
