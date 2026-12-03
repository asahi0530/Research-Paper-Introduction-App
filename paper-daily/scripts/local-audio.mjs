import{spawn}from'node:child_process';import{readFile,unlink}from'node:fs/promises';import{tmpdir}from'node:os';import{join}from'node:path';import{randomUUID}from'node:crypto';
const cache=new Map();let queue=Promise.resolve();
export function validSpeechWord(word){return typeof word==='string'&&/^[a-zA-Z][a-zA-Z' -]{0,79}$/.test(word);}
const command="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Speech; $speaker=[System.Speech.Synthesis.SpeechSynthesizer]::new(); try { $voice=$speaker.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'en-*' } | Select-Object -First 1; if(-not $voice){throw 'No English Windows voice installed'}; $speaker.SelectVoice($voice.VoiceInfo.Name); $speaker.Rate=-2; $speaker.SetOutputToWaveFile($env:PAPER_DAILY_WAV_PATH); $speaker.Speak($env:PAPER_DAILY_SPEECH_TEXT); $speaker.SetOutputToNull() } finally {$speaker.Dispose()}";
export async function synthesizeLocally(word){
 if(!validSpeechWord(word))throw Error('Invalid English word');if(process.platform!=='win32')throw Error('Windows voice unavailable');const key=word.trim().toLowerCase();if(cache.has(key))return cache.get(key);
 const work=async()=>{if(cache.has(key))return cache.get(key);const path=join(tmpdir(),'paper-daily-'+randomUUID()+'.wav');let lastError;
 for(const engine of ['pwsh.exe','powershell.exe'])try{
  await new Promise((resolve,reject)=>{const child=spawn(engine,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,stdio:['ignore','ignore','pipe'],env:{...process.env,PAPER_DAILY_WAV_PATH:path,PAPER_DAILY_SPEECH_TEXT:key}});let done=false;const finish=error=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve();};const timer=setTimeout(()=>{child.kill();finish(Error('Windows speech timed out'));},8000);child.stderr.on('data',()=>{});child.on('error',()=>finish(Error('Windows speech unavailable')));child.on('exit',code=>finish(code===0?null:Error('English Windows voice unavailable')));});
  const bytes=await readFile(path);if(bytes.length<1000||bytes.length>3000000||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE')throw Error('Invalid WAV audio');cache.set(key,bytes);if(cache.size>32)cache.delete(cache.keys().next().value);return bytes;
 }catch(e){lastError=e;}finally{await unlink(path).catch(()=>{});}throw lastError||Error('English Windows voice unavailable');};
 const task=queue.then(work,work);queue=task.catch(()=>{});return task;
}
