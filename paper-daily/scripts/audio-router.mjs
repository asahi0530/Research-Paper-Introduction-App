import worker,{bundledPronunciation}from'../dist/server/index.js';
import{synthesizeLocally,validSpeechWord}from'./local-audio.mjs';
export async function handleLocalRequest(request){
 const u=new URL(request.url);
 if(request.method==='GET'&&u.pathname==='/api/pronunciation'){
  const word=u.searchParams.get('word');if(!validSpeechWord(word))return new Response('Invalid word',{status:400});
  const bundled=bundledPronunciation(word);if(bundled)return bundled;
  try{const audio=await synthesizeLocally(word);return new Response(audio,{headers:{'Content-Type':'audio/wav','Cache-Control':'private, max-age=86400','X-Pronunciation-Source':'windows-english','X-Content-Type-Options':'nosniff'}});}catch{/* Dictionary and device voice remain available if Windows has no English voice. */}
 }
 return worker.fetch(request);
}
