import{spawnSync}from'node:child_process';
// Package only source and generated preview; never include credentials or Git metadata.
const code=`from pathlib import Path
import zipfile
root=Path.cwd()
out=root.parent/'paper-daily-cloudflare-v9-source.zip'
files=[root/'package.json',root/'README.md',root/'CLOUD_DEPLOYMENT.md',root/'CLOUDFLARE_SETUP.md',root/'wrangler.jsonc',root/'start.cmd',root/'preview.html',root/'assets'/'pronunciations.json',root/'.openai'/'hosting.json']
files += [p for d in ['app','scripts','tests','drizzle'] for p in (root/d).rglob('*') if p.is_file()]
files += [root/'worker'/'server.js',root/'worker'/'discovery.js',root/'worker'/'research.js',root/'worker'/'pronunciation.js',root/'worker'/'cloud.js',root/'worker'/'application.js',root/'worker'/'cloudflare.js']
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,strict_timestamps=False) as z:
    for p in files: z.write(p,Path('paper-daily')/p.relative_to(root))
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    assert len(z.namelist())==len(files)
    assert not any('/.git/' in n or '.env' in n for n in z.namelist())
print('Verified ZIP:',len(files),'files,',out.stat().st_size,'bytes')
`;
const result=spawnSync('python',['-c',code],{stdio:'inherit',windowsHide:true});if(result.status!==0)process.exit(result.status||1);
