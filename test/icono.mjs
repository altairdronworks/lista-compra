import { chromium } from 'playwright-core'; import { readFileSync } from 'fs';
const src=readFileSync('e2e.mjs','utf8'); const ex=(src.match(/executablePath:\s*([^,}]+)/)||[])[1];
const b=await chromium.launch({executablePath: ex? eval(ex):undefined}); 
for(const n of [180,192,512]){const p=await b.newPage({viewport:{width:n,height:n}});await p.goto('file://'+process.cwd()+'/icono.html');await p.screenshot({path:`../docs/icono-${n}.png`});}
await b.close();
