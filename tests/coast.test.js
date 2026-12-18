"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../public/shared/drift-physics.js");
const track = P.makeTrack("city"), coast = track.lot.city.coast;

function drive(x,z,heading,seconds) {
  const car=P.newCar({x,z,heading});
  let hit=0;
  for(let i=0;i<60*seconds;i++){
    P.stepCar(car,{throttle:1},1/60,track,1000+i*1000/60);
    hit=Math.max(hit,car.hit);
  }
  return {...car,hit};
}

test("Midori: alle vier Ausfahrten in beide Richtungen frei",()=>{
  for(const s of [-1,1]) for(const horizontal of [false,true]) for(const dir of [-1,1]){
    const a=320-dir*22, b=124*s;
    const p=horizontal ? drive(a,b,dir*Math.PI/2,3) : drive(b,a,dir>0?0:Math.PI,3);
    assert.ok(((horizontal?p.x:p.z)-320)*dir>17);
    assert.equal(p.hit,0);
    assert.equal(coast.height(horizontal?320:b,horizontal?b:320),track.lot.city.deck);
  }
});

test("Midori: Straße bleibt im fahrbaren Bereich, auch entlang der Steigungen",()=>{
  let total=0;
  for(const {nodes,width,name} of coast.routes){
    for(let i=1;i<nodes.length;i++){
      const [x,z]=nodes[i-1],[u,v]=nodes[i],length=Math.hypot(u-x,v-z);
      total+=length;
      assert.ok(coast.distance((x+u)/2,(z+v)/2)<=-width+.001,name);
      assert.ok(Math.abs(coast.height(x,z)-coast.height(u,v))<.2*length,name);
    }
  }
  assert.ok(total>4000);
});

test("Midori: Kaimauern und Donut-Inseln begrenzen das Auto",()=>{
  const wall=drive(340,-124,Math.PI,3);
  assert.ok(wall.hit>0 && coast.distance(wall.x,wall.z)<0);
  for(const [x,z,r] of coast.edges){
    const p=drive(x-23,z,Math.PI/2,2.4);
    assert.ok(p.hit>0 && p.x<=x-r);
  }
});

test("Midori: alle Wege und Driftplätze sind auf der Karte sichtbar",async()=>{
  const {fitTrack,trackPath}=await import("../public/js/hud.js");
  for(const [w,h] of [[150,92],[240,240]]){
    const project=fitTrack(track,w,h,8);
    assert.doesNotMatch(trackPath(track,w,h),/NaN|Infinity/);
    for(const route of coast.routes)for(const [x,z] of route.nodes){
      const [u,v]=project({x,z});
      assert.ok(u>=8 && v>=8 && u<=w-8 && v<=h-8);
    }
    for(const zone of coast.zones)for(const dir of [-1,1]){
      const [u,v]=project({x:zone.x+dir*zone.r,z:zone.z+dir*zone.r});
      assert.ok(u>=8 && v>=8 && u<=w-8 && v<=h-8);
    }
  }
});

// Real Three.js geometry, no WebGL context. Only canvas texture drawing is stubbed.
test("Midori: Straßenmesh und Simulation passen auch am Fahrbahnrand zusammen",async t=>{
  const THREE=await import("three");
  const ctx=new Proxy({measureText:()=>({width:42})},{get:(target,k)=>target[k]||(()=>ctx)});
  global.window={GiGDriftPhysics:P};
  global.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{delete global.window;delete global.document});
  const {buildWorld}=await import("../public/js/world.js");
  const world=buildWorld(new THREE.Scene(),track,P,1);
  t.after(()=>world.dispose());
  world.update(0,new THREE.PerspectiveCamera());
  const road=world.root.getObjectByName("Midori / coast");
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),point=new THREE.Vector3();
  for(const {nodes,name} of coast.routes)for(let i=0;i<nodes.length-1;i+=7){
    const [a,b]=nodes[i],[u,v]=nodes[i+1];
    for(const offset of [0,-7,7]){
      const k=offset/Math.hypot(u-a,v-b),x=a+k*(v-b),z=b-k*(u-a);
      if(Math.max(x,z)<=320)continue;
      const h=world.H.xz(x,z);
      ray.set(point.set(x,h+5,z),down);
      const hit=ray.intersectObject(road,false)[0];
      assert.ok(hit && Math.abs(hit.point.y-h)<.025,name+" @ "+x+", "+z);
    }
  }
});
