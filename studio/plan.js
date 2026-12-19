// Plan coordinates in metres, with the kitchen at (0, 0) and +y towards the bedrooms.
// Entries are x, y, eye height, heading, depression, room number and display name.
export const stops={
  living:[5.04,2.84,1.346,.757,.178,0,'Living room'],
  salon:[6.29,2.824,1.35,.089,.136,0,'Sofa view'],
  dining:[4.78,2.57,1.46,-.836,.209,1,'Dining area'],
  kitchen:[2.43,2.33,1.49,-.412,.175,2,'Kitchen'],
  entry:[1.07,2.77,1.5,1.399,.144,3,'Entrance'],
  suite:[5.539,4.205,1.379,2.427,.178,4,'Main bedroom'],
  vanity:[7.863,5.633,1.43,-.973,.144,4,'Vanity'],
  twin:[3.91,5.35,1.433,-1.892,.197,5,'Twin bedroom'],
  bath:[.949,5.946,1.433,-.48,.32,6,'Bathroom'],
  terrace:[9.174,2.122,1.447,1.967,.197,7,'Terrace'],
  spa:[12.96,4.629,1.775,-2,.298,7,'Plunge pool'],
  sunset:[11.718,2.667,1.33,-1.826,.147,7,'Outdoor lounge']
};
export const rooms=['living','dining','kitchen','entry','suite','twin','bath','terrace'];
export const links={
 living:[['terrace',8.28,2.28,.72],['dining',3.77,1.67,1.01],['suite',5.19,3.54,1.1],['twin',3.943,3.2,1.05],['salon',6.67,2.74,.17],['+Upholstery',6.07,.426,.815]],
 salon:[['living',5.12,2.68,.25],['terrace',8.33,2.297,.89],['kitchen',2.74,1.67,.944],['suite',5.156,3.52,1.143],['+Upholstery',6.19,.426,.736]],
 dining:[['living',5.85,1.885,.661],['kitchen',1.922,1.316,.72],['entry',.796,2.7,.99],['twin',3.948,3.32,1.18],['suite',5.243,3.53,1.1],['+Cabinetry',2.667,.42,2.12]],
 kitchen:[['living',5.45,2.361,.949],['dining',3.786,1.306,.979],['entry',.552,2.691,.89],['bath',.91,4.14,1.02],['+Cabinetry',1.914,.421,1.988]],
 entry:[['kitchen',1.652,1.18,.884],['dining',3.846,1.696,1.16],['living',5.26,2.68,.451],['bath',.853,4.211,1.015],['+Oak flooring',2.329,2.29,.088]],
 suite:[['living',5.198,3.43,1.135],['terrace',8.33,4.672,1.09],['vanity',7.63,3.95,1.043],['+Bed linen',6.399,5.446,.721]],
 vanity:[['suite',6.508,6.28,.895],['terrace',8.32,4.609,1.04],['living',5.187,3.469,1.042],['+Oak flooring',6.056,4.313,.032]],
 twin:[['dining',3.935,3.226,1.112],['+Bed linen',2.175,4.937,.745]],
 bath:[['entry',.859,4.188,1.146]],
 terrace:[['living',8.3,2.333,.891],['suite',8.297,4.602,.942],['spa',11.516,4.894,1.145],['sunset',11.652,1.639,.85],['+Outdoor seating',11.41,.299,.696]],
 spa:[['terrace',9.668,2.398,.62],['suite',8.292,4.558,1.241],['sunset',11.488,1.573,1.12],['+Timber deck',12.856,5.988,.336]],
 sunset:[['living',8.302,2.317,1.073],['spa',11.03,5.663,.821],['terrace',9.107,1.331,.469],['+Outdoor seating',11.905,.325,.624]]
};
export function closest(x,y){
  if(x>=8.32)return y>3.37&&x>10.4?'spa':x>10.63&&y<3.02?'sunset':'terrace';
  if(y>4.15&&x<1.4)return 'bath';
  if(y>3.18&&x>1.4&&x<4.57)return 'twin';
  if(y>3.46&&x>=4.57)return x>7.44?'vanity':'suite';
  if(x<1.65&&y>2.27)return 'entry';
  if(x<3.29)return 'kitchen';
  if(x<4.73)return 'dining';
  return x>5.93&&y>2.22?'salon':'living';
}
export const floor=(x,y)=> x<10.4?0:Math.max(0,Math.min(.29,(y-2.89)*.419));
export function navigation(layout){
  // Include the raised pool and the built-in loungers. The steps are traversable.
  const boxes=layout.blocks.filter(a=>a[5]>.31&&a[4]<1.74);
  boxes.push([10.39,12.48,3.36,7.15,0,.83],[10.39,12.57,3.395,5.166,0,.61]);
  function clear(x,y,r=.145){
    if(x<r||y<r||y>7.15-r||x>13.35-r)return false;
    for(let i=0;i<boxes.length;i++){
      const [a,b,c,d]=boxes[i];
      if(x>a-r&&x<b+r&&y>c-r&&y<d+r)return false;
    }
    return true;
  }
  function line(x,y,a,b){
    const n=Math.ceil(Math.hypot(a-x,b-y)/.045);
    for(let i=1;i<=n;i++)if(!clear(x+(a-x)*i/n,y+(b-y)*i/n))return false;
    return true;
  }
  // Flood-fill a 7.5 cm grid then remove intermediate points with clear sight lines.
  const w=180,h=97,step=.075;
  const map=new Uint8Array(w*h);
  for(let i=0;i<map.length;i++)map[i]=+clear(i%w*step,Math.floor(i/w)*step,.16);
  function route(x,y,a,b){
    if(!clear(a,b))return [];
    if(line(x,y,a,b))return [[a,b]];
    const pos=i=>[i%w*step,Math.floor(i/w)*step];
    function cell(x,y){
      const index=Math.round(x/step)+w*Math.round(y/step);
      return [0,1,-1,w,-w,w+1,w-1,-w+1,-w-1].map(d=>index+d).find(i=>map[i]&&line(x,y,...pos(i)));
    }
    const start=cell(x,y),goal=cell(a,b);
    if(!start||!goal)return [];
    const queue=[start],back=new Int32Array(w*h);
    back[start]=-1;
    for(let k=0;k<queue.length&&!back[goal];k++){
      const i=queue[k];
      for(const j of [i+1,i-1,i+w,i-w])if(map[j]&&!back[j]){back[j]=i;queue.push(j)}
    }
    if(!back[goal])return [];
    const result=[[a,b]];
    for(let k=goal;k!==-1;k=back[k])result.push(pos(k));
    result.push([x,y]);result.reverse();
    const path=[];
    for(let i=0;i<result.length-1;){
      let k=result.length-1;
      while(k>i+1&&!line(...result[i],...result[k]))k--;
      path.push(result[k]);i=k;
    }
    return path;
  }
  return {clear,route};
}
