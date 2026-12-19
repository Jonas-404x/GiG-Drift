import * as THREE from "three";
import {canvasTex,FONT,rng} from "./world.js";
import {signUV} from "./midori-signs.js";
const C=x=>new THREE.Color(x);
const char=C(0x282e35),iron=C(0x5c6468),lightGray=C(0xb9bdbb),wallGray=C(0x979b98),white=C(0xece9db),red=C(0xa62924),darkRed=C(0x741d21),blue=C(0x1a587c),yellow=C(0xd99c28),rubber=C(0x1b1c20),wood=C(0xa68764);
const tube=C(0xe2f3ff).multiplyScalar(2.6),neon=C(0xff9b58).multiplyScalar(1.9);
export function paintWorkshop({p,c,b,frame,beam,add,root,inst,Quads,q}){
 const g=p.garage,{w,d}=p,{pt,box}=frame(p),y=g.floor,{basic,detail,light,glass,sign,vertical}=b,R=rng(7564);
 const B=(buf,u,h,v,a,b,k,ink)=>box(buf,u,y+h,v,a,b,k,ink);
 const face=(buf,u,v,h,width,height,tex,back=false)=>{
   const a=back?-1:1;
   buf.quad(pt(u+a*width/2,y+h,v),pt(u-a*width/2,y+h,v),pt(u-a*width/2,y+h+height,v),pt(u+a*width/2,y+h+height,v),tex);
 };
 const placard=(i,u,h,v,height,back=false)=>{
   const w=height*8/3;B(basic,u,h-.04,v+(back?-.06:.06),w+.08,height+.08,.12,char);
   face(sign,u,v+(back?.075:-.075),h,w,height,signUV(i),back);
 };
 // Low, level concrete slab, no visible step or collision plane at door.
 const floorTex=canvasTex(q>1?1024:768,q>1?1024:768,(g,w,h)=>{
   g.fillStyle="#939491";g.fillRect(0,0,w,h);const R=rng(5181);
   for(let j=0;j<90;j++){const x=R()*w,z=R()*h,r=4+R()*w*.18,c=g.createRadialGradient(x,z,0,x,z,r);c.addColorStop(0,j%3===0?"#29262137":"#e7e4dc31");c.addColorStop(1,"#0000");g.fillStyle=c;g.fillRect(x-r,z-r,r*2,r*2)}
   for(let j=0;j<25000;j++){g.fillStyle=j%2?"#16171622":"#ffffff22";g.fillRect(R()*w,R()*h,.5+R()*2,.5+R()*2)}
   for(let j=0;j<=4;j++){g.fillStyle="#333b3d55";g.fillRect(j*w/4-1,0,2,h);g.fillRect(0,j*h/4-1,w,2)}
   for(let j=0;j<13;j++){const x=R()*w,z=R()*h;g.fillStyle="#31302b2d";g.beginPath();g.ellipse(x,z,3+R()*30,3+R()*14,R()*Math.PI,0,Math.PI*2);g.fill()}
 },{repeat:[4,2],aniso:8});
 const floor=new Quads();
 floor.quad(pt(-w,y+.006,-d),pt(-w,y+.006,d),pt(w,y+.006,d),pt(w,y+.006,-d),[0,0,0,1,1,1,1,0]);
 const fm=new THREE.MeshStandardMaterial({map:floorTex,roughness:.80,side:THREE.DoubleSide});
 if(q){fm.bumpMap=floorTex;fm.bumpScale=.019}
 const floorMesh=add(floor.geo(),fm,false);floorMesh.name="Midori workshop floor";floorMesh.userData.midoriSurface="workshop-floor";floorMesh.userData.wetSurface=false;fm.userData.midoriSurface="workshop-floor";fm.userData.wetSurface=false;
 // Shared collision layout is the source of the visible shell.
 for(const s of g.walls){
   B(basic,s.u,0,s.v,2*s.w,s.h,2*s.d,wallGray);
   // Internal kick strips and steel corner columns.
   B(detail,s.u,.06,s.v,s.w*2+.018,.72,s.d*2+.018,char);
   B(detail,s.u,.78,s.v,s.w*2+.023,.10,s.d*2+.023,yellow);
 }
 B(basic,0,4.35,-d+.19,2*g.doorHalf,1.0,.38,red);
 B(basic,0,5.25,0,2*w+.42,.65,2*d+.44,char);
 B(basic,0,5.90,0,2*w+.60,.16,2*d+.57,iron);
 B(basic,0,6.06,0,2*w+.46,.055,2*d+.45,white);
 basic.quad(pt(-w,y+5.25,-d),pt(w,y+5.25,-d),pt(w,y+5.25,d),pt(-w,y+5.25,d),undefined,wallGray);
 // Real roof trusses and overhead fluorescent fixtures.
 for(let v=-d+1.1;v<d;v+=3.0){
   B(detail,0,5.01,v,w*2-.45,.21,.23,iron);
   for(const a of [-1,1])beam(detail,pt(a*(w-.35),y+5.01,v),pt(a*(w-1.6),y+4.4,v),.10,iron);
   for(const u of [-12,-6,0,6,12]){
     B(detail,u,4.96,v,3.8,.17,.42,char);B(light,u,4.94,v,3.52,.083,.32,tube);
   }
 }
 // Rolling door is visibly lifted. Tracks and header are outside
 // the 9.4 m clear-width central service entrance.
 for(const a of [-1,1]){
   B(basic,a*(g.doorHalf+.09),.02,-d-.03,.20,4.4,.15,iron);
   B(detail,a*(g.doorHalf+.13),.04,-d+.09,.07,4.31,.11,char);
   B(basic,a*(w-.18),.02,-d-.03,.29,5.35,.20,red);
 }
 B(basic,0,4.40,-d+.18,2*g.doorHalf-.10,.37,.31,iron);
 for(let i=0;i<4;i++)B(detail,0,4.43+i*.072,-d-.005,2*g.doorHalf-.18,.032,.06,char);
 // Front wings have individual closed service doors and reception glazing.
 for(const a of [-1,1]){
   const u=a*8.15,ww=5.45;
   B(basic,u,.12,-d-.08,ww,3.88,.18,iron);
   for(let j=0;j<15;j++)B(detail,u,.19+j*.244,-d-.182,ww-.05,.023,.045,char);
   B(basic,u,2.77,-d-.20,ww*.81,.60,.075,char);
   for(let k=-1;k<=1;k++)B(glass,u+k*ww*.26,2.86,-d-.25,ww*.215,.42,.045,C(0x526d7b));
   B(light,u,4.18,-d-.26,ww*.87,.10,.10,tube);
   B(basic,a*15.25,.08,-d-.16,6.7,4.02,.16,char);
   for(let k=0;k<4;k++){
     const v=a*15.25+(k-1.5)*1.61;
     B(glass,v,.53,-d-.26,1.47,3.34,.04,C(0x526373));
     B(detail,v+.79,.45,-d-.30,.06,3.53,.10,iron);
   }
   B(detail,a*15.25,1.23,-d-.30,6.6,.09,.10,iron);
   B(light,a*15.25,4.15,-d-.21,6.1,.10,.10,tube);
   placard(a===1?17:18,a*15.25,4.50,-d-.23,.72);
   placard(16,u,4.50,-d-.23,.72);
 }
 B(basic,0,4.87,-d-.06,w*2+.16,.39,.27,char);
 B(basic,0,5.24,-d-.43,2*w+.28,.20,.93,red);
 B(light,0,5.18,-d-.91,2*w-.16,.052,.045,neon);
 placard(8,0,5.76,-d-.13,2.04);
 placard(27,0,4.47,-d-.12,.62);
 // No raised collision at the threshold. Paint the clear positioning bay
 // and markings directly on the same flat slab.
 const paint=new Quads(true);
 const strip=(u,v,a,b,ink)=>{
   const yy=y+.015;paint.quad(pt(u-a/2,yy,v-b/2),pt(u-a/2,yy,v+b/2),pt(u+a/2,yy,v+b/2),pt(u+a/2,yy,v-b/2),undefined,ink);
 };
 for(const a of [-1,1]){
   strip(a*2.50,.95,.10,10.80,yellow);
   for(let k=0;k<9;k++)strip(a*3.03,-6.8+k*1.72,.35,.82,k%2?char:yellow);
   strip(a*1.03,1.1,.17,5.8,iron);
 }
 strip(0,5.8,4.95,.11,yellow);strip(0,-4.75,4.95,.11,yellow);
 for(let k=0;k<10;k++)strip(-4.25+k*.95,-d+.42,.44,.28,k%2?char:yellow);
 add(paint.geo(),new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.84,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),false).name="Midori workshop markings";
 // Equipment is placed only on rectangles shared by physics and graphics.
 const wheels=[],discs=[],spokes=[],pipes=[],jugs=[];
 const colors=[C(0xe2ded0),C(0xc03c27),C(0x2a7195),C(0x6c7853),C(0xada084)];
 function wheel(u,h,v,size=.40,orientation=0){
   const a=Math.atan2(p.tx,p.tz)+orientation,position=pt(u,y+h,v);
   wheels.push({position,a,size});discs.push({position,a,size});
   for(let j=0;j<5;j++)spokes.push({position,a,size,roll:j*Math.PI*2/5});
 }
 function rack(s){
   for(const a of [-1,1])for(const v of [-1,1])B(detail,s.u+a*(s.w-.06),.03,s.v+v*(s.d-.06),.09,2.62,.09,iron);
   for(let j=0;j<3;j++){
     const h=.19+j*.83;B(basic,s.u,h,s.v,s.w*2,.11,s.d*2,iron);
     B(detail,s.u-s.w+.066,h+.10,s.v,.09,.66,s.d*2,red);
     for(let k=0;k<Math.floor(s.d*2/.83);k++){
       const v=s.v-s.d+.47+k*.83;
       if(j===0||k%3!==2)wheel(s.u,h+.47,v,.36+(k%2)*.026);
       else{
         B(detail,s.u,h+.11,v,1.08,.46,.66,wood);
         B(detail,s.u-s.w+.05,h+.26,v,.025,.13,.35,white);
       }
     }
   }
   B(detail,s.u,2.61,s.v,s.w*2,.07,s.d*2,iron);
 }
 function bench(s){
   B(basic,s.u,.02,s.v,s.w*2,.92,s.d*2,char);
   B(basic,s.u,.94,s.v,s.w*2,.13,s.d*2,wood);
   for(let j=0;j<6;j++){
     const u=s.u-s.w+.55+j*(2*s.w-1.10)/5;
     B(detail,u,.13,s.v-s.d-.013,.79,.69,.047,red);
     for(let k=0;k<3;k++)B(detail,u,.29+k*.19,s.v-s.d-.055,.63,.035,.038,iron);
     B(detail,u,1.1,s.v+.08,.44,.56,.45,colors[j%5]);
   }
   B(basic,s.u,1.09,s.v+s.d-.16,s.w*2,1.04,.23,iron);
   for(let k=0;k<14;k++){
     const u=s.u-s.w+.25+k*(2*s.w-.5)/13;
     B(detail,u,1.33+(k%2)*.18,s.v+s.d-.32,.045,.36+(k%3)*.10,.065,lightGray);
     B(detail,u,1.62+(k%2)*.18,s.v+s.d-.33,.12,.065,.09,lightGray);
   }
 }
 for(const s of g.fixtures){
   if(s.kind==="rack"){rack(s);continue}
   if(s.kind==="lift"){
     B(basic,s.u,.018,s.v,s.w*2,.13,s.d*2,iron);
     B(basic,s.u,.13,s.v,s.w*1.70,3.67,s.d*1.78,blue);
     B(detail,s.u,.80,s.v-.32,s.w*1.25,1.65,.17,char);
     B(detail,s.u,1.30,s.v-.43,.23,.27,.11,iron);B(light,s.u,1.43,s.v-.49,.12,.05,.04,neon);
     B(basic,s.u,3.43,s.v,s.w*2,.26,s.d*2,blue);
   }else if(s.kind==="bench"){bench(s)}
   else if(s.kind==="cart"){
     B(basic,s.u,.10,s.v,s.w*2,.84,s.d*2,red);
     for(let k=0;k<4;k++){B(detail,s.u,.25+k*.16,s.v-s.d-.012,s.w*1.89,.12,.055,darkRed);B(detail,s.u,.29+k*.16,s.v-s.d-.043,s.w*1.54,.034,.057,iron)}
     B(detail,s.u,.94,s.v,s.w*2+.03,.075,s.d*2+.03,char);
     for(const a of [-1,1])for(const k of [-1,1])B(detail,s.u+a*(s.w-.13),0,s.v+k*(s.d-.10),.19,.13,.19,rubber);
   }else if(s.kind==="display"){
     B(basic,s.u,0,s.v,s.w*2,.18,s.d*2,char);
     B(basic,s.u,.18,s.v,s.w*2,.83,s.d*2,iron);
     for(const a of [-1,1])wheel(s.u+a*.57,1.39,s.v,.40,Math.PI/2);
     B(detail,s.u,1.025,s.v,s.w*2,.07,s.d*2,wood);
   }else if(s.kind==="desk"){
     B(basic,s.u,0,s.v,s.w*2,.86,s.d*2,char);
     B(basic,s.u,.86,s.v,s.w*2,.14,s.d*2,wood);
     B(detail,s.u-.48,1.03,s.v+.12,.70,.46,.11,iron);B(light,s.u-.48,1.10,s.v+.055,.61,.32,.022,C(0x6689aa));
     B(detail,s.u-.48,1.02,s.v-.32,.62,.048,.22,char);B(detail,s.u+.55,1.02,s.v-.18,.52,.08,.29,white);
   }
 }
 // Actual multi-spoke wheel models, rubber tire, barrel and hub. One
 // geometry per part with instancing keeps the garage inexpensive.
 const wheelPlace=(o,d)=>{d.position.set(...o.position);d.rotation.y=o.a;d.scale.setScalar(o.size/.4)};
 if(wheels.length){
   inst(new THREE.TorusGeometry(.298,.102,10,26),new THREE.MeshStandardMaterial({color:0x17191b,roughness:.94}),wheels,wheelPlace);
   inst(new THREE.TorusGeometry(.285,.032,7,24),new THREE.MeshStandardMaterial({color:0xbcbfc4,metalness:.78,roughness:.29}),wheels,wheelPlace);
   inst(new THREE.CylinderGeometry(.098,.098,.16,14).rotateX(Math.PI/2),new THREE.MeshStandardMaterial({color:0x858d93,metalness:.72,roughness:.35}),discs,wheelPlace);
   inst(new THREE.BoxGeometry(.045,.47,.065),new THREE.MeshStandardMaterial({color:0xb0b5b8,metalness:.72,roughness:.31}),spokes,(o,d)=>{wheelPlace(o,d);d.rotateZ(o.roll)});
 }
 // Air lines, safety notices and Japanese technical boards on the walls.
 for(const a of [-1,1]){
   B(detail,a*(w-.33),4.21,0,.07,.07,2*d-.5,yellow);
   for(const v of [-6.5,0,6.5]){
     B(detail,a*(w-.33),1.2,v,.07,3.04,.07,yellow);
     B(detail,a*(w-.39),1.19,v,.22,.21,.19,char);
   }
 }
 const poster=canvasTex(768,384,(g,w,h)=>{
   g.fillStyle="#182127";g.fillRect(0,0,w,h);g.strokeStyle="#dde9e1";g.lineWidth=4;g.strokeRect(12,12,w-24,h-24);
   g.fillStyle="#efeee0";g.font="800 62px "+FONT;g.fillText("北自動車整備  /  技術部",32,79);g.font="600 35px "+FONT;g.fillText("KITA WORKS   •   CHASSIS & ALIGNMENT",32,135);
   g.strokeStyle="#a5d6e0";g.lineWidth=3;
   for(const [x,z,r] of [[145,247,85],[365,247,85],[585,247,85]]){
     for(const a of [r,r*.83,r*.28]){g.beginPath();g.arc(x,z,a,0,Math.PI*2);g.stroke()}
     for(let i=0;i<5;i++){const a=i*Math.PI*2/5;g.beginPath();g.moveTo(x+Math.cos(a)*r*.28,z+Math.sin(a)*r*.28);g.lineTo(x+Math.cos(a)*r*.78,z+Math.sin(a)*r*.78);g.stroke()}
   }
   g.font="600 26px "+FONT;g.fillText("車高調     /     ブレーキ     /     ホイール",72,352);
 });
 const pm=new THREE.MeshStandardMaterial({map:poster,emissiveMap:poster,emissive:0xffffff,emissiveIntensity:.24,side:THREE.DoubleSide});
 const posterGeo=new Quads();
 // Wer in der Halle zur Rückwand schaut, hat +u links: dort beginnt die Schrift.
 posterGeo.quad(pt(3.3,y+1.83,d-.43),pt(-3.3,y+1.83,d-.43),pt(-3.3,y+5.13,d-.43),pt(3.3,y+5.13,d-.43));
 add(posterGeo.geo(),pm,false);
 placard(16,-9.5,2.84,d-.43,1);placard(17,9.5,2.84,d-.43,1);
 // Roof equipment and outside identification.
 B(basic,w*.57,6.12,d*.28,4.3,1.2,3.2,iron);
 for(let i=0;i<5;i++)B(detail,w*.57,6.25+i*.18,d*.28-1.62,3.75,.06,.08,char);
 if(q){const l=new THREE.PointLight(0xffe6c6,190,27,1.55);l.position.set(...pt(0,y+4.65,0));root.add(l)}
}
