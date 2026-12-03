// Bounded, explainable metadata heuristics. This is not a full-text or LLM judgment.
const explicitGraph=/\bknowledge[-\s]+graphs?\b/i;
const reviewTitle=/\b(survey|review|overview)\b/i;
const coreTitle=/knowledge[-\s]+graph[-\s]+(?:embedding|completion|representation|construction|reasoning)|multi[-\s]relational.*embedding|\blink prediction\b/i;
const downstreamTask=/recommend(?:er systems?|ation(?: systems?)?)|question[-\s]+answering|(?:medical |clinical |fault |disease )?diagnos(?:is|tic|tics)|drug (?:discovery|repurposing)|(?:fraud|anomaly|fault|defect|intrusion|misinformation|disinformation|fake[-\s]news) detection|fact[-\s]checking|information retrieval|document (?:retrieval|search)|(?:traffic|demand|risk|price|weather|flood) (?:prediction|forecasting)|decision support|compliance checking|supply[-\s]chain (?:management|planning)|educational (?:recommendation|assessment)|learning analytics/i;
const goal=/\b(?:to|for)\s+(?:improv\w*|enhanc\w*|predict\w*|detect\w*|diagnos\w*|recommend\w*|answer\w*|retriev\w*|classif\w*|identif\w*|rank\w*|optimi[sz]\w*|forecast\w*|monitor\w*|plan\w*|schedul\w*|assess\w*|support\w*)\s+([^.!?;]{3,120})/i;
const graphTask=/\b(?:knowledge[-\s]+graphs?|this graph|the graph|our graph)\b[^.!?]{0,180}\b(?:to|for|support|enable|improve|enhance|assist)\b/i;
const authorUse=/\b(?:we|our (?:method|approach|system|framework|model)|the proposed (?:method|approach|system|framework|model))\b[^.!?]{0,100}\b(?:us\w*|utili[sz]\w*|appl\w*|leverag\w*|incorporat\w*|integrat\w*|employ\w*|exploit\w*|develop\w*|construct\w*)\b[^.!?]{0,120}\bknowledge[-\s]+graphs?\b/i;
const negativeUse=/\b(?:without (?:using |any |a )?|(?:do|does) not (?:use|employ|utilize|utilise) (?:a |any )?)knowledge[-\s]+graphs?\b/i;
const coreObject=/\b(?:knowledge[-\s]+graph (?:completion|construction|embedding|reasoning)|link prediction|triple (?:prediction|extraction)|entity alignment)\b/i;
function goalTask(sentence){const match=sentence.match(goal);if(!match)return null;const object=match[1].replace(/\b(?:using|with|via)\b[\s\S]*/i,'').trim();const meaningful=object.toLowerCase().replace(/\b(?:a|an|the|our|their|this|that|of|and|for|in|on|its|model|models|method|methods|performance|accuracy|efficiency|quality|results?|knowledge|graph|graphs)\b/g,' ').match(/[a-z]{3,}/g)||[];if(meaningful.length<2||coreObject.test(object))return null;return match[0].trim().slice(0,160);}
export function applicationEvidence(p){
 const title=String(p?.title||''),abstract=String(p?.abstract||''),content=title+'. '+abstract;
 const reject=reason=>({accepted:false,reason,task:''});
 if(!explicitGraph.test(content))return reject('no-explicit-knowledge-graph');
 if(reviewTitle.test(title))return reject('survey-or-review');
 if(negativeUse.test(abstract))return reject('explicitly-without-knowledge-graph');
 const titleTask=title.match(downstreamTask)?.[0]||goalTask(title);
 if(titleTask)return{accepted:true,reason:'concrete-task-in-title',task:titleTask,basis:'title-and-abstract-rules'};
 for(const sentence of abstract.split(/(?<=[.!?])\s+/)){
  const knownTask=sentence.match(downstreamTask)?.[0],concreteGoal=goalTask(sentence);
  if(!knownTask&&!concreteGoal)continue;
  const directUse=authorUse.test(sentence)||graphTask.test(sentence);
  if(!directUse)continue;
  // A generic core-method paper mentioning applications only as background is insufficient.
  if(coreTitle.test(title)&&!authorUse.test(sentence))continue;
  return{accepted:true,reason:'knowledge-graph-used-for-task-in-abstract',task:knownTask||concreteGoal,basis:'title-and-abstract-rules'};
 }
 return reject('no-concrete-downstream-use-evidence');
}
export function applicationSearchQueries(rotation=0){const domains=['knowledge graph recommendation','knowledge graph question answering','knowledge graph clinical diagnosis','knowledge graph fault detection','knowledge graph fraud detection','knowledge graph education','knowledge graph agriculture','knowledge graph information retrieval'];const i=((rotation%domains.length)+domains.length)%domains.length;return['knowledge graph',domains[i],domains[(i+1)%domains.length]];}
