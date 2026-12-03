import AUDIO_BANK from '../assets/pronunciations.json';
export function bundledPronunciation(word){const key=typeof word==='string'?word.trim().toLowerCase():'';const value=Object.hasOwn(AUDIO_BANK.audio,key)?AUDIO_BANK.audio[key]:null;if(!value)return null;const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));return new Response(bytes,{headers:{'Content-Type':'audio/wav','Cache-Control':'private, max-age=86400','X-Pronunciation-Source':'bundled-english','X-Content-Type-Options':'nosniff'}});}
export function approvedAudioUrl(value){
 try{const u=new URL(value.startsWith('//')?'https:'+value:value);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return null;
 if(u.hostname==='api.dictionaryapi.dev'&&u.pathname.startsWith('/media/pronunciations/en/')&&u.pathname.endsWith('.mp3'))return u.href;
 if(u.hostname==='ssl.gstatic.com'&&u.pathname.startsWith('/dictionary/static/sounds/')&&u.pathname.endsWith('.mp3'))return u.href;
 return null;}catch{return null;}
}
export async function pronunciation(word,remote){
 if(typeof word!=='string'||! /^[a-zA-Z][a-zA-Z' -]{0,79}$/.test(word))return new Response('Unsupported word',{status:400});
 const bundled=bundledPronunciation(word);if(bundled)return bundled;
 const r=await remote('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word.toLowerCase()),{redirect:'error'});
 if(!r.ok)return new Response('Pronunciation unavailable',{status:404});const data=await r.json();
 const candidates=Array.isArray(data)?data.flatMap(x=>Array.isArray(x.phonetics)?x.phonetics:[]).map(x=>approvedAudioUrl(x.audio||'')).filter(Boolean):[];
 for(const url of [...new Set(candidates)].slice(0,3)){
  try{const audio=await remote(url,{redirect:'error'});if(!audio.ok||!/^audio\//i.test(audio.headers.get('Content-Type')||''))continue;
  if(Number(audio.headers.get('Content-Length'))>3000000)continue;const bytes=await audio.arrayBuffer();if(bytes.byteLength>3000000||!bytes.byteLength)continue;
  return new Response(bytes,{headers:{'Content-Type':'audio/mpeg','Cache-Control':'private, max-age=86400','X-Pronunciation-Source':'dictionary','X-Content-Type-Options':'nosniff'}});}catch{}
 }
 return new Response('Pronunciation unavailable; use device voice or dictionary.',{status:404});
}
