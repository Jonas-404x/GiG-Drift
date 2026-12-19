/* Asphalt and sidewalks use world UVs. Macro stains and coarse aggregate use
   different scales so long roads have no visible repeating stripes. */
import * as THREE from "three";
import {canvasTex,rng,FONT} from "./world.js";
const TAU=Math.PI*2;
function tile(n,paint){
  const t=canvasTex(n,n,paint);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;
  return t;
}
export function surfaces(q){
  const R=rng(413);
  const asphalt=tile(q?1536:768,(g,w,h)=>{
    g.fillStyle="#494849";g.fillRect(0,0,w,h);
    g.scale(w/1536,h/1536);
    for(let i=0;i<550;i++){
      const x=R()*1536,y=R()*1536,r=8+R()*161,grad=g.createRadialGradient(x,y,0,x,y,r);
      grad.addColorStop(0,R()>.4?"rgba(23,24,27,.125)":"rgba(151,133,117,.115)");
      grad.addColorStop(1,"rgba(51,48,49,0)");g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r);
    }
    // irregular bitumen repairs
    for(let j=0;j<7;j++){
      let x=280+R()*920,y=180+R()*1040;
      g.beginPath();g.moveTo(x,y);
      const a=R()*TAU;
      for(let i=0;i<48;i++){
        x+=Math.cos(a)*5+R()*9-4.5;y+=Math.sin(a)*5+R()*9-4.5;g.lineTo(x,y);
        if(R()<.12){g.lineTo(x+R()*45-20,y+R()*55-22);g.moveTo(x,y)}
      }
      g.strokeStyle="rgba(30,26,24,.24)";g.lineWidth=4;g.stroke();
      g.strokeStyle="rgba(17,17,20,.48)";g.lineWidth=1.3;g.stroke();
    }
    for(const ink of ["rgba(0,0,0,.24)","rgba(233,216,198,.17)","rgba(220,219,220,.13)"]){
      g.fillStyle=ink;
      for(let i=0;i<(q?82000:31000);i++)g.fillRect(R()*1536,R()*1536,R()*2.2+.65,R()*2+.55);
    }
  });
  const paving=tile(768,(g,w,h)=>{
    g.fillStyle="#655e5a";g.fillRect(0,0,w,h);
    for(let i=0;i<24;i++)for(let j=-1;j<12;j++){
      const x=j*64+i%2*32,y=i*32;
      g.fillStyle="hsl(32 7% "+(47+R()*11)+"%)";g.fillRect(x+1,y+1,62,30);
      g.fillStyle="#fff3";g.fillRect(x+1,y+1,62,1);g.fillRect(x+1,y+1,1,29);
      g.fillStyle="#23190935";g.fillRect(x+1,y+29,62,2);
    }
    for(let i=0;i<34000;i++){g.fillStyle=i%2?"#0002":"#fff2";g.fillRect(R()*w,R()*h,1.3,1.2)}
  });
  const turf=tile(512,(g,w,h)=>{
    g.fillStyle="#888675";g.fillRect(0,0,w,h);
    for(let i=0;i<29000;i++){g.fillStyle=i%2?"#1b281b40":"#ccc09940";g.fillRect(R()*w,R()*h,1+R()*4,1+R()*3)}
  });
  const road=new THREE.MeshStandardMaterial({map:asphalt,roughness:.79,vertexColors:true,side:THREE.DoubleSide});
  if(q){road.bumpMap=asphalt;road.bumpScale=.035}
  return {road,walk:new THREE.MeshStandardMaterial({map:paving,roughness:.91,vertexColors:true,side:THREE.DoubleSide}),
    ground:new THREE.MeshStandardMaterial({map:turf,vertexColors:true,side:THREE.DoubleSide,roughness:1})};
}

// Extract the union of ALL streets and lot entrances first. Only the outside
// contour can have a curb. This keeps junctions and roundabout entries clear.
export function streets({c,add,Quads,q}){
  const mat=surfaces(q), colors=[0xf1eeea,0xd9d3ca,0xd8d7dc,0xcacdd1,0x939b76,0x758464].map(v=>new THREE.Color(v));
  const white=new THREE.Color(0xffffff),edge=new THREE.Color(0xbab5af);
  const marks=new Quads(true);
  const elev=c.elevation,step=3.5,N=64,tiles=new Set();
  for(const s of [...c.streets,...c.drives])for(const [x,z] of s.points){
    for(const a of [-28,28])for(const b of [-28,28])tiles.add(Math.floor((x+a)/(step*N))+","+Math.floor((z+b)/(step*N)));
  }
  for(const p of c.lots)for(const a of [-1,0,1])for(const b of [-1,0,1])tiles.add(Math.floor((p.x+(p.w+10)*a)/(step*N))+","+Math.floor((p.z+(p.d+10)*b)/(step*N)));
  let first;
  for(const key of tiles){
    const [ix,iz]=key.split(",").map(Number),A=new Quads(true),B=new Quads(true);
    function sample(i,j){
      const x=(ix*N+i)*step,z=(iz*N+j)*step,f=c.field(x,z);
      return [x,z,f.d,f.outer];
    }
    const pos=(p,h)=>[p[0],elev(p[0],p[1])+h,p[1]];
    function fill(buf,ps,h,k,color){
      if(ps.length<3)return;
      const v=ps.map(p=>pos(p,h));
      for(let i=1;i<v.length-1;i+=2){
        const vs=[v[0],v[i],v[i+1],v[i+2]||v[i+1]];
        buf.quad(...vs,vs.flatMap(([x,y,z])=>[x/k,z/k]),color);
      }
    }
    function clip(poly,f,positive){
      const out=[];
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length],u=f(a),v=f(b);
        if((u>=0)===positive)out.push(a);
        if((u>=0)!==(v>=0)){
          const t=u/(u-v);out.push(a.map((x,k)=>x+(b[k]-x)*t));
        }
      }
      return out;
    }
    const sidewalk=p=>p[3];
    function triangle(ps){
      fill(A,clip(ps,p=>p[2]+.38,false),0,17,white);
      const ramp=clip(clip(ps,p=>p[2]+.38,true),p=>p[2]-.42,false);
      if(ramp.length>=3){
        const points=ramp.map(p=>pos(p,c.curb(p[2])));
        for(let i=1;i<points.length-1;i+=2){
          const v=[points[0],points[i],points[i+1],points[i+2]||points[i+1]];
          marks.quad(...v,undefined,edge);
        }
      }
      const pav=clip(clip(ps,p=>p[2]-.42,true),sidewalk,false);
      fill(B,pav,.065,7,white);
      for(let i=0;i<pav.length;i++){
        const a=pav[i],b=pav[(i+1)%pav.length];
        if(Math.abs(a[3])+Math.abs(b[3])<.0001){
          marks.quad(pos(a,-.23),pos(b,-.23),pos(b,.065),pos(a,.065),undefined,edge);
        }
      }
    }
    let prev=Array.from({length:N+1},(_,j)=>sample(0,j));
    for(let i=1;i<=N;i++){
      const row=Array.from({length:N+1},(_,j)=>sample(i,j));
      for(let j=1;j<=N;j++){
        const a=prev[j-1],b=prev[j],v=row[j],d=row[j-1];
        if(Math.min(a[3],b[3],v[3],d[3])>0)continue;
        if(Math.max(a[2],b[2],v[2],d[2])<-.38)fill(A,[a,b,v,d],0,17,white);
        else{triangle([a,b,v]);triangle([a,v,d])}
      }
      prev=row;
    }
    if(A.p.length){const m=add(A.geo(),mat.road);m.name="Midori asphalt";first??=m}
    if(B.p.length)add(B.geo(),mat.walk).name="Midori sidewalk";
  }
  add(marks.geo(),new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.9,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  // A continuous embankment, cut to the same polygon used by collision.
  const earth=new Quads(true),shore=c.shore;
  function land(x,z){
    const y=elev(x,z)-.135;return [x,y,z];
  }
  const corner=(x,z)=>[x,z,c.coast(x,z)[0]];
  for(let x=-832;x<976;x+=8)for(let z=-928;z<816;z+=8){
    const ps=[corner(x,z),corner(x,z+8),corner(x+8,z+8),corner(x+8,z)];
    const out=[];
    for(let i=0;i<4;i++){
      const a=ps[i],b=ps[(i+1)%4];
      if(a[2]>=0)out.push(land(a[0],a[1]));
      if((a[2]>=0)!==(b[2]>=0)){
        const t=a[2]/(a[2]-b[2]);out.push(land(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])));
      }
    }
    if(out.length<3)continue;
    const k=z<-307?5:z>330?1:Math.abs(x)>540?4:2;
    for(let i=1;i<out.length-1;i+=2){
      const v=[out[0],out[i],out[i+1],out[i+2]||out[i+1]];
      earth.quad(...v,v.flatMap(p=>[p[0]/12,p[2]/12]),colors[k]);
    }
  }
  add(earth.geo(),mat.ground);
  return first;
}

