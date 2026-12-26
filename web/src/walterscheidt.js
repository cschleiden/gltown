// Peter-Walterscheidt-Straße, looking from the cul-de-sac towards the gardens.
// Local +x runs from 43 to 39. All heights below are relative to the survey base.
import * as THREE from 'three';
import { builder, rect, side } from './masonry.js';

const iron = '#343536', zinc = '#656663', slate = '#464854', wood = '#51382b';
const trim = (b, color, ...bounds) => b.box('render', color, ...bounds);

export function walterscheidt(world, site) {
  const [x,z,a] = site.at, s = Math.sin(a), c = Math.cos(a);
  const at = (u,v) => [x+c*u+s*v, z-s*u+c*v];
  const root = builder(world, [x,z], [s,c], site.houses[0].base);
  for (const h of site.houses) {
    const { left, width:w, depth:d, number:n } = h;
    const e = h.eaves - site.houses[0].base, peak = h.ridge - site.houses[0].base;
    const old = n === 39, color = old ? '#eadaaf' : n === 41 ? '#f5f4ed' : '#eeeae4';
    const b = side(root, left, 0), back = side(root, left+w, -d, 180);
    root.k.wear.age = old ? .34 : .08;
    elevation(b, n, w, e, peak, color, false);
    elevation(back, n, w, e, peak, color, true);
    // The short return behind 39 is exposed where the two deeper houses continue.
    if (old || n === 41) {
      const end = old ? 0 : -9.04;
      trim(b, color, w-.18,w, -1,e, -d,end);
      if (old) b.box('slates', slate, w,w+.025,5.63,e,-d,0,3);
    }
    if (n === 43) trim(b,color,0,.18,-1,e,-d,0);
    roof(b, w, d, e, peak, n);
    const corners = [[left,0],[left+w,0],[left+w,-d],[left,-d]].map(p => at(...p));
    world.solid([corners]);
    corners.forEach((p,i) => world.wall(p,corners[(i+1)%4],h.eaves-80));
  }
  // Garden screen, parallel to the fronts.
  for (let j=0;j<3;j++) {
    const u = 7.65 + j*1.78;
    trim(root,wood,u,u+.09,-.5,1.65,1.12,1.22);
    for(let i=0;i<15;i++) trim(root,i%2?'#a16439':'#ad7042',u+.08,u+1.78,i*.134-.38,i*.134-.25,1.14,1.2);
  }
  world.wall(at(7.65,1.17),at(12.99,1.17),site.houses[0].base-80+1.65);
  return root.done(world.mats);
}

function elevation(b,n,w,e,peak,color,rear) {
  const old = n===39, mid = w/2, dark = old ? wood : iron;
  const door = rear ? 2 : old ? 5.46 : n===41 ? 4.55 : 2.4;
  const windows = rear ? [rect(5.42,.22,2.65,2.24),rect(2,3.58,1.7,1.46),rect(5.4,3.58,1.7,1.46)] :
    old ? [rect(2,.91,1.48,1.51),rect(2,3.73,1.5,1.48),rect(5.36,3.73,1.5,1.48)] :
    n===41 ? [rect(1.66,1,.72,1.36),rect(2,3.98,2.98,1.27),rect(5.63,3.55,1.72,1.76)] :
    [rect(5.48,.96,.91,1.4),rect(1.85,3.56,1.7,1.75),rect(5.33,3.98,2.94,1.27)];
  const loft = rect(mid,old?6.49:6.04,old?1.15:1.14,old?1.52:2.31);
  const opening = rect(door,.08,rear?1.15:1.39,2.31);
  const seam = old ? 5.63 : e;
  const top = [[0,seam],[w,seam],[w,e],[mid,peak],[0,e]];
  if(old) b.wall('slates',slate,top,[loft],-.21,.025,3);
  b.wall('render',color,old?[[0,-1],[w,-1],[w,seam],[0,seam]]:[[0,-1],[w,-1],[w,e],[mid,peak],[0,e]],
    [...windows,opening,...(old?[]:[loft])],-.22,0);
  trim(b,'#79766e',0,w,-.85,.075,0,.022);
  for(const o of [...windows,loft]) {
    b.glaze(o,-.13,{hex:dark,lights:o.w>2.1?2:1,panes:[1,1],frame:.084,sky:.75});
    trim(b,zinc,o.x-o.w/2-.05,o.x+o.w/2+.05,o.y-.055,o.y,-.135,.095);
  }
  if(old && !rear) { // partly closed roller blind
    for(let i=0;i<10;i++) trim(b,'#b9b7ac',4.62,6.1,5.15-i*.054,5.2-i*.054,-.065,-.04);
  }
  b.glaze(opening,-.14,{hex:dark,lights:1,panes:[1,1],frame:.09});
  trim(b,dark,door-.49,door+.5,.12,2.34,-.12,-.04);
  trim(b,'#a7a399',door+.35,door+.39,.94,1.47,-.04,.055);
  trim(b,'#87827a',door-.94,door+.94,-.55,old ? .27 : .345,0,.8);
  if(rear) return;
  const end = old ? 1.19 : .96;
  trim(b,dark,door-end,door+end,2.49,2.6,-.04,.96);
  if(old) {
    b.add('tiles',new THREE.BoxGeometry(2.54,.11,1.19).rotateX(.29).translate(door,2.7,.52),'#593a30',3);
    for(const x of [door-1,door+1]) {
      trim(b,wood,x-.055,x+.055,-.32,2.55,.82,.93);
      b.add('render',new THREE.BoxGeometry(.08,.09,.89).rotateX(-.68).translate(x,2.2,.45),wood);
    }
  }
  const post = door+1.05;
  trim(b,iron,post-.2,post+.2,1.02,1.4,0,.13);
  trim(b,zinc,post-.17,post+.17,1.29,1.33,.13,.15);
  trim(b,'#ede4c9',post-.07,post+.07,1.86,2.12,0,.12);
  numberPlate(b,door-.98,n);
  b.pipe(w-.085,.075,-.45,e,zinc);
  if(!old) pump(b,n===41 ? .84 : 6.66);
}

// Heat pumps with a concentric grille below the strip windows.
function pump(b,x) {
  trim(b,'#eceae5',x-.53,x+.53,.08,.97,.05,.53);
  trim(b,iron,x-.43,x+.25,.19,.87,.53,.55);
  for (let i=1;i<=6;i++) b.add('render',new THREE.TorusGeometry(i*.052,.009,4,20).translate(x-.09,.53,.565),'#9d9f9c');
  for (const u of [-.37,.37]) trim(b,zinc,x+u-.05,x+u+.05,-.28,.09,.09,.5);
}

function roof(b,w,d,e,peak,n) {
  const half=w/2, slope=(peak-e)/half, angle=Math.atan(slope);
  const tile=n===39?'#594b42':'#37383c';
  for (const sign of [-1,1]) {
    const extra = (sign===1?n===39:n===43) ? .22 : 0;
    const span=half+extra;
    const onSlope = (mat,color,u,v,length,depth,thick,raise) => {
      const g=new THREE.BoxGeometry(length,thick,depth).rotateZ(-sign*angle);
      b.add(mat,g.translate(half+sign*u,peak-u*slope+raise,v),color,3.4);
    };
    onSlope('tiles',tile,span/2,-d/2,span/Math.cos(angle),d+.38,.15,.03);
    for(const v of [.18,-d-.18]) onSlope('render',iron,span/2,v,span/Math.cos(angle),.065,.18,0);
    const x=half+sign*span;
    trim(b,zinc,x-.08,x+.08,e-extra*slope-.12,e-extra*slope+.02,-d-.17,.17);
    if (n===39 && sign===1) for(const v of [-2.15,-5.8]) {
      onSlope('render',zinc,2,v,1.36,1.06,.12,.18);
      onSlope('render','#647886',2,v,1.18,.9,.07,.28);
    }
  }
  trim(b,tile,half-.096,half+.096,peak,peak+.17,-d-.21,.21);
  if(n===39) {
    trim(b,slate,w-.91,w-.35,e-.24,peak+.14,-d+.64,-d+1.21);
    trim(b,zinc,w-1.01,w-.25,peak+.14,peak+.25,-d+.54,-d+1.31);
  }
}

// Enamel plaques made of geometry so the digits stay sharp at walking distance.
function numberPlate(b,x,n) {
  trim(b,iron,x-.17,x+.17,1.61,1.88,.01,.055);
  const strokes = {1:'bc',3:'abcdg',4:'bcfg',9:'abcdfg'};
  const segments = {a:[0,.085], b:[.043,.043], c:[.043,-.043], d:[0,-.085],
    f:[-.043,.043], g:[0,0]};
  [...String(n)].forEach((digit,i) => {
    for(const key of strokes[digit]) {
      const [u,v]=segments[key], cx=x+(i-.5)*.135+u, cy=1.745+v;
      const dx=u ? .009 : .05, dy=u ? .05 : .009;
      trim(b,'#fffdf0',cx-dx,cx+dx,cy-dy,cy+dy,.055,.068);
    }
  });
}
