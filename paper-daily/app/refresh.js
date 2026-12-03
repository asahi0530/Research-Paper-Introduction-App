const refreshing=new Set();
async function refreshPaper(id){
 if(busy||refreshing.size)return;const old=paper(id),slot=state.today.indexOf(id);if(!old||slot<0)return;
 refreshing.add(id);closeAudio();render();if(current===id&&$('#reader').open)showReader(id);let nextId='';
 try{
  const result=await api('/api/replace-paper',{category:old.category,exclude:[...new Set([...state.history,...state.papers.map(p=>p.id)])],excludeTitles:state.papers.map(p=>p.title),includePreprints:state.settings.includePreprints,recentFoundation:state.settings.recentFoundation,researchKeywords:state.ownPapers.flatMap(p=>p.keywords).slice(0,12)});
  const next=result.papers?.find(p=>p.category===old.category&&p.id!==id&&!state.papers.some(x=>x.id===p.id||x.title.toLowerCase()===p.title.toLowerCase()));
  if(!next)throw Error(result.warnings?.join(' ')||'条件に合う別の論文が見つかりませんでした。元の論文を残しています。');
  if(state.today[slot]!==id)throw Error('表示中の論文が変わったため更新を中止しました。');
  const previous=structuredClone(state);state.papers.push(next);state.today[slot]=next.id;state.history=[...new Set([...state.history,id,next.id])];state.warnings=result.warnings||[];
  if(!persist()){state=previous;throw Error('保存できなかったため、元の論文を残しました。');}
  nextId=next.id;refreshing.add(nextId);if(current===id&&$('#reader').open){showReader(nextId);$('#reader').scrollTop=0;}render();toast(names[old.category]+'の論文を更新しました。');
  if(apiKey)await generate(next.id,'',false);
 }catch(e){toast(e.message);}finally{refreshing.delete(id);if(nextId)refreshing.delete(nextId);render();if($('#reader').open&&(current===id||current===nextId))showReader(current);}
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b?.dataset.refresh)refreshPaper(b.dataset.refresh);});
