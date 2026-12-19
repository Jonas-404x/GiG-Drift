"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),P=require("../public/shared/drift-physics.js"),track=P.makeTrack("city"),c=track.lot.city;
const graph=require("./midori/midori-traffic.json");
const p=c.lots.find(p=>p.id==="tune").shop,g=p.garage;
test("Kita Works: stufenlose und kollisionsfreie Zufahrt bis zum Tuningplatz",()=>{
  assert.ok(g&&g.doorHalf>=4);
  let prev=c.height(...c.loc(p,0,-p.d-16));
  for(let v=-p.d-16;v<=5;v+=.1){
    const [x,z]=c.loc(p,0,v),h=c.height(x,z);
    assert.ok(Math.abs(h-prev)<.015,"unrealistischer Höhenwechsel vor der Werkstatt");
    c.contact(x,z,1.30,()=>assert.fail("blockierte Einfahrt bei "+v));prev=h;
  }
  assert.ok(Math.abs(c.height(...g.zone.center)-g.floor)<.001);
  for(const a of [-1,1]){
    let wall=false;c.contact(...c.loc(p,a*(g.doorHalf+1.9),-p.d+.19),1,()=>wall=true);
    assert.ok(wall,"geschlossenes Nachbartor muss solide sein");
    let lift=false;c.contact(...c.loc(p,a*3.65,1.05),.2,()=>lift=true);assert.ok(lift,"sichtbare Hebebühne solide");
  }
});
test("Kita Works: echter Fahrphysiktest mit allen verfügbaren Fahrzeugtypen",()=>{
  const results=[];
  for(const name of Object.keys(P.CARS)){
    const [x,z]=c.loc(p,0,-p.d-12),heading=g.zone.heading;
    const car=P.newCar({car:name,x,z,heading});
    let maxV=-999,hit=false;
    for(let i=0;i<60*20;i++){
      P.stepCar(car,{throttle:.25},1/60,track,1000+i*1000/60);
      const dx=car.x-p.x,dz=car.z-p.z,v=-dx*p.tz+dz*p.tx;
      maxV=Math.max(maxV,v);if(car.hit>0)hit=true;
      if(v>=2){break}
    }
    assert.ok(maxV>=2,name+" erreicht den Tuningplatz nicht");
    assert.equal(hit,false,name+" kollidiert bei der geraden Einfahrt");
    results.push(name);
  }
  assert.ok(results.length>=4);
});
test("Unveränderter Verkehrskorridor mit identischen Höhen und keine neuen physikalischen Hindernisse",()=>{
  assert.equal(c.version,graph.version||"midori-2.0");
  assert.ok(graph.lanes.length>100&&graph.turns.length>100);
  let n=0,error=0;
  for(const lane of [...graph.lanes,...graph.turns])for(const [x,y,z] of lane.points){
    error=Math.max(error,Math.abs(c.height(x,z)-y));
    c.contact(x,z,1.12,()=>assert.fail("Hindernis auf "+lane.id));n++;
  }
  assert.ok(n>10000);assert.ok(error<.006,"Höhenabweichung: "+error);
});
test("Zweite Gebäudereihe, Grünanlagen, Parkplatzgestaltung und Hafen sind belegt",()=>{
  assert.ok(c.cityInfill.length>=300);
  assert.ok(c.cityInfill.filter(p=>Math.hypot(p.x+75,p.z+66)<265).length>=50);
  assert.ok(c.parking.some(p=>p.lot==="meet"&&p.w>=10));
  assert.ok(c.portStacks.length>=35);assert.ok(c.parkSpaces.length>=5);
  for(const f of c.parking){let solid=false;c.contact(f.x,f.z,.3,()=>solid=true);assert.ok(solid,"Pflanzinsel und Kollision müssen übereinstimmen")}
});

