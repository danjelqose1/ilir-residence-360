import {Viewer} from './world.js';
import {rooms,stops,links,navigation,closest,floor} from './plan.js';
import {Euler,Vector3,Quaternion} from './three.js';

const el=id=>document.getElementById(id);
const stage=el('stage'),sheet=el('sheet'),stick=el('joystick');
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const num=i=>String(i+1).padStart(2,'0');
const icons={
 panorama:'M3 7q9-5 18 0v10q-9 5-18 0ZM3 13q9 4 18 0m-4-3 4 3-3 4',
 walk:'M15 4a1.6 1.6 0 1 1-3.2 0A1.6 1.6 0 1 1 15 4M5 12l2-4 5-1 3 5 4 1m-7-6-2 8 5 2 1 5m-6-7-2 5-4 1',
 motion:'M9 3h6q2 0 2 2v14q0 2-2 2H9q-2 0-2-2V5q0-2 2-2M3 8q-3 4 0 8M21 8q3 4 0 8M11 18h2',
 image:'M5 3.5h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2v-13q0-2 2-2zM3 17l5-5 4 4 4-5 5 5M11 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
 mute:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
 audio:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9.25 9a2.8 2.8 0 1 1 4.5 2.3Q12 12.5 12 14m0 3v.15',
 expand:'M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5',shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.3 1.3M18 18l1.3 1.3M19 5l-1.3 1.3M6 18l-1.3 1.3',
 moon:'M20.8 14a9.3 9.3 0 1 1-10.9-11A8.2 8.2 0 0 0 20.8 14Z',
 finish:'M3 4h6v14a3 3 0 0 1-6 0Zm6 6 6-6 4 4L8 20m5-5h8v6H6m0-3v.1',
 rotate:'M7 9 4 6 1 9m3-3v6a8 8 0 1 0 5-7.4',
 pause:'M9 5v14M15 5v14', pins:'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 off:'M3 3l18 18M9 5.5Q17 4 22 12l-2 3M5 8l-3 4q5 8 14 6',
 left:'M14.5 6l-6 6 6 6',right:'M9.5 6l6 6-6 6',close:'M5 5l14 14M19 5 5 19',plus:'M5 12h14M12 5v14',
 up:'M5 15l7-7 7 7',check:'M5 12l4 4 10-10',plan:'M9 3H3v18h18V3h-8M3 13h6V8m0 5v3m5-5h7m-5 0v4'
};
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[id]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon));
document.querySelectorAll('[data-tip]').forEach(i=>i.ariaLabel=i.dataset.tip);
function pressed(id,on,name,tip){
 const e=el(id);
 e.setAttribute('aria-pressed',on);
 if(name)e.innerHTML=icon(name);
 if(tip)e.ariaLabel=e.dataset.tip=tip;
}
let notice;
function toast(text){
 clearTimeout(notice);
 el('toast').textContent=text;
 el('toast').classList.add('show');
 notice=setTimeout(()=>el('toast').classList.remove('show'),2600);
}
const state={id:'living',walk:false,night:false,yaw:0,pitch:0,zoom:1,x:5.04,y:2.84,z:1.346};
let view,nav,layout,busy=false,ready=false,markers=[],pins=true,turn=false;
let dirty=true,route=[],joy=[0,0],keys=new Set(),touches=new Map();
const coarse=matchMedia('(pointer: coarse)');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const rail=el('rail');
const valid=id=>Object.hasOwn(stops,id);
for(const id of rooms){
 const b=document.createElement('button');
 b.ariaLabel=stops[id][6];
 b.innerHTML='<img draggable="false" src="studio/small/'+id+'-thumb.jpg" alt=""><span>'+stops[id][6]+'</span>';
 b.onclick=()=>show(id);rail.append(b);
}
function roomUI(){
 const {id,walk}=state,index=stops[id][5];
 el('num').textContent=num(index);
 document.querySelector('h1').textContent=stops[id][6];
 Array.from(rail.children).forEach((el,i)=>el.setAttribute('aria-current',i===index));
 const btn=rail.children[index];
 rail.scrollLeft=btn.offsetLeft-rail.offsetLeft+(btn.offsetWidth-rail.clientWidth)/2;
 el('spots').replaceChildren();
 markers=links[id].map(([target,x,y,z])=>{
   const b=document.createElement('button'),finish=target.startsWith('+');
   const name=finish?target.slice(1):stops[target][6];
   b.className='pin '+(finish?'detail':'travel main');
   b.innerHTML=icon(finish?'plus':'up')+'<span>'+name+'</span>';
   b.ariaLabel=(finish?'Change ':'Go to ')+name;
   b.onclick=()=>finish?palette(name):travel(target);
   el('spots').append(b);
   return {b,x,y,z,target,finish};
 });
 pressed('pano',!walk);pressed('walk',walk);
 pressed('day',!state.night);pressed('night',state.night);
 stick.hidden=!walk||(!coarse.matches&&innerWidth>960);
 el('tour').classList.toggle('walking',walk);
 if(ready){
   const address=new URL(location.href);
   if(walk)address.searchParams.set('walk','1');else address.searchParams.delete('walk');
   address.hash=id+(state.night?'-night':'');
   history.replaceState(null,'',address);
 }
 dirty=true;
}
function updateMarkers(){
 if(!pins)return;
 const used=[];
 for(const {b,x,y,z,finish,target} of markers){
   const xy=view.screen(x,y,z);
   if(!xy){b.hidden=true;continue}
   b.hidden=true;
   const [u,v]=xy;
   if(state.walk){
     if(Math.hypot(x-state.x,y-state.y)<.6)continue;
     if(!finish&&stops[target][5]===stops[state.id][5]&&target!=='spa'&&target!=='vanity'&&target!=='sunset')continue;
     if(!finish&&Math.hypot(x-state.x,y-state.y)>4.8)continue;
   }
   const wide=innerWidth>960,land=innerHeight<570&&innerWidth>innerHeight;
   const margin=finish?28:62;
   if(u<margin||u>innerWidth-margin||v<(land?92:wide?161:201)||v>innerHeight-(land?87:wide?156:187))continue;
   if(u>innerWidth-(wide?125:96)&&Math.abs(v-innerHeight*.5)<178)continue;
   if(!stick.hidden&&u<160&&v>innerHeight-312)continue;
   if(used.some(([a,c])=>Math.abs(a-u)<123&&Math.abs(c-v)<94))continue;
   used.push([u,v]);b.hidden=false;
   b.style.transform='translate3d('+u+'px,'+v+'px,0) translate(-50%,-50%)';
 }
}
function rotate(on){
 if(on&&tracking)stopMotion();
 turn=on;
 pressed('rotate',turn,turn?'pause':'rotate',turn?'Pause rotation':'Auto-rotate');
}
function interrupt(){
 if(turn)rotate(false);route=[];destination=null;keys.clear();resetStick();
}
async function show(id,{walk=state.walk,night=state.night,keepPose=false,keepLocation=false}={}){
 if(busy||!valid(id))return;
 interrupt();
 busy=true;
 const wait=setTimeout(()=>{
  el('loading').hidden=false;el('loading').querySelector('b').textContent=walk?'Preparing walkthrough':'Opening '+stops[id][6];
 },400);
 try{
  if(walk)await view.prepare(layout);
  await view.load(id,night,walk);
  const [x,y,z,yaw,pitch]=stops[id];
  if(!keepLocation)Object.assign(state,{x,y,z});
  const portrait=innerWidth/innerHeight<.84;
  const framing=portrait?({living:.48,terrace:1.613,suite:2.576,twin:-1.745,entry:1.373,spa:-1.684}[id]??yaw):yaw;
  if(!keepPose)Object.assign(state,{yaw:framing,pitch,zoom:1});
  Object.assign(state,{id,walk,night});
  roomUI();
  ready=true;view.resize();draw();
 }catch(err){
  console.error(err);
  if(!ready)fallback();
  else toast('Unable to open this view. Please try again.');
 }finally{
  clearTimeout(wait);busy=false;el('loading').hidden=true;
 }
}
function travel(id){
 if(sheet.open)sheet.close();
 if(state.walk&&id!==state.id){
   const [x,y]=stops[id];
   if(Math.hypot(state.x-x,state.y-y)<4.6){
     const path=nav.route(state.x,state.y,x,y);
     if(path.length&&path.length<4&&!reduced.matches){
       interrupt();route=path;destination=id;return;
     }
   }
 }
 show(id);
}
function cycle(n){
 show(rooms[(stops[state.id][5]+n+rooms.length)%rooms.length]);
}
el('prev').onclick=()=>cycle(-1);el('next').onclick=()=>cycle(1);
el('walk').onclick=async()=>{
 if(state.walk||busy)return;
 await show(state.id,{walk:true,keepPose:true});
 if(state.walk)toast(coarse.matches?'Move with the joystick or tap the floor':'Click the floor or use WASD to move');
};
el('pano').onclick=()=>show(state.id,{walk:false,keepPose:state.walk});
function light(night){
 if(night===state.night)return;
 show(state.id,{night,keepPose:true,keepLocation:true});
}
el('night').onclick=()=>light(true);el('day').onclick=()=>light(false);
el('pins').onclick=()=>{
 pins=!pins;el('spots').hidden=!pins;pressed('pins',pins,pins?'pins':'off',pins?'Hide hotspots':'Show hotspots');dirty=true;
};
el('rotate').onclick=()=>rotate(!turn);
el('full').hidden=!document.fullscreenEnabled;
el('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{toast('Fullscreen unavailable')}
};
document.onfullscreenchange=()=>{
 const on=!!document.fullscreenElement;
 pressed('full',on,on?'shrink':'expand',on?'Exit fullscreen':'Full screen');
};
function draw(){
 if(!ready)return;
 view.draw(state);updateMarkers();dirty=false;
}
function fallback(){
 if(location.protocol==='file:')location.replace('classic.html');
 else location.replace('classic.html#'+({suite:'master',dining:'kitchen'}[state.id]||state.id));
}
window.addEventListener('resize',()=>{
 if(ready){view.resize();roomUI();draw()}
});
function zoom(f){
 state.zoom=clamp(state.zoom*f,.84,2.35);dirty=true;
}
function distance(){
 const [a,b]=touches.values();
 return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
}
let tap=null;
stage.onpointerdown=e=>{
 if(e.button!==0||!ready||busy)return;
 interrupt();
 stage.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 tap=touches.size===1?[e.clientX,e.clientY]:null;
 el('toast').classList.remove('show');
};
stage.onpointermove=e=>{
 const pt=touches.get(e.pointerId);
 if(!pt)return;
 if(touches.size===2){
   const before=distance();pt.x=e.clientX;pt.y=e.clientY;zoom(distance()/before);return;
 }
 const factor=view.camera.fov*Math.PI/180/innerHeight;
 if(tap&&Math.hypot(tap[0]-e.clientX,tap[1]-e.clientY)>5)tap=null;
 state.yaw-=(e.clientX-pt.x)*factor*1.18;
 state.pitch=clamp(state.pitch-(e.clientY-pt.y)*factor,-1.44,1.44);
 pt.x=e.clientX;pt.y=e.clientY;dirty=true;
};
stage.onpointerup=stage.onlostpointercapture=stage.onpointercancel=e=>{
 if(e.type==='pointerup'&&tap&&state.walk){
   const [dx,dy,dz]=view.direction(...tap);
   if(dz<-.14){
     const len=(floor(state.x,state.y)-state.z)/dz;
     const x=state.x+dx*len,y=state.y+dy*len;
     if(nav.clear(x,y)&&nav.route(state.x,state.y,x,y).length===1){
       destination=null;route=[[x,y]];
     }else toast('Choose a clear spot on the floor');
   }
 }
 tap=null;touches.delete(e.pointerId);
};
stage.onwheel=e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-130,130)*(e.ctrlKey?.009:.00165)))};
stage.ondblclick=()=>{if(!state.walk)zoom(state.zoom>1.2?1/state.zoom:1.6)};
let stickId;
function steer(e){
 if(e.pointerId!==stickId)return;
 const b=stick.getBoundingClientRect(),r=b.width*.32;
 const x=e.clientX-b.x-b.width/2,y=e.clientY-b.y-b.height/2,d=Math.max(r,Math.hypot(x,y));
 joy=[x/d,-y/d];
 stick.firstElementChild.style.transform='translate('+joy[0]*r+'px,'+(-joy[1]*r)+'px)';
}
function resetStick(){stickId=null;joy=[0,0];stick.firstElementChild.style.transform='none'}
stick.onpointerdown=e=>{interrupt();stick.setPointerCapture(e.pointerId);stickId=e.pointerId;steer(e)};
stick.onpointermove=steer;stick.onlostpointercapture=resetStick;
window.addEventListener('blur',()=>{interrupt();touches.clear()});
window.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toLowerCase();
 if(sheet.open){
   if(sheet.className==='gallery'&&(k==='arrowright'||k==='arrowleft'))setPhoto(photo+(k==='arrowright'?1:-1));
   return;
 }
 if(!ready||busy)return;
 if(k===' '&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
 if(k.startsWith('arrow')||k===' ')e.preventDefault();
 if(e.repeat)return;
 if(k===' ')el(state.walk?'pano':'walk').click();
 if(k==='h')el('pins').click();
 if(k==='m')el('plan').click();
 if(k==='l')light(!state.night);
 if(k==='?')help();
 if(k==='home')show(state.id);
 if(k==='+'||k==='=')zoom(1.14);
 if(k==='-')zoom(1/1.14);
 if(/^[1-8]$/.test(k))show(rooms[+k-1]);
 if(['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown','shift'].includes(k)){
   rotate(false);route=[];destination=null;keys.add(k);
 }
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
let last=0,lastDraw=0,destination=null;
function frame(time){
 requestAnimationFrame(frame);
 const dt=Math.min(.083,(time-last)*.001);last=time;
 if(!ready||busy||sheet.open)return;
 if(turn){state.yaw+=dt*.119;dirty=true}
 const key=k=>+keys.has(k);
 const f=key('w')-key('s')+key('arrowup')-key('arrowdown')+joy[1];
 const side=key('d')-key('a')+joy[0];
 const spin=key('arrowright')-key('arrowleft');
 if(keys.size||joy[0]||joy[1]||route.length){
   state.yaw+=dt*(spin+(state.walk?0:side))*1.39;
   if(state.walk){
     const dist=dt*(keys.has('shift')?2.18:1.36);
     let dx=(f*Math.sin(state.yaw)+side*Math.cos(state.yaw))*dist;
     let dy=(-f*Math.cos(state.yaw)+side*Math.sin(state.yaw))*dist;
     if(route.length){
       const [x,y]=route[0];dx=x-state.x;dy=y-state.y;
       const r=Math.hypot(dx,dy);
       if(r<dist)route.shift();
       else{dx*=dist/r;dy*=dist/r}
     }
     if(nav.clear(state.x+dx,state.y))state.x+=dx;
     if(nav.clear(state.x,state.y+dy))state.y+=dy;
     state.z+=((1.49+floor(state.x,state.y))-state.z)*Math.min(1,dt*12);
     let id=closest(state.x,state.y);
     if(!route.length&&destination){
       id=destination;destination=null;
       const [x,y,z,yaw,pitch]=stops[id];
       Object.assign(state,{x,y,z,yaw,pitch});
     }
     if(id!==state.id){state.id=id;view.refreshProbe(id,state.night);roomUI()}
   }else state.pitch=clamp(state.pitch-f*dt*1.1,-1.44,1.44);
   dirty=true;
 }
 if(!reduced.matches&&state.walk&&state.x>8&&state.y>2.6&&time-lastDraw>80)dirty=true;
 if(dirty){draw();lastDraw=time}
}

function panel(type,label,html,kicker='Ilir Residence'){
 interrupt();sheet.className=type;
 sheet.innerHTML='<button class="close circle" aria-label="Close">'+icon('close')+'</button><div class="eyebrow">'+kicker+'</div><h2 id="label">'+label+'</h2>'+html;
 sheet.querySelector('.close').onclick=()=>sheet.close();
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;sheet.querySelector('.close').focus();
}
sheet.onclick=e=>{
 if(e.target!==sheet)return;
 const r=sheet.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();
};
function help(){
 panel('guide','Explore Ilir',`
  <p>Drag to look around. Tap an arrow to enter another space or a plus to preview finishes. In Free walk, tap the floor or use the joystick on a phone.</p>
  <ul class="controls">
   <li>Walk or look around <b>W A S D</b></li>
   <li>Zoom <b>Scroll or pinch</b></li>
   <li>Switch rooms <b>1 – 8</b></li>
   <li>Floor plan <b>M</b></li>
   <li>Change the light <b>L</b></li>
   <li>Show or hide hotspots <b>H</b></li>
   <li>Reset view <b>Home</b></li>
  </ul>
  <button id="original" class="primary">Original design gallery ${icon('image')}</button>
  <p>Interior design by Arkvizion. This 3D interpretation follows the apartment drawings. Finishes, lighting and the coastal surroundings are illustrative.</p>
  <a class="secondary" href="classic.html">Open the earlier tour</a>`);
 el('original').onclick=gallery;
}
el('help').onclick=help;
let photo=0;
const stills=['Living room','Living room','Kitchen','Kitchen','Living room',...Array(4).fill('Main bedroom'),...Array(4).fill('Twin bedroom'),...Array(4).fill('Terrace')];
function setPhoto(i){
 photo=(i+stills.length)%stills.length;
 el('art').src='assets/originals/'+(photo+5)+'.jpg';
 el('art').alt='Arkvizion · '+stills[photo];
 el('caption').textContent=stills[photo]+'  ·  '+num(photo)+' / 17';
}
function gallery(){
 panel('gallery','Original renders',`
   <img id="art" alt="">
   <nav><button id="back" class="circle" aria-label="Previous image">${icon('left')}</button><span id="caption" aria-live="polite"></span><button id="ahead" class="circle" aria-label="Next image">${icon('right')}</button></nav>`,'Arkvizion');
 setPhoto([0,2,3,3,5,9,0,13][stops[state.id][5]]);
 el('back').onclick=()=>setPhoto(photo-1);el('ahead').onclick=()=>setPhoto(photo+1);
 let x;
 el('art').ontouchstart=e=>x=e.touches[0].clientX;
 el('art').ontouchend=e=>{const dx=x-e.changedTouches[0].clientX;if(Math.abs(dx)>55)setPhoto(photo+Math.sign(dx))};
}
el('gallery').onclick=gallery;
function plan(){
 const points=[[51,25],[38,25],[23,19],[15,42],[53,71],[31,71],[14,74],[81,44]];
 const dots=rooms.map((id,i)=>'<button data-id="'+id+'" aria-label="'+stops[id][6]+'" style="left:'+points[i][0]+'%;top:'+points[i][1]+'%">'+num(i)+'</button>').join('');
 const list=rooms.map((id,i)=>'<button data-id="'+id+'"><span>'+num(i)+'</span>'+stops[id][6]+'</button>').join('');
 panel('map','Floor plan','<div class="flat"><img src="assets/originals/22.jpg" alt="Furnished plan of the two-bedroom apartment" width="2282" height="1284">'+dots+'</div><div class="maplist">'+list+'</div><p id="mapNote"></p>');
 for(const b of sheet.querySelectorAll('[data-id]')){
   if(stops[state.id][5]===stops[b.dataset.id][5])b.classList.add('active','current');
   b.onclick=()=>{sheet.close();show(b.dataset.id)};
 }
 if(state.walk){
   const map=sheet.querySelector('.flat');
   el('mapNote').textContent='The green dot shows your position. Choose a room or tap an open floor area.';
   const marker=document.createElement('span');marker.id='bearing';
   marker.style.cssText='left:'+(10.55+6.06*state.x)+'%;top:'+(7.8+11.37*state.y)+'%;transform:translate(-50%,-50%) rotate('+state.yaw+'rad)';
   map.append(marker);map.classList.add('placeable');
   map.onclick=e=>{
     if(e.target.tagName!=='IMG')return;
     const r=map.getBoundingClientRect();
     const x=((e.clientX-r.left)/r.width*100-10.55)/6.06;
     const y=((e.clientY-r.top)/r.height*100-7.8)/11.37;
     if(!nav.clear(x,y)||!nav.route(state.x,state.y,x,y).length){
       el('mapNote').textContent='That spot is blocked. Choose a clear floor area.';
       return;
     }
     Object.assign(state,{x,y,z:1.49+floor(x,y),id:closest(x,y)});
     roomUI();sheet.close();
   };
 }
}
el('plan').onclick=plan;
const options=[
 ['upholstery','Upholstery',['Linen','#d7cbb8',1,1,1],['Sage','#858d7b',.63,.747,.677],['Clay','#b0735a',.93,.633,.531]],
 ['flooring','Oak & decking',['Natural','#c39b76',1,1,1],['Smoked','#694e3d',.604,.546,.51],['Pale','#e6d9bc',1.061,1.129,1.19]],
 ['accents','Cabinets & throws',['Sand','#c6b7a5',1,1,1],['Stone','#968c82',.805,.829,.863],['Ink','#344350',.402,.485,.571]]
];
const selected=[0,0,0];
function palette(name){
 let focus=name==='Upholstery'||name==='Outdoor seating'?0:name==='Timber deck'||name==='Oak flooring'?1:name?2:-1;
 panel('palette','Finishes','<div class="settings"></div><button class="secondary" id="resetColors">Restore original palette</button>','Material study');
 const controls=sheet.querySelector('.settings');
 function refresh(){
   controls.replaceChildren();
   for(const i of [0,1,2].sort((a,b)=>+(b===focus)-+(a===focus))){
     const [key,title,...choices]=options[i];
     const row=document.createElement('fieldset');
     row.innerHTML='<legend>'+title+'</legend><div class="finishes"></div>';
     choices.forEach(([label,color,...rgb],j)=>{
       const el=document.createElement('button');
       el.innerHTML='<i style="--color:'+color+'">'+(selected[i]===j?icon('check'):'')+'</i>'+label;
       el.setAttribute('aria-pressed',selected[i]===j);
       el.onclick=()=>{const k=Array.from(controls.children).indexOf(row);selected[i]=j;refresh();controls.querySelectorAll('button')[k*3+j]?.focus({preventScroll:true})};
       if(selected[i]===j)view.uniforms[key].value.set(...rgb);
       row.querySelector('div').append(el);
     });
     controls.append(row);
   }
   draw();
 }
 refresh();
 el('resetColors').onclick=()=>{selected.fill(0);refresh()};
}
el('finishes').onclick=()=>palette();
let sound;
el('audio').onclick=async()=>{
 try{
  if(!sound){
    sound=new AudioContext();
    const frames=sound.sampleRate*11;
    const buf=sound.createBuffer(2,frames,sound.sampleRate);
    for(let channel=0;channel<2;channel++){
      const samples=buf.getChannelData(channel);
      let low=0,high=0;
      for(let j=0;j<frames;j++){
        const a=j/frames*2*Math.PI;
        low=.984*low+.016*(Math.random()*2-1);high=.78*high+.22*(Math.random()*2-1);
        const tide=.63+.26*Math.sin(2*a+channel*.29)+.103*Math.sin(3*a-.47);
        samples[j]=(low*.66+high*.069*tide)*tide;
      }
    }
    const src=sound.createBufferSource();src.buffer=buf;src.loop=true;src.connect(sound.destination);src.start();
    await sound.resume();
  }else if(sound.state==='running')await sound.suspend();
  else await sound.resume();
  const on=sound.state==='running';
  pressed('audio',on,on?'audio':'mute',on?'Mute sea sounds':'Sea sounds');
 }catch{toast('Audio unavailable')}
};
let tracking=false,previous=null,gyroTimer;
const sensor=window.DeviceOrientationEvent;
el('motion').hidden=!(sensor&&(coarse.matches||navigator.maxTouchPoints>0)&&isSecureContext);
function sample(e){
 if(e.alpha==null||e.beta==null||e.gamma==null||!tracking)return;
 clearTimeout(gyroTimer);
 const rad=Math.PI/180;
 const q=new Quaternion().setFromEuler(new Euler(e.beta*rad,e.alpha*rad,-e.gamma*rad,'YXZ'));
 q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-Math.PI/2));
 const d=new Vector3(0,0,-1).applyQuaternion(q);
 const yaw=Math.atan2(d.x,-d.z),pitch=-Math.asin(clamp(d.y,-1,1));
 if(previous&&!sheet.open&&!busy){
    const delta=yaw-previous[0];
    state.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta));
    state.pitch=clamp(state.pitch+pitch-previous[1],-1.4,1.4);
    dirty=true;
 }
 previous=[yaw,pitch];
}
function stopMotion(){
 tracking=false;previous=null;clearTimeout(gyroTimer);window.removeEventListener('deviceorientation',sample);pressed('motion',false);
}
el('motion').onclick=()=>{
 if(tracking){stopMotion();return}
 panel('phone','Look around','<p>Hold your phone upright and turn in place. Motion uses orientation only. It does not use the camera or track footsteps. Stay in one spot while exploring.</p><button id="enable" class="primary">Enable motion</button>');
 el('enable').onclick=async()=>{
  try{
    if(sensor.requestPermission&&await sensor.requestPermission()!=='granted')throw Error();
    tracking=true;pressed('motion',true);sheet.close();
    window.addEventListener('deviceorientation',sample);
    gyroTimer=setTimeout(()=>{stopMotion();toast('No motion data from this device')},4000);
  }catch{sheet.close();toast('Motion unavailable. Drag to look around.')}
 };
};
async function init(){
 try{
   view=new Viewer(stage);
   view.changed=()=>{dirty=true};
   view.canvas.addEventListener('webglcontextlost',fallback);
   layout=await fetch('studio/layout.json').then(r=>r.json());
   nav=navigation(layout);
   const [id,light]=location.hash.slice(1).split('-');
   await show(valid(id)?id:(id==='master'?'suite':'living'),{night:light==='night'});
   requestAnimationFrame(frame);
   const query=new URLSearchParams(location.search);
   if(query.get('walk')==='1'&&ready)await show(state.id,{walk:true,keepPose:true});
   if(query.has('motion')&&!el('motion').hidden)el('motion').click();
 }catch(e){console.error(e);fallback()}
}
init();
