import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applicationEvidence,applicationSearchQueries} from '../worker/application.js';
import worker from '../dist/server/index.js';
import {fromCrossref} from '../dist/server/index.js';

test('publication diagnostics identify unknown venues and do not reject research subtypes',()=>{
 const base={type:'journal-article',subtype:'research-article',DOI:'10.1234/diagnostic',title:['Knowledge Graph Recommendation'],'container-title':['Knowledge-Based Systems'],published:{'date-parts':[[2025,1,1]]}};
 assert.ok(fromCrossref(base));const counts={};assert.equal(fromCrossref({...base,'container-title':['Unknown Journal']},counts),null);assert.deepEqual(counts,{unconfirmedVenue:1});
});
test('relevance retrieval avoids a newest-first page containing only unrelated venues',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async url=>{
  const u=new URL(url);const relevant=u.searchParams.get('sort')==='relevance';
  return new Response(JSON.stringify({message:{items:[{type:'journal-article',DOI:'10.1234/recovered',title:[relevant?'Knowledge Graph Recommendation for Movies':'Unrelated new publication'],'container-title':[relevant?'Knowledge-Based Systems':'Unknown Journal'],published:{'date-parts':[[2025,1,1]]}}]}}));
 };try{const response=await worker.fetch(new Request('https://example.test/api/discover',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({counts:[3,0,0]})}));const data=await response.json();assert.equal(data.papers[0].doi,'10.1234/recovered');assert.ok(data.diagnostics.general.publicationEligible>0);}finally{globalThis.fetch=original;}
});
test('upstream HTTP status is exposed in bounded diagnostic counts',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>new Response('{}',{status:429});
 try{const response=await worker.fetch(new Request('https://example.test/api/discover',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({counts:[3,0,0]})}));const data=await response.json();assert.ok(data.diagnostics.general.failures['HTTP 429']>0);assert.ok(data.warnings.some(w=>w.includes('HTTP 429')));}finally{globalThis.fetch=original;}
});

test('application evidence includes concrete use in abstracts and new domains',()=>{
 for(const paper of [
  {title:'An intelligent maintenance platform',abstract:'We use a knowledge graph for fault detection in industrial equipment.'},
  {title:'Smart agricultural planning',abstract:'We use a knowledge graph to optimize irrigation schedules.'},
  {title:'Medical Diagnosis with Knowledge Graphs'},
 ])assert.equal(applicationEvidence(paper).accepted,true,JSON.stringify(paper));
});
test('application evidence excludes core methods, background-only use, reviews and no KG use',()=>{
 for(const paper of [
  {title:'Knowledge Graph Embeddings'},
  {title:'Knowledge Graph Embeddings',abstract:'Knowledge graphs support recommendation. We improve link prediction accuracy.'},
  {title:'A Survey of Knowledge Graph Recommendation'},
  {title:'Medical Diagnosis without graphs'},
  {title:'Medical diagnosis',abstract:'Our method works without using knowledge graphs.'},
 ])assert.equal(applicationEvidence(paper).accepted,false,JSON.stringify(paper));
});
test('search covers a broad query and distinct rotating application queries',()=>{
 for(let i=0;i<8;i++){const queries=applicationSearchQueries(i);assert.equal(queries[0],'knowledge graph');assert.equal(new Set(queries).size,3);}
});
test('secondary queries recover application papers and newer candidates win',async()=>{
 const queries=new Set();
 const original=globalThis.fetch;globalThis.fetch=async url=>{
  const u=new URL(url);const q=u.searchParams.get('query.bibliographic');queries.add(q);
  const targeted=q!=='knowledge graph';
  const items=u.searchParams.get('filter').startsWith('type:journal-article')?[{
   type:'journal-article',DOI:targeted?'10.1234/new':'10.1234/old',title:[targeted?'Industrial maintenance':'Knowledge Graph Recommendation'],
   abstract:targeted?'We use a knowledge graph for fault detection in industrial equipment.':'',
   'container-title':['Engineering Applications of Artificial Intelligence'],published:{'date-parts':[[2026,targeted?11:10,1]]},
  }]:[];
  return new Response(JSON.stringify({message:{items}}));
 };let result;try{const response=await worker.fetch(new Request('https://example.test/api/discover',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({counts:[3,0,0]})}));result=await response.json();}finally{globalThis.fetch=original;}
 assert.equal(queries.size,3);assert.equal(result.papers.length,2);assert.equal(result.papers[0].doi,'10.1234/new');
 assert.equal(result.papers[0].applicationTask,'fault detection');assert.equal(result.diagnostics.general.selected,2);
});
