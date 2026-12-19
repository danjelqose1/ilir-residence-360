import {navigation,stops} from '../studio/plan.js';
import fs from 'node:fs';
const layout=JSON.parse(fs.readFileSync(new URL('../studio/layout.json',import.meta.url)));
const nav=navigation(layout);
for(const [name,[x,y]] of Object.entries(stops)) for (const [id,[u,v]] of Object.entries(stops)){
 const path=nav.route(x,y,u,v);
 if(!path.length)throw Error('no path '+name+' '+id);
 let a=x,b=y;
 for(const [c,d] of path){
   for(let j=0;j<1000;j++){
     const l=Math.hypot(c-a,d-b); if(l<.0001)break;
     const dx=(c-a)*Math.min(1,.033/l),dy=(d-b)*Math.min(1,.033/l);
     if(nav.clear(a+dx,b))a+=dx;if(nav.clear(a,b+dy))b+=dy;
     if(j===999)throw Error('blocked '+name+' '+id+' '+[a,b,c,d]);
   }
 }
}
console.log('all 144 routes pass');
