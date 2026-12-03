let activeUtterance=null,voiceStartTimer=null,activeAudioUrl=null,audioRequestId=0;
function audioPanel(){let panel=$('#pronunciationPanel');if(!panel){panel=document.createElement('section');panel.id='pronunciationPanel';panel.className='pronunciation-panel';panel.setAttribute('aria-label','発音プレーヤー');}const parent=$('#reader').open?$('#readerBody'):document.body;if(panel.parentElement!==parent)parent.append(panel);return panel;}
async function playPronunciation(word){
 $('#pronunciationAudio')?.pause();const panel=audioPanel();panel.innerHTML='<div class="sectionhead"><strong>'+esc(word)+'</strong><button class="btn small" id="closeAudio">閉じる</button></div><audio id="pronunciationAudio" controls preload="auto" aria-label="'+esc(word)+'の発音"></audio><p id="audioStatus" role="status">英語音声を読み込んでいます…</p><div class="wordactions"><button class="btn small" data-device-speak="'+esc(word)+'">端末の英語音声で読む</button><a target="_blank" rel="noopener noreferrer" href="https://dictionary.cambridge.org/dictionary/english/'+encodeURIComponent(word.toLowerCase().replace(/\s+/g,'-'))+'">辞書で確認</a></div><p class="audio-credit">同梱の英語合成音声を優先。利用できない場合は<a href="https://dictionaryapi.dev/" target="_blank" rel="noopener noreferrer">辞書音声</a>を試します。生成AIのAPIキーは使用しません。</p>';
 const audio=$('#pronunciationAudio');audio.volume=1;audio.muted=false;audio.hidden=true;const requestId=++audioRequestId;
 if(activeAudioUrl){URL.revokeObjectURL(activeAudioUrl);activeAudioUrl=null;}
 const status=$('#audioStatus');audio.onplaying=()=>status.textContent='再生中です。聞こえない場合は端末の音量とブラウザーのミュートをご確認ください。';
 audio.onended=()=>status.textContent='再生が終了しました。再生ボタンでもう一度聴けます。';
 audio.onerror=()=>status.textContent='音声ファイルを再生できません。ブラウザーの再生ボタンか、下の端末音声をお試しください。';
 status.textContent='英語音声を準備しています。同梱音声を優先します。';
 try{const response=await fetch('/api/pronunciation?word='+encodeURIComponent(word),{cache:'no-store',signal:AbortSignal.timeout(22000)});if(!response.ok)throw Error(response.status===404?'この語の音声が見つかりませんでした。':'英語音声を準備できませんでした。');const blob=await response.blob();if(blob.size<44||!/^audio\//.test(blob.type))throw Error('取得したデータが音声ではありません。');if(requestId!==audioRequestId)return;
 activeAudioUrl=URL.createObjectURL(blob);audio.src=activeAudioUrl;audio.hidden=false;const source=response.headers.get('X-Pronunciation-Source');status.textContent=(source==='bundled-english'?'同梱の英語音声':source==='windows-english'?'Windowsの英語音声':'辞書の英語音声')+'を用意しました。';
 await audio.play().catch(()=>{if(!audio.error)status.textContent='音声の準備ができました。プレーヤーの再生ボタンを押してください。';});
 }catch(e){if(requestId===audioRequestId)status.textContent=(e.name==='TimeoutError'?'音声の準備に時間がかかっています。':e.message)+'「端末の英語音声で読む」も利用できます。';}
}
function speak(word){
 if(!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined'){toast('端末の読み上げに対応していません。辞書音声をお試しください。');return;}
 const synth=window.speechSynthesis;const voices=synth.getVoices().filter(v=>/^en(?:[-_]|$)/i.test(v.lang));
 if(!voices.length){toast('英語の読み上げ音声がまだ見つかりません。端末に英語音声を追加するか、辞書音声をご利用ください。');return;}
 synth.cancel();synth.resume();clearTimeout(voiceStartTimer);activeUtterance=new SpeechSynthesisUtterance(word);const u=activeUtterance;u.lang=state.settings.lang;u.rate=state.settings.rate;u.volume=1;u.voice=voices.find(v=>v.lang===u.lang)||voices[0];
 u.onstart=()=>{clearTimeout(voiceStartTimer);toast('端末の英語音声で再生中です。');};u.onend=()=>{clearTimeout(voiceStartTimer);if(activeUtterance===u)activeUtterance=null;};u.onerror=()=>{clearTimeout(voiceStartTimer);toast('端末音声で再生できませんでした。辞書音声をお試しください。');};
 synth.speak(u);voiceStartTimer=setTimeout(()=>{toast('音声の開始を確認できません。辞書音声か、別のブラウザーをお試しください。');},6000);
}
if('speechSynthesis'in window){window.speechSynthesis.getVoices();window.speechSynthesis.addEventListener?.('voiceschanged',()=>window.speechSynthesis.getVoices());}
function closeAudio(){audioRequestId++;$('#pronunciationAudio')?.pause();$('#pronunciationPanel')?.remove();if(activeAudioUrl){URL.revokeObjectURL(activeAudioUrl);activeAudioUrl=null;}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.deviceSpeak)speak(b.dataset.deviceSpeak);if(b.id==='closeAudio')closeAudio();});
$('#reader').addEventListener('close',closeAudio);
