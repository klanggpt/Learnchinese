// The revision changes transactionally with the rows. Never cache a mixed snapshot.
async function cacheStore(){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('learnchinese.vocabulary',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('snapshots');
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
}
function cache(db,key,value){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('snapshots',value?'readwrite':'readonly');
    const store=tx.objectStore('snapshots');
    const req=value?store.put(value,key):store.get(key);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
    tx.onerror=()=>reject(tx.error);
  });
}
export async function loadVocabulary(endpoint,key){
  const headers={apikey:key};
  const get=async resource=>{
    const r=await fetch(endpoint+'/rest/v1/'+resource,{headers,cache:'no-store',signal:AbortSignal.timeout(6000)});
    if(!r.ok)throw Error('Vocabulary '+r.status);
    return r.json();
  };
  const current=async()=>{
    const [state]=await get('vocabulary_revision?select=revision&id=eq.true');
    return state.revision;
  };
  let db,saved;
  try{
    try{db=await cacheStore();saved=await cache(db,endpoint)}catch{/* private browsing */}
    let revision=await current();
    if(saved?.revision===revision)return saved.rows;
    for(let attempt=0;attempt<2;attempt++){
      const rows=[];
      let after='';
      while(true){
        const params=new URLSearchParams({select:'*',order:'hanzi.asc',limit:'500'});
        if(after)params.set('hanzi','gt.'+after);
        const page=await get('vocabulary?'+params);
        if(!page.length)break;
        rows.push(...page);after=page.at(-1).hanzi;
      }
      const latest=await current();
      if(latest===revision){
        if(db)try{await cache(db,endpoint,{revision,rows})}catch{/* storage quota */}
        return rows;
      }
      revision=latest;
    }
  }catch{/* Offline users can still study their last complete catalog. */}
  finally{db?.close()}
  return saved?.rows||[];
}

export function mergeVocabulary(data,atlas,puzzles,rows,index){
  const bundled=new Set(Object.keys(data.nodes));
  const addedRoots=new Set(),numbers=new Set(Object.values(data.roots).map(r=>r.kangxi));
  for(const {hanzi,kangxi,strokes,thai} of rows){
    if(kangxi && !numbers.has(kangxi)){
      data.roots[hanzi]={traditional:hanzi,kangxi,strokes,thai};
      data.graph[hanzi]={words:[],paths:[]};numbers.add(kangxi);addedRoots.add(hanzi);
    }
  }
  const variants=new Map();
  const newWords=new Map();
  for(const [root,g] of Object.entries(data.graph)){
    variants.set(root,[root]);
    newWords.set(root,new Set(g.words));
    for(const [,v] of g.paths)if(data.nodes[v]?.kind==='variant')variants.set(v,[root,v]);
  }
  const extraPieces={},extraEdges=[];
  const roots=Object.keys(data.roots);
  for(const row of rows){
    const w=row.hanzi,old=data.nodes[w];
    data.nodes[w]={...old,pinyin:row.pinyin,thai:row.thai,note:row.note??'',
      example:row.example??'',translation:row.translation??'',
      live:!old,deviceAudio:!old,audioUrl:row.audio_url};
    if(row.example && row.example_pinyin)atlas.examples[row.example]=row.example_pinyin;
  }
  for(const row of rows){
    const w=row.hanzi,chars=[...w],single=chars.length===1;
    // Preserve the hand-authored course relationships unless a replacement is provided.
    if(bundled.has(w) && !row.components)continue;
    const parts=single?[...(row.components??index[w]?.[1]??'')]:chars;
    for(const c of new Set(parts)){
      if(c==='?' || c===w)continue;
      const py=data.nodes[c]?.pinyin||atlas.pieces[c]||index[c]?.[0];
      if(py && !data.nodes[c]){
        atlas.pieces[c]??=py;
        extraPieces[c]={pinyin:py,thai:single?'ส่วนประกอบอักษร':'อักษรในคำ'};
      }
      if(single){
        extraEdges.push([c,w,'part']);
        const prefix=variants.get(c);
        if(prefix && !prefix.includes(w)){
          const paths=data.graph[prefix[0]].paths;
          if(!paths.some(p=>prefix.every((v,i)=>p[i]===v)&&p[prefix.length]===w))paths.push([...prefix,w]);
        }
      }else if(newWords.has(c))newWords.get(c).add(w);
    }
    if(parts.length===2 && !parts.includes('?') && !puzzles[w]){
      const others=roots.filter(x=>x!==w && !parts.includes(x)).slice(0,2);
      puzzles[w]=[...parts,w+' แปลว่า '+row.thai,...others];
    }
  }
  for(const root of addedRoots){
    for(const w of Object.keys(data.nodes))if([...w].length>1 && w.includes(root))newWords.get(root).add(w);
  }
  for(const [root,terms] of newWords)data.graph[root].words=[...terms];
  return {extraPieces,extraEdges};
}
