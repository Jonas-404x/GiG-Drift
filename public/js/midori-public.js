import * as THREE from "three";
import {canvasTex,FONT,rng} from "./world.js";
import {signUV} from "./midori-signs.js";
const C=x=>new THREE.Color(x);
const stone=C(0x9b9e92),concrete=C(0xb6b8ad),dark=C(0x32383d),soil=C(0x645a40),grass=C(0x55714b),red=C(0x9f4333),yellow=C(0xd8af3d),black=C(0x25282b),steel=C(0x656e73),white=C(0xdfded1),wood=C(0x725742),warm=C(0xffc28b).multiplyScalar(1.7);
const greens=[0x334f3a,0x557745,0x658449,0x758d50].map(C);
const crateColors=[0x9e4735,0x3e6f80,0x97907c,0x466759,0xa8a19a,0x465b70,0xb46a3c,0x7d463a].map(C);
export function publicSpaces({c,add,root,inst,Quads,frame,tile,beam,q}){
 const H=c.surfaceHeight,Y=c.elevation,R=rng(18214);
 const bushes=[[],[],[],[]],flowers=[],stems=[];
 function median(p){
   const {w,d,x,z}=p,{pt}=frame(p),{basic,detail,light}=tile(x,z);
   const v=(u,z,h)=>{const [x0,z0]=c.loc(p,u,z);return [x0,H(x0,z0)+h,z0]};
   const ring=[[-w,-d],[-w,d],[w,d],[w,-d]],inner=ring.map(([a,b])=>[a*.93,b*.78]);
   for(let i=0;i<4;i++){
     const a=ring[i],b=ring[(i+1)%4],A=inner[i],B=inner[(i+1)%4];
     basic.quad(v(...a,-.06),v(...b,-.06),v(...b,.32),v(...a,.32),undefined,stone);
     basic.quad(v(...a,.32),v(...b,.32),v(...B,.32),v(...A,.32),undefined,concrete);
     basic.quad(v(...A,.32),v(...B,.32),v(...B,.24),v(...A,.24),undefined,dark);
   }
   basic.quad(...inner.map(a=>v(...a,.24)),undefined,soil);
   const amenity=(p.lot==='meet'&&w>10)||(p.lot==='fuel'&&w>=4),count=Math.max(2,Math.min(14,Math.ceil(Math.max(w,d)*1.5)));
   for(let i=0;i<count;i++){
     const long=w>d,u=long?(-w*.86+(i+.5)*w*1.72/count):((i%2?.35:-.35)*w),z=long?((i%2?.31:-.31)*d):(-d*.86+(i+.5)*d*1.72/count);
     if(amenity&&Math.abs(u)<(p.lot==='meet'?3.4:1.55))continue;
     const [a,y,b]=v(u,z,.38),sz=Math.min(1.08,Math.min(w,d)*.82)*(.73+R()*.33);
     bushes[i%4].push([a,y,b,sz,.54+R()*.38]);
     if(q&&i%3===0)flowers.push([a,y+.48,b,.10+R()*.07]);
   }
   if(Math.max(w,d)>5&&p.style%2===0){
     for(let i=0;i<Math.floor(Math.max(w,d)/5);i++){
       const u=w>d?(-w*.70+(i+.5)*w*1.4/Math.floor(w/5||1)):0,z=w>d?0:(-d*.70+(i+.5)*d*1.4/Math.floor(d/5||1));
       if(amenity&&Math.abs(u)<3.8)continue;
       const [a,y,b]=v(u,z,.24);stems.push([a,y,b]);
       bushes[(p.style+i)%4].push([a,y+1.93,b,1.14,1.48]);
       bushes[(p.style+i+1)%4].push([a+.25,y+2.48,b-.15,.89,1.07]);
     }
   }
   // Service-area rest shelter, Japanese drink dispenser and sorted bins
   // use the existing planter collision area. Nothing sits in a drive aisle.
   if(amenity){
     const y=H(x,z)+.32,{box}=frame(p),{sign}=tile(x,z);
     const S=(u,z,w,h,col)=>box(basic,u,y,z,w,h,Math.min(1.20,d*1.35),col);
     S(0,0,p.lot==="meet"?6.7:2.9,.075,concrete);
     const machine=p.lot==="meet"?-2.15:-.72;
     box(basic,machine,y+.075,0,.98,1.90,.69,red);
     box(light,machine,y+.79,-.355,.84,.99,.028,C(0xe4f1ee).multiplyScalar(1.3));
     for(let j=0;j<4;j++)for(let k=0;k<5;k++)box(detail,machine+(k-2)*.145,y+.87+j*.20,-.381,.099,.141,.032,[yellow,white,C(0x397d82),red,C(0x8cad67)][(k+j)%5]);
     box(detail,machine,y+.23,-.367,.71,.24,.055,dark);
     sign.quad(pt(machine+.485,y+1.63,-.389),pt(machine-.485,y+1.63,-.389),pt(machine-.485,y+1.994,-.389),pt(machine+.485,y+1.994,-.389),signUV(22));
     for(let k=0;k<3;k++){
       const u=(p.lot==="meet"?2.1:.35)+k*.38;
       box(basic,u,y+.075,0,.31,.76,.39,[dark,C(0x5c827c),C(0x8e7254)][k]);
       box(detail,u,y+.68,-.204,.23,.09,.04,black);
     }
     if(p.lot==="meet"){
       for(const a of [-1,1])for(const b of [-1,1])box(basic,a*3.17,y,.90*b,.13,2.77,.13,steel);
       box(basic,0,y+2.68,0,6.70,.22,2.35,steel);
       box(light,0,y+2.61,0,5.9,.07,.22,warm);
       box(detail,0,y+.38,.50,2.4,.15,.44,wood);
       box(detail,0,y+.64,.69,2.4,.37,.09,wood);
       for(const a of [-1,1])box(detail,a*.94,y+.075,.50,.12,.31,.36,steel);
     }
   }
   // Real curb reflectors along the island ends, no posts in the drive.
   if(p.lot){
     for(const a of [-1,1]){
       const u=w>d?a*(w-.24):0,z=w>d?0:a*(d-.22),[x0,y,z0]=v(u,z,.31);
       detail.box(x0,y,z0,.17,.48,.17,dark);light.box(x0,y+.34,z0,.18,.13,.18,warm);
     }
   }
 }
 function container(p){
   const {basic,detail,sign}=tile(p.x,p.z),{pt,box}=frame(p),{w,d,count,layers}=p;
   const base=p.baseY??Math.max(...[[-w,-d],[w,-d],[w,d],[-w,d]].map(a=>H(...c.loc(p,...a))));
   const fac=(u,v,y,w,h,tex)=>sign.quad(pt(u+w/2,y,v),pt(u-w/2,y,v),pt(u-w/2,y+h,v),pt(u+w/2,y+h,v),tex);
   if(p.baseY===undefined){
     const lo=Math.min(...[[-w,-d],[w,-d],[w,d],[-w,d]].map(a=>H(...c.loc(p,...a))))-.04;
     box(basic,0,lo,0,w*2,base-lo,d*2,concrete);
   }
   for(let k=0;k<count;k++)for(let j=0;j<layers;j++){
     const z=-d+(k+.5)*2.46,y=base+j*2.59,ink=crateColors[(p.style+k+j*3)%crateColors.length];
     box(basic,0,y,z,12.12,2.54,2.40,ink);
     for(const a of [-1,1]){
       for(const v of [-1,1]){
         box(basic,a*5.96,y,z+v*1.17,.23,2.58,.22,steel);
         box(detail,a*5.96,y+.07,z+v*1.17,.28,.18,.28,dark);
       }
       box(basic,0,y+.06,z+a*1.195,12.18,.13,.10,ink);
       box(basic,0,y+2.42,z+a*1.195,12.18,.14,.10,ink);
       if((a<0&&k===0)||(a>0&&k===count-1)){
         for(let u=-5.66;u<5.7;u+=q>1?.36:.54)box(detail,u,y+.19,z+a*1.223,.10,2.22,.07,ink.clone().multiplyScalar(.79));
         if(a<0&&j%2===0)fac(0,z-1.27,y+.78,2.35,.881,signUV(p.style%2?14:11));
       }
     }
     // Locking bars, hinges, and door seal on both ends.
     for(const a of [-1,1]){
       box(detail,a*6.085,y+.19,z,.10,2.20,.055,dark);
       for(const k of [-.80,-.37,.37,.80]){
         box(detail,a*6.09,y+.20,z+k,.061,2.13,.061,steel);
         box(detail,a*6.16,y+1.12,z+k,.08,.08,.21,dark);
       }
     }
   }
 }
 function park(p){
   // Flower beds are the actual solid median props; the space is open.
 }
 function boat(o,len,beamWidth,style){
   const {pt,box}=frame(o),{basic,detail,light}=tile(o.x,o.z),deckY=style===2?2.45:.90,transom=-len*.48;
   const hullInk=style===2?C(0x344b5b):style%2?C(0xd2c7af):C(0x567b82);
   const widths=[.80,1,1,.70,.065],xs=[transom,-len*.24,len*.17,len*.37,len*.51];
   const edge=(i,a,y,f=1)=>pt(xs[i],y,widths[i]*beamWidth*.5*a*f);
   for(let i=1;i<xs.length;i++)for(const a of [-1,1]){
     basic.quad(edge(i-1,a,-.92,.62),edge(i,a,-.92,.62),edge(i,a,deckY),edge(i-1,a,deckY),undefined,hullInk);
     detail.quad(edge(i-1,a,-.13,.86),edge(i,a,-.13,.86),edge(i,a,.08,.89),edge(i-1,a,.08,.89),undefined,red);
   }
   basic.quad(edge(0,1,-.93,.62),edge(0,-1,-.93,.62),edge(0,-1,deckY),edge(0,1,deckY),undefined,hullInk);
   for(let i=1;i<xs.length;i++)basic.quad(edge(i-1,-1,deckY),edge(i,-1,deckY),edge(i,1,deckY),edge(i-1,1,deckY),undefined,wood);
   const h=style===2?3.9:1.9,u=-len*.23;
   box(basic,u,deckY,0,len*.28,h,beamWidth*.70,white);
   box(basic,u,deckY+h,0,len*.30,.22,beamWidth*.78,steel);
   for(const a of [-1,1]){
     for(let i=0;i<3;i++)box(detail,u+(i-1)*len*.074,deckY+h*.47,a*beamWidth*.355,len*.063,h*.33,.065,C(0x426371));
     box(detail,u+len*.145,deckY+h*.48,a*beamWidth*.17,.09,h*.35,beamWidth*.29,C(0x43616b));
     for(let i=0;i<Math.floor(len/3.5);i++){
       const x=transom+1.5+i*3.5;
       if(x>len*.30)continue;
       box(detail,x,deckY,a*beamWidth*.43,.08,.58,.08,steel);
     }
   }
   const mast=pt(u,deckY+h+.18,0);beam(detail,mast,pt(u,deckY+h+2.7,0),.11,white);
   beam(detail,pt(u,deckY+h+1.9,-beamWidth*.3),pt(u,deckY+h+1.9,beamWidth*.3),.065,steel);
   box(light,u,deckY+h+2.67,0,.24,.15,.24,warm);
   if(style===2){
     for(let i=0;i<3;i++)box(basic,len*.06+i*len*.12,deckY,0,len*.105,2.25,beamWidth*.68,crateColors[(i+style)%8]);
   }else{
     for(let a of [-1,1])box(basic,len*.12,deckY,a*beamWidth*.23,len*.18,.55,beamWidth*.33,C(0x456b65));
     box(detail,len*.32,deckY,0,.35,.55,.42,steel);
   }
 }
 function harbor(){
   const shore=c.shore,docks=[
     // Edge index, fractional position, half length, half depth, docking style.
     [11,.43,31,16,2],[12,.60,28,14,1],[13,.38,45,19,2],[14,.50,30,15,0],[15,.42,22,12,1],
     [9,.58,27,15,2],[10,.54,32,14,1]
   ];
   for(const [edge,t,w,d,style] of docks){
     const a=shore[edge],b=shore[(edge+1)%shore.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
     let tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
     if(c.coast(x-tz*5,z+tx*5)[0]>0){tx=-tx;tz=-tz}
     const p={x:x-tz*(d+1),z:z+tx*(d+1),tx,tz,w,d},Y=2.53,{pt,box}=frame(p),{basic,detail,light}=tile(p.x,p.z);
     box(basic,0,Y-.62,0,w*2,.62,d*2,concrete);
     for(const a of [-1,1]){
       box(basic,a*(w-.28),Y-.39,0,.5,.32,d*2,steel);
       for(let v=-d+2;v<d;v+=5)box(basic,a*(w-1.2),-4.1,v,.79,Y+4.0,.79,stone);
     }
     for(let u=-w+2;u<w;u+=4.5){
       box(detail,u,Y-.43,d-.042,1.40,.44,.33,black);
       box(detail,u,Y+.021,d-.48,.22,.52,.22,dark);
       box(detail,u,Y+.40,d-.48,.42,.13,.28,steel);
       box(basic,u,-3.3,d-1.1,.64,Y+3.1,.64,stone);
       box(detail,u,Y+.04,d-.89,1.83,.07,.27,(Math.floor(u/4.5)%2)?yellow:dark);
     }
     // Fishery crates, utility shed and lighthouse-style working lamps.
     const rows=style===2?2:1;
     for(let j=0;j<rows;j++){
       const [sx,sz]=c.loc(p,(j-(rows-1)/2)*15,0);
       container({x:sx,z:sz,w:6.1,d:2.46,count:2,layers:style===2?2:1,tx,tz,style:(edge+j)%8,baseY:Y+.004});
     }
     if(style!==2){
       box(basic,w*.53,Y,0,6.6,2.65,4.4,white);
       box(basic,w*.53,Y+2.62,0,7.0,.27,4.75,steel);
       for(let k=0;k<4;k++)box(detail,w*.53-2.5+k*1.45,Y+.35,d*.18,.93,1.65,.18,C(0x4c676d));
       for(let u=-w*.73;u<-w*.38;u+=1.2)box(detail,u,Y,2+.4*(u%2),1.0,.65,.82,wood);
     }
     for(const a of [-1,1]){
       box(basic,a*(w-2.1),Y,0,.2,6.2,.2,steel);
       box(basic,a*(w-2.1),Y+5.88,1.1,.19,.19,2.1,steel);
       box(light,a*(w-2.1),Y+5.74,2.1,.55,.15,.65,warm);
     }
     // Original fishing / work vessels sit alongside the quay on water.
     const berths=style===2?1:2;
     for(let j=0;j<berths;j++){
       const u=(j-(berths-1)/2)*w*.88,[bx,bz]=c.loc(p,u,d+(style===2?5.7:3.3));
       boat({x:bx,z:bz,tx,tz},style===2?Math.min(w*1.72,54):17+j*4,style===2?8.8:4.7,style===2?2:j);
     }
   }
 }
 function finish(){
   for(const p of c.parkSpaces||[])park(p);
   const geo=new THREE.IcosahedronGeometry(1,q?2:1);
   bushes.forEach((list,k)=>{if(list.length)inst(geo,new THREE.MeshStandardMaterial({color:greens[k],roughness:1}),list,([x,y,z,s,h],o)=>{o.position.set(x,y,z);o.scale.set(s,h,s*.86);o.rotation.y=R()*6.28})});
   if(stems.length)inst(new THREE.CylinderGeometry(.065,.13,1.87,8).translate(0,.94,0),new THREE.MeshStandardMaterial({color:0x594638,roughness:1}),stems,([x,y,z],o)=>o.position.set(x,y,z));
   if(flowers.length)inst(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:0xe9afa7,roughness:.9}),flowers,([x,y,z,r],o)=>{o.position.set(x,y,z);o.scale.setScalar(r)});
   harbor();
 }
 return {median,container,finish};
}
