"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../public/shared/drift-physics.js"),track=P.makeTrack("city"),c=track.lot.city;

test("Alle Straßen, Gehwege und Einfahrten bleiben an ihren Kontaktpunkten frei",()=>{
  for(const s of [...c.streets,...c.drives]){
    for(let i=1;i<s.points.length;i++){
      const [x,z]=s.points[i-1],[u,v]=s.points[i],l=Math.hypot(u-x,v-z);
      assert.ok(l>0);
      // Entire driving corridor, through each bend and merging zone.
      for(const k of [-1,-.5,0,.5,1]){
        const f=k*(s.width-1.6)/l;
        const a=(x+u)/2+f*(v-z),b=(z+v)/2-f*(u-x);
        assert.ok(c.field(a,b).d< -1.5,s.id);
        c.contact(a,b,1.15,()=>assert.fail(s.id+" "+a+" "+b));
      }
    }
  }
  for(const p of c.lots)assert.ok(p.shop,p.id);
});
test("Auch tiefergelegte Wagen kommen ohne Stoß über den Bordstein",()=>{
  const s=c.roads.find(e=>e.id==="O-P");
  let crossings=0;
  for(let i=4;i<s.points.length-4;i+=2){
    const [x,z]=s.points[i],[u,v]=s.points[i+1],a=Math.atan2(v-z,x-u);
    const dx=Math.sin(a),dz=Math.cos(a),testX=x+dx*(s.width+2),testZ=z+dz*(s.width+2);
    const f=c.field(testX,testZ);
    if(f.d<1||f.outer>0)continue;
    let blocked=false;
    for(let k=-2;k<5;k+=.2)c.contact(testX+dx*(k-2),testZ+dz*(k-2),1.25,()=>blocked=true);
    if(blocked)continue;
    const car=P.newCar({x:x+dx*(s.width-3),z:z+dz*(s.width-3),heading:a,vx:dx*6,vz:dz*6,wheel:6});
    let last=c.height(car.x,car.z);
    for(let t=0;t<120;t++){
      P.stepCar(car,{throttle:.25},1/60,track,1000+t*1000/60);
      assert.equal(car.hit,0);
      const h=c.height(car.x,car.z);assert.ok(Math.abs(h-last)<.035);last=h;
      if(c.field(car.x,car.z).d>1){crossings++;break}
    }
  }
  assert.ok(crossings>=3,"Querungen: "+crossings);
});
test("Kreisverkehre sind nur an den sichtbaren Mittelinseln fest",()=>{
  for(const [id,[radius,inner]] of Object.entries(c.round)){
    const [x,z]=c.nodes[id];
    for(let i=0;i<120;i++){
      const a=i*Math.PI/60,point=r=>[x+Math.cos(a)*r,z+Math.sin(a)*r];
      c.contact(...point(radius),1.2,()=>assert.fail(id));
      let solid=false;
      c.contact(...point(inner-1),.92,()=>solid=true);assert.ok(solid);
    }
  }
});
test("Minikarte umfasst das gesamte Verkehrsnetz",async()=>{
  const {fitTrack,trackPath}=await import("../public/js/hud.js");
  const project=fitTrack(track,150,92,8);
  assert.doesNotMatch(trackPath(track,150,92),/NaN|Infinity/);
  for(const s of c.streets)for(const [x,z] of s.points){
    const [u,v]=project({x,z});
    assert.ok(u>7.9&&v>7.9&&u<=142.1&&v<=84.1);
  }
});

