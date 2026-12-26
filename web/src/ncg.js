// The campus rises uphill from the 2009 extension to Reuterstraße.
// Wing coordinates use the main building's axes and absolute roof elevations.
import * as THREE from 'three';
import { builder, side, rect } from './masonry.js';

const concrete = '#e0dcd0', steel = '#44494b', red = '#a23e33', gold = '#e2ac32';
const box = (b, color, ...args) => b.box('render', color, ...args);
export function ncg(world, site) {
  const [x,z,a] = site.at, s=Math.sin(a), c=Math.cos(a);
  const root=builder(world,[x,z],[s,c],110);
  root.k.wear.age=.17;
  for (const [name,u,v,angle,w,d,roof] of site.wings) {
    const b=side(root,u,v,angle), top=roof-110, turn=a+angle*Math.PI/180;
    const point=(i,j)=>[x+c*u+s*v+i*Math.cos(turn)+j*Math.sin(turn),
      z-s*u+c*v-i*Math.sin(turn)+j*Math.cos(turn)];
    const footprint=[point(0,0),point(w,0),point(w,-d),point(0,-d)];
    world.solid([footprint]);
    footprint.forEach((p,i)=>world.wall(p,footprint[(i+1)%4],roof-80));

    // Recessed flat roof, parapet, zinc cap and individual ventilation heads.
    box(b,'#868783',.12,w-.12,top-.48,top-.33,-d+.12,-.12);
    const faces=[[0,0,0,w],[w,0,90,d],[w,-d,180,w],[0,-d,-90,d]];
    for(const [i,[X,Z,rot,length]] of faces.entries()) {
      const f=side(root,...rotate(u,v,angle,X,Z),angle+rot);
      box(f,steel,-.05,length+.05,top-.1,top,-.32,.09);
      wall(f,length,top,name,i);
    }
    if(name==='main'||name==='street') {
      for(let t=5;t<d-2;t+=8) {
        box(b,'#b9babc',3,4.8,top-.35,top+.28,-t-1.3,-t);
        box(b,steel,2.95,4.85,top+.28,top+.36,-t-1.35,-t+.05);
      }
    }
    if(name==='hall') {
      for(let i=0;i<5;i++) box(b,'#9baeb6',3+i*5.3,7+i*5.3,top-.34,top+.18,-15,-11);
      // Barrel skylight visible on the aerial photograph.
      const vault=new THREE.CylinderGeometry(3,3,w-.8,16,1,true,0,Math.PI);
      b.add('render',vault.rotateZ(Math.PI/2).translate(w/2,top-.32,-18),'#c5d3d5');
    }
  }
  // Timber-topped planters beside the two courtyard planting beds.
  for (const [v,levels] of [[35,[6,6.2]],[49,[4.24,4.33]]]) {
    for(const [index,u] of [30.6,33.4].entries()) {
      const X=x+c*u+s*v, Z=z-s*u+c*v;
      // Surveyed centre heights in the adjoining tile, which may still be loading.
      const y=levels[index];
      box(root,concrete,u-.32,u+.32,y-.45,y+.36,v-1.6,v+1.6);
      for(let j=0;j<4;j++) box(root,'#a57749',u-.34+j*.17,u-.19+j*.17,y+.36,y+.45,v-1.63,v+1.63);
      world.wall([X-s*1.6,Z-c*1.6],[X+s*1.6,Z+c*1.6],y+30.45);
    }
  }
  return root.done(world.mats);
}
function rotate(x,z,angle,u,v) {
  const r=angle*Math.PI/180;
  return [x+u*Math.cos(r)+v*Math.sin(r),z-u*Math.sin(r)+v*Math.cos(r)];
}

function wall(b,w,h,name,i) {
  const tower=name==='tower', south=name==='south', hall=name==='hall';
  const color=tower?'#a5a9b4':south?'#eef0e8':concrete;
  box(b,color,0,w,-5,h-.1,-.28,-.02);
  if(tower) {
    for(let j=1;j<4;j++) box(b,steel,0,w,j*3.4,j*3.4+.035,-.02,.015);
    for(let j=1;j<4;j++) box(b,steel,j*w/4,j*w/4+.03,0,h,-.02,.015);
    if(i===3) entrance(b,w/2,1.16,4.8);
    else for(const [x,y,width,height] of [[2,6,2.1,.65],[7,4,2.1,.65],[7,8.2,.7,2.25]])
      b.glaze(rect(x,y,width,height),.012,{hex:steel,lights:1,panes:[1,1]});
    return;
  }
  if((south && i%2) || (hall && i%2)) return;
  const count=Math.floor((w-1)/3.75), size=(w-1)/count;
  const floors=south ? (i===0 ? 3 : 2) : hall ? 1 : 4;
  const step=south?3.65:3.55;
  const accent=south?gold:red;
  for(let floor=0;floor<floors;floor++) {
    const y=h-3.12-floor*step;
    if(hall && i===0) break;
    for(let j=0;j<count;j++) {
      const x=.5+size*(j+.5), width=size-(name==='west' ? .66 : .23);
      box(b,accent,x-width/2,x+width/2,y-.53,y+.03,-.015,.025);
      b.glaze(rect(x,y,width,2.42),.04,{lights:3,panes:[1,1],hex:'#515654',frame:.065,transom:.74});
      box(b,south?gold:concrete,x-width/2-.07,x+width/2+.07,y+2.42,y+2.53,0,.25);
      if(south) box(b,gold,x-width/2-.08,x-width/2,y-.54,y+2.52,0,.1);
    }
    box(b,'#b9b8ae',.12,w-.12,y-.65,y-.55,0,.18);
  }
  if(hall && i===0) {
    for(let j=0;j<14;j++) b.glaze(rect(1.5+j*2.1,4.83,2.03,5.45),.06,{lights:1,panes:[1,2],hex:steel});
    entrance(b,w/2,7.18,8.2);
  }
  if(south) box(b,steel,-.38,w+.38,h-.35,h-.19,-.2,.95);
  for(const x of [.26,w-.26]) b.pipe(x,.14,-2,h-.24,'#737777',.085);
}

function entrance(b,x,y,w) {
  box(b,steel,x-w/2,x+w/2,y-.8,y+3.2,.17,.26);
  for(let i=-2;i<2;i++) {
    const u=x+(i+.5)*w/4;
    b.glaze(rect(u,y-.34,w/4-.11,3.34),.28,{lights:1,panes:[1,1],hex:red});
    box(b,'#dbd5bc',u+.21,u+.25,y+.6,y+1.5,.38,.45);
  }
  box(b,steel,x-w/2-.45,x+w/2+.45,y+3.19,y+3.44,0,2.5);
  for(const u of [x-w/2,x+w/2]) box(b,steel,u-.08,u+.08,y-2,y+3.2,2.1,2.25);
  box(b,steel,x-1.8,x+1.8,y+3.44,y+4.62,.13,.29);
  const letters=['1000111001101011001110001','0111110000100001000001111','0111110000101111000101111'];
  letters.forEach((glyph,i)=>{
    for(let j=0;j<25;j++) if(glyph[j]==='1') {
      const u=x+(i-1)*1.05+(j%5-2)*.16, v=y+4.05+(2-Math.floor(j/5))*.16;
      box(b,'#faf6ec',u-.081,u+.081,v-.081,v+.081,.30,.38);
    }
  });
}
