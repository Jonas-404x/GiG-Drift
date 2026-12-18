"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

test("Ab Mittel laden lokale Fahrer auch im Splitscreen die vollständigen Fahrzeugmodelle",async t=>{
  const THREE=await import("three");
  global.window={GiGDriftTune:require("../public/shared/drift-tune"),GiGDriftPhysics:require("../public/shared/drift-physics")};
  t.after(()=>{delete global.window});
  const {GLTFLoader}=await import("three/addons/loaders/GLTFLoader.js");
  const calls=[];
  t.mock.method(GLTFLoader.prototype,"loadAsync",async path=>{
    calls.push(path);
    const body=new THREE.Group(),scene=new THREE.Scene();
    body.name="body";scene.add(body);
    return {scene};
  });
  t.mock.method(global,"fetch",async()=>({json:async()=>({})}));
  const {Race}=await import("../public/js/race.js");
  const session={humans:["a","b","c","d"]},gfx={q:1};
  const race=new Race({session,gfx});
  for(const car of Object.keys(window.GiGDriftPhysics.CARS)){
    const look={...window.GiGDriftTune.BASE,car};
    for(const id of session.humans) assert.equal((await race.model({id,look})).low,false);
    assert.ok(calls.includes("models/"+car+".glb"));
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
