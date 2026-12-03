const cloudHeaders={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const cloudJson=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:cloudHeaders});
const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>value&&Object.hasOwn(value,k)).map(k=>[k,value[k]]));
export function cleanCloudState(input){
 if(!input||input.version!==1||!input.settings||!Array.isArray(input.papers))throw Error('保存データの形式が不正です。');
 const v=pick(input,['version','categoryRevision','day','saved','read','history','today','warnings']);
 for(const key of ['saved','read','history','today','warnings']){if(!Array.isArray(v[key])||v[key].length>10000||v[key].some(x=>typeof x!=='string'))throw Error('保存データの一覧が不正です。');}
 v.settings=pick(input.settings,['counts','model','includePreprints','recentFoundation','lang','rate']);
 if(!Array.isArray(v.settings.counts)||v.settings.counts.length!==3||v.settings.counts.some(n=>!Number.isInteger(n)||n<0||n>3)||v.settings.counts.reduce((a,b)=>a+b,0)!==3)throw Error('論文の配分を確認してください。');
 if(!['gpt-6.1-sol','gpt-6-luna','gpt-6-sol','gpt-5.6-terra','gpt-5.6-luna'].includes(v.settings.model))throw Error('生成モデルを確認してください。');
 if(input.papers.length>5000)throw Error('保存する論文が多すぎます。');
 const words=value=>(Array.isArray(value)?value:[]).slice(0,10000).filter(w=>w&&typeof w.word==='string'&&typeof w.meaning==='string').map(w=>pick(w,['word','meaning','ipa','example','paperId','learned']));
 v.papers=input.papers.filter(p=>p&&typeof p.id==='string'&&typeof p.title==='string'&&typeof p.abstract==='string').map(p=>({...pick(p,['id','arxivId','doi','category','title','authors','year','source','url','abstract','summary','connection','coverage','publicationType','publicationStatus','date','datePrecision','generatedAt','model','truncated','applicationTask','applicationBasis']),chapters:(Array.isArray(p.chapters)?p.chapters:[]).filter(c=>c&&typeof c.title==='string'&&typeof c.body==='string').map(c=>pick(c,['title','body'])),words:words(p.words),...(p.publicationEvidence?{publicationEvidence:pick(p.publicationEvidence,['label','venue','doi','url','checkedAt','method'])}:{})}));
 v.ownPapers=(Array.isArray(input.ownPapers)?input.ownPapers:[]).filter(p=>p&&typeof p.id==='string'&&typeof p.title==='string'&&typeof p.summary==='string').map(p=>({...pick(p,['id','title','summary','fileName','createdAt']),keywords:(Array.isArray(p.keywords)?p.keywords:[]).filter(k=>typeof k==='string').slice(0,12)}));
 v.words=words(input.words);return v;
}
export async function cloudApi(req,env={}){
 const u=new URL(req.url),uid=req.headers.get('oai-authenticated-user-id'),configured=!!env.DB&&!!env.BUCKET;
 if(u.pathname==='/api/session')return cloudJson({cloud:!!uid||!!env.DB||!!env.BUCKET,signedIn:!!uid,storageReady:configured,userId:uid||null});
 if(!uid)return cloudJson({error:'ログインが必要です。'},401);
 if(!configured)return cloudJson({error:'クラウド保存先が設定されていません。公開設定を確認してください。'},503);
 if(req.method!=='GET'&&req.headers.get('Origin')!==u.origin)return cloudJson({error:'許可されていないリクエストです。'},403);
 if(u.pathname==='/api/state'){
  if(req.method==='GET'){const row=await env.DB.prepare('SELECT revision, payload, updated_at FROM cloud_state WHERE user_id = ?').bind(uid).first();return cloudJson(row?{revision:row.revision,state:JSON.parse(row.payload),updatedAt:row.updated_at}:{revision:0,state:null});}
  if(req.method!=='PUT')return cloudJson({error:'Method not allowed'},405);
  if(!req.headers.get('Content-Type')?.includes('application/json'))return cloudJson({error:'JSON形式で送信してください。'},415);
  const raw=await req.text();if(raw.length>4000000)return cloudJson({error:'保存データが大きすぎます。バックアップを保存してください。'},413);
  let body,state;try{body=JSON.parse(raw);state=cleanCloudState(body.state);}catch{return cloudJson({error:'保存データを確認してください。'},400);}
  if(!Number.isSafeInteger(body.revision)||body.revision<0)return cloudJson({error:'保存バージョンが不正です。'},400);
  const updatedAt=new Date().toISOString(),payload=JSON.stringify(state);
  const row=body.revision===0?await env.DB.prepare('INSERT INTO cloud_state (user_id, revision, payload, updated_at) VALUES (?, 1, ?, ?) ON CONFLICT(user_id) DO NOTHING RETURNING revision').bind(uid,payload,updatedAt).first():await env.DB.prepare('UPDATE cloud_state SET payload = ?, revision = revision + 1, updated_at = ? WHERE user_id = ? AND revision = ? RETURNING revision').bind(payload,updatedAt,uid,body.revision).first();
  if(!row)return cloudJson({error:'別の端末で更新されています。この端末の変更は残しています。クラウドの内容を確認してください。'},409);
  return cloudJson({revision:row.revision,updatedAt});
 }
 if(u.pathname.startsWith('/api/files/')){
  const id=decodeURIComponent(u.pathname.slice('/api/files/'.length));if(!/^own:[a-zA-Z0-9-]{1,80}$/.test(id))return cloudJson({error:'ファイルIDが不正です。'},400);
  const key='research/'+encodeURIComponent(uid)+'/'+id;
  if(req.method==='GET'){const file=await env.BUCKET.get(key);if(!file)return cloudJson({error:'このアカウントの原本が見つかりません。旧版から移行した場合は元ファイルを再登録してください。'},404);return new Response(file.body,{headers:{'Content-Type':file.customMetadata?.mime||'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.customMetadata?.name||'research.pdf'),'X-File-Name':encodeURIComponent(file.customMetadata?.name||'research.pdf'),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
  if(req.method==='DELETE'){const saved=await env.DB.prepare('SELECT revision, payload, updated_at FROM cloud_state WHERE user_id = ?').bind(uid).first();if(saved&&JSON.parse(saved.payload).ownPapers?.some(p=>p.id===id))return cloudJson({error:'原本を参照する登録内容が残っているため、削除を保留します。'},409);await env.BUCKET.delete(key);return cloudJson({ok:true});}
  if(req.method==='PUT'){
   let name;try{name=decodeURIComponent(req.headers.get('X-File-Name')||'');}catch{return cloudJson({error:'ファイル名が不正です。'},400);}
   name=name.replace(/[\/\\\x00-\x1f]/g,'_').slice(0,250);if(!/\.(pdf|txt|md)$/i.test(name))return cloudJson({error:'PDF・TXT・MDのみ保存できます。'},400);
   if(Number(req.headers.get('Content-Length'))>10485760)return cloudJson({error:'10MB以下のファイルを選択してください。'},413);
   const data=await req.arrayBuffer();if(!data.byteLength||data.byteLength>10485760)return cloudJson({error:'10MB以下のファイルを選択してください。'},413);
   const isPdf=/\.pdf$/i.test(name);if(isPdf&&new TextDecoder().decode(new Uint8Array(data).slice(0,5))!=='%PDF-')return cloudJson({error:'PDFの形式を確認してください。'},400);
   const mime=isPdf?'application/pdf':'text/plain; charset=utf-8';await env.BUCKET.put(key,data,{customMetadata:{name,mime}});return cloudJson({ok:true});
  }
  return cloudJson({error:'Method not allowed'},405);
 }
 return cloudJson({error:'Not found'},404);
}
