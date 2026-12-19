/* Midori City 2 – all coordinates, obstacle footprints and heights are shared
   with the simulator. The mesh contains no enclosing road barriers. */
import * as THREE from "three";
import {canvasTex,FONT,rng} from "./world.js";
import {streets} from "./midori-roads.js";
import {art} from "./midori-art.js";
import {signage,signUV} from "./midori-signs.js";
import {paintBuilding} from "./midori-buildings.js";
import {paintWorkshop} from "./midori-workshop.js";
import {publicSpaces} from "./midori-public.js";
import {landscape} from "./midori-landscape.js";
import {buildHorizon,buildWater} from "./coast.js";
const TAU=Math.PI*2;
export function cityHeight(track){
  const xz=track.lot.city.height;
  return {xz,at:xz,road:()=>0,slope:()=>0};
}

class Quads {
  constructor(colors) {
    this.p = [];
    this.n = [];
    this.t = [];
    this.c = colors ? [] : null;
    this.i = [];
  }
  // Vier Ecken gegen den Uhrzeigersinn, uv je Ecke
  quad(a, b, c, d, uv = [0, 0, 1, 0, 1, 1, 0, 1], col) {
    const k = this.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    this.p.push(...a, ...b, ...c, ...d);
    for (let e = 0; e < 4; e++) this.n.push(nx / l, ny / l, nz / l);
    this.t.push(...uv);
    if (this.c) for (let e = 0; e < 4; e++) this.c.push(col.r, col.g, col.b);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Quader ohne Boden; uv(Seite, Breite, Höhe)
  box(x, y, z, w, h, d, col, uv) {
    const [a, b, c, e, g] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h], f = (i, l) => uv?.(i, l, h);
    this.quad([a, y, e], [b, y, e], [b, g, e], [a, g, e], f(0, w), col);
    this.quad([b, y, c], [a, y, c], [a, g, c], [b, g, c], f(1, w), col);
    this.quad([b, y, e], [b, y, c], [b, g, c], [b, g, e], f(2, d), col);
    this.quad([a, y, c], [a, y, e], [a, g, e], [a, g, c], f(3, d), col);
    this.quad([a, g, e], [b, g, e], [b, g, c], [a, g, c], f(4, w), col);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.t, 2));
    if (this.c) g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}


export function buildTown({track,add,root,inst,anim,q}){
  const c=track.lot.city,H=c.height,Y=c.elevation,R=rng(843),tone=x=>new THREE.Color(x);
  const road=streets({c,add,Quads,q}),mats=art(q),signMats=signage(q);
  const white=tone(0xebe4d6),orange=tone(0xe98a35),black=tone(0x252731),steel=tone(0x596371),mist=tone(0xb5b8b2),brick=tone(0x9b4436);
  const warm=tone(0xffbb60).multiplyScalar(2.6),cool=tone(0x94e5ff).multiplyScalar(2.1),coral=tone(0xfc4d33).multiplyScalar(2);
  const groups=new Map(),paint=new Quads(true);
  const bodyMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82});
  const glassMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.27,metalness:.29,emissive:0x594a35,emissiveIntensity:.13});
  const litMat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const tile=(x,z)=>{
    const a=Math.floor(x/245),b=Math.floor(z/245),k=a*100+b;
    if(!groups.has(k))groups.set(k,{x:(a+.5)*245,z:(b+.5)*245,wall:new Quads(),basic:new Quads(true),detail:new Quads(true),light:new Quads(true),glass:new Quads(true),sign:new Quads(),vertical:new Quads()});
    return groups.get(k);
  };
  // Local coordinates: the street faces the negative v side of the building.
  function frame(p){
    const pt=(u,y,v)=>[p.x+p.tx*u-p.tz*v,y,p.z+p.tz*u+p.tx*v];
    const box=(buf,u,y,v,w,h,d,col)=>{
      const x=u-w/2,z=v-d/2,a=pt(x,y,z),b=pt(x+w,y,z),e=pt(x+w,y,z+d),f=pt(x,y,z+d);
      const A=pt(x,y+h,z),B=pt(x+w,y+h,z),E=pt(x+w,y+h,z+d),F=pt(x,y+h,z+d);
      buf.quad(b,a,A,B,undefined,col);buf.quad(e,b,B,E,undefined,col);
      buf.quad(f,e,E,F,undefined,col);buf.quad(a,f,F,A,undefined,col);buf.quad(A,F,E,B,undefined,col);
    };
    return {pt,box};
  }
  function beam(buf,a,b,w,col){
    const axis=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const u=new THREE.Vector3(0,1,0);if(Math.abs(axis.y)>.94)u.set(1,0,0);
    u.cross(axis).normalize().multiplyScalar(w/2);
    const v=new THREE.Vector3().crossVectors(axis,u);
    const edge=(p,i)=>{const a=i%4<2?1:-1,b=(i+1)%4<2?1:-1;
      return [p[0]+a*u.x+b*v.x,p[1]+a*u.y+b*v.y,p[2]+a*u.z+b*v.z]};
    for(let i=0;i<4;i++)buf.quad(edge(a,i),edge(b,i),edge(b,i+1),edge(a,i+1),undefined,col);
  }

  function face(buf,pt,a,b,y,h,tex){
    buf.quad(pt(a[0],y,a[1]),pt(b[0],y,b[1]),pt(b[0],y+h,b[1]),pt(a[0],y+h,a[1]),tex);
  }
  const lamps=[],tyres=[],pub=publicSpaces({c,add,root,inst,Quads,frame,tile,beam,q});
  for(const p of c.plots){
    const {x,z,w,d,kind,floors}=p,{pt,box}=frame(p),{basic,detail,light}=tile(x,z);
    if(p.garage){paintWorkshop({p,c,b:tile(x,z),frame,beam,q,lamps,tyres,add,root,inst,Quads});continue}
    if(kind==="landscape")continue;
    if(kind==="median"){pub.median(p);continue}
    if(kind==="container"){pub.container(p);continue}
    if(kind==="pump"){
      const y=Y(x,z),roof=Y(-126,-18)+6.25,group=tile(x,z),{sign,vertical,glass}=group;
      const red=tone(0xb22f28),cream=tone(0xf1eddf),grey=tone(0x606b72),blue=tone(0x293f51);
      box(basic,0,y-.45,0,w*2,.68,d*2,cream);
      box(basic,0,y+.23,0,.49,roof-y-.21,.51,white);
      box(detail,0,y+.23,0,.73,.32,.76,black);
      for(const a of [-1,1]){
        const v=a*1.35;
        box(basic,0,y+.23,v,1.22,1.90,.92,cream);
        box(basic,0,y+.26,v,1.27,.50,.96,red);
        box(detail,0,y+1.50,v,1.24,.49,.95,blue);
        for(const side of [-1,1]){
          const u=side*.631;
          const faceAt=(lo,hi,h,H,idx)=>sign.quad(pt(u,lo,v+h*side),pt(u,lo,v+H*side),pt(u,hi,v+H*side),pt(u,hi,v+h*side),signUV(idx));
          faceAt(y+1.57,y+1.88,-.413,.413,a===1?24:25);
          box(glass,side*.639,y+1.17,v,.045,.30,.68,blue);
          for(let k=0;k<3;k++){
            const dz=(k-1)*.205,ink=[red,orange,tone(0x408954)][k];
            box(detail,side*.676,y+1.05,v+dz,.065,.09,.15,ink);
            box(detail,side*.678,y+.97,v+dz,.068,.045,.15,black);
          }
          box(detail,side*.66,y+.65,v-.27,.07,.22,.21,black);
          box(detail,side*.66,y+.81,v-.27,.072,.054,.15,steel);
          // black hoses hang from pump, with a second curve and nozzle.
          const hpts=[pt(side*.58,y+1.9,v+.37),pt(side*.77,y+1.23,v+.46),pt(side*.82,y+.53,v+.40),pt(side*.79,y+.49,v+.23),pt(side*.72,y+1.27,v+.16)];
          for(let i=1;i<hpts.length;i++)beam(detail,hpts[i-1],hpts[i],.052,black);
          beam(detail,hpts[4],pt(side*.65,y+1.51,v+.20),.11,a===1?red:orange);
        }
        box(detail,0,y+.23,v+a*.76,.6,.35,.13,grey);
      }
      if(x===-126){
        // Multi-layer canopy with trim profiles, recessed lighting bays,
        // thick steel fascia and realistic signs of consistent proportions.
        box(basic,0,roof,0,36,.72,15,cream);
        box(basic,0,roof+.66,0,36.16,.19,15.16,red);
        box(basic,0,roof-.18,0,36.0,.22,15.0,grey);
        for(const side of [-1,1]){
          box(basic,0,roof+.13,side*7.51,36,.28,.13,red);
          box(basic,side*18.01,roof+.13,0,.13,.28,15,red);
          box(light,0,roof-.11,side*7.36,35.8,.07,.07,warm);
          for(const j of [-2,-1,0,1,2]){
            box(detail,j*6.8,roof-.27,side*3.7,5.6,.15,1.15,grey);
            box(light,j*6.8,roof-.291,side*3.7,5.15,.095,.85,cool);
          }
          const sw=4.8,sh=1.8,z0=side*7.60;
          box(basic,0,roof-.22,z0,sw+.16,sh+.10,.16,cream);
          face(sign,pt,[-side*sw/2,z0+side*.09],[side*sw/2,z0+side*.09],roof-.16,sh,signUV(9));
        }
        // Three price panels integrated into the existing centre island.
        box(basic,0,y+.24,-2.62,1.48,4.76,.36,blue);
        for(let i=0;i<3;i++){
          for(const side of [-1,1]){
            const zz=-2.62+side*.20,sw=1.32,sh=sw*3/8;
            face(sign,pt,[-side*sw/2,zz],[side*sw/2,zz],y+3.00+i*.54,sh,signUV(24+i));
          }
        }
        box(light,0,y+4.91,-2.62,1.32,.08,.32,cool);
        if(q){const l=new THREE.PointLight(0xffdaae,85,27,1.6);l.position.set(x,roof-.55,z);root.add(l)}
      }
      continue;
    }
    if(kind==="garden"){
      const y=Y(x,z),r=p.r;
      for(let i=0;i<64;i++){
        const a=i*TAU/64,b=(i+1)*TAU/64;
        const arc=(t,r,h)=>{const u=x+r*Math.cos(t),v=z+r*Math.sin(t);return [u,Y(u,v)+h,v]};
        basic.quad(arc(a,r,-.12),arc(a,r,.49),arc(b,r,.49),arc(b,r,-.12),undefined,mist);
        basic.quad(arc(a,r,.49),arc(b,r,.49),[x,y+1,z],[x,y+1,z],undefined,tone(0x46603f));
        if(i%4===0)beam(light,arc(a,r+.01,.29),arc(b,r+.01,.29),.086,warm);
      }
      if(p.id==="H"){
        for(let i=0;i<3;i++){
          const m=add(new THREE.TorusGeometry(4+i*.52,.24,7,48),i===1?new THREE.MeshBasicMaterial({color:warm}):new THREE.MeshStandardMaterial({color:0xc2b7a3,metalness:.78,roughness:.2}));
          m.position.set(x,y+5.6,z);m.rotation.y=i*TAU/3;m.rotation.z=.31;
        }
        box(basic,0,y,0,5,1.9,5,black);
      }else{
        for(let i=-1;i<=1;i+=2)box(basic,i*4,y,0,.68,9,.68,brick);
        box(basic,0,y+7,0,13,.4,.7,brick);box(basic,0,y+9,0,15,.7,1.3,brick);
        box(basic,0,y+9.7,0,16,.22,1.6,black);
      }
      continue;
    }
    paintBuilding({p,c,b:tile(x,z),frame,beam,q,lamps,tyres});
  }
  if(lamps.length)inst(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({color:coral}),lamps,([x,y,z],o)=>{o.position.set(x,y,z);o.scale.set(.21,.32,.21)});
  if(tyres.length)inst(new THREE.TorusGeometry(.36,.135,7,18),new THREE.MeshStandardMaterial({color:0x151619,roughness:.92}),tyres,(p,o)=>{o.position.set(...p);o.rotation.x=Math.PI/2});

  // Paint is clipped at every intersection and driveway. Japanese stop bars,
  // pedestrian crossings and directional arrows are laid out in local lane space.
  const stripe=(a,b,width,col=white,h=.028)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],f=width*.5/Math.hypot(dx,dz);
    if(!isFinite(f))return;
    const at=(p,s)=>{const x=p[0]+s*dz*f,z=p[1]-s*dx*f;return [x,c.surfaceHeight(x,z)+h,z]};
    const v=[at(a,1),at(a,-1),at(b,-1),at(b,1)];
    if(v.some(([x,y,z])=>c.field(x,z).d>-.15))return;
    if(c.field((a[0]+b[0])/2,(a[1]+b[1])/2).d>-.15)return;
    paint.quad(...v,undefined,col);
  };
  function offset(path,i,t){
    const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],r=t/Math.hypot(dx,dz);
    return [p[0]+dz*r,p[1]-dx*r];
  }
  const drains=[],covers=[],letters=new Quads(),tactile=new Quads();
  for(const s of c.streets){
    const {points:p,width:w,type}=s,end=p.length-1,circle=type==="round",alley=type==="alley";
    const line=(i,u,width,col)=>{
      const a=offset(p,i,u),b=offset(p,i+1,u),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      if([a,b,m].some(v=>c.field(...v,s).d<1.10))return;
      stripe(a,b,width,col);
    };
    for(let i=0;i<end;i++){
      const [x,z]=p[i],d=c.field(x,z,s).d;
      if(d<1.6)continue;
      if(!alley&&!circle){
        if(type==="ave"||type==="bay")for(const sign of [-1,1])line(i,sign*.15,.105,orange);
        else if(type==="pass"||i%3!==0)line(i,0,.15,type==="pass"?orange:white);
      }
      for(const side of [-1,1]){
        // Tactile yellow guidance blocks on broad city sidewalks, with
        // breaks at driveways and junctions. No change to physical curb.
        if(!circle&&!alley&&s.walk>2.2&&z>-320&&z<370){
          const u0=side*(w+Math.min(s.walk*.51,1.64)),a=offset(p,i,u0),b=offset(p,i+1,u0);
          const corners=[offset(p,i,u0-.17),offset(p,i,u0+.17),offset(p,i+1,u0+.17),offset(p,i+1,u0-.17)];
          if(corners.every(v=>{const f=c.field(...v);return f.d>.51&&f.outer<-.1&&c.field(...v,s).d>1.0})){
            const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
            tactile.quad(...corners.map(([x,z])=>[x,c.surfaceHeight(x,z)+.022,z]),[0,0,1,0,1,len/.36,0,len/.36]);
          }
        }
        const u=(w-.45)*side,edge=offset(p,i,u);
        if(c.field(...edge,s).d<1.5)continue;
        if(!alley||side===1)line(i,u,.125,white);
        if(s.lanes===2 && i%4<2)line(i,w*.48*side,.15,white);
        if(!circle&&i%13===4&&side===1)drains.push([...edge,Math.atan2(p[i+1][0]-x,p[i+1][1]-z)]);
        if(!circle&&i%31===14&&side===-1)covers.push(offset(p,i,w*.32));
      }
    }
    if(circle||alley||type==="pass")continue;
    for(const dir of [-1,1]){
      const near=dir===1?s.b:s.a,path=dir===1?p:p.slice().reverse();
      const junction=c.nodes[near];
      if(c.arms[near].length<3||end<15)continue;
      const at=end-(c.round[near]?7:6),a=path[at],b=path[at+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
      const pt=(u,v)=>[a[0]+u*dz+v*dx,a[1]-u*dx+v*dz];
      if(c.field(...a,s).d<4)continue;
      if(type!=="bay")for(let j=-w+1;j<w-1;j+=1.02)stripe(pt(j,.1),pt(j,3.8),.54);
      stripe(pt(.28,-1),pt(w-.6,-1),.4);
      const u=w*.48;
      if(type!=='bay'&&end>20){
        const corners=[pt(u-.72,-21.5),pt(u+.72,-21.5),pt(u+.72,-15.0),pt(u-.72,-15.0)];
        if(corners.every(p=>c.field(...p).d<-.5&&c.field(...p,s).d>2)){
          const tex=(type==='ave'||type==='main')?[0,0,.5,0,.5,1,0,1]:[.5,0,1,0,1,1,.5,1];
          letters.quad(...corners.map(([x,z])=>[x,c.surfaceHeight(x,z)+.032,z]),tex);
        }
      }
      if(c.field(...pt(u,-11),s).d>3){
        stripe(pt(u,-11.3),pt(u,-6.8),.27);
        for(const sign of [-1,1])stripe(pt(u,-6.8),pt(u+sign*.94,-8.4),.37);
      }
    }
  }
  for(const lot of c.lots){
    const s=lot.shop;if(!s)continue;
    const side=s.tx?lot.w:lot.d,deep=s.tx?lot.d:lot.w;
    const pos=(u,v)=>[lot.x+s.tx*u-s.tz*v,lot.z+s.tz*u+s.tx*v];
    if(lot.id==="drift"){
      for(let j=0;j<3;j++){
        const point=t=>pos(Math.cos(t)*(15+2*j+Math.sin(3*t+j)),Math.sin(t)*(12+2*j)+j*.66);
        for(let i=0;i<65;i++)if(i<42||j===2)stripe(point(i*TAU/65),point((i+1)*TAU/65),.23,tone(0x302f33),.018);
      }
    }
  }
  // Geometry and traffic placement consume exactly the same stall records.
  // Mark the back, two sides, and a small Japanese wheel guide. Aisles remain open.
  for(const slot of c.parkingSlots){
    const dx=Math.sin(slot.heading),dz=Math.cos(slot.heading),[x,z]=slot.center;
    const at=(u,v)=>[x+dz*u+dx*v,z-dx*u+dz*v],w=slot.width*.5-.035,d=slot.length*.5;
    const col=slot.lot==="wharf"?tone(0xc9bb96):white;
    for(const dir of [-1,1])stripe(at(dir*w,-d),at(dir*w,d),.095,col);
    stripe(at(-w,d),at(w,d),.11,col);
    if(slot.parkedSuggested)stripe(at(-.65,d-.55),at(.65,d-.55),.08,tone(0x9a988e));
  }
  if(c.garage){
    const p=c.lots.find(l=>l.id==="tune").shop;
    const pos=(u,v)=>c.loc(p,u,v);
    stripe(pos(0,-p.d-11),pos(0,-p.d-4.1),.31,white);
    for(const dir of [-1,1])stripe(pos(0,-p.d-4.1),pos(dir*1.25,-p.d-6.1),.31,white);
  }
  if(tactile.p.length){
    const tex=canvasTex(128,128,(g,w,h)=>{
      g.fillStyle="#c6a63e";g.fillRect(0,0,w,h);g.fillStyle="#a0862f";g.fillRect(0,0,w,3);g.fillRect(0,0,3,h);
      for(let x=13;x<123;x+=27){g.fillStyle="#f1d66b";g.fillRect(x,8,7,112);g.fillStyle="#947d28";g.fillRect(x+7,8,3,112)}
    },{repeat:[1,1],aniso:8});
    const m=new THREE.MeshStandardMaterial({map:tex,roughness:.92,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    if(q){m.bumpMap=tex;m.bumpScale=.008}
    add(tactile.geo(),m,false).name="Midori tactile pavement";
  }
  add(paint.geo(),new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.8,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  const roadText=canvasTex(256,768,(g)=>{
    g.fillStyle='#eee6d4';g.textAlign='center';g.textBaseline='middle';g.font='800 108px '+FONT;
    for(const [index,str] of ['止まれ','徐行'].entries()){
      const a=Array.from(str);a.forEach((v,j)=>g.fillText(v,64+index*128,384+(j-(a.length-1)/2)*216));
    }
  });
  if(letters.p.length)add(letters.geo(),new THREE.MeshStandardMaterial({map:roadText,transparent:true,alphaTest:.43,side:THREE.DoubleSide,roughness:.9,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}),false);
  const manhole=canvasTex(256,256,(g,w,h)=>{
    g.fillStyle="#33343a";g.fillRect(0,0,w,h);g.translate(128,128);
    for(const r of [45,54,112,119]){g.beginPath();g.strokeStyle="#848080";g.lineWidth=4;g.arc(0,0,r,0,TAU);g.stroke()}
    for(let i=0;i<30;i++){g.rotate(TAU/30);g.fillStyle="#767574";for(const y of [63,86])g.fillRect(-3,y,6,16)}
    g.fillStyle="#aaa19a";g.textAlign="center";g.font="bold 44px "+FONT;g.fillText("緑",0,15);
  });
  const put=([x,z,a=0],d)=>{d.position.set(x,Y(x,z)+.034,z);d.rotation.set(-Math.atan(Y(x,z+.5)-Y(x,z-.5)),0,Math.atan(Y(x+.5,z)-Y(x-.5,z)));d.rotateY(a)};
  inst(new THREE.CircleGeometry(.44,18).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({map:manhole}),covers,put);
  const grate=canvasTex(128,128,(g,w,h)=>{g.fillStyle="#676264";g.fillRect(0,0,w,h);g.fillStyle="#151622";for(let i=6;i<120;i+=10)g.fillRect(8,i,112,6)});
  inst(new THREE.PlaneGeometry(.46,1.06).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({map:grate}),drains,put);


  // Street furniture is fed from collision footprints, never random samples in the road.
  const trees=[[],[],[]],bulbs=[];
  for(const p of c.props){
    const {x,z,kind,variant:v}=p,y=H(x,z),{pt,box}=frame(p),{basic,detail,light}=tile(x,z);
    if(kind==="delineator"){
      box(basic,0,y-.06,0,.19,1.00,.19,white);box(detail,0,y+.61,0,.205,.17,.205,black);box(light,0,y+.66,-.108,.145,.08,.028,warm);box(light,0,y+.66,.108,.145,.08,.028,coral);continue;
    }
    if(kind==="tree"){
      const k=z< -310?1:v<.16?2:0;
      trees[k].push([x,y,z,(k===1?1.05:.75)+R()*.48,R()*TAU]);continue;
    }
    const signal=kind==="signal",h=signal?6.15:7.8;
    box(basic,0,y-.44,0,.2,h+.48,.2,steel);
    box(detail,0,y-.29,0,.35,.92,.35,black);
    box(detail,0,y+.51,0,.36,.065,.36,mist);
    if(signal){
      box(basic,0,y+h-.15,-2.14,.16,.17,4.52,steel);
      box(basic,0,y+h-.37,-3.65,.42,.54,1.58,black);
      for(const s of [-1,1])for(const i of [-1,0,1]){
        box(i===0?light:detail,.225*s,y+h-.23,-3.65+i*.47,.055,.26,.26,i===0?warm:steel);
      }
    }else{
      beam(basic,pt(0,y+h-.15,0),pt(0,y+h+.36,-2.14),.125,steel);
      box(basic,0,y+h+.24,-2.21,.47,.21,1.03,black);
      box(light,0,y+h+.14,-2.21,.43,.115,.96,v>.65?cool:warm);
      bulbs.push(pt(0,y+h+.18,-2.21));
    }
  }
  const trunk=new THREE.CylinderGeometry(.104,.25,4.65,7).translate(0,1.74,0);
  const placeTree=([x,y,z,s,a],o)=>{o.position.set(x,y,z);o.rotation.y=a;o.scale.setScalar(s)};
  inst(trunk,new THREE.MeshStandardMaterial({color:0x49372c}),trees.flat(),placeTree,{cast:q>1});
  trees.forEach((list,k)=>{
    const colors=[[0x466635,0x719249,0x335434,0x507547],[0x294e41,0x2d5947,0x496751,0x273c37],[0xde8eaa,0xffdbdd,0xeebcca,0xcb7788]][k];
    const map=canvasTex(512,512,(g,w,h)=>{
      const R=rng(87+k*53);
      for(let j=0;j<68;j++){
        const a=R()*TAU,r=Math.sqrt(R())*175,x=256+Math.cos(a)*r,y=256+Math.sin(a)*r;
        for(let i=0;i<115;i++){
          const b=R()*TAU,d=Math.sqrt(R())*64;
          g.fillStyle="#"+colors[Math.floor(R()*4)].toString(16);
          g.beginPath();g.ellipse(x+d*Math.cos(b),y+d*Math.sin(b),6+R()*9,3+R()*7,b,0,TAU);g.fill();
        }
      }
    });
    const canopy=new Quads();
    for(let i=0;i<(q?7:4);i++){
      const a=i*2.39,y=(k===1?5.2:4.2)+i*.34,r=k===1?2.45-i*.17:2.28,t=k===1?3.1:2.18;
      const pos=(u,h)=>[Math.cos(a)*u+Math.sin(a)*.56,y+h,Math.sin(a)*u-Math.cos(a)*.56+h*.25];
      canopy.quad(pos(-r,-t),pos(r,-t),pos(r,t),pos(-r,t));
    }
    const m=canopy.geo(),n=m.attributes.normal,v=m.attributes.position;
    for(let j=0;j<n.count;j++){
      const p=new THREE.Vector3(v.getX(j),v.getY(j)-3.4,v.getZ(j)).normalize();
      n.setXYZ(j,p.x,p.y,p.z);
    }
    inst(m,new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,alphaTest:.49,roughness:.96,emissive:k===2?0x511525:0x101806,emissiveIntensity:.32}),list,placeTree,{cast:q>1});
  });
  // Small moving pool of local lights, independent of how many streets exist.
  if(q){
    const pool=Array.from({length:q>1?2:1},()=>new THREE.PointLight(0xffcb91,0,22,1.6));
    root.add(...pool);
    let next=0;
    anim.push((t,cam)=>{
      if(t<next)return;next=t+.25;
      let a=null,b=null,d0=1150,d1=1150;
      for(const p of bulbs){
        const d=(cam.position.x-p[0])**2+(cam.position.z-p[2])**2;
        if(d<d0){b=a;d1=d0;a=p;d0=d}else if(d<d1){b=p;d1=d}
      }
      pool.forEach((l,i)=>{const p=i?b:a;l.intensity=p?64:0;if(p)l.position.set(p[0],p[1]-.23,p[2])});
    });
  }


  // Covered footbridges join real opposing façades. No supports in the roadway.
  const bridges=[],high=c.plots.filter(p=>p.floors>=4);
  for(const a of high){
    const from=c.loc(a,0,-a.d);
    if(bridges.some(v=>Math.hypot(v[0]-from[0],v[1]-from[1])<278))continue;
    const b=high.find(p=>{
      if(p.x<=a.x||p.tx*a.tx+p.tz*a.tz>-.99)return false;
      const to=c.loc(p,0,-p.d),dx=to[0]-from[0],dz=to[1]-from[1],l=Math.hypot(dx,dz);
      return l<44&&l>20&&Math.abs(dx*a.tx+dz*a.tz)<3&&c.field(from[0]+dx/2,from[1]+dz/2).d<-5&&Math.abs(Y(...from)-Y(...to))<1.6;
    });
    if(!b)continue;
    const to=c.loc(b,0,-b.d),dx=to[0]-from[0],dz=to[1]-from[1],l=Math.hypot(dx,dz);
    const o={x:(from[0]+to[0])*.5,z:(from[1]+to[1])*.5,tx:dx/l,tz:dz/l};
    const {box,pt}=frame(o),{basic,detail,light}=tile(o.x,o.z);
    const y=Math.max(Y(...from),Y(...to),Y(o.x,o.z))+10.1;
    bridges.push(from);
    box(basic,0,y,0,l+1,.63,4.7,steel);
    box(basic,0,y+3.85,0,l+1,.32,4.8,white);
    for(const dir of [-1,1]){
      const z=dir*2.15;
      box(basic,0,y+.61,z,l+1,3.25,.17,tone(0x48586a));
      box(light,0,y+3.38,z+dir*.1,l+1,.18,.12,dir>0?warm:cool);
      box(basic,0,y+1.29,z+dir*.1,l+1,.11,.14,white);
      const n=Math.ceil(l/3);
      for(let j=0;j<=n;j++){
        const u=(j/n-.5)*l;
        box(basic,u,y+.59,z+dir*.14,.12,3.3,.14,mist);
        if(j<n)beam(detail,pt(u,y+.64,z+dir*.19),pt(u+l/n,y+3.83,z+dir*.19),.115,mist);
      }
    }
  }
  // Red and white broadcasting mast on the skyline.
  const tower=high.filter(p=>p.kind==="office").sort((a,b)=>b.floors-a.floors)[0];
  if(tower){
    const {x,z,w,d}=tower,{pt,box}=frame(tower),{basic,light}=tile(x,z);
    const base=Y(x,z)+tower.floors*3.1+3.3;
    const foot=(s,j)=>{
      const r=5.1-4.45*j/13,a=s*TAU/4+.785;
      return pt(r*Math.cos(a),base+j*5.25,r*Math.sin(a));
    };
    for(let j=0;j<13;j++)for(let s=0;s<4;s++){
      const ink=j%4<2?brick:white;
      beam(basic,foot(s,j),foot(s,j+1),.43,ink);
      beam(basic,foot(s,j),foot(s+1,j+1),.19,ink);
      beam(basic,foot(s,j),foot(s+1,j),.22,ink);
    }
    for(const j of [5,10]){
      box(basic,0,base+5.25*j,0,9,2.4,9,black);
      box(light,0,base+5.25*j+.46,0,9.1,.9,9.1,warm);
    }
    box(basic,0,base+67,0,.81,19,.81,brick);box(light,0,base+86,0,1.05,1.5,1.05,coral);
  }
  // Blue bilingual direction signs share the actual street-lamp foundations.
  const titles={tune:"北 自動車",fuel:"みどり石油",meet:"大黒パーキング",drift:"第七埠頭",view:"日の出峠",market:"昭和市場",store:"コンビニ",wharf:"漁港",bay:"東湾",garden:"青葉神社"};
  const posts=c.props.filter(p=>p.kind==="lamp");
  for(const lot of c.lots){
    const [ex,ez]=lot.entry,sep=p=>Math.hypot(p.x-ex,p.z-ez);
    const p=posts.reduce((a,b)=>sep(a)<sep(b)?a:b);
    const {box,pt}=frame(p),{basic}=tile(p.x,p.z),y=H(p.x,p.z);
    const tex=canvasTex(768,256,(g,w,h)=>{
      g.fillStyle="#144775";g.fillRect(0,0,w,h);g.strokeStyle="#f1eedb";g.lineWidth=7;g.strokeRect(10,10,w-20,h-20);
      g.fillStyle="#fff";g.font="900 82px "+FONT;g.fillText(titles[lot.id],32,111,525);
      g.font="600 55px sans-serif";g.fillText(lot.name,36,202,510);
      g.fillStyle="#fff";g.fillRect(590,38,139,145);g.fillStyle="#23725b";g.font="900 122px Arial";g.fillText("P",619,155);
    });
    const m=new THREE.MeshBasicMaterial({map:tex,color:0xe9f3ff});
    box(basic,0,y+5.6,-2.36,.18,.25,5,steel);
    box(basic,0,y+4.96,-2.74,.22,1.59,4.84,steel);
    for(const s of [-1,1]){
      const panel=add(new THREE.PlaneGeometry(4.79,1.54),m,false,false);
      panel.position.set(...pt(s*.12,y+5.75,-2.74));panel.rotation.y=Math.atan2(s*p.tx,s*p.tz);
    }
  }
  // Municipal signs on existing poles. A road name is painted in Japanese
  // with romanisation below. The support and sign are above vehicle clearance.
  const official=[
    ["Aoba-dori","青葉通り"],["Chuo-dori","中央通り"],["Sakura-dori","桜通り"],["Bayshore 16","湾岸線 16"],
  ];
  const named=official.map(([en,jp])=>{
    const tex=canvasTex(768,288,(g,w,h)=>{
      g.fillStyle="#20536c";g.fillRect(0,0,w,h);g.strokeStyle="#e9f4e9";g.lineWidth=7;g.strokeRect(12,12,w-24,h-24);
      g.textAlign="center";g.textBaseline="middle";g.fillStyle="#f8faf2";g.font="800 103px "+FONT;g.fillText(jp,384,100);
      g.font="600 55px "+FONT;g.fillText(en,384,218);
    });
    return new THREE.MeshStandardMaterial({map:tex,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:.42,side:THREE.DoubleSide});
  });
  const marked=[];
  for(const p of posts){
    const street=c.field(p.x,p.z).owner,index=official.findIndex(v=>street?.name===v[0]);
    if(index<0||marked.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<140))continue;
    marked.push(p);
    const {box,pt}=frame(p),{basic}=tile(p.x,p.z),y=H(p.x,p.z);
    box(basic,0,y+4.8,-1.15,.17,.16,2.50,steel);
    box(basic,0,y+4.45,-1.53,.14,.87,2.32,steel);
    for(const dir of [-1,1]){
      const m=add(new THREE.PlaneGeometry(2.28,.855),named[index],false,false);
      m.position.set(...pt(dir*.076,y+4.88,-1.53));m.rotation.y=Math.atan2(dir*p.tx,dir*p.tz);
    }
  }
  // Low voltage wires sag between poles on the same curb. Keep intersections clear.
  for(const p of posts){
    const s=c.field(p.x,p.z).owner;
    if(!["local","alley"].includes(s?.type))continue;
    const other=posts.find(b=>{
      const dx=b.x-p.x,dz=b.z-p.z,l=dx*p.tx+dz*p.tz;
      return l>14&&l<45&&Math.abs(dx*p.tz-dz*p.tx)<3&&b.tx*p.tx+b.tz*p.tz>.96&&c.field(b.x,b.z).owner===s;
    });
    if(!other)continue;
    const {detail}=tile(p.x,p.z);
    for(const e of [p,other])frame(e).box(detail,0,H(e.x,e.z)+7.09,0,.13,.12,1.48,steel);
    for(const side of [-.54,.54]){
      const a=frame(p).pt(0,H(p.x,p.z)+7.16,side),b=frame(other).pt(0,H(other.x,other.z)+7.16,side);
      const point=t=>a.map((v,i)=>v+(b[i]-v)*t-(i===1?2.45*t*(1-t):0));
      for(let i=0;i<6;i++)beam(detail,point(i/6),point((i+1)/6),.037,black);
    }
  }


  // Harbor seawalls are limited to the engineered quay. Beaches have
  // a proper shore profile, northern cliffs are terrain/rock instead.
  for(const e of c.coastSegments){
    if(e.kind!=="quay")continue;
    const [x,z]=e.a,[u,v]=e.b,n=Math.ceil(Math.hypot(u-x,v-z)/6),at=(k,h)=>{const a=x+(u-x)*k/n,b=z+(v-z)*k/n;return [a,c.surfaceHeight(a,b)+h,b]};
    for(let j=0;j<n;j++){
      const a=at(j,.20),b=at(j+1,.20),{basic,detail}=tile(a[0],a[2]);
      basic.quad([a[0],-2.4,a[2]],[b[0],-2.4,b[2]],b,a,undefined,steel);
      beam(basic,a,b,.30,mist);
      if(j%3===0)basic.box(a[0],a[1]-.02,a[2],.54,.46,.54,black);
    }
  }
  landscape({c,add,root,inst,Quads,frame,tile,beam,q});
  for(const [x,z] of [[-255,837],[-157,837],[358,695],[493,727],[592,699]]){
    const {basic,light}=tile(x,z);
    basic.box(x,-4,z,64,6.6,50,steel);
    for(const k of [-1,1]){
      const head=[x+7*k,40,z];
      for(const s of [-1,1])beam(basic,[x+13*k,2.6,z+12*s],head,2,brick);
      beam(basic,head,[x+7*k,58,z+5],1.3,brick);
      basic.box(x+7*k,39,z-4,2,2,92,brick);
      for(const s of [-1,1])beam(basic,[x+7*k,58,z+5],[x+7*k,41,z+s*37],.24,steel);
      beam(basic,[x+6*k,39,z-23],[x+6*k,21,z-23],.15,black);
      light.box(x+7*k,58,z+5,.65,.79,.65,coral);
    }
    basic.box(x,21,z-23,14,1.3,3,orange);
    basic.box(x,36,z,16,5,7,brick);
    light.box(x,37,z-3.6,12,1.4,.22,warm);
  }
  pub.finish();
  buildWater({add,anim});
  buildHorizon({root,anim,q});


  const near=[];
  for(const b of groups.values()){
    const make=(buf,mat,cast=false)=>{if(!buf.p.length)return null;const m=add(buf.geo(),mat,cast);for(const key of ['p','n','t','c','i'])if(buf[key])buf[key].length=0;return m;};
    make(b.wall,mats.wall,q>0);
    make(b.glass,glassMat);
    make(b.sign,signMats.sign);
    make(b.vertical,signMats.vertical);
    make(b.basic,bodyMat,q>1);
    make(b.light,litMat);
    const m=make(b.detail,bodyMat,false);
    if(m)near.push([m,b.x,b.z]);
  }
  anim.push((t,cam)=>{
    for(const [m,x,z] of near){
      const dx=Math.max(0,Math.abs(cam.position.x-x)-123),dz=Math.max(0,Math.abs(cam.position.z-z)-123),d2=dx*dx+dz*dz;
      const limit=(q>1?190:q?125:75)+(m.visible?18:0);m.visible=d2<limit*limit;
      m.castShadow=q>1&&d2<55*55;
    }
  });
  return [road,null];
}

