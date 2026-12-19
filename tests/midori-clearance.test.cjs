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
const graph=require("./midori/midori-traffic.json"),bins=new Map(),key=(x,z)=>Math.floor(x/10)*1024+Math.floor(z/10);
for(const s of [...graph.lanes,...graph.turns])for(const p of s.points){
  const k=key(p[0],p[2]);if(!bins.has(k))bins.set(k,[]);bins.get(k).push([p,s.id]);
}
const v=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),d=new THREE.Vector3(),m4=new THREE.Matrix4();
const tri=new THREE.Triangle(a,b,d),bound=new THREE.Box3(),hits=[],found=new Set();
let count=0;
world.root.traverse(m=>{
  if(!m.geometry||m.name||m.material.type==='ShaderMaterial'||m.material.fog===false||m.material.transparent||!m.geometry.index)return;
  const g=m.geometry,idx=g.index.array,pos=g.attributes.position;
  for(let o=0;o<(m.isInstancedMesh?m.count:1);o++){if(m.isInstancedMesh)m.getMatrixAt(o,m4);else m4.copy(m.matrixWorld);function read(v,k){return v.fromBufferAttribute(pos,idx[k]).applyMatrix4(m4)}
  for(let i=0;i<idx.length;i+=3){
    read(a,i);read(b,i+1);read(d,i+2);
    const lo=Math.min(a.y,b.y,d.y),hi=Math.max(a.y,b.y,d.y);
    const minx=Math.min(a.x,b.x,d.x),maxx=Math.max(a.x,b.x,d.x),minz=Math.min(a.z,b.z,d.z),maxz=Math.max(a.z,b.z,d.z);
    const ey=c.elevation(a.x,a.z);
    if(hi<ey-.8||lo>ey+9)continue;
    count++;
    for(let x=Math.floor((minx-1.1)/10);x<=Math.floor((maxx+1.1)/10);x++)for(let z=Math.floor((minz-1.1)/10);z<=Math.floor((maxz+1.1)/10);z++){
      const list=bins.get(x*1024+z);if(!list)continue;
      for(const [[u,y,w],id] of list){
        if(y+.22>=hi||y+3.3<=lo||u<minx-1.1||u>maxx+1.1||w<minz-1.1||w>maxz+1.1)continue;
        bound.min.set(u-1,y+.34,w-1);bound.max.set(u+1,y+3.3,w+1);if(!found.has(id)&&tri.intersectsBox(bound)){hits.push([id,u,w,m.geometry.type,m.material.alphaTest,lo-y,hi-y]);found.add(id)}
      }
    }
  }
}});
console.log("checked triangles",count,"potential",hits.length,hits.slice(0,12));
world.dispose()})();
