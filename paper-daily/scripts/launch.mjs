import{spawn,spawnSync}from'node:child_process';import{fileURLToPath}from'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));const address='http://127.0.0.1:4173',version='0.8.1';
async function health(){try{const r=await fetch(address+'/api/health',{signal:AbortSignal.timeout(1000)});return r.ok?await r.json():null;}catch{return null;}}
async function ready(){const h=await health();return h?.app==='paper-daily'&&h.version===version;}
const existing=await health();
if(existing?.ok&&!await ready()){
 let ownApp=false;try{const r=await fetch(address,{signal:AbortSignal.timeout(2000)});ownApp=(await r.text()).includes('<title>論文発信くん | Paper Daily</title>');}catch{}
 if(!ownApp){console.error('Port 4173 is being used by another app. Close it before starting Paper Daily.');process.exit(1);}
 // Restart only the Node dev server occupying this app's loopback port after checking the served page.
 const command="$connections=Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue; foreach($connection in $connections){$server=Get-CimInstance Win32_Process -Filter ('ProcessId = '+$connection.OwningProcess); if($server.Name -eq 'node.exe' -and $server.CommandLine -match 'scripts[\\\\/]dev\\.mjs'){Stop-Process -Id $connection.OwningProcess -ErrorAction Stop}}";
 const stopped=spawnSync('powershell.exe',['-NoProfile','-Command',command],{stdio:'inherit',windowsHide:true});
 if(stopped.status!==0){console.error('Could not stop the old app. Stop the existing Paper Daily server and try again.');process.exit(1);}
 await new Promise(r=>setTimeout(r,400));
}
if(!await ready()){const child=spawn(process.execPath,[fileURLToPath(new URL('dev.mjs',import.meta.url))],{cwd:root,detached:true,stdio:'ignore',windowsHide:true});child.unref();}
let ok=false;for(let i=0;i<20;i++){if(await ready()){ok=true;break;}await new Promise(r=>setTimeout(r,250));}
if(!ok){console.error('Could not start Paper Daily. Run: node scripts/dev.mjs');process.exitCode=1;}else{const browser=spawn('cmd.exe',['/c','start','',address],{stdio:'ignore',windowsHide:true});browser.on('error',()=>console.log('Open '+address+' in your browser.'));}
