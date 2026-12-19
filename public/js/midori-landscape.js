/* Natural shore details and terrain-conforming footpaths. All road graph
   data and vehicle logic live elsewhere. Only benches have solid footprints;
   grasses, shells and shore rocks are low scenery or outside the sea boundary. */
import * as THREE from "three";
import {canvasTex,rng,FONT} from "./world.js";
const C=x=>new THREE.Color(x),TAU=Math.PI*2;
export function landscape({c,add,root,inst,Quads,frame,tile,beam,q}){
 const R=rng(913557),H=c.surfaceHeight;
 const stone=C(0x9a998d),dark=C(0x42494c),wood=C(0x956b44),lightWood=C(0xb78d63);
 // Real seats and backrests, planted into the new grade. Their compact
 // shared collision boxes match their visible footprints.
 for(const p of c.coastAmenities){
   const y=H(p.x,p.z),{box,pt}=frame(p),{basic,detail}=tile(p.x,p.z);
   for(const a of [-1,1]){
     box(basic,a*.91,y-.13,0,.24,.63,.66,stone);
     box(detail,a*.91,y+.43,.29,.12,.68,.095,dark);
   }
   for(let k=0;k<5;k++)box(detail,0,y+.48,-.305+k*.132,2.50,.095,.115,k%2?lightWood:wood);
   for(let j=0;j<3;j++)box(detail,0,y+.70+j*.17,.32,2.5,.137,.085,j%2?lightWood:wood);
 }
 // Sand dunes with clusters of Japanese coastal reeds and grasses. They
 // are decorative and never populate a road or a vehicle aisle.
 const grass=[],stones=[],shoreRocks=[],driftwood=[];
 for(const e of c.coastSegments){
   if(e.kind==="quay")continue;
   const len=Math.hypot(e.u,e.v),nx=-e.v/len,nz=e.u/len;
   for(let j=0;j<Math.ceil(len/5.6);j++){
     const t=(j+.37+R()*.24)/Math.ceil(len/5.6),a=e.a[0]+e.u*t,b=e.a[1]+e.v*t;
     if(e.kind==="rock"){
       // Rocks sit on the seaward side, beyond the visible coast collision.
       const x=a-nx*(1.9+R()*3.5),z=b-nz*(1.9+R()*3.5);
       if(c.coast(x,z)[0]<-1.6){
         const y=Math.max(-.35,H(a+nx*1.6,b+nz*1.6)-1.4);
         const size=.85+R()*2.15;
         shoreRocks.push([x,y,z,size,.55+R()*.9,R()*TAU]);
       }
     }
     if(e.kind==="beach"){
       const off=12+R()*23,x=a+nx*off,z=b+nz*off;
       if(c.coast(x,z)[0]>9&&c.field(x,z).outer>5&&R()<.8){
         let ok=true;c.contact(x,z,1.5,()=>ok=false);
         if(ok&&!c.footpaths.some(p=>p.points.some(v=>Math.hypot(v[0]-x,v[1]-z)<3.2))){
           for(let k=0;k<4;k++){
             const u=x+(R()-.5)*2.0,v=z+(R()-.5)*2.0;
             grass.push([u,H(u,v)-.025,v,.33+R()*.5,R()*TAU]);
           }
         }
       }
       if(j%3===0){const u=a+nx*(5+R()*8),v=b+nz*(5+R()*8);if(c.coast(u,v)[0]>3&&c.field(u,v).outer>5)stones.push([u,H(u,v)-.08,v,.28+R()*.25,R()*TAU])}
       if(j%13===0){const u=a+nx*5,v=b+nz*5;if(c.coast(u,v)[0]>3&&c.field(u,v).outer>4)driftwood.push([u,H(u,v)-.07,v,R()*TAU])}
     }
   }
 }
 // Small swales of grass on the broad vacant hills and in landscaped blocks.
 for(let z=-790;z<740;z+=9.5)for(let x=-740;x<920;x+=9.5){
   if(R()>.31)continue;
   const a=x+(R()-.5)*7,b=z+(R()-.5)*7,co=c.coast(a,b);
   if(co[0]<38||c.field(a,b).outer<8||Math.sin(a*.025+Math.sin(b*.015))+Math.cos(b*.019)<.63)continue;
   let ok=true;c.contact(a,b,.8,()=>ok=false);
   if(!ok||c.footpaths.some(p=>p.points.some(v=>Math.hypot(v[0]-a,v[1]-b)<3)))continue;
   grass.push([a,H(a,b)-.025,b,.36+R()*.55,R()*TAU]);
 }
 const bunch=new THREE.BufferGeometry(),verts=[],idx=[];
 for(let i=0;i<(q?8:5);i++){
   const a=i*2.399963,dx=Math.cos(a),dz=Math.sin(a),s=.08+R()*.12,r=.12+R()*.28,h=.49+R()*.43,k=verts.length/3;
   verts.push(-dz*s,0,dx*s,dz*s,0,-dx*s,dx*r+dz*s*.3,h*.75,dz*r-dx*s*.3,dx*r*1.36,h,dz*r*1.36);
   idx.push(k,k+1,k+2,k,k+2,k+3);
 }
 bunch.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));bunch.setIndex(idx);bunch.computeVertexNormals();
 if(grass.length)inst(bunch,new THREE.MeshStandardMaterial({color:0x9b9c68,roughness:1,side:THREE.DoubleSide}),grass,([x,y,z,s,a],o)=>{o.position.set(x,y,z);o.scale.set(s,s,s);o.rotation.y=a});
 if(shoreRocks.length)inst(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0x767a72,roughness:1,flatShading:true}),shoreRocks,([x,y,z,s,h,a],o)=>{o.position.set(x,y,z);o.scale.set(s,s*h,s*.68);o.rotation.y=a});
 if(stones.length)inst(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:0xafa38a,roughness:1}),stones,([x,y,z,r,a],o)=>{o.position.set(x,y,z);o.scale.set(r,.17,r*.72);o.rotation.y=a});
 if(driftwood.length)inst(new THREE.CylinderGeometry(.13,.21,1.55,7).rotateZ(Math.PI/2),new THREE.MeshStandardMaterial({color:0x85745b,roughness:1}),driftwood,([x,y,z,a],o)=>{o.position.set(x,y,z);o.rotation.y=a});
}

