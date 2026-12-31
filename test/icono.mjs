import { createRequire } from "module"; import fs from "fs"; const { chromium } = createRequire(import.meta.url)("playwright-core");
// k: radio de la rodaja sobre 512. El recorte de Android respeta un círculo de radio 205.
const n=8,P=Math.PI,gajo=(i,R)=>{const g=.13,a0=i*2*P/n+P/n,h=P/n,pt=(r,a)=>[256+r*Math.cos(a),256+r*Math.sin(a)];
 const w=R*.035,ri=R*.13,ro=R*.79;const ang=r=>h-Math.asin(Math.min(1,w/r));
 const [a,b,c,d]=[pt(ri,a0-ang(ri)*.6),pt(ro,a0-ang(ro)),pt(ro,a0+ang(ro)),pt(ri,a0+ang(ri)*.6)];
 return `<path d="M${a}L${b}A${ro} ${ro} 0 0 1 ${c}L${d}Z"/>`};
const svg=R=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%" style="display:block"><defs><linearGradient id="f" x2="0" y2="1"><stop stop-color="#1c8fbd"/><stop offset="1" stop-color="#0b5677"/></linearGradient><linearGradient id="g" x2="1" y2="1"><stop stop-color="#ffb347"/><stop offset="1" stop-color="#f47a12"/></linearGradient></defs><rect width="512" height="512" fill="url(#f)"/><circle cx="256" cy="${256+R*.07}" r="${R*1.02}" fill="#07172d" opacity=".45"/><circle cx="256" cy="256" r="${R}" fill="#ee6c0a"/><circle cx="256" cy="256" r="${R*.89}" fill="#fff3df"/><g fill="url(#g)" stroke="url(#g)" stroke-width="${R*.07}" stroke-linejoin="round">${Array.from({length:n},(_,i)=>gajo(i,R)).join('')}</g></svg>`;
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const D=new URL('../docs/',import.meta.url).pathname;
for(const [f,s,R] of [['naranja-192',192,206],['naranja-512',512,206],['naranja-180',180,206],['naranja-recorte',512,184]]){const p=await b.newPage({viewport:{width:s,height:s}});await p.setContent(`<body style="margin:0">${svg(R)}`);await p.screenshot({path:D+f+'.png'});await p.close();}
await b.close();
