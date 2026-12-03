// Public Cloudflare entry point. Never trust identity headers supplied by a client.
import app from '../dist/server/index.js';
const keyCache=new Map();
function decodePart(part){return Uint8Array.from(atob(part.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}
function parsePart(part){return JSON.parse(new TextDecoder().decode(decodePart(part)));}
export async function accessIdentity(req,env,fetchKeys=fetch){
 const domain=String(env.ACCESS_TEAM_DOMAIN||'').trim().toLowerCase();
 const audience=String(env.ACCESS_AUD||'').trim();
 if(!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.cloudflareaccess\.com$/.test(domain)||!audience)throw Object.assign(Error('Access configuration missing'),{status:503});
 const token=req.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>20000)throw Error('Authentication required');
 const parts=token.split('.');if(parts.length!==3)throw Error('Invalid token');
 const header=parsePart(parts[0]),claims=parsePart(parts[1]);
 const now=Math.floor(Date.now()/1000),issuer='https://'+domain;
 if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid||header.crit||claims.iss!==issuer||!Number.isFinite(claims.exp)||claims.exp<=now||claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>256||!(Array.isArray(claims.aud)?claims.aud:[claims.aud]).includes(audience))throw Error('Invalid token claims');
 let cached=keyCache.get(domain);
 if(!cached||cached.until<Date.now()||!cached.keys.some(k=>k.kid===header.kid)){
  const response=await fetchKeys(issuer+'/cdn-cgi/access/certs',{redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('Signing keys unavailable');
  const body=await response.json();if(!Array.isArray(body.keys)||body.keys.length>20)throw Error('Invalid keys');
  cached={keys:body.keys,until:Date.now()+300000};if(keyCache.size>20)keyCache.clear();keyCache.set(domain,cached);
 }
 const jwk=cached.keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));if(!jwk)throw Error('Unknown signing key');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decodePart(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error('Invalid signature');
 return issuer+'|'+claims.sub;
}
export default{async fetch(req,env){
 const path=new URL(req.url).pathname;
 if(path==='/api/health')return new Response(JSON.stringify({ok:true,app:'paper-daily',version:'0.9.0',deployment:'cloudflare'}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 let uid;try{uid=await accessIdentity(req,env);}catch(error){
  const status=error.status===503?503:401;
  const message=status===503?'Cloudflare Accessの設定が必要です。公開手順に従ってACCESS_TEAM_DOMAINとACCESS_AUDを設定してください。':'ログインを確認できません。Cloudflare AccessでこのURLを保護し、許可されたメールアドレスでログインしてから再読み込みしてください。';
  return new Response(path.startsWith('/api/')?JSON.stringify({error:message}):'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>論文発信くん</title><body><main style="max-width:40rem;margin:3rem auto;padding:1rem;font-family:sans-serif"><h1>論文発信くん</h1><p>'+message+'</p></main></body></html>',{status,headers:{'Content-Type':path.startsWith('/api/')?'application/json; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 const headers=new Headers(req.headers);headers.delete('oai-authenticated-user-id');headers.set('oai-authenticated-user-id',uid);
 return app.fetch(new Request(req,{headers}),env);
}};
