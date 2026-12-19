import * as T from './three.js';

const tint = `
  uniform vec3 upholstery, flooring, accents;
  vec3 finish(vec3 mask) {
    return mix(vec3(1.),upholstery,mask.r) * mix(vec3(1.),flooring,mask.g) * mix(vec3(1.),accents,mask.b);
  }
  vec2 polar(vec3 d) {
    return vec2(0.5 + atan(d.x,-d.z)/6.2831853, 0.5 + asin(clamp(d.y,-1.,1.))/3.14159265);
  }
`;
const surface = `
  varying vec3 ray;
  void main() {
    ray = position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

const image = async src => {
  const el = new Image();
  el.src = src;
  await el.decode();
  return el;
};
const uniform = value => ({value});
function texture(el){
  const t = new T.Texture(el);
  t.wrapS=T.RepeatWrapping;
  t.needsUpdate=true;
  return t;
}
async function loadMesh() {
  const r=await fetch('studio/architecture.bin');
  if(!r.ok) throw Error('Walk model unavailable');
  const buf=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [n,tri]=new Int32Array(buf,0,2);
  const g=new T.BufferGeometry();
  let offset=8;
  function read(Type, len){
    const count=Type.BYTES_PER_ELEMENT*len;
    const a=new Type(buf.slice(offset,offset+count));
    offset+=count;
    return a;
  }
  const position=Float32Array.from(read(Int32Array,n*3),x=>x/3900);
  g.setAttribute('position',new T.BufferAttribute(position,3));
  g.setAttribute('normal',new T.BufferAttribute(read(Int8Array,n*3),3,true));
  g.setAttribute('uv',new T.Float32BufferAttribute(Float32Array.from(read(Int16Array,n*2),x=>x/900),2));
  g.setAttribute('finishId',new T.BufferAttribute(read(Uint8Array,n),1));
  const light=read(Uint8Array,6*n);
  const day=new Uint8Array(n*3),night=day.slice();
  for(let i=0;i<n*3;i++){
    const j=6*Math.floor(i/3)+i%3;
    day[i]=light[j];night[i]=light[j+3];
  }
  g.setAttribute('sunlit',new T.BufferAttribute(day,3,true));
  g.setAttribute('lamplit',new T.BufferAttribute(night,3,true));
  g.setAttribute('shadow',new T.BufferAttribute(read(Uint8Array,n),1,true));
  const indices=read(Int32Array,tri*3);
  for(let i=1;i<indices.length;i++)indices[i]+=indices[i-1];
  g.setIndex(new T.BufferAttribute(new Uint32Array(indices.buffer),1));
  return g;
}

async function materials(spec){
  const size=768;
  const data=new Uint8Array(size*size*4*9);
  const helper=document.createElement('canvas');
  helper.width=helper.height=size;
  const ctx=helper.getContext('2d',{willReadFrequently:true});
  await Promise.all(spec.means.slice(0,9).map(async (_,i)=>{
    const img=await image('studio/tex/'+(i+1)+'.webp');
    ctx.drawImage(img,0,0,size,size);
    data.set(ctx.getImageData(0,0,size,size).data,i*size*size*4);
  }));
  const tex=new T.DataArrayTexture(data,size,size,9);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.needsUpdate=true;
  return tex;
}

const lighting=`
  uniform float night;
  vec3 tonemap(vec3 value){
    vec3 v=max(value*.86*mix(1.,.87,night)-.011,vec3(0.));
    return sqrt(clamp(v*(1.76*v+.524)/(v*(1.72*v+1.034)+.388),0.,1.));
  }
`;
async function buildWorld(spec,uniforms) {
  const scene=new T.Scene();
  const [mesh,tex,vista,sunmap]=await Promise.all([
    loadMesh(),materials(spec),image('studio/tex/10.webp'),image('studio/tex/sun.webp')
  ]);
  const sunlight=texture(sunmap);
  sunlight.magFilter=sunlight.minFilter=T.NearestFilter;
  sunlight.generateMipmaps=false;
  const backdrop=new T.Mesh(new T.SphereGeometry(32,32,24),new T.ShaderMaterial({
    uniforms:{night:uniforms.night,sky:uniform(texture(vista))},side:T.BackSide,vertexShader:surface,
    fragmentShader:lighting+`
      uniform sampler2D sky;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float a=atan(d.z,d.x);
        float b=.448+.51*asin(d.y);
        float f=smoothstep(.6,.82,d.y);
        float ux=.656+a*.285;
        if(ux>1.)ux=1.-(ux-1.)*.638;
        if(ux<0.)ux=-ux*2.74;
        vec3 rgb=texture2D(sky,vec2(clamp(ux,.001,.999),b)).rgb;
        rgb=mix(rgb,vec3(.67,.78,.92),min(f,1.));
        float glow=pow(max(0.,dot(d,normalize(vec3(1.,.467,.373)))),122.);
        vec3 daySky=rgb*rgb*vec3(2.27,2.21,2.17)+glow*vec3(3.,2.36,1.73);
        vec3 dusk=rgb*rgb*vec3(.12,.276,.666)+vec3(.13,.069,.052)*pow(1.-abs(d.y),8.);
        gl_FragColor=vec4(tonemap(mix(daySky,dusk,night)),1.);
      }`
  }));
  scene.add(backdrop);
  const library=Object.values(spec.materials);
  const wall=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{
      ...uniforms, sunmap:uniform(sunlight), maps:uniform(tex),
      colors:uniform(library.map(m=>new T.Vector3(...m.slice(1,4)))),
      layer:uniform(library.map(m=>m[4])),
      shine:uniform(library.map(m=>m[6])),
      average:uniform(spec.means.slice(0,9).map(a=>new T.Vector3(...a)))
    },
    vertexShader:`
      attribute vec3 sunlit,lamplit;
      attribute float shadow,finishId;
      varying vec3 diffuse,artificial,n,pos;
      varying vec2 st;
      varying float vis;
      flat varying int id;
      void main(){
        diffuse=sunlit*sunlit*9.; artificial=lamplit*lamplit*9.;
        n=normal; pos=position; st=uv; vis=shadow; id=int(finishId+.5);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:tint+lighting+`
      uniform highp sampler2DArray maps;
      uniform sampler2D probe, sunmap;
      float sunlight(vec3 p){
        vec2 uv=vec2((p.z-p.x*.373+5.75)/13.5,1.-(p.y-p.x*.467+6.75)/10.);
        float s=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 sampleAt=uv+vec2(float(i),float(j))/2304.;
          vec2 depth=texture2D(sunmap,sampleAt).rg;
          s+=step(dot(depth,vec2(256.,1.))*255.,(1.+p.x+.007)*4096.);
        }
        return s/9.;
      }
      uniform vec3 colors[39],average[9];
      uniform float layer[39],shine[39],clock;
      varying vec3 diffuse,artificial,n,pos;
      varying vec2 st;
      varying float vis;
      flat varying int id;
      void main(){
        vec3 d=normalize(pos-cameraPosition);
        vec3 N=normalize(n); if(dot(d,N)>0.) N=-N;
        vec3 sun=normalize(vec3(1.,.467,.373));
        float direct=night<.5&&dot(N,sun)>.0?sunlight(pos+N*.009):0.;
        vec3 light=mix(diffuse+max(dot(N,sun),0.)*direct*vec3(3.05,2.31,1.6),artificial,night);
        vec3 albedo=colors[id];
        int m=int(layer[id]+.5);
        if(m>0){
          vec3 a=texture(maps,vec3(st,float(m-1))).rgb/average[m-1];
          if(m==2)a=mix(vec3(1.),a,.57);
          else if(m==4||m==5||m==7)a=mix(vec3(1.),a,1.37);
          albedo*=a;
        }
        if(id==26){
          float a=sin(pos.x*27.+pos.z*35.+clock)+sin(pos.x*43.-pos.z*26.+clock*.83);
          float b=cos(pos.x*24.+pos.z*36.+clock)-sin(pos.x*41.-pos.z*23.+clock*.7);
          N=normalize(vec3(.048*a,1.,.058*b));
          light+=vec3(.092,.46,.54);albedo*=.94+.11*a+.087*b;
        }
        vec3 base=light*albedo*albedo;
        float fres=pow(max(0.,1.-abs(dot(d,N))),5.);
        vec3 r=reflect(d,N);
        if(m>0||id<5){
          float spec=pow(max(dot(r,sun),0.),id==10?23.:6.);
          base+=vec3(3.05,2.31,1.6)*(.069+fres*.21)*spec*direct*(1.-night)+light*(.046*fres);
        }
        vec3 color=tonemap(base);
        if(shine[id]>.01){
          vec3 bounce=texture2D(probe,polar(r),1.7).rgb;
          color=mix(color,bounce,sqrt(shine[id])*(id==25?.95:.78)+.15*fres);
        }
        vec3 mask=vec3(float(id==16||id==17||id==18),float(id==10||id==13),float(id==3||id==22||id==38));
        gl_FragColor=vec4(color*finish(mask),1.);
      }`
  });
  // Each sector shares the index and vertex buffers. Three culls sectors outside the frustum.
  let first=0;
  for(const [count,x,y,z,radius] of spec.chunks){
    const piece=new T.BufferGeometry();
    piece.attributes=mesh.attributes;
    piece.setIndex(mesh.index);
    piece.setDrawRange(first,count);
    piece.boundingSphere=new T.Sphere(new T.Vector3(x,y,z),radius);
    scene.add(new T.Mesh(piece,wall));
    first+=count;
  }
  return {scene,backdrop};
}

export class Viewer {
  constructor(stage){
    this.stage=stage;
    this.gpu=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    this.canvas=this.gpu.domElement;
    stage.append(this.canvas);
    this.camera=new T.PerspectiveCamera(65,1,.018,55);
    this.uniforms={
      upholstery:uniform(new T.Vector3(1,1,1)),flooring:uniform(new T.Vector3(1,1,1)),accents:uniform(new T.Vector3(1,1,1)),
      probe:uniform(null),mask:uniform(null),night:uniform(0),clock:uniform(0)
    };
    this.panorama=new T.Scene();
    this.ball=new T.Mesh(new T.SphereGeometry(23,40,32),new T.ShaderMaterial({
      side:T.BackSide,uniforms:this.uniforms,vertexShader:surface,
      fragmentShader:tint+`
        varying vec3 ray;
        uniform sampler2D probe,mask;
        void main(){
          vec2 p=polar(normalize(ray));
          vec3 c=texture2D(probe,p).rgb;
          gl_FragColor=vec4(c*finish(texture2D(mask,p).rgb),1.);
        }`
    }));
    this.panorama.add(this.ball);
  }
  async prepare(spec){
    if(!this.model)this.model=await buildWorld(spec,this.uniforms);
  }
  async load(id,night,walk){
    const dir=walk?'small':'views';
    const key=id+(night?'-night':'');
    const token=++this.sequence;
    const [pic,mask]=await Promise.all([
      image('studio/'+dir+'/'+key+'.jpg').catch(()=>image('studio/small/'+key+'.jpg')),
      image('studio/small/'+id+'-mask.webp')
    ]);
    if(token!==this.sequence)return false;
    this.freeze();
    const u=this.uniforms;
    u.probe.value?.dispose();u.mask.value?.dispose();
    u.probe.value=texture(pic);
    u.mask.value=texture(mask);
    u.night.value=+night;
    this.walk=walk;
    return true;
  }
  sequence=0;
  // Keep the environment sampled by glossy surfaces local to the current room.
  async refreshProbe(id,night){
    const token=++this.sequence;
    try{
      const pic=await image('studio/small/'+id+(night?'-night':'')+'.jpg');
      if(this.walk&&token===this.sequence){
        this.uniforms.probe.value.dispose();
        this.uniforms.probe.value=texture(pic);
        this.changed();
      }
    }catch{/* The previous probe still provides a reflection. */}
  }
  freeze(){
    if(!this.uniforms.probe.value||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const old=document.createElement('canvas');
    old.className='transition';
    old.width=this.canvas.width;old.height=this.canvas.height;
    this.gpu.render(this.walk?this.model.scene:this.panorama,this.camera);
    old.getContext('2d').drawImage(this.canvas,0,0);
    this.stage.append(old);
    old.animate([{opacity:1},{opacity:0}],{duration:430,easing:'ease-out'}).onfinish=()=>old.remove();
  }
  resize(){
    const cap=this.walk?1640:2680;
    this.gpu.setPixelRatio(Math.min(devicePixelRatio,cap/Math.max(innerWidth,innerHeight),2));
    this.gpu.setSize(innerWidth,innerHeight,false);
    this.camera.aspect=innerWidth/innerHeight;
  }
  draw({x,y,z,yaw,pitch,zoom}){
    const cam=this.camera;
    cam.fov=2*Math.atan(Math.min(cam.aspect<.84?.894:.79,1.174/cam.aspect)/zoom)*180/Math.PI;
    cam.position.set(x,z,y);
    cam.rotation.set(-pitch,-yaw,0,'YXZ');
    cam.updateProjectionMatrix();
    this.uniforms.clock.value=performance.now()*.001;
    const origin=this.walk?this.model.backdrop:this.ball;
    origin.position.copy(cam.position);
    this.gpu.render(this.walk?this.model.scene:this.panorama,cam);
  }
  direction(x,y){
    const p=new T.Vector3(x/innerWidth*2-1,1-y/innerHeight*2,.5).unproject(this.camera).sub(this.camera.position).normalize();
    return [p.x,p.z,p.y];
  }
  screen(x,y,z){
    const v=new T.Vector3(x,z,y).project(this.camera);
    if(v.z>1||v.z<0)return null;
    return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
  }
}
