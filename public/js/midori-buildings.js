import * as THREE from "three";
import {signUV} from "./midori-signs.js";

const C=x=>new THREE.Color(x);
const ink=C(0x293039),steel=C(0x66707a),trim=C(0xc3bfb2),concrete=C(0xa6a59d),ivory=C(0xe4ddca),rust=C(0x9b4835),cedar=C(0x71503d),roof=C(0x353b46),glass=C(0x456071),windowWarm=C(0xa98663);
const warm=C(0xffc97e).multiplyScalar(1.7),whiteLED=C(0xccefff).multiplyScalar(1.7),redLED=C(0xff6047).multiplyScalar(1.8);
const walls=[0xb8aa98,0x948078,0x617382,0xb7bbb5,0xc3a17d,0x777079,0x8c9fa7,0x826453].map(C);
const specialSign={tune:8,fuel:9,meet:10,drift:11,view:12,market:13,store:4,wharf:14,bay:15,garden:23};
const uv=(i,rows,v=1)=>{
 const x=(i%4+.007)/4,X=(i%4+.993)/4,y=1-(Math.floor(i/4)+.007)/rows,Y=1-(Math.floor(i/4)+v-.007)/rows;
 return [x,Y,X,Y,X,y,x,y];
};
function panel(buf,pt,u,y,v,w,h,tex){
 buf.quad(pt(u+w/2,y,v),pt(u-w/2,y,v),pt(u-w/2,y+h,v),pt(u+w/2,y+h,v),tex);
}
const stripeColors=[rust,steel,cedar,ivory,C(0x247762),C(0x354f83),C(0xa64235),C(0x4c6ba0)];
const shelfColors=[C(0xd5a45b),C(0x8d3c28),C(0x507063),C(0x8b9faf),C(0xc5c3af)];
export function paintBuilding({p,c,b,frame,beam,q,lamps,tyres}){
 const {x,z,w,d,kind,floors}=p,{pt,box}=frame(p);
 const {wall,basic,detail,light,sign,vertical,glass:gl}=b;
 const house=kind==="house",bar=kind==="izakaya",shed=kind==="shed",special=!!p.id,office=kind==="office";
 const style=house?(p.style%2?7:4):office?(p.style%2?6:2):bar?7:(p.style||0)%7;
 const facade=walls[style],accent=stripeColors[(p.style||0)%8];
 const base=house?0:special||shed?5.8:bar?3.7:4.15;
 const levels=special||shed?0:floors;
 const corners=[[w,-d],[-w,-d],[-w,d],[w,d]];
 const ys=corners.map(v=>c.surfaceHeight(...c.loc(p,...v))),lo=Math.min(...ys,p.floor??Infinity)-.36,y=p.floor??Math.max(...ys)+.02;
 const top=y+base+levels*3.1;
 // Local side coordinates. The f() plane looks out across the street
 // and width is consistent with the physical sign, window or shutter.
 function side(s){
   const f=(u,h,v)=>s===0?pt(u,h,-d+v):s===1?pt(-w+v,h,-u):s===2?pt(-u,h,d-v):pt(w-v,h,u);
   const B=(buf,u,h,v,a,b,k,col)=>{
     if(buf===gl&&k<.10){buf.quad(f(u+a/2,h,v-k/2),f(u-a/2,h,v-k/2),f(u-a/2,h+b,v-k/2),f(u+a/2,h+b,v-k/2),undefined,col);return;}
     if(s===0)box(buf,u,h,-d+v,a,b,k,col);
     if(s===1)box(buf,-w+v,h,-u,k,b,a,col);
     if(s===2)box(buf,-u,h,d-v,a,b,k,col);
     if(s===3)box(buf,w-v,h,u,k,b,a,col);
   };
   const F=(buf,u,h,v,a,b,tex)=>panel(buf,f,u,h,v,a,b,tex);
   const S=(i,u,h,v,height,vert=false)=>{
     const width=height*(vert?.5:8/3),depth=.16;
     B(basic,u,h-.06,v+depth*.33,width+.13,height+.12,depth,ink);
     F(vert?vertical:sign,u,h,v-.067,width,height,signUV(i,vert));
   };
   return {f,B,F,S,l:s%2?d:w};
 }
 box(basic,0,lo,0,w*2,y-lo,d*2,concrete);
 if(p.id==="garden"){
   const {B,S}=side(0),tileRoof=C(0x2d3f41),timber=C(0x784c35),lacquer=C(0x9f382c);
   // A compact shrine hall within its reserved lot. Stone perimeter and
   // closed timber doors match the collision footprint.
   box(basic,0,y,0,w*2,.55,d*2,concrete);
   const inner=w*.60, depth=d*.75, floor=y+.55, eave=floor+5.0;
   box(basic,0,floor,d*.12,inner*2,4.95,depth*2,timber);
   const over=inner+1.25,run=depth+1.15,ridge=eave+3.1;
   for(const a of [-1,1]){
     for(let j=0;j<5;j++){
       const t=j/5,U=(j+1)/5,hh=t=>eave+3.1*t*t;
       basic.quad(pt(-over,hh(t),d*.12+a*run*(1-t)),pt(over,hh(t),d*.12+a*run*(1-t)),pt(over,hh(U),d*.12+a*run*(1-U)),pt(-over,hh(U),d*.12+a*run*(1-U)),undefined,tileRoof);
       box(detail,0,hh(t),d*.12+a*run*(1-t),over*2,.08,.105,steel);
     }
     box(basic,0,eave-.27,d*.12+a*run,over*2,.21,.23,ink);
     for(const u of [-inner,-inner/2,inner/2,inner])box(basic,u,floor,d*.12+a*depth,.38,4.96,.42,lacquer);
     basic.quad(pt(a*inner,eave,d*.12-depth),pt(a*inner,eave,d*.12+depth),pt(a*inner,ridge,d*.12),pt(a*inner,ridge,d*.12),undefined,timber);
   }
   box(basic,0,ridge,d*.12,over*2+.18,.36,.48,ink);
   for(const a of [-1,1]){
     box(basic,a*(w*.73),y,-d+.33,w*.48,1.08,.54,concrete);
     box(detail,a*(w*.73),y+1.08,-d+.33,w*.48+.11,.17,.67,tileRoof);
     box(basic,a*w*.26,y,-d+.31,.48,4.5,.57,lacquer);
     box(basic,a*(w-.24),y,-d+.45,.45,1.4,.53,concrete);
     box(basic,a*inner*.72,floor,d*.12-depth-.28,inner*.42,3.8,.22,ivory);
     for(let i=0;i<5;i++)box(detail,a*inner*.72+inner*.065*(i-2),floor,d*.12-depth-.42,.082,3.83,.12,timber);
   }
   box(basic,0,y+3.70,-d+.32,w*.67,.33,.72,lacquer);
   box(basic,0,y+4.50,-d+.32,w*.81,.38,.84,lacquer);
   box(basic,0,y+4.87,-d+.32,w*.84,.20,1.07,ink);
   box(basic,0,y+.61,-d+.12,w*.48,2.77,.25,timber);
   for(let j=0;j<11;j++)box(detail,(j-5)*w*.04,y+.61,-d-.035,.12,2.77,.18,lacquer);
   S(23,0,y+3.92,-.10,.66);
   return;
 }

 // Upper floors use a correctly scaled surface behind structural piers,
 // lintels, balcony slabs and projecting window frames. Upper-floor bands
 // and the posts remain present at long distance.
 if(levels){
   for(let s=0;s<4;s++){
     const {B,F,l}=side(s);
     const cols=Math.max(1,Math.round(l*2/12.3)),cell=2*l/(4*cols);
     const start=y+base;
     for(let j=0;j<levels;j+=4){
       const n=Math.min(4,levels-j);
       for(let k=0;k<cols;k++)F(wall,-l+(k+.5)*l*2/cols,start+j*3.1,.15,l*2/cols,n*3.1,uv(style+8*((Math.floor(Math.abs(x+z))+j/4+k+s)%2),4,n/4));
     }
     // Deep corner columns and projecting vertical ribs make the building
     // read as a solid object in oblique light.
     for(let j=0;j<=4*cols;j++){
       if(s>0&&j!==0&&j!==4*cols&&j%2)continue;
       if(office&&j%2&&s>0)continue;
       const u=-l+j*cell,edge=j===0||j===4*cols;
       B(basic,u,start-.04,edge?.10:.08,edge?.43:office?.16:.23,levels*3.1+.05,edge?.63:.36,office?steel:facade);
     }
     for(let j=0;j<=levels;j++){
       const h=start+j*3.1;
       B(basic,0,h-.06,.065,l*2,.13,office?.36:.43,style===7?cedar:concrete);
       // Individual window bays, sills and rain hoods with a real reveal.
       if(j===levels||s!==0&&!(q>1&&s===2&&j<3))continue;
       const balconies=!house&&!bar&&!office&&(p.style%3!==1)&&s===0;
       for(let k=0;k<4*cols;k++){
         const u=-l+(k+.5)*cell;
         if(q===0&&(k%2||j>2))continue;
         if(office){
           if(j<5||j%3===0)B(detail,u,h+2.62,-.03,cell*.91,.085,.20,steel);
           continue;
         }
         const ww=cell*.72;
         B(detail,u,h+.66,-.055,ww+.12,.105,.32,concrete);
         B(detail,u,h+2.71,-.045,ww+.19,.10,.26,style===7?cedar:trim);
         if(balconies&&(j<6||q>1&&j%2===0)&&k%2===0&&k+1<4*cols){
           const u2=u+cell/2,bw=cell*1.83;
           B(detail,u2,h+.31,-.34,bw,.17,.93,concrete);
           B(detail,u2,h+.52,-.72,bw,.64,.105,steel);
           B(detail,u2,h+1.18,-.72,bw,.06,.12,ink);
           for(let t of [-1,1])B(detail,u2+t*bw*.46,h+.49,-.40,.065,.75,.70,steel);
           if((k+j+p.style)%5===0){
             B(detail,u2-.38,h+.52,-.30,.72,.56,.45,ivory); // condenser
             for(let n=0;n<3;n++)B(detail,u2-.38,h+.64+n*.12,-.55,.60,.045,.045,ink);
           }
           if((k+j+p.style)%7===0){
             B(detail,u2+.34,h+1.08,-.63,.69,.66,.035,C(0xd1bb93)); // laundry
             B(detail,u2-.44,h+.95,-.63,.51,.28,.035,C(0x7d99a7));
           }
         }
       }
     }
   }
 }
 // Ground floor. Each bay has its own piers and a recessed display window
 // or door. On the sides, masonry and service windows replace shop signs.
 if(!house){
   for(let s=0;s<4;s++){
     const {B,F,S,l,f}=side(s),h=base,workshop=(p.id==="tune"||p.id==="meet"||p.id==="bay"||shed||p.kind==="dock");
     if(s!==0){
       B(basic,0,y,.27,l*2,h,.44,shed?steel:facade);
       const n=Math.max(1,Math.round(l*2/5));
       for(let k=0;k<n;k++){
         const u=-l+(k+.5)*2*l/n,win=2*l/n*.58;
         B(basic,u,y+h*.54,.008,win,h*.31,.08,ink);
         B(gl,u,y+h*.57,-.037,win-.14,h*.24,.06,glass);
         B(detail,u,y+h*.51,-.08,win+.3,.09,.24,trim);
         if(shed||special)B(basic,u,y+.12,-.02,.08,h*.92,.17,steel);
       }
       if(special&&s===2){B(detail,0,y,.015,2.4,2.65,.14,ink);S(28,0,y+2.8,-.13,.46)}
       continue;
     }
     const n=workshop?Math.max(3,Math.round(l*2/5.6)):Math.max(2,Math.round(l*2/(bar?3.4:4.1)));
     const bw=l*2/n;
     B(basic,0,y,.78,l*2,h,.54,facade); // recessed backing behind the doors and shop displays
     B(basic,0,y,.00,l*2,.28,.28,concrete);
     B(basic,0,y+h-.75,.05,l*2,.76,.55,special?ink:facade);
     for(let k=0;k<=n;k++){
       const u=-l+k*bw;
       B(basic,u,y,-.02,k===0||k===n?.43:.26,h-.05,.47,workshop?steel:facade);
     }
     const signIndex=special?(specialSign[p.id]??14):bar?(p.style%2?6:0):(p.style||0)%8;
     if(p.id==='store'||p.id==='fuel'){const band=p.id==='store'?C(0x277b66):rust;for(let j=0;j<3;j++)B(basic,0,y+h-.70+j*.18,-.21,l*2,.15,.13,j===1?ivory:band);}
     for(let k=0;k<n;k++){
       const u=-l+(k+.5)*bw,ww=bw-.43;
       const service=workshop&&(shed||p.kind==="dock"||k>0&&k<n-1);
       const entry=k===0||k===n-1&&n>4;
       if(service){
         const dh=Math.min(4.05,h-.95);
         // Steel roller shutter, framed overhead tracks and small glazed row.
         B(basic,u,y+.25,.03,ww,dh,.15,steel);
         for(let t=.34;t<dh;t+=.245)B(detail,u,y+t+.22,-.065,ww-.05,.031,.065,ink);
         B(detail,u,y+.25,-.13,ww,.14,.12,ink);
         for(let t of [-1,1])B(detail,u+t*(ww*.5-.07),y+.23,-.09,.12,dh,.25,ink);
         B(light,u,y+dh+.39,-.06,ww*.81,.095,.15,whiteLED);
         if(!shed&&p.kind!=="dock"){
           B(detail,u,y+2.74,-.08,ww*.82,.55,.09,ink);
           for(let a=-1;a<=1;a++)B(gl,u+a*ww*.26,y+2.81,-.135,ww*.22,.39,.04,glass);
         }
       }else{
         const hh=h-.90;
         B(basic,u,y+.26,.34,ww,hh,.22,entry?ink:C(0x5c5148));
         const sill=entry?.70:.86;
         // Display depth. Furniture/products are modelled in the recess,
         // with framing at the street edge and an illuminated back surface.
         B(gl,u,y+sill,.20,ww-.12,hh-sill+.17,.075,entry?glass:windowWarm);
         for(let t of [-1,1])B(detail,u+t*(ww/2-.07),y+.25,-.075,.09,hh,.19,ink);
         B(detail,u,y+sill-.04,-.055,ww,.13,.30,cedar);
         B(detail,u,y+hh+.21,-.055,ww,.14,.25,ink);
         if(entry){
           B(detail,u,y+.3,-.08,.085,hh,.12,steel);
           B(detail,u-.18,y+1.02,-.14,.043,.48,.06,trim);
           B(detail,u+.18,y+1.02,-.14,.043,.48,.06,trim);
           B(detail,u,y+hh*.53,-.075,ww,.08,.105,ink);
           S(27,u,y+Math.max(1.7,hh-1.0),-.19,.28);
         }else{
           B(light,u,y+hh-.12,.06,ww*.87,.095,.19,warm);
           for(let j=0;j<Math.min(q>1?3:q?2:1,Math.floor((hh-sill)/.78));j++){
             const yy=y+sill+.42+j*.66;
             B(detail,u,yy,.045,ww*.86,.075,.34,cedar);
             const count=q>1?(ww>3?5:4):q?3:2;
             for(let k=0;k<count;k++){
               const size=ww*.78/count;
               B(detail,u+(k-(count-1)/2)*size,yy+.075,.065,size*.72,.19+((k+j+p.style||0)%3)*.10,.23,shelfColors[(k+j)%5]);
             }
           }
           B(detail,u,y+sill,-.07,ww,.07,.07,ink);
         }
       }
       if(!special&&!shed&&!office&&k%2===0){
         const ih=Math.min(.91,(bw-.42)*3/8);
         S((signIndex+Math.floor(k/2))%8,u,y+h-.69,-.29,ih);
       }
     }
     if(special||shed||office){
       // A correctly proportioned logo in the centre of an architectural
       // canopy. A 40 metre building never gets a 40 metre wordmark.
       const signH=shed?1.12:special?(p.id==='tune'?2.1:1.65):.93;
       B(basic,0,y+h-.68,.025,l*2,.75,.45,shed?steel:accent);
       B(basic,0,y+h-.05,.18,Math.min(l*1.88,signH*3.3),signH+.25,.82,ink);
       S(special?signIndex:shed?14:7,0,y+h+.02,-.28,signH);
       if(special){
         S(p.id==="tune"?16:p.id==="fuel"?19:p.id==="garden"?23:18,-l*.66,y+h-.83,-.27,.64);
         S(p.id==="tune"?17:p.id==="fuel"?21:20,l*.66,y+h-.83,-.27,.64);
       }
     }
     // Separate awnings instead of a single continuous stretch across
     // neighbouring businesses. Small hanging lanterns and cloth noren.
     if(!shed){
       for(let k=0;k<n;k++){
         const u=-l+(k+.5)*bw;
         const projection=special?.78:office?.68:.97;
         const ay=y+h-.95;
         B(detail,u,ay,-projection*.40,bw-.18,.13,projection+.32,special?ink:accent);
         B(light,u,ay-.042,-projection*.81,bw-.38,.05,.07,bar?redLED:warm);
         if(bar){
           const m=3;for(let j=0;j<m;j++)B(detail,u+(j-1)*bw*.27,ay-.55,-projection*.56,bw*.24,.49,.038,accent);
           lamps.push(f(u-bw*.34,ay-.29,-projection*.74),f(u+bw*.34,ay-.29,-projection*.74));
         }
       }
       if(!special&&!office&&l>4.5){
         const sh=bar?2.45:3.0,sy=y+1.5;
         S(bar?6:signIndex,l-.68,sy,-.28,sh,true);
       }
     }
   }
 }
 if(house){
   const {B,S}=side(0),h=y+2.66;
   B(detail,-w*.49,y,.014,1.18,2.32,.19,cedar);
   B(detail,-w*.49+.22,y+1.03,-.13,.07,.47,.08,trim);
   B(detail,-w*.49,y+2.37,-.28,1.88,.18,.81,roof);
   B(detail,0,h,-.35,w*1.54,.18,.85,concrete);
   B(detail,0,h+.25,-.71,w*1.52,.62,.1,cedar);
   B(detail,0,h+.91,-.71,w*1.52,.06,.11,ink);
   for(let u=-w*.68;u<w*.70;u+=.65)B(detail,u,h+.21,-.71,.075,.74,.1,ink);
   // Sliding wooden screens, small porch lights and fascia on the compact homes.
   const bayW=Math.min(2.4,w*.63);
   if(p.style%2===0){
     B(basic,w*.42,y+.61,.034,bayW,1.52,.11,cedar);
     B(gl,w*.42,y+.75,-.038,bayW-.20,1.23,.035,C(0x687d83));
     for(let k=0;k<6;k++)B(detail,w*.42+(k-2.5)*bayW*.153,y+.71,-.09,.043,1.31,.064,cedar);
     B(detail,w*.42,y+2.15,-.21,bayW+.25,.13,.61,roof);
   }
   B(detail,-w*.49+.63,y+1.91,-.14,.20,.32,.13,ink);
   B(light,-w*.49+.63,y+1.99,-.22,.15,.13,.035,warm);
   if(p.style%3===0){
     B(detail,w*.62,y+.17,-.12,.62,.75,.46,cedar);
     B(detail,w*.62,y+.81,-.12,.72,.09,.52,ivory);
   }
 }
 // Roofline and massing. Tiled roofs have deep gables, ridge caps and
 // gutters; flat-roofed buildings have parapets, equipment, ducts and
 // varied rooftop volumes rather than single rectangular silhouettes.
 if(house||bar){
   const over=w+.40,h=top+Math.min(3.2,d*.48);
   for(const s of [-1,1]){
     basic.quad(pt(-over,top-.12,(d+.39)*s),pt(over,top-.12,(d+.39)*s),pt(over,h,0),pt(-over,h,0),undefined,roof);
     basic.quad(pt(s*w,top,-d),pt(s*w,h,0),pt(s*w,top,d),pt(s*w,top,d),undefined,facade);
     box(detail,0,top-.27,(d+.36)*s,over*2,.14,.12,steel);
     if(q)for(let a=-w;a<w;a+=q>1?.64:1.3)beam(detail,pt(a,top-.065,(d+.4)*s),pt(a,h+.045,0),.067,steel);
   }
   box(basic,0,h-.04,0,2*over+.1,.22,.33,steel);
   // timber lintels and drainpipes follow the depth of the walls.
   for(const s of [-1,1])box(detail,s*(w-.2),y,-d-.13,.11,top-y,.13,cedar);
 }else{
   box(basic,0,top-.045,0,2*w+.22,.30,2*d+.22,concrete);
   for(const s of [-1,1]){
     box(basic,0,top+.23,s*(d-.18),2*w,.52,.33,facade);
     box(basic,s*(w-.18),top+.23,0,.33,.52,2*d,facade);
   }
   const head=special||shed?1.5:office?2.5:1.75;
   box(basic,w*.22,top+.23,d*.18,w*.66,head,d*.54,facade);
   box(basic,w*.22,top+.23+head,d*.18,w*.66+.18,.16,d*.54+.18,steel);
   const n=Math.max(2,Math.min(5,Math.round(w*.22)));
   for(let j=0;j<n;j++){
     const u=-w*.72+j*Math.min(2.4,w*.29);
     box(detail,u,top+.28,-d*.52,1.42,.84,1.2,trim);
     for(let k=0;k<3;k++)box(detail,u,top+.43+k*.18,-d*.52-.62,1.19,.07,.045,ink);
   }
   if(special||shed){
     for(let i=0;i<4;i++){const u=(i-1.5)*w*.36;box(detail,u,top+.26,d*.54,w*.22,.32,d*.24,glass)}
   }
   if(office){
     // Different tower crowns and set-back rooftop storeys break up the
     // uniform row of rectangular silhouettes without moving any plot.
     if(p.style%3===1){
       const ww=w*.54,dd=d*.52,hh=5.8,oy=top+.23;
       box(basic,-w*.16,oy,d*.12,ww*2,hh,dd*2,facade);
       for(const a of [-1,1]){
         for(let j=0;j<2;j++){
           for(let k=0;k<4;k++){
             const u=-w*.16-ww+(k+.5)*ww*.5;
             box(gl,u,oy+j*2.7+.28,d*.12+a*(dd+.02),ww*.41,2.24,.045,glass);
           }
           box(detail,-w*.16,oy+j*2.7+.18,d*.12+a*(dd+.055),ww*2,.09,.16,steel);
         }
       }
       box(basic,-w*.16,oy+hh,d*.12,ww*2+.24,.25,dd*2+.24,steel);
     }else if(p.style%3===2){
       const h=4.5;
       for(const a of [-1,1]){
         box(basic,a*w*.67,top+.20,d*.13,.24,h,d*.78,steel);
         box(basic,a*w*.67,top+.20+h,d*.13,1.12,.23,d*.84,concrete);
       }
       for(let j=0;j<4;j++)box(detail,0,top+.3+j*.97,d*.51,w*1.35,.12,.15,steel);
     }
     box(basic,-w*.55,top+.23,0,w*.34,1.1,d*.4,steel);
     box(detail,-w*.55,top+1.34,0,.15,2.9,.15,ink);
     box(light,-w*.55,top+4.22,0,.16,.19,.16,redLED);
   }
 }
 // Japanese street fixtures: in-wall AC units, drainpipes, vending
 // cabinets and menu boards remain within each reserved building plot.
 if(!house&&!shed){
   const {B,S}=side(0);
   if(!special){
     B(detail,w-.94,y+.42,.18,1.05,1.78,.45,p.style%3===0?rust:ivory);
     B(light,w-.94,y+1.21,-.084,.85,.66,.045,whiteLED);
     for(let j=0;j<3;j++){
       B(detail,w-.94,y+1.24+j*.19,-.12,.80,.045,.05,steel);
       if(q)for(let k=0;k<5;k++)B(detail,w-.94+(k-2)*.145,y+1.29+j*.19,-.12,.099,.125,.043,shelfColors[(k+j)%5]);
     }
     B(detail,w-.64,y+.70,-.09,.22,.20,.07,ink);
     S(22,w-.94,y+1.92,-.13,.31);
   }
   if(p.id==="tune"||p.id==="meet"){
     // Workshop equipment and wheels under the overhang, visually tied
     // to the service bays without extending into the driving area.
     for(const s of [-1,1]){
       for(let j=0;j<4;j++)tyres.push(pt((w-.66)*s,y+.24+j*.28,-d+.47));
       B(detail,(w-2.0)*s,y+.12,.18,.88,.92,.44,rust);
       for(let j=0;j<4;j++)B(detail,(w-2.0)*s,y+.25+j*.17,-.09,.71,.055,.05,ink);
     }
   }
   if(p.id==="fuel"){
     for(let u of [-w*.58,w*.58]){
       B(detail,u,y+.27,.22,1.2,1.45,.42,ivory);
       S(19,u,y+1.70,-.16,.47);
     }
   }
 }
}

