import {applicationEvidence,applicationSearchQueries} from './application.js';
// Publication evidence is venue-level metadata, not an assertion of individual review history.
const venueRules=[
 /^Engineering Applications of Artificial Intelligence$/i,
 /^Journal of Biomedical Informatics$/i,
 /^Advanced Engineering Informatics$/i,
 /^ACM Computing Surveys(?:\s*\(CSUR\))?$/i,
 /^IEEE Transactions on Knowledge and Data Engineering$/i,
 /^Semantic Web(?: Journal)?$/i,
 /^Journal of Web Semantics$/i,
 /^Data & Knowledge Engineering$/i,
 /^Artificial Intelligence$/i,
 /^Knowledge-Based Systems$/i,
 /^Information Sciences$/i,
 /^Expert Systems with Applications$/i,
 /^Transactions of the Association for Computational Linguistics$/i,
 /^Proceedings of the VLDB Endowment$/i,
 /^Proceedings of .*?(?:International Semantic Web Conference|International Joint Conference on Artificial Intelligence|AAAI Conference on Artificial Intelligence|International Conference on Machine Learning|Association for Computational Linguistics|Empirical Methods in Natural Language Processing|Knowledge Discovery (?:and|&) Data Mining|Information and Knowledge Management|Web Conference|World Wide Web)/i,
 /^Advances in Neural Information Processing Systems(?:\s+\d+)?$/i,
 /^The Semantic Web\s*[-–—:]\s*(?:ISWC|ESWC)\s*\d{4}/i,
];
const nonResearch=/\b(editorial|preface|foreword|keynote|invited talk|panel discussion|book review|erratum|corrigendum|retraction|workshop|companion|demonstration|demo track|tutorial)\b/i;
const text=s=>typeof s==='string'?s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#\d+;/g,' ').replace(/\s+/g,' ').trim():'';
export function titleKey(s){return text(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');}
export function publicationDate(item,now=new Date()){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(now);
 const entries=['published-online','published-print','published','issued'].map(key=>item[key]?.['date-parts']?.[0]).filter(Array.isArray).map(parts=>{
  const [year,month=1,day=1]=parts;
  if(!Number.isInteger(year)||year<1900||year>9999||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||day<1||day>31)return null;
  const date=[year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
  if(new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>today)return null;
  return{date,datePrecision:parts.length>=3?'day':parts.length===2?'month':'year'};
 }).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
 return entries[0]||null;
}
export function fromCrossref(item,rejections=null){
 const reject=reason=>{if(rejections)rejections[reason]=(rejections[reason]||0)+1;return null;};
 if(!item||!['journal-article','proceedings-article','book-chapter'].includes(item.type))return reject('articleType');
 const title=text(item.title?.[0]),venue=text(item['container-title']?.[0]),doi=typeof item.DOI==='string'?item.DOI.trim().toLowerCase():'';
 if(!title)return reject('missingTitle');
 if(nonResearch.test(title+' '+venue))return reject('nonResearch');
 if(!/^10\.\d{4,9}\/\S+$/.test(doi))return reject('missingDoi');
 if(!venueRules.some(r=>r.test(venue)))return reject('unconfirmedVenue');
 if(item.type==='book-chapter'&&!/^The Semantic Web\s*[-–—:]\s*(?:ISWC|ESWC)\s*\d{4}/i.test(venue))return reject('bookChapter');
 if(item.relation?.['is-preprint-of']||item.relation?.['is-retracted-by']||item['update-to']?.some(x=>/retract/i.test(x.type||'')))return reject('preprintOrRetraction');
 const published=publicationDate(item);if(!published)return reject('missingOrFutureDate');
 const year=published.date.slice(0,4);
 const url='https://doi.org/'+doi;
 return{id:'doi:'+doi,doi,title,abstract:text(item.abstract),authors:(item.author||[]).map(a=>[a.given,a.family].filter(Boolean).join(' ')).filter(Boolean).join(', '),year:String(year),url,source:venue,publicationType:item.type,publicationStatus:'venue-confirmed',publicationEvidence:{label:'査読付き掲載先の書誌情報',venue,doi,url,checkedAt:new Date().toISOString(),method:'Crossrefの論文種別・DOI・掲載先を照合。個々の論文の査読履歴は未確認。'},chapters:[],words:[],score:Number(item.score)||0,...published};
}
const categories=['general','research','foundation'];
const labels={general:'知識グラフの応用研究',research:'自身の研究関連',foundation:'知識グラフの基礎'};
const applicationDomain=/recommend(?:er|ation)|question.answer|health|medical|clinical|drug|biomed|financ|education|agricultur|manufactur|fraud|transport|e.commerce|retrieval|search|diagnos|supply.chain|cybersecurity|fake.news|fact.check|misinformation|disinformation/i;
export function categoryMatches(p,category,registered=[]){const title=p.title||'',content=title+' '+(p.abstract||'');if(category==='research')return registered.length?registered.some(k=>content.toLowerCase().includes(k.toLowerCase())):/entity alignment|relation extraction|information extraction|triple|knowledge graph alignment|semantic change/i.test(title);const kg=/knowledge graphs?|multi.relational|\bRDF\b|\bSPARQL\b|ontolog/i.test(content);if(!kg)return false;if(category==='general')return applicationEvidence(p).accepted;return !applicationDomain.test(title)&&(/survey|review|introduction|overview|embedding|representation|reasoning|ontolog|schema|construction|completion|\bRDF\b|\bSPARQL\b|link prediction/i.test(title)||titleKey(title)==='knowledgegraphs');}
export async function discover(body,{remote,parseFeed,singleCategory=null}){
 const counts=body.counts;
 if(!Array.isArray(counts)||counts.length!==3||counts.some(n=>!Number.isInteger(n)||n<0||n>3)||counts.reduce((a,b)=>a+b,0)!==(singleCategory?1:3)||(singleCategory&&(!categories.includes(singleCategory)||counts[categories.indexOf(singleCategory)]!==1)))throw Object.assign(Error('配分の合計を3本にしてください。'),{status:400});
 const excluded=new Set(Array.isArray(body.exclude)?body.exclude.slice(0,2000):[]),seenTitles=new Set(Array.isArray(body.excludeTitles)?body.excludeTitles.map(titleKey):[]),papers=[],warnings=[];
 const rotation=Math.floor((Date.now()+32400000)/86400000);
 const registered=researchTerms(body.researchKeywords);const research=registered.length?registered:['entity alignment','relation extraction','knowledge graph alignment','semantic change'];
 const fundamentals=['knowledge graph survey','knowledge graph embedding','knowledge representation reasoning','knowledge graph construction','RDF SPARQL'];
 const queryPlans={general:applicationSearchQueries(rotation),research:[research[rotation%research.length]],foundation:[fundamentals[rotation%fundamentals.length]]};
 const diagnostics={};
 for(const [i,category]of categories.entries()){
  if(!counts[i])continue;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
  const since=days=>new Date(Date.now()-days*86400000).toISOString().slice(0,10);
  const recentFirst=category!=='foundation'||body.recentFoundation!==false;
  const windows=recentFirst?[since(180),since(730),null]:[null];
  let candidates=[],failed=false;const deadline=Date.now()+18000;const stats={requests:0,returnedRecords:0,publicationEligible:0,categoryEligible:0,timeLimited:false,selected:0,rejections:{},failures:{}};diagnostics[category]=stats;
  for(const from of windows){
  for(const term of queryPlans[category]){
  if(Date.now()>=deadline){stats.timeLimited=true;break;}
  const requests=await Promise.allSettled(['journal-article','proceedings-article','book-chapter'].map(async type=>{
   const u=new URL('https://api.crossref.org/works');u.searchParams.set('query.bibliographic',term);u.searchParams.set('filter','type:'+type+',until-pub-date:'+today+(from?',from-pub-date:'+from:''));u.searchParams.set('rows','100');// Search relevance first within a recent date window; publication sorting upstream buries topical matches.
   u.searchParams.set('sort','relevance');u.searchParams.set('order','desc');
   stats.requests++;const r=await remote(u,{headers:{'User-Agent':'PaperDaily/2.0 (personal research reader)'},signal:AbortSignal.timeout(Math.max(1,Math.min(6000,deadline-Date.now())))});if(!r.ok)throw Object.assign(Error('Crossref HTTP'),{status:r.status});
   const data=await r.json();const items=data.message?.items||[];stats.returnedRecords+=items.length;const eligible=items.map(item=>fromCrossref(item,stats.rejections)).filter(Boolean);stats.publicationEligible+=eligible.length;return eligible;
  }));
  for(const result of requests){if(result.status!=='rejected')continue;failed=true;const reason=result.reason?.status?('HTTP '+result.reason.status):/Timeout|Abort/i.test(result.reason?.name||'')?'timeout':'network';stats.failures[reason]=(stats.failures[reason]||0)+1;}
  candidates.push(...requests.flatMap(r=>r.status==='fulfilled'?r.value:[]).filter(p=>!from||p.date>=from));
  }

  candidates=candidates.filter(p=>!excluded.has(p.id)&&!seenTitles.has(titleKey(p.title)));
  // Require relevant title/abstract evidence; metadata retrieval alone does not establish relevance.
  candidates=candidates.filter(p=>categoryMatches(p,category,registered));
  candidates=[...new Map(candidates.map(p=>[p.id,p])).values()];
  if(recentFirst)candidates.sort((a,b)=>b.date.localeCompare(a.date)||b.score-a.score);
  const titlesInBatch=new Set();candidates=candidates.filter(p=>{const key=titleKey(p.title);if(titlesInBatch.has(key))return false;titlesInBatch.add(key);return true;});
  stats.categoryEligible=candidates.length;if(candidates.length>=counts[i]||stats.timeLimited)break;
  }
  if(recentFirst)candidates.sort((a,b)=>b.date.localeCompare(a.date)||b.score-a.score);
  else if(candidates.length){const offset=rotation%candidates.length;candidates.push(...candidates.splice(0,offset));}
  const selected=[];for(const p of candidates){if(selected.length>=counts[i])break;if(excluded.has(p.id)||seenTitles.has(titleKey(p.title)))continue;selected.push({...p,category,...(category==='general'?{applicationTask:applicationEvidence(p).task,applicationBasis:'title-and-abstract-rules'}:{})});excluded.add(p.id);seenTitles.add(titleKey(p.title));}
  if(selected.length<counts[i]&&body.includePreprints===true){
   try{const u=new URL('https://export.arxiv.org/api/query');u.searchParams.set('search_query','ti:"'+queryPlans[category][0]+'"');u.searchParams.set('max_results','30');u.searchParams.set('sortBy','submittedDate');u.searchParams.set('sortOrder','descending');const r=await remote(u);if(!r.ok)throw Error();for(const p of parseFeed(await r.text())){if(selected.length>=counts[i])break;if(excluded.has(p.id)||seenTitles.has(titleKey(p.title))||!categoryMatches(p,category,registered))continue;selected.push({...p,category,publicationStatus:'unverified-preprint'});excluded.add(p.id);seenTitles.add(titleKey(p.title));}}catch{warnings.push(labels[category]+'：arXivの補充取得に失敗しました。');}
  }
  if(Object.keys(stats.failures).length)warnings.push(labels[category]+'：取得失敗の内訳 '+Object.entries(stats.failures).map(([reason,n])=>reason+' '+n+'回').join('、'));
  if(selected.length<counts[i]&&stats.returnedRecords>0&&stats.publicationEligible===0)warnings.push(labels[category]+'：掲載条件で除外した内訳 '+Object.entries(stats.rejections).map(([reason,n])=>({articleType:'論文種別',missingTitle:'題名なし',nonResearch:'研究論文以外',missingDoi:'DOIなし',unconfirmedVenue:'未確認の掲載先',bookChapter:'対象外の書籍章',preprintOrRetraction:'プレプリント・撤回',missingOrFutureDate:'公開日なし・未来日'}[reason]||reason)+' '+n+'件').join('、'));
  stats.selected=selected.length;papers.push(...selected);if(stats.timeLimited)warnings.push(labels[category]+'：通信時間の上限により検索を一部省略しました。');
  if(failed)warnings.push(labels[category]+'：Crossrefの一部の取得に失敗しました。');
  if(selected.length<counts[i]&&category==='general')warnings.push('応用研究の検索状況：取得延べ'+stats.returnedRecords+'件、掲載条件通過延べ'+stats.publicationEligible+'件、未紹介の応用候補'+stats.categoryEligible+'件。');
  if(selected.length<counts[i])warnings.push(labels[category]+'：条件に合う掲載論文が'+selected.length+'/'+counts[i]+'本でした。査読未確認の論文で自動補充はしません。');
 }
 papers.sort((a,b)=>['foundation','research','general'].indexOf(a.category)-['foundation','research','general'].indexOf(b.category));return{papers,warnings,diagnostics};
}

export async function replacePaper(body,deps){if(!categories.includes(body.category))throw Object.assign(Error('更新する論文のカテゴリが不正です。'),{status:400});return discover({...body,counts:categories.map(c=>c===body.category?1:0)},{...deps,singleCategory:body.category});}
