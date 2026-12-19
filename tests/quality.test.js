"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

test("Ab Mittel laden lokale Fahrer auch im Splitscreen die vollständigen Fahrzeugmodelle",async t=>{
  const THREE=await import("three");
  global.window={GiGDriftTune:require("../public/shared/drift-tune"),GiGDriftPhysics:require("../public/shared/drift-physics"),GiGDriftTraffic:require("../public/shared/drift-traffic"),GiGDriftParked:require("../public/shared/drift-parked")};
  t.after(()=>{delete global.window});
  const {GLTFLoader}=await import("three/addons/loaders/GLTFLoader.js");
  const calls=[];
  t.mock.method(GLTFLoader.prototype,"loadAsync",async path=>{
    calls.push(path);
    const body=new THREE.Group(),scene=new THREE.Scene();
    body.name="body";scene.add(body);
    return {scene};
  });
  t.mock.method(global,"fetch",async()=>({ok:true,json:async()=>({})}));
  const {Race}=await import("../public/js/race.js");
  const session={humans:["a","b","c","d"]},gfx={q:1};
  const race=new Race({session,gfx});
  for(const car of Object.keys(window.GiGDriftPhysics.CARS)){
    const look={...window.GiGDriftTune.BASE,car};
    for(const id of session.humans) assert.equal((await race.model({id,look})).low,false);
    assert.ok(calls.some(u=>u.startsWith("models/"+car+".glb")));
    assert.equal((await race.model({id:"bot:1",look})).low,true);
    gfx.q=0;
    assert.equal((await race.model({id:"a",look})).low,true);
    gfx.q=1;
  }
});

test("Auflösungsautomatik hält die Untergrenze und erholt sich bei stabiler Bildrate",async t=>{
  global.document={hidden:false};
  t.after(()=>{delete global.document});
  const {Gfx}=await import("../public/js/gfx.js");
  const g=Object.assign(Object.create(Gfx.prototype),{
    views:[{scene:{},minScale:.8}],resize(){},auto:true,scale:.5
  });
  g.adapt(1/60);
  assert.equal(g.scale,1);
  function frames(fps,seconds){
    for(let i=0;i<fps*seconds;i++)g.adapt(1/fps);
  }
  frames(25,3.2);
  assert.equal(g.scale,.84);
  frames(34,1.9);
  assert.equal(g.scale,.8);
  frames(60,20);
  assert.equal(g.scale,1);
  g.auto=false;
  frames(25,8);
  assert.equal(g.scale,1);
});

test("Presets bleiben im Pausenmenü sichtbar und setzen die Auflösung zurück",async()=>{
  const {TABS,readOpt,selectQuality}=await import("../public/js/options.js");
  const preset=TABS.grafik[1].find(([k])=>k==="quality");
  assert.ok(!preset.includes("menu"));
  assert.deepEqual(preset[3].map(([v])=>v),["auto","potato","0","1","2"]);
  const opt=readOpt({quality:1,res:.5});
  assert.equal(opt.quality,"1");
  for(const [key] of preset[3]){
    opt.res=.5;
    selectQuality(opt,key);
    assert.equal(opt.res,1);
    assert.deepEqual(readOpt(JSON.parse(JSON.stringify(opt))),opt);
  }
});

test("Grafikwechsel in der Pause erhält Session und Kameras",async t=>{
  const THREE=await import("three"),P=require("../public/shared/drift-physics");
  global.window={GiGDriftTune:require("../public/shared/drift-tune"),GiGDriftPhysics:P,GiGDriftTraffic:require("../public/shared/drift-traffic"),GiGDriftParked:require("../public/shared/drift-parked")};
  const ctx=new Proxy({measureText:()=>({width:42})},{get:(target,k)=>target[k]||(()=>ctx)});
  global.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{delete global.window;delete global.document});
  const {Race}=await import("../public/js/race.js");
  const {buildWorld}=await import("../public/js/world.js");
  const camera=new THREE.PerspectiveCamera(),session={track:P.makeTrack("city"),humans:["a"],paused:true};
  const race=new Race({gfx:{q:2},session});
  race.views=[{camera}];
  race.sceneQuality=1;
  race.scene=new THREE.Scene();
  race.world=buildWorld(race.scene,session.track,P,1);
  const old=race.world;
  await race.refreshQuality();
  assert.equal(race.session,session);
  assert.equal(session.paused,true);
  assert.equal(race.views[0].camera,camera);
  assert.equal(race.sceneQuality,2);
  assert.ok(race.scene.children.includes(race.world.root));
  assert.equal(old.root.parent,null);
  race.world.dispose();
});
