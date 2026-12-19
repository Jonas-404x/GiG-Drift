const assert=require("node:assert/strict"),P=require("../public/shared/drift-physics");
global.window={GiGDriftPhysics:P};
const ctx=new Proxy({measureText:()=>({width:42})},{get:(target,k)=>target[k]||(()=>ctx)});
global.document={createElement:()=>({getContext:()=>ctx})};
(async()=>{
const THREE=await import("three"),{buildWorld}=await import("../public/js/world.js");
const t=P.makeTrack("city"),c=t.lot.city,q=Number(process.argv[2]||1),clock=performance.now();
const scene=new THREE.Scene(),world=buildWorld(scene,t,P,q),cam=new THREE.PerspectiveCamera(60,1.6,.12,2600);
cam.position.set(-126,14,-38);world.update(1,cam);scene.updateMatrixWorld(true);
let tris=0,meshes=0,roads=[],other=[],near=0,blocks=0;
world.root.traverse(m=>{
  if(!m.geometry)return;
  meshes++;const g=m.geometry;
  const n=(g.index?.count||g.attributes.position.count)/3*(m.isInstancedMesh?m.count:1);
  tris+=n;
  if(m.visible)near+=n;
  if(m.name==="Midori asphalt")roads.push(m);
  if(!m.isInstancedMesh&&m.material.isMeshStandardMaterial&&m.material.vertexColors && !m.name && n<41000)other.push(m);
  for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite),m.name+" invalid vertices");
  if(m.isInstancedMesh)assert(m.instanceMatrix.array.every(Number.isFinite));
});
console.log({q,tris,meshes,near,ms:performance.now()-clock,heap:process.memoryUsage().heapUsed/1e6});
const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),point=new THREE.Vector3();
const graph=require("./midori/midori-traffic.json");
let miss=0,err=0,n=0,max=0;
for(const s of [...graph.lanes,...graph.turns])for(let i=0;i<s.points.length;i+=7){
  const [x,y,z]=s.points[i];
  ray.set(point.set(x,y+3,z),down);ray.far=4;
  const hit=ray.intersectObjects(roads,false)[0];
  if(!hit){if(miss<3)console.log("MISSING",s.id,[x,y,z]);miss++}
  else {max=Math.max(max,Math.abs(hit.point.y-y));if(Math.abs(hit.point.y-y)>.025)err++}
  n++;
}
console.log({n,miss,err,max});
world.dispose();})().catch(e=>{console.error(e);process.exitCode=1});
