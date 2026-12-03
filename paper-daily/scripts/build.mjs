import{readFileSync,writeFileSync,mkdirSync,existsSync}from'node:fs';
import{Script}from'node:vm';
const client=readFileSync('app/client.js','utf8').replace('// EXTRA_FEATURES',()=>readFileSync('app/research-client.js','utf8')+'\n'+readFileSync('app/speech.js','utf8')+'\n'+readFileSync('app/refresh.js','utf8')+'\n'+readFileSync('app/cloud-client.js','utf8'));
new Script(client,{filename:'combined-client.js'});
let page=readFileSync('app/index.html','utf8').replace('/* APP_CSS */',()=>readFileSync('app/style.css','utf8')).replace('/* APP_JS */',()=>client);
let audioModule=readFileSync('worker/pronunciation.js','utf8').replace("import AUDIO_BANK from '../assets/pronunciations.json';",()=> 'const AUDIO_BANK='+readFileSync('assets/pronunciations.json','utf8')+';');
let discovery=readFileSync('worker/discovery.js','utf8').replace("import {applicationEvidence,applicationSearchQueries} from './application.js';",()=>readFileSync('worker/application.js','utf8'));
let worker=readFileSync('worker/server.js','utf8').replace("import {discover,titleKey,replacePaper} from './discovery.js';",discovery).replace("import {pronunciation} from './pronunciation.js';",()=>audioModule).replace("import {researchProfile,researchTerms} from './research.js';",readFileSync('worker/research.js','utf8')).replace("import {cloudApi} from './cloud.js';",()=>readFileSync('worker/cloud.js','utf8')).replace("import PAGE from './page.js';",'const PAGE = '+JSON.stringify(page)+';');
mkdirSync('dist/server',{recursive:true});writeFileSync('dist/server/index.js',worker);writeFileSync('worker/page.js','export default '+JSON.stringify(page)+';');writeFileSync('preview.html',page);console.log('Built application.');

// Only the original hosting provider needs this metadata. Cloudflare uses wrangler.jsonc.
if(existsSync('.openai/hosting.json')){
 mkdirSync('dist/.openai/drizzle/meta',{recursive:true});
 writeFileSync('dist/.openai/hosting.json',readFileSync('.openai/hosting.json'));
 for(const file of ['0000_cloud_state.sql','meta/_journal.json'])writeFileSync('dist/.openai/drizzle/'+file,readFileSync('drizzle/'+file));
}
