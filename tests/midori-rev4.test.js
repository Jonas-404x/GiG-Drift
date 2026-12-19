"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),P=require("../public/shared/drift-physics"),c=P.makeTrack("city").lot.city;
const graph=require("./midori/midori-traffic.json");
test("Rev4: hohe optische Bordsteine, niedriger physikalischer Anstieg, keine Kollision an der Fahrbahnkante",()=>{
  assert.equal(c.curb(-1),0);assert.equal(c.curb(1),.145);assert.equal(c.visualCurb(-.05),0);assert.equal(c.visualCurb(.15),.145);
  let maxStep=0,n=0;
  for(let i=0;i<c.roads.length;i+=3){
    const road=c.roads[i],j=Math.floor(road.points.length*.43),a=road.points[j],b=road.points[j+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    for(const dir of [-1,1]){
      const at=d=>[a[0]-dz/l*(road.width+d)*dir,a[1]+dx/l*(road.width+d)*dir];
      const f=c.field(...at(0));if(Math.abs(f.d)>.25)continue;
      let h=c.height(...at(-.9));
      for(let d=-.85;d<1.4;d+=.05){
        const p=at(d),now=c.height(...p);
        maxStep=Math.max(maxStep,Math.abs(now-h));h=now;
        if(d<.4)c.contact(...p,.1,()=>assert.fail("Hindernis an einem unverstellten Bordstein"));
        ++n;
      }
    }
  }
  assert.ok(n>1000);assert.ok(maxStep<.04,"Physikrampen zu steil: "+maxStep);
});
test("Rev4: Grundstücke und Eingänge liegen auf einer echten abgestuften Geländeoberfläche",()=>{
  const p=c.plots.filter(p=>Number.isFinite(p.floor));
  assert.ok(p.length>1000);
  for(const b of p){
    const entrance=c.loc(b,0,-b.d);
    assert.ok(Math.abs(c.surfaceHeight(...entrance)-b.floor)<.085,b.id||b.kind);
  }
  const shrine=c.lots.find(p=>p.id==="garden").shop;
  assert.ok(Math.abs(c.surfaceHeight(...c.loc(shrine,0,-shrine.d-3))-shrine.floor)<.19);
  assert.ok(c.buildingGrades.length>1000);
  let n=0;
  // At the outer edge of sidewalks there is no vertical drop:
  // sample each unbroken edge from 5cm before to 5cm after.
  for(let i=0;i<c.roads.length;i+=3){
    const r=c.roads[i],j=Math.floor(r.points.length*.36),a=r.points[j],b=r.points[j+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    for(const dir of [-1,1]){
      const at=o=>[a[0]-dz/l*(r.width+r.walk+o)*dir,a[1]+dx/l*(r.width+r.walk+o)*dir];
      if(Math.abs(c.field(...at(0)).outer)>.25)continue;
      assert.ok(Math.abs(c.height(...at(-.05))-c.height(...at(.05)))<.03);
      ++n;
    }
  }
  assert.ok(n>20);
});
test("Rev4: Parkreihe und Stellplatzdaten sind verlässlich, inklusive großer Parkplatzmitten",()=>{
  assert.ok(c.parkingSlots.length>600);
  assert.equal(new Set(c.parkingSlots.map(p=>p.id)).size,c.parkingSlots.length);
  for(const l of ["meet","bay","market"]){
    const slots=c.parkingSlots.filter(s=>s.lot===l);
    assert.ok(new Set(slots.map(s=>s.row)).size>=4);
    assert.ok(slots.some(s=>Math.hypot(s.center[0]-c.lots.find(p=>p.id===l).x,s.center[1]-c.lots.find(p=>p.id===l).z)<18));
  }
  for(const s of c.parkingSlots){
    const lot=c.lots.find(l=>l.id===s.lot),[x,z]=s.center,dx=Math.sin(s.heading),dz=Math.cos(s.heading);
    assert.equal(s.position[1],c.height(x,z));
    for(const [u,v] of [[0,0],[-1.3,-2.5],[1.3,-2.5],[-1.3,2.5],[1.3,2.5]]){
      const U=x+dz*u+dx*v,V=z-dx*u+dz*v;
      assert.ok(c.field(U,V).d<-.8);assert.ok(c.field(U,V,lot).d>2);
      c.contact(U,V,.3,()=>assert.fail("Stellplatz kollidiert: "+s.id));
    }
  }
  assert.ok(c.parkingSlots.filter(s=>s.parkedSuggested).length>100);
});
test("Rev4: unterschiedliche Küstenprofile, echte Sandstrände und sichere Nebenwege",()=>{
  assert.ok(c.coastline.length>c.shore.length*5);
  assert.deepEqual(new Set(c.coastSegments.map(s=>s.kind)),new Set(["rock","beach","quay"]));
  let n=0;
  for(const e of c.coastSegments){
    if(e.kind!=="beach")continue;
    const len=Math.hypot(e.u,e.v),nx=-e.v/len,nz=e.u/len,x=(e.a[0]+e.b[0])/2,z=(e.a[1]+e.b[1])/2;
    const at=v=>[x+nx*v,z+nz*v];
    if(c.coast(...at(1))[3]<.95||c.field(...at(1)).outer<15)continue;
    assert.ok(c.height(...at(1))<.2,"Strand endet nicht am Wasser");
    for(let i=1;i<45;i+=.5)assert.ok(Math.abs(c.height(...at(i+.5))-c.height(...at(i)))<.9);
    n++;
  }
  assert.ok(n>20);
  assert.ok(c.footpaths.length>8);
  assert.ok(c.coastAmenities.length>15);
  for(const path of c.footpaths)for(const v of path.points){
    assert.ok(c.field(...v).outer>path.width*.5+.9);
    c.contact(...v,path.width*.5,()=>assert.fail("Verstellter Fußweg "+path.id));
  }
  // Existing traffic graph is unchanged and no optional footpath becomes a lane.
  assert.equal(graph.version,c.version);
  for(const lane of [...graph.lanes,...graph.turns])for(const [x,y,z] of lane.points)assert.ok(Math.abs(c.height(x,z)-y)<.006);
});

