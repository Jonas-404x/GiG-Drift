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
    g.fillStyle="#b3b0a5";g.fillRect(0,0,w,h);
    for(let i=0;i<300;i++){const x=R()*w,y=R()*h,r=4+R()*40,a=g.createRadialGradient(x,y,0,x,y,r);a.addColorStop(0,i%3?"#726c5e40":"#c9cead55");a.addColorStop(1,"#0000");g.fillStyle=a;g.fillRect(x-r,y-r,2*r,2*r)}
    for(let i=0;i<65000;i++){g.fillStyle=i%2?"#363f2a40":"#dedbc940";g.fillRect(R()*w,R()*h,.65+R()*1.7,.5+R()*2.2)}
  });
  const sand=tile(768,(g,w,h)=>{
    g.fillStyle="#c6ae84";g.fillRect(0,0,w,h);
    for(let i=0;i<420;i++){
      const x=R()*w,y=R()*h,r=4+R()*38,gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,i%3?"#8b775033":"#e6d3ac55");gr.addColorStop(1,"#0000");
      g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r);
    }
    for(let i=0;i<48000;i++){g.fillStyle=i%3?"#65503725":"#fff7d450";g.fillRect(R()*w,R()*h,.7+R()*2,.6+R()*1.7)}
    for(let i=0;i<18;i++){g.strokeStyle="#92775326";g.lineWidth=1+R()*2;g.beginPath();for(let x=0;x<w;x+=12){let y=i*43+4*Math.sin(x*.019+i*.72)+2*Math.sin(x*.043);if(x===0)g.moveTo(x,y);else g.lineTo(x,y)}g.stroke()}
  });
  const rock=tile(768,(g,w,h)=>{
    g.fillStyle="#777d76";g.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){
      const x=R()*w,y=R()*h,rx=3+R()*38,ry=2+R()*17,a=R()*3.14;
      g.save();g.translate(x,y);g.rotate(a);g.fillStyle="hsl(35 6% "+(28+R()*30)+"%)";
      g.beginPath();g.moveTo(-rx,-ry*.25);g.lineTo(-rx*.42,-ry);g.lineTo(rx*.74,-ry*.54);g.lineTo(rx,ry*.35);g.lineTo(rx*.25,ry);g.lineTo(-rx*.74,ry*.75);g.closePath();g.fill();g.strokeStyle="#242b283a";g.lineWidth=1.6;g.stroke();g.restore();
    }
    for(let i=0;i<23000;i++){g.fillStyle=i%2?"#0002":"#fff2";g.fillRect(R()*w,R()*h,1.3,1)}
  });
  const rough=tile(512,(g,w,h)=>{
    g.fillStyle="#a5a5a5";g.fillRect(0,0,w,h);
    for(let i=0;i<220;i++){
      const x=R()*w,y=R()*h,r=8+R()*68,gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,i%3?"#d4d4d460":"#45454555");gr.addColorStop(1,"#0000");g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r);
    }
  });
  rough.colorSpace=THREE.NoColorSpace;
  const road=new THREE.MeshStandardMaterial({map:asphalt,roughness:.9,roughnessMap:rough,vertexColors:true,side:THREE.DoubleSide});
  if(q){road.bumpMap=asphalt;road.bumpScale=.035}
  return {road,walk:new THREE.MeshStandardMaterial({map:paving,roughness:.91,vertexColors:true,side:THREE.DoubleSide}),
    ground:new THREE.MeshStandardMaterial({map:turf,vertexColors:true,side:THREE.DoubleSide,roughness:1}),
    sand:new THREE.MeshStandardMaterial({map:sand,vertexColors:true,side:THREE.DoubleSide,roughness:.98,bumpMap:q?sand:null,bumpScale:.027}),
    rock:new THREE.MeshStandardMaterial({map:rock,vertexColors:true,side:THREE.DoubleSide,roughness:1,bumpMap:q?rock:null,bumpScale:.075})};

}

// A conforming, continuous land mesh. Every surface shares the same
// vertices at its boundaries. Refine near curbs and lot entrances, and
// stitch a coarse cell to the edge of a refined neighbour. No buried
// base plane, raised overlay, vertical outside sidewalk edge or gaps.
export function streets({c,add,Quads,q}){
  const mat=surfaces(q),white=new THREE.Color(0xffffff);
  const privateMat=mat.walk.clone(),gravelMat=mat.sand.clone();
  const curbMat=new THREE.MeshStandardMaterial({map:mat.walk.map,vertexColors:true,side:THREE.DoubleSide,roughness:.94});
  const curbA=new THREE.Color(0x918c85),curbB=new THREE.Color(0xb9b5aa);
  const step=3.5,N=48,span=step*N;
  const grass=[0x8c9870,0x697f52,0x65774d].map(v=>new THREE.Color(v));
  const urban=[0x9b9989,0xaaa79c,0x9b9c84].map(v=>new THREE.Color(v));
  let first;
  const coast=c.coast,elev=c.elevation;
  // Shared indexed vertices avoid duplicate or degenerate triangles in
  // the hundreds of thousands of terrain cells. Smooth normals also
  // remove visible diagonal lighting lines in the asphalt.
  class TerrainBuffer{
    constructor(){this.positions=[];this.uv=[];this.colors=[];this.indices=[];this.vertices=new Map()}
    vertex(p,scale,col){
      const key=Math.round(p[0]*1e5)+','+Math.round(p[1]*1e5);
      if(this.vertices.has(key))return this.vertices.get(key);
      const i=this.positions.length/3,h=elev(p[0],p[1])+c.visualCurb(p[2]);
      this.positions.push(p[0],h,p[1]);this.uv.push(p[0]/scale,p[1]/scale);this.colors.push(col.r,col.g,col.b);this.vertices.set(key,i);return i;
    }
    face(ps,scale,col){
      if(ps.length<3)return;
      const ids=ps.map(p=>this.vertex(p,scale,typeof col==='function'?col(p):col));
      for(let j=1;j<ids.length-1;j++){
        const a=ps[0],b=ps[j],d=ps[j+1],ar=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);
        if(Math.abs(ar)>1e-10)this.indices.push(ids[0],ids[j],ids[j+1]);
      }
    }
    geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));g.setIndex(this.indices);g.computeVertexNormals();return g}
  }
  for(let ix=Math.floor(-832/span);ix<=Math.floor(976/span);ix++)
  for(let iz=Math.floor(-928/span);iz<=Math.floor(816/span);iz++){
    const cx=(ix+.5)*span,cz=(iz+.5)*span;
    if(coast(cx,cz)[0]<-Math.SQRT2*span*.5-5)continue;
    const A=new TerrainBuffer(),B=new TerrainBuffer(),C=new TerrainBuffer(),D=new TerrainBuffer(),E=new TerrainBuffer(),F=new TerrainBuffer(),G=new TerrainBuffer(),J=new TerrainBuffer(),cache=new Map();
    function sample(i,j){
      const key=(Math.round(i*2)+8)*512+Math.round(j*2)+8;
      if(cache.has(key))return cache.get(key);
      const x=(ix*N+i/2)*step,z=(iz*N+j/2)*step,f=c.field(x,z);
      const cp=coast(x,z),d=cp[0],noise=Math.sin(x*.074+z*.051)*2.1;
      const pv=f.outer>-6?c.pavingField(x,z):[99,99];
      const p=[x,z,f.d,f.outer,d,d-(48+noise)*cp[3]+(1-cp[3])*4,d-(63+noise)*cp[4]+(1-cp[4])*4,pv[0],pv[1]];
      cache.set(key,p);
      return p;
    }
    function clip(poly,f,positive){
      if(poly.length<3)return [];
      const out=[];
      const append=p=>{
        const a=out.at(-1);
        if(!a||Math.abs(a[0]-p[0])+Math.abs(a[1]-p[1])>1e-8)out.push(p);
      };
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length],u=f(a),v=f(b);
        const inside=positive?u>=0:u<=0,other=positive?v>=0:v<=0;
        if(inside)append(a);
        if(inside!==other){
          const t=u/(u-v);append(a.map((x,k)=>x+(b[k]-x)*t));
        }
      }
      if(out.length>2){const a=out[0],b=out.at(-1);if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<1e-8)out.pop()}
      return out;
    }
    function groundColor(p){
      const [x,z,d,outer]=p;
      const clamp=v=>Math.max(0,Math.min(1,v));
      const city=clamp((z+355)/55)*clamp((590-z)/70)*clamp((x+745)/70)*clamp((755-x)/70);
      const n=(Math.sin(x*.027+Math.sin(z*.041)*2)+Math.sin(z*.019-x*.017)+2)/4;
      const g=grass[0].clone().lerp(grass[1],n).lerp(grass[2],.2+.15*Math.sin(x*.02-z*.02));
      const u=urban[0].clone().lerp(urban[1],n).lerp(urban[2],.18+.15*Math.sin(x*.07+z*.09));
      const edge = 1-clamp(outer/(4.7+2.6*n)); const blend=edge*edge*(3-2*edge); const shoulder = new THREE.Color(0xd0c8b7).lerp(u,.31); return g.lerp(u,city*.34*clamp((31-outer)/31)).lerp(shoulder,blend*(.5+.5*city));
    }
    const fill=(buf,ps,scale,color)=>buf.face(ps,scale,color);
    const sandColor=p=>new THREE.Color(0xffffff).lerp(new THREE.Color(0x95816b),Math.max(0,1-p[4]/13)*.64);
    const rockColor=p=>new THREE.Color(0xd0cec2).lerp(new THREE.Color(0x8c9288),Math.max(0,1-p[4]/29)*.57);
    const pavingColor=new THREE.Color(0xd0cbc1),gravelColor=new THREE.Color(0xb9b6aa);
    function groundPatch(ps){
      if(ps.length<3)return;
      if(ps.some(p=>p[7]<=0)){fill(G,clip(ps,p=>p[7],false),7,pavingColor);ps=clip(ps,p=>p[7],true)}
      if(ps.some(p=>p[8]<=0)){fill(J,clip(ps,p=>p[8],false),6,gravelColor);ps=clip(ps,p=>p[8],true)}
      if(ps.length<3)return;
      if(ps.every(p=>p[5]>0&&p[6]>0)){fill(D,ps,9,groundColor);return}
      fill(E,clip(ps,p=>p[5],false),7,sandColor);
      const land=clip(ps,p=>p[5],true);
      fill(F,clip(land,p=>p[6],false),8,rockColor);
      fill(D,clip(land,p=>p[6],true),9,groundColor);
    }
    function patch(ps){
      if(ps.every(p=>p[4]<0))return;
      if(ps.some(p=>p[4]<0))ps=clip(ps,p=>p[4],true);
      if(ps.length<3)return;
      if(ps.every(p=>p[2]<=-.045)){fill(A,ps,17,white);return}
      if(ps.every(p=>p[3]>=0)){groundPatch(ps);return}
      if(ps.every(p=>p[2]>=.14&&p[3]<=0)){fill(B,ps,7,white);return}
      fill(A,clip(ps,p=>p[2]+.045,false),17,white);
      const raised=clip(ps,p=>p[2]+.045,true);
      // Distinct vertical-looking kerbstone, with a much smoother physics ramp.
      fill(C,clip(raised,p=>p[2]-.14,false),7,curbA);
      const flat=clip(raised,p=>p[2]-.14,true);
      fill(B,clip(flat,p=>p[3],false),7,white);
      groundPatch(clip(flat,p=>p[3],true));
    }
    const flags=new Map();
    function refined(i,j){
      const key=(i+1)*128+j+1;
      if(flags.has(key))return flags.get(key);
      const ps=[sample(i*2,j*2),sample(i*2,j*2+2),sample(i*2+2,j*2+2),sample(i*2+2,j*2)];
      const min=Math.min(...ps.map(p=>p[2])),max=Math.max(...ps.map(p=>p[2]));
      const oMin=Math.min(...ps.map(p=>p[3])),oMax=Math.max(...ps.map(p=>p[3]));
      const z=ps[0][1],x=ps[0][0],spawn=(x+75)**2+(z+66)**2<270**2;
      const edge=min<1.7&&max>-1.7;
      const paveNear=oMax>0&&ps.some(p=>Math.min(p[7],p[8])<2.8)&&!ps.every(p=>Math.min(p[7],p[8])<-2.8);
      const landmark=paveNear&&c.lots.some(l=>Math.abs(x-l.x)<l.w+44&&Math.abs(z-l.z)<l.d+44); const b=!ps.some(p=>p[4]>=-5)?0:((edge&&(q>0||spawn))||(paveNear&&(spawn||landmark)))?2:((min<2.8&&max>-2.8)||(oMin<2.4&&oMax>-2.4)||(spawn&&min<7&&max>-8)||paveNear)?1:0;
      flags.set(key,b);return b;
    }
    const split=(a,b,c0,d)=>{patch([a,b,c0]);patch([a,c0,d])};
    for(let i=0;i<N;i++)for(let j=0;j<N;j++){
      const u=i*2,v=j*2,a=sample(u,v),b=sample(u,v+2),cc=sample(u+2,v+2),d=sample(u+2,v);
      if(Math.max(a[4],b[4],cc[4],d[4])<-5)continue;
      // A third, quarter-cell refinement follows the kerbstone. Stitch
      // any LOD combination on the cell rim (including a 1:4 neighbour).
      const L=refined(i,j),n=1<<L,s=2/n;
      for(let U=0;U<n;U++)for(let V=0;V<n;V++){
        const X=u+U*s,Z=v+V*s;
        const aa=sample(X,Z),bb=sample(X,Z+s),cc=sample(X+s,Z+s),dd=sample(X+s,Z);
        const left=U===0?Math.max(1,1<<(Math.max(0,refined(i-1,j)-L))):1;
        const top=V===n-1?Math.max(1,1<<(Math.max(0,refined(i,j+1)-L))):1;
        const right=U===n-1?Math.max(1,1<<(Math.max(0,refined(i+1,j)-L))):1;
        const bottom=V===0?Math.max(1,1<<(Math.max(0,refined(i,j-1)-L))):1;
        if(left===1&&top===1&&right===1&&bottom===1){split(aa,bb,cc,dd);continue}
        const rim=[aa];
        for(let k=1;k<left;k++)rim.push(sample(X,Z+s*k/left));rim.push(bb);
        for(let k=1;k<top;k++)rim.push(sample(X+s*k/top,Z+s));rim.push(cc);
        for(let k=1;k<right;k++)rim.push(sample(X+s,Z+s*(1-k/right)));rim.push(dd);
        for(let k=1;k<bottom;k++)rim.push(sample(X+s*(1-k/bottom),Z));
        const m=sample(X+s/2,Z+s/2);
        for(let k=0;k<rim.length;k++)patch([m,rim[k],rim[(k+1)%rim.length]]);
      }
    }
    function finish(buf,m,name,surface){if(!buf.indices.length)return;const mesh=add(buf.geo(),m);mesh.name=name;
      mesh.userData.midoriSurface=surface;mesh.userData.wetSurface=surface==="asphalt";
      m.userData.midoriSurface=surface;m.userData.wetSurface=surface==="asphalt";mesh.geometry.computeBoundingBox();buf.vertices.clear();for(const k of ['positions','uv','colors','indices'])buf[k].length=0;return mesh}
    const road=finish(A,mat.road,"Midori asphalt","asphalt");if(road&&!first)first=road;
    finish(B,mat.walk,"Midori sidewalk","sidewalk");
    finish(C,curbMat,"Midori curb","curb");
    finish(D,mat.ground,"Midori terrain","land");
    finish(E,mat.sand,"Midori beach","sand");
    finish(F,mat.rock,"Midori rocky shore","rock");
    finish(G,privateMat,"Midori private paving","private-paving");
    finish(J,gravelMat,"Midori gravel path","gravel");
  }
  return first;
}
