import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadVocabulary,mergeVocabulary} from '../dist/vocabulary.js';

test('sync reads past the API row cap and retries a concurrent import',async t=>{
  const all=Array.from({length:1203},(_,i)=>({hanzi:String.fromCodePoint(0x4e00+i)}));
  let changes=0, scans=0;
  t.mock.method(globalThis,'fetch',async url=>{
    const u=new URL(url);
    if(u.pathname.endsWith('/vocabulary_revision'))return Response.json([{revision:++changes===1?1:2}]);
    const after=u.searchParams.get('hanzi')?.slice(3)||'';
    if(!after)scans++;
    return Response.json(all.filter(x=>x.hanzi>after).slice(0,200));
  });
  assert.deepEqual(await loadVocabulary('https://example.org','test'),all);
  assert.equal(scans,2);
});

test('one import builds shared word links, visual components and new root categories',()=>{
  const data={roots:{人:{kangxi:9}},nodes:{人:{},亻:{kind:'variant'},休:{}},graph:{人:{words:[],paths:[['人','亻','休']]}}};
  const atlas={pieces:{},examples:{}},puzzles={};
  const card=(hanzi,pinyin,thai,fields={})=>({hanzi,pinyin,thai,...fields});
  const rows=[card('住','zhù','พักอาศัย'),card('大人','dàrén','ผู้ใหญ่'),card('大','dà','ใหญ่',{kangxi:37,strokes:3})];
  const graph=mergeVocabulary(data,atlas,puzzles,rows,{住:['zhù','亻主'],主:['zhǔ','']});
  assert.deepEqual(data.graph.人.words,['大人']);
  assert.deepEqual(data.graph.大.words,['大人']);
  assert.deepEqual(data.graph.人.paths.at(-1),['人','亻','住']);
  assert.deepEqual(puzzles.住.slice(0,2),['亻','主']);
  assert(graph.extraEdges.some(([a,b])=>a==='主'&&b==='住'));
  assert.equal(data.nodes.住.deviceAudio,true);
});
