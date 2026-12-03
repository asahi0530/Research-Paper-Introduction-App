import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{accessIdentity} from '../worker/cloudflare.js';
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test-key',alg:'RS256',use:'sig'};
const env={ACCESS_TEAM_DOMAIN:'paper-test.cloudflareaccess.com',ACCESS_AUD:'expected-audience'};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
async function token(extra={},header={}){const h=encode({alg:'RS256',kid:jwk.kid,...header});const p=encode({iss:'https://'+env.ACCESS_TEAM_DOMAIN,aud:[env.ACCESS_AUD],sub:'account-a',exp:Math.floor(Date.now()/1000)+300,...extra});const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(h+'.'+p));return h+'.'+p+'.'+Buffer.from(sig).toString('base64url');}
const request=t=>new Request('https://paper.example/api/session',{headers:{'Cf-Access-Jwt-Assertion':t,'oai-authenticated-user-id':'forged-account'}});
const keys=async()=>new Response(JSON.stringify({keys:[jwk]}));
test('Access verifies real RSA signatures and derives account identity from signed subject',async()=>{assert.equal(await accessIdentity(request(await token()),env,keys),'https://paper-test.cloudflareaccess.com|account-a');});
test('Access rejects expired, wrong audience, wrong issuer, future and unsigned tokens',async()=>{
 for(const extra of [{exp:0},{aud:['another-app']},{iss:'https://attacker.example'},{nbf:Math.floor(Date.now()/1000)+300},{sub:''}])await assert.rejects(accessIdentity(request(await token(extra)),env,keys));
 await assert.rejects(accessIdentity(request(await token({},{alg:'none'})),env,keys));
 const original=await token();const [h,p,sig]=original.split('.');const claims=JSON.parse(Buffer.from(p,'base64url'));claims.sub='account-b';await assert.rejects(accessIdentity(request(h+'.'+encode(claims)+'.'+sig),env,keys));
});
test('public Cloudflare entry ignores forged identity headers and fails closed when not configured',async()=>{
 const forged=new Request('https://paper.example/api/state',{headers:{'oai-authenticated-user-id':'forged'}});
 assert.equal((await worker.fetch(forged,{})).status,503);assert.equal((await worker.fetch(forged,env)).status,401);
 assert.equal((await worker.fetch(new Request('https://paper.example/'),{})).status,503);
});
test('verified Cloudflare request passes signed identity to existing cloud storage API',async()=>{
 const response=await worker.fetch(request(await token()),{...env,DB:{},BUCKET:{}});const session=await response.json();assert.equal(session.signedIn,true);assert.equal(session.storageReady,true);assert.equal(session.userId,'https://paper-test.cloudflareaccess.com|account-a');
});
