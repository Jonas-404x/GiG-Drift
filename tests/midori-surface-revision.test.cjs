"use strict";
const assert=require("node:assert/strict"),P=require("../public/shared/drift-physics.js");
global.window={GiGDriftPhysics:P};
const ctx=new Proxy({measureText:()=>({width:42})},{get:(target,k)=>target[k]||(()=>ctx)});
global.document={createElement:()=>({getContext:()=>ctx})};
(async()=>{
 const THREE=await import("three"),{buildWorld}=await import("../public/js/world.js");
 const q=Number(process.argv[2]||2),track=P.makeTrack("city"),c=track.lot.city,scene=new THREE.Scene();
 const world=buildWorld(scene,track,P,q,18.5),cam=new THREE.PerspectiveCamera(60,1.6,.12,2600);
 cam.position.set(-80,15,-75);world.update(1,cam);scene.updateMatrixWorld(true);
 const terrain=[],solids=[];
 world.root.traverse(m=>{
   if(!m.geometry||!m.material)return;
   if(["Midori asphalt","Midori sidewalk","Midori curb","Midori terrain","Midori workshop floor","Midori beach","Midori rocky shore","Midori private paving","Midori gravel path"].includes(m.name)){
     m.geometry.computeBoundingBox();terrain.push(m);
   }
   if(m.isMesh&&!m.material.transparent&&m.material.type!=="ShaderMaterial")solids.push(m);
   for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite),m.name+" invalid vertices");
 });
 const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),point=new THREE.Vector3();
 let n=0,max=0,multiple=0;
 function surface(x,z){
   const h=c.surfaceHeight(x,z);
   ray.set(point.set(x,h+1.4,z),down);ray.far=2.8;
   const hits=ray.intersectObjects(terrain.filter(m=>{const b=m.geometry.boundingBox;return x>=b.min.x-1e-5&&x<=b.max.x+1e-5&&z>=b.min.z-1e-5&&z<=b.max.z+1e-5}),false);
   assert.ok(hits.length,"Lücke in der Geländeoberfläche "+x+","+z);
   const err=Math.abs(hits[0].point.y-h);
   if(err>max)max=err;
   assert.ok(err<(c.field(x,z).outer>0?.16:Math.abs(c.field(x,z).d)<.4?.12:.045),"Höhensprung/Abweichung "+err+" bei "+x+","+z);
   if(hits.length>1){
     const delta=Math.abs(hits[0].point.y-hits.at(-1).point.y);
     if(delta>.013)multiple++;
     assert.ok(delta<.045,"überlappende unterschiedliche Oberflächen "+x+","+z+" "+delta);
   }
   n++;
 }
 // Dense grid through the spawn, driveway, sidewalks and nearby intersection.
 for(let x=-157;x<=-31;x+=5.2)for(let z=-114;z<=-20;z+=5.2)surface(x+.127,z+.181);
 // Continuous sections crossing asphalt, curb, sidewalk and adjacent land.
 for(let i=0;i<c.roads.length;i+=3){
   const s=c.roads[i],a=s.points[Math.floor(s.points.length*.42)],b=s.points[Math.floor(s.points.length*.42)+1];
   const len=Math.hypot(b[0]-a[0],b[1]-a[1]),tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len;
   for(const o of [-1,1])for(const k of [-.8,-.4,-.14,0,.2,.4,.7,s.walk-.2,s.walk+.1,s.walk+1.2]){
     const d=o*(s.width+k),x=a[0]-tz*d,z=a[1]+tx*d;
     if(c.coast(x,z)[0]>2)surface(x,z);
   }
 }
 const p=c.lots.find(p=>p.id==="tune").shop;
 for(let v=-p.d-13;v<6;v+=.37)surface(...c.loc(p,0,v));
 // Actual 3D aperture through central garage gate, including roof/header,
 // framed service doors, lift posts and all foreground decorations.
 let clear=0;
 for(const u of [-2.2,-1.1,0,1.1,2.2])for(const h of [.36,.85,1.4,2.25,3.15]){
   const [x,z]=c.loc(p,u,-p.d-8);
   ray.set(point.set(x,p.garage.floor+h,z),new THREE.Vector3(-p.tz,0,p.tx));ray.far=p.d+12;
   const hits=ray.intersectObjects(solids,false).filter(m=>m.distance>.01&&m.distance<ray.far-.01);
   assert.equal(hits.length,0,"Unsichtbare/optische Blockade in der Garage bei "+u+","+h+" "+hits[0]?.object?.name);
   clear++;
 }
 console.log({quality:q,surfaceRayChecks:n,maxHeightDeviationMetres:max,overlapsAbove13mm:multiple,garageApertureRays:clear,terrainMeshes:terrain.length});
 world.dispose();
})().catch(e=>{console.error(e);process.exitCode=1});

