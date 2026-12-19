'use strict';

const $ = s => document.querySelector(s);
const icons = {
  plan:'M9 3H3v18h18V3h-8M3 13h6V8m0 5v3m5-5h7m-5 0v4',
  full:'M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5',
  exit:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  image:'M5 3.5h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2v-13q0-2 2-2zM3 17l5-5 4 4 4-5 5 5M11 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 16.5V11m0-3.6v.2',
  plus:'M4.5 12h15M12 4.5v15',minus:'M4.5 12h15', reset:'M4 10a8 8 0 1 1 1.5 7M4 4.5v6h6',
  left:'M14.5 6l-6 6 6 6',right:'M9.5 6l6 6-6 6',close:'M5 5l14 14M19 5 5 19',
  up:'M5 15.5l7-7 7 7', spin:'M-4 6C-15 19 38 19 28 6m-2 8 3-5 5 3',
  pause:'M9 6v12m6-12v12',
  hand:'M8 12V4a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v4-3a1.5 1.5 0 0 1 3 0v4-2a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7c-3 0-4.5-1.6-6-4l-3.5-5c-1.5-2.4 1-3.8 2.6-2L8 13'
};
function icon(key) {
  return '<svg aria-hidden="true" viewBox="'+(key==='spin'?'-6 0 36 20':'0 0 24 24')+'"><path d="'+icons[key]+'"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
for(let i=1;i<60;i++){
  $('#ticks').insertAdjacentHTML('beforeend','<path d="M50 5v'+(i%5?4:8)+'" opacity="'+(i%5?.6:1)+'" transform="rotate('+i*6+' 50 50)"/>');
}

// Each stop has a point in the furnished plan and links [room index, u, v] on its panorama.
const rooms=[
  {id:'living',name:'Living Room',map:[52,28],stills:[5,6,9],links:[[1,.298,.542],[4,.717,.515],[2,1.195,.57],[3,.039,.57]]},
  {id:'kitchen',name:'Kitchen',map:[28,24],stills:[7,8],links:[[0,.696,.56],[3,.14,.573],[2,.929,.55]]},
  {id:'master',name:'Main Bedroom',map:[53,71],stills:[10,11,12,13],links:[[4,.275,.548],[0,.948,.54]]},
  {id:'twin',name:'Twin Bedroom',map:[31,71],stills:[14,15,16,17],links:[[1,.886,.57]]},
  {id:'terrace',name:'Terrace',map:[80,50],stills:[19,18,20,21],links:[[2,.426,.557],[0,.577,.508]]}
];
const scene=$('#scene'), ctx=scene.getContext('2d',{alpha:false});
const modal=$('#overlay'), content=$('#content'), fade=$('#fade');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>x-Math.floor(x);
const number=n=>String(n+1).padStart(2,'0');
let active=-1, requested=-1, texture, markers=[], scale=1, yaw=.5, pitch=.55;
let width,height,span,vertical,frame=0,last=0,speed=0,rotating=false;
const pointers=new Map();

rooms.forEach((room,i)=>{
  const button=document.createElement('button');
  button.className='thumb';
  button.ariaLabel=room.name;
  button.title=room.name;
  button.innerHTML='<img src="assets/thumbs/'+room.id+'.jpg" alt="">'+room.name;
  button.onclick=()=>go(i);
  $('#thumbs').append(button);
});
const thumbs=[...$('#thumbs').children];
const cache=new Map();
// The generated living-room view omits the media wall. Insert the original
// reverse angle between the terrace jamb and the hall, in cylindrical space.
const livingWidth=1737+490;
const livingU=u=>u*1774/livingWidth;
async function livingProjection(base){
  const wall=new Image();
  wall.src='assets/originals/6.jpg';
  await wall.decode();
  const out=document.createElement('canvas');
  out.width=livingWidth;out.height=base.height;
  const c=out.getContext('2d');
  c.drawImage(base,0,0);
  const k=wall.width/1200;
  for(let i=0;i<490;i++){
    const x=1737+i,t=i/490;
    const arc=Math.sin(t*Math.PI);
    const top=Math.round(209-24*arc),bottom=Math.round(638+24*arc);
    // Continue the ceiling and oak floor out to the projected wall.
    c.globalAlpha=1;
    c.drawImage(base,1736,0,1,209,x,0,1,top);
    c.drawImage(base,1736,638,1,249,x,bottom,1,887-bottom);
    c.globalAlpha=t;
    c.drawImage(base,0,0,1,209,x,0,1,top);
    c.drawImage(base,0,638,1,249,x,bottom,1,887-bottom);
    c.globalAlpha=1;
    const sx=314+580*(.5+Math.tan((t-.5)*.95)/(2*Math.tan(.475)));
    c.drawImage(wall,sx*k,0,1.25*k,530*k,x,top,1,bottom-top);
  }
  c.fillStyle='rgba(196,136,76,.15)';
  c.fillRect(1737,0,490,887);
  return out;
}

function panorama(i){
  if(!cache.has(i)){
    const img=new Image();
    img.src='assets/views/'+rooms[i].id+'.jpg';
    cache.set(i,img.decode().then(()=>{
      // Feather the wrap edge for continuous horizontal rotation.
      if(i===0)return livingProjection(img);
      const surface=document.createElement('canvas');
      const w=surface.width=img.width,h=surface.height=img.height;
      const c=surface.getContext('2d');
      c.drawImage(img,0,0);
      const feather=12;
      for(let x=0;x<feather;x++){
        c.globalAlpha=.5*(1-x/feather)**2;
        c.drawImage(img,w-1-x,0,1,h,x,0,1,h);
        c.drawImage(img,x,0,1,h,w-1-x,0,1,h);
      }
      return surface;
    }));
  }
  return cache.get(i);
}
function notice(msg){
  $('#status').textContent=msg;
  $('#status').hidden=!msg;
}
async function go(index){
  const i=requested=(index+rooms.length)%rooms.length;
  if(modal.open)modal.close();
  stop();
  pointers.clear();
  notice('');
  if(i===active){reset();return}
  const pending=setTimeout(()=>{if(i===requested)notice('Loading '+rooms[i].name+'…')},400);
  try{
    const next=await panorama(i);
    if(requested!==i)return;
    notice('');
    if(texture&&!reduce.matches){
      fade.width=scene.width;fade.height=scene.height;
      fade.getContext('2d').drawImage(scene,0,0);
      fade.getAnimations().forEach(a=>a.cancel());
      fade.animate([{opacity:1},{opacity:0}],{duration:460,easing:'ease-out'});
    }
    texture=next;
    const initial=active<0;
    active=i;
    const room=rooms[i];
    $('h1').textContent=room.name;
    $('#current').textContent=number(i);
    $('.bar div').style.width=(i+1)*20+'%';
    thumbs.forEach((t,j)=>t.setAttribute('aria-current',j===i));
    $('#spots').replaceChildren();
    markers=room.links.map(([target,u,v])=>{
      const el=document.createElement('button');
      el.className='spot';
      el.ariaLabel='Go to '+rooms[target].name;
      el.innerHTML='<i>'+icon('up')+'</i><span>'+rooms[target].name+'</span>';
      el.onclick=()=>go(target);
      $('#spots').append(el);
      return {el,u:i===0?livingU(u):u,v};
    });
    if(!initial || location.hash) history.replaceState(null,'','#'+room.id);
    if(!initial) dismissHint();
    reset();
  }catch(error){
    cache.delete(i);
    if(requested!==i)return;
    requested=active;
    if(active!==i)notice('Couldn’t load this view. Select the room to retry.');
    console.error(error);
  }finally{clearTimeout(pending)}
}

function resize(){
  width=scene.clientWidth;height=scene.clientHeight;
  const ratio=Math.min(2,devicePixelRatio,2400/width,2000/height);
  scene.width=Math.round(width*ratio);
  scene.height=Math.round(height*ratio);
  draw();
}
function reset(){
  stop();
  yaw=active===0?livingU(.5):.5;
  pitch=active===4?.523:.554;
  scale=1;
  draw();
}
// Project a cylindrical window in narrow vertical strips. A mild curve at
// the edges keeps furniture proportions legible even at wide fields of view.
const angle=.59;
const tan=Math.tan(angle);
function draw(){
  if(!texture)return;
  const aspect=width/height;
  const rawSpan=Math.min(.636,Math.max(.199,.42*aspect))/scale;
  span=active===0?livingU(rawSpan):rawSpan;
  vertical=Math.min(.87,2*rawSpan/aspect);
  pitch=clamp(pitch,vertical/2,1-vertical/2);
  const W=scene.width,H=scene.height,w=texture.width,h=texture.height;
  const step=Math.max(1,Math.ceil(W/1250));
  let prev=yaw-span/2;
  for(let x=0;x<W;x+=step){
    const nx=2*(x+step)/W-1;
    const next=yaw+span*.5*Math.atan(nx*tan)/angle;
    const sx=wrap(prev)*w,sw=(next-prev)*w;
    const sh=vertical*h/Math.sqrt(1+.21*nx*nx);
    const sy=pitch*h-sh/2;
    if(sx+sw>w){
      const split=step*(w-sx)/sw;
      ctx.drawImage(texture,sx,sy,w-sx,sh,x,0,split+.5,H);
      ctx.drawImage(texture,0,sy,sw-w+sx,sh,x+split,0,step-split,H);
    }else ctx.drawImage(texture,sx,sy,sw,sh,x,0,step,H);
    prev=next;
  }
  const occupied=[];
  for(const {el,u,v} of markers){
    const dx=wrap(u-yaw+.5)-.5;
    const nx=Math.tan(dx*2*angle/span)/tan;
    const x=width*(.5+nx/2);
    const y=height*(.5+(v-pitch)*Math.sqrt(1+.21*nx*nx)/vertical);
    const nearTools=(x>width-Math.max(115,width*.09)&&Math.abs(y-height/2)<115);
    const overlaps=occupied.some(([ox,oy])=>Math.abs(x-ox)<125&&Math.abs(y-oy)<92);
    el.hidden=Math.abs(dx)>=span/2||x<64||x>width-64||y<95||y>height-Math.min(210,height*.33)||nearTools||overlaps;
    if(!el.hidden){
      occupied.push([x,y]);
      el.style.left=x+'px';el.style.top=y+'px';
    }
  }
  $('.dial').style.transform='rotate('+(((active===0?livingU(.5):.5)-yaw)*360)+'deg)';
  $('#plus').disabled=scale>=2.25;
  $('#minus').disabled=scale<=.9;
}
function dismissHint(){$('#hint').style.opacity='0'}
function stop(){
  speed=0;rotating=false;
  cancelAnimationFrame(frame);
  $('#rotate').setAttribute('aria-pressed','false');
  $('#rotate i').innerHTML=icon('spin');
}
function tick(time){
  const dt=clamp(time-last,0,40);
  last=time;
  yaw=wrap(yaw+dt*(rotating?.000023:speed));
  speed*=Math.exp(-dt/220);
  draw();
  if(rotating||Math.abs(speed)>.000002)frame=requestAnimationFrame(tick);
}
function start(){last=performance.now();frame=requestAnimationFrame(tick)}
$('#rotate').onclick=()=>{
  if(rotating){stop();return}
  dismissHint();stop();rotating=true;
  $('#rotate').setAttribute('aria-pressed','true');
  $('#rotate i').innerHTML=icon('pause');
  start();
};
function zoom(factor){
  stop();dismissHint();scale=clamp(scale*factor,.9,2.25);draw();
}
$('#plus').onclick=()=>zoom(1.18);
$('#minus').onclick=()=>zoom(1/1.18);
$('#reset').onclick=reset;
$('#prev').onclick=()=>go(active-1);
$('#next').onclick=()=>go(active+1);
scene.addEventListener('wheel',e=>{
  e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-120,120)*.0015));
},{passive:false});
function separation(){
  const [a,b]=pointers.values();
  return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
}
scene.onpointerdown=e=>{
  if(!texture||e.button!==0)return;
  stop();dismissHint();
  scene.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,e);
};
scene.onpointermove=e=>{
  const old=pointers.get(e.pointerId);
  if(!old)return;
  if(pointers.size>1){
    const before=separation();
    pointers.set(e.pointerId,e);
    zoom(separation()/before);
    return;
  }
  const dx=(old.clientX-e.clientX)*span/width;
  yaw=wrap(yaw+dx);
  pitch+=(old.clientY-e.clientY)*vertical/height;
  const dt=e.timeStamp-old.timeStamp;
  speed=dt>80?0:clamp(.55*speed+.45*dx/Math.max(8,dt),-.00085,.00085);
  pointers.set(e.pointerId,e);
  draw();
};
scene.onlostpointercapture=e=>{
  const old=pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if(old&&!pointers.size&&e.timeStamp-old.timeStamp<65&&!reduce.matches&&speed)start();
};
scene.onpointercancel=()=>{pointers.clear();stop()};
scene.ondblclick=()=>scale>1?reset():zoom(1.55);
window.addEventListener('resize',resize);
window.addEventListener('hashchange',route);
function route(){
  go(Math.max(0,rooms.findIndex(room=>room.id===location.hash.slice(1))));
}

function openPanel(type,title){
  stop();
  modal.className=type;
  $('#modalTitle').textContent=title;
  content.replaceChildren();
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  $('#close').focus();
}
$('#close').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal)modal.close()};
$('#plan').onclick=()=>{
  openPanel('plan','Floor plan');
  content.innerHTML='<div class="map"><img src="assets/originals/22.jpg" width="2282" height="1284" style="height:auto" alt="Furnished plan of the apartment with the terrace on the right"></div><div class="legend"></div>';
  rooms.forEach((r,i)=>{
    const pin=document.createElement('button'), label=document.createElement('button');
    pin.className='pin';
    pin.ariaLabel=r.name;
    pin.textContent=number(i);
    pin.style.left=r.map[0]+'%';
    pin.style.top=r.map[1]+'%';
    label.innerHTML='<span>'+number(i)+'</span> '+r.name;
    for(const b of [pin,label]){
      b.onclick=()=>go(i);
      b.setAttribute('aria-current',i===active);
    }
    $('.map').append(pin);$('.legend').append(label);
  });
};
$('#info').onclick=()=>{
  openPanel('info','About the project');
  content.innerHTML='<p>Arkvizion designed this two-bedroom apartment in Durrës, Albania. Pale oak floors connect the kitchen and living room, where sliding glass doors open onto a planted terrace with a plunge pool.</p><p class="note">The 360° views are AI reconstructions based on Arkvizion’s original renders. Furniture, proportions and views may vary. See the gallery for the original design.</p><p class="note">Drag to look around, pinch or scroll to zoom, and select a white arrow to change rooms. Tap the 360° dial to start or pause rotation.</p><button class="action glass">'+icon('image')+' View original renders</button>';
  $('.action').onclick=()=>$('#gallery').click();
};
const stills=rooms.flatMap(r=>r.stills.map(id=>({id,room:r.name})));
let photo=0;
function showPhoto(n){
  photo=(n+stills.length)%stills.length;
  const item=stills[photo];
  $('.gallery img').src='assets/originals/'+item.id+'.jpg';
  $('.gallery img').alt=item.room+' · Original render '+(photo+1);
  $('#photoCount').textContent=item.room+'  ·  '+number(photo)+' / '+stills.length;
}
$('#gallery').onclick=()=>{
  openPanel('gallery','Original renders');
  content.innerHTML='<img alt=""><div class="gallery-controls"><button class="circle glass" aria-label="Previous image">'+icon('left')+'</button><span id="photoCount" aria-live="polite"></span><button class="circle glass" aria-label="Next image">'+icon('right')+'</button></div>';
  $('.gallery-controls button').onclick=()=>showPhoto(photo-1);
  $('.gallery-controls button:last-child').onclick=()=>showPhoto(photo+1);
  showPhoto(stills.findIndex(s=>s.room===rooms[Math.max(0,active)].name));
  let origin;
  $('.gallery img').ontouchstart=e=>{origin=e.touches[0].clientX};
  $('.gallery img').ontouchend=e=>{
    const dx=origin-e.changedTouches[0].clientX;
    if(Math.abs(dx)>55)showPhoto(photo+Math.sign(dx));
  };
};
$('#full').hidden=!document.fullscreenEnabled;
$('#full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{notice('Fullscreen unavailable');setTimeout(()=>notice(''),2200)}
};
document.onfullscreenchange=()=>{
  const full=!!document.fullscreenElement;
  $('#full').innerHTML=icon(full?'exit':'full');
  $('#full').ariaLabel=$('#full').dataset.tip=full?'Exit fullscreen':'Enter fullscreen';
};
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const k=e.key;
  if(modal.open){
    if(modal.className==='gallery'&&['ArrowRight','ArrowLeft'].includes(k))showPhoto(photo+(k==='ArrowRight'?1:-1));
    return;
  }
  if(!texture)return;
  if(/^[1-5]$/.test(k)){go(Number(k)-1);return}
  if(k==='Home')reset();
  if(k==='+'||k==='=')zoom(1.15);
  if(k==='-')zoom(1/1.15);
  if(k.startsWith('Arrow')){
    e.preventDefault();stop();dismissHint();
    yaw=wrap(yaw+span*.07*((k==='ArrowRight')-(k==='ArrowLeft')));
    pitch+=vertical*.07*((k==='ArrowDown')-(k==='ArrowUp'));
    draw();
  }
});
resize();
route();
