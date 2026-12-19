(function(){
"use strict";
/* Midori Bay 2.0 — road and elevation data, shared unchanged by the browser and server.
   World metres, +Z heading zero, left-hand traffic. No traffic controller here. */
function createMidori() {
  const TAU=Math.PI*2, hypot=Math.hypot, max=Math.max,min=Math.min;
  const clamp=(v,a,b)=>max(a,min(v,b));
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
  const nodes={
    A:[-540,-210],B:[-255,-305],C:[40,-240],D:[310,-330],E:[625,-170],
    F:[530,80],G:[287,140],H:[5,70],I:[-305,135],J:[-565,60],
    K:[-230,380],L:[120,485],M:[480,380],
    N:[-320,-95],O:[-70,-92],P:[190,-125],Q:[382,-64],
    U:[-165,-530],V:[142,-600],S:[-378,586],T:[-100,704],
    W:[-645,376],X:[747,226],Y:[849,-100],Z:[669,-413],
    R:[-138,105],AA:[-128,306],AB:[121,259],AC:[370,274],
    AD:[-460,-28],AE:[-464,117],AF:[-210,-78],AG:[-187,-184],
    AH:[-22,-168],AI:[137,-15],AJ:[273,23],AK:[347,-195],
    AL:[-36,558],AM:[295,552],AN:[587,528],AP:[623,-550]
  };
  const names={B:"Kitayama Rotary",H:"Midori Central",N:"Nishiki",O:"Shimbashi",P:"Sakura Gate",
    Q:"East Station",I:"Shōwa Market",G:"Kita Garage",L:"Minato Wharf",K:"Ferry Street",U:"Hinode",V:"Mori",M:"Daikoku",D:"Aoba",X:"Bayside",T:"Pier 7"};
  const round={B:[30,17],H:[33,19]};
  // half-width of paved street, lanes per direction, reference speed km/h, sidewalk
  const types={ave:[12,2,60,3.8],main:[9,1,50,3.3],local:[6.5,1,40,2.4],alley:[4.45,1,20,1.3],
    pass:[7.4,1,40,1.65],port:[10.5,1,50,2.6],bay:[13,2,70,2.75]};
  const roads=[],lots=[],streets=[];
  function road(name,type,chain) {
    let a,via=[];
    for(const k of chain) {
      if(typeof k!=="string"){via.push(k);continue}
      if(a) {
        const [width,lanes,speed,walk]=types[type],id=a+"-"+k+(name==="Suiren Ridge"?"-ridge":"");
        roads.push({id,name,type,a,b:k,width,lanes,speed,walk,via});
      }
      a=k;via=[];
    }
  }
  road("Aoba-dori","main",["A",[-446,-255],"B",[-122,-280],"C",[185,-290],"D",[444,-291],[564,-255],"E"]);
  road("Chuo-dori","ave",["A",[-442,-156],"N","AF","O",[63,-114],"P",[302,-110],"Q",[491,-79],"E"]);
  road("Sakura-dori","main",["J","AE",[-383,145],"I","R","H",[130,92],"G",[406,135],"F"]);
  road("Nishi-sando","local",["A",[-594,-97],"J"]);
  road("Kannon Yokocho","alley",["A","AD","AE"]);
  road("Kissa Lane","alley",["J","AD","N"]);
  road("Nishiki","main",["B","N",[-328,14],"I",[-284,253],"K"]);
  road("Shōwa Koji","alley",["B","AG","AF",[-198,15],"R"]);
  road("Kanda Arcade","alley",["AG",[-107,-174],"AH"]);
  road("Midori Ekimae","main",["C","AH","O",[-38,-15],"H",[40,178],"AB",[153,354],"L"]);
  road("Kita Loop","local",["D",[267,-222],"P","AI","H"]);
  road("Station East","local",["D","AK","Q","AJ","G"]);
  road("Lantern Lane","alley",["O",[20,-37],"AI","AJ","P"]);
  road("Kawabe","local",["G","AC","M"]);
  road("Shio Canal","local",["I",[-209,213],"AA","AB","AC",[448,176],"F"]);
  road("Record Street","alley",["R","AA","K"]);
  road("Bayshore 16","bay",["E",[603,-33],"F",[520,239],"M",[310,467],"L",[-23,463],"K",[-465,307],"J"]);
  road("Ferry Road","port",["J",[-659,154],[-701,277],"W",[-518,425],[-364,436],"K"]);
  road("Minato Pier","port",["W",[-558,519],"S",[-257,686],"T",[44,671],"L"]);
  road("Warehouse Row","local",["S",[-289,504],"K"]);
  road("Fishermans Lane","local",["T","AL","L"]);
  road("Dock Street","port",["L",[206,564],"AM",[457,587],"AN",[609,455],"M"]);
  
  road("Umi Boulevard","main",["M",[617,338],"X",[837,82],"Y",[793,-255],"Z",[512,-440],"D"]);
  road("Toll House","local",["X",[664,144],"F"]);
  road("Container Road","port",["Y",[735,-110],"E"]);
  road("Zao","pass",["Z",[632,-336],"E"]);
  road("Hinode Touge","pass",["A",[-618,-330],[-556,-438],[-394,-468],[-333,-564],[-407,-655],[-320,-733],[-226,-681],"U",[-57,-510],[64,-540],"V",[216,-684],[333,-647],[311,-557],[252,-469],"D"]);
  road("Cedar Hill","local",["B",[-227,-409],"U"]);
  road("Aki View","pass",["C",[30,-360],[104,-430],[172,-475],"V"]);
  road("Suiren Ridge","pass",["U",[-105,-664],[-12,-768],[99,-747],"V"]);
  road("Mt. Sora","pass",["Z","AP",[548,-636],[430,-681],[383,-593],[463,-532],[492,-476],[351,-438],"D"]);
  const lot=(id,name,x,z,w,d,kind,access)=>lots.push({id,name,x,z,w,d,kind,access});
  lot("tune","Kita Works",254,198,41,33,"tuning","G-AC");
  lot("fuel","Midori Oil",-126,-36,43,41,"fuel","AF-O");
  lot("meet","Daikoku PA",410,512,58,42,"meet","M-L");
  lot("drift","Pier 7",-220,607,84,66,"dock","S-T");
  lot("view","Hinode Overlook",-446,-572,57,51,"view","A-U");
  lot("market","Shōwa Parking",-428,197,47,51,"market","AE-I");
  lot("store","Sora Mart",540,-173,39,34,"store","Q-E");
  lot("wharf","Fishing Port",-530,457,47,54,"dock","W-S");
  lot("bay","Bayside Service",743,12,80,54,"meet","X-Y");
  lot("garden","Aoba Shrine",0,-388,40,33,"view","C-V");
  // Connect each forecourt to its street, including lots set behind the frontage.
  const drives=[];
  const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
  const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const unit=(a,b)=>{const n=dist(a,b)||1;return [(b[0]-a[0])/n,(b[1]-a[1])/n]};
  function spline(controls){
    const out=[];
    for(let i=1;i<controls.length;i++){
      const b=controls[i-1],c=controls[i],a=controls[i-2]||b,d=controls[i+1]||c;
      const len=dist(b,c), count=Math.ceil(len/3.5);
      const u=unit(a,c),v=unit(b,d);
      for(let j=0;j<count;j++){
        const t=j/count;
        out.push([0,1].map(k=>b[k]+(c[k]-b[k])*t*t*(3-2*t)+len*t*(1-t)*((1-t)*u[k]-t*v[k])));
      }
    }
    out.push(controls.at(-1));return out;
  }
  const arms=Object.fromEntries(Object.keys(nodes).map(id=>[id,[]]));
  for(const s of roads){
    const pts=[nodes[s.a],...s.via,nodes[s.b]];
    for(const [id,i,j] of [[s.a,0,1],[s.b,pts.length-1,pts.length-2]]){
      const o=pts[i],d=unit(o,pts[j]),a=Math.atan2(d[1],d[0]);
      arms[id].push({id:s.id,a,width:s.width,walk:s.walk});
      if(round[id])pts[i]=[o[0]+round[id][0]*d[0],o[1]+round[id][0]*d[1]];
    }
    s.points=spline(pts);
    delete s.via;
    streets.push(s);
  }
  for(const [id,[radius,inner]] of Object.entries(round)){
    const o=nodes[id],list=arms[id].sort((a,b)=>a.a-b.a);
    for(let i=0;i<list.length;i++){
      const a=list[i],b=list[(i+1)%list.length],span=(b.a-a.a+TAU)%TAU;
      const n=Math.ceil(span*radius/2),points=[];
      for(let j=0;j<=n;j++){
        const angle=a.a+span*j/n;
        points.push([o[0]+radius*Math.cos(angle),o[1]+radius*Math.sin(angle)]);
      }
      streets.push({id:id+"."+i,a:id,b:id,name:names[id],type:"round",width:radius-inner,walk:2.6,lanes:1,speed:25,from:a.id,to:b.id,points});
    }
  }
  for(const p of lots){
    const c=[p.x,p.z],road=roads.find(s=>s.id===p.access);
    const near=road.points.reduce((a,b)=>dist(c,a)<dist(c,b)?a:b);
    p.entry=near;
    const points=[near,c];drives.push({id:"lot-"+p.id,points,width:7,walk:1.75,type:"drive"});
  }
  // Height is a continuous surface. The waterfront is level, the old town
  // climbs three shelves and the cedar pass reaches a forested ridge.
  const elevation=(x,z)=>2.6+7*smooth(276,34,z)+10*smooth(-90,-300,z)+
    41*smooth(-290,-737,z)+smooth(-172,-670,z)*(4*Math.sin(x*.008)+2.5*Math.cos(x*.015+z*.01))+
    6*smooth(-350,-680,x)*smooth(340,-45,z)+4*smooth(310,600,x)*smooth(320,25,z);
  const shore=[[-787,-235],[-631,-817],[-104,-922],[405,-832],[723,-672],[946,-310],[965,70],[834,335],[674,510],[635,610],[443,672],[230,634],[165,685],[42,792],[-298,804],[-509,672],[-720,540],[-819,282],[-746,-10]];
  function coast(x,z){
    let inside=false,best=Infinity,dx,dz;
    for(let i=0;i<shore.length;i++){
      const [a,b]=shore[i],[c,d]=shore[(i+1)%shore.length],u=c-a,v=d-b;
      if((b>z)!==(d>z)&&x<a+u*(z-b)/v)inside=!inside;
      const t=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v),0,1),p=x-a-u*t,q=z-b-v*t,l=p*p+q*q;
      if(l<best){best=l;dx=p;dz=q}
    }
    const l=Math.sqrt(best),sgn=inside?1:-1;
    return [l*sgn,sgn*dx/(l||1),sgn*dz/(l||1)];
  }
  const grid=new Map(),cell=34,key=(x,z)=>Math.floor(x/cell)*2048+Math.floor(z/cell);
  function put(g,x,z,r,item){
    for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++)
      for(let j=Math.floor((z-r)/cell);j<=Math.floor((z+r)/cell);j++){
        const k=i*2048+j;if(!g.has(k))g.set(k,[]);g.get(k).push(item);
      }
  }
  for(const s of [...streets,...drives]){
    const p=s.points;
    for(let i=1;i<p.length;i++){
      const [x,z]=p[i-1],u=p[i][0]-x,v=p[i][1]-z,l=u*u+v*v;
      if(l>1e-8)put(grid,x+u/2,z+v/2,Math.sqrt(l)*.5+s.width+s.walk+18,{s,x,z,u,v,inv:1/l});
    }
  }
  for(const p of lots)put(grid,p.x,p.z,max(p.w,p.d)+22,{p});
  // Signed union. Negative inside the asphalt. No collision against road edges.
  function field(x,z,ignore=null){
    let best=99,outer=99,owner=null;
    const list=grid.get(key(x,z));
    if(list)for(let i=0;i<list.length;i++){
      const e=list[i],s=e.s||e.p;
      if(s===ignore)continue;
      let d;
      if(e.p){
        const a=Math.abs(x-s.x)-s.w+8,b=Math.abs(z-s.z)-s.d+8;
        d=Math.sqrt(max(a,0)**2+max(b,0)**2)+min(0,max(a,b))-8;
      }else{
        const a=x-e.x,b=z-e.z,t=clamp((a*e.u+b*e.v)*e.inv,0,1);
        d=Math.sqrt((a-e.u*t)**2+(b-e.v*t)**2)-s.width;
      }
      if(d<best){best=d;owner=s}
      outer=min(outer,d-(s.walk||2.5));
    }
    return {d:best,outer,owner};
  }
  const curb=d=>.065*smooth(-.38,.42,d);
  function height(x,z){
    const f=field(x,z);
    return elevation(x,z)+curb(f.d);
  }
  const city={nodes,names,round,arms,streets,roads,lots,drives,shore,field,elevation,height,coast,curb,
    gridKey:key,put,version:"midori-2.0",direction:"left"};
  return city;
}

// Solid geometry is the only source of collisions. Pavement and forecourts stay open.
function buildMidori(){
  const c=createMidori(), solids=new Map(), plots=[], props=[], {field,coast,put,gridKey,nodes}=c;
  let seed=93171;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const items=(x,z)=>solids.get(gridKey(x,z))||[];
  const loc=(p,u,v)=>[p.x+p.tx*u-p.tz*v,p.z+p.tz*u+p.tx*v];
  function insert(p){
    put(solids,p.x,p.z,Math.hypot(p.w,p.d)+6,p);
    (p.kind==="tree"||p.kind==="lamp"||p.kind==="signal"?props:plots).push(p);
  }
  function valid(p){
    const R=Math.hypot(p.w,p.d);
    if(coast(p.x,p.z)[0]<R+7)return false;
    const seen=new Set();
    for(let i=0;i<=Math.ceil(2*p.w/4);i++)for(let j=0;j<=Math.ceil(2*p.d/4);j++){
      const [x,z]=loc(p,Math.min(p.w,i*4-p.w),Math.min(p.d,j*4-p.d));
      if(field(x,z).outer<1.6)return false;
      for(const b of items(x,z)){
        if(seen.has(b))continue;seen.add(b);
        const dx=p.x-b.x,dz=p.z-b.z;
        if(![p,b].some(o=>{
          const u=o.tx,v=o.tz,other=o===p?b:p,cos=Math.abs(u*other.tx+v*other.tz),sin=Math.abs(v*other.tx-u*other.tz);
          return Math.abs(dx*u+dz*v)>o.w+cos*other.w+sin*other.d+1.8 ||
            Math.abs(dz*u-dx*v)>o.d+sin*other.w+cos*other.d+1.8;
        }))return false;
      }
    }
    return true;
  }
  for(const [id,[radius,inner]] of Object.entries(c.round)){
    const [x,z]=nodes[id];
    insert({x,z,tx:1,tz:0,w:inner-.8,d:inner-.8,r:inner-.8,kind:"garden",id});
  }
  // Anchor the main shops and fuel island to the quiet side of each apron.
  for(const lot of c.lots){
    const [ax,az]=lot.entry,ex=lot.x-ax,ez=lot.z-az;
    const a= Math.abs(ex/lot.w)>Math.abs(ez/lot.d)?Math.sign(ex):0,b=a?0:Math.sign(ez)||1;
    lot.back=[a,b];
    const along=a?lot.d:lot.w,deep=a?lot.w:lot.d;
    for(const k of [0,1,-1,2,-2]){
      const w=Math.min(24,along*.6),d=10,ang=Math.atan2(-a,b)+k*Math.PI/2;
      const tx=Math.round(Math.cos(ang)),tz=Math.round(Math.sin(ang)),r=(tx?lot.d:lot.w)+d+5;
      const p={x:lot.x-tz*r,z:lot.z+tx*r,w,d,tx,tz,kind:lot.kind,id:lot.id,name:lot.name,floors:1};
      if(valid(p)){insert(p);lot.shop=p;break}
    }
  }
  // Three visible islands under the fuel canopy, away from the access drive.
  const fuel=c.lots.find(p=>p.id==="fuel");
  for(const u of [-12,0,12])insert({kind:"pump",x:fuel.x+u,z:fuel.z+18,tx:1,tz:0,w:1,d:3});
  const along=(s,fn)=>{
    let at=0;
    for(let i=1;i<s.points.length;i++){
      const [x,z]=s.points[i-1],[u,v]=s.points[i],l=Math.hypot(u-x,v-z);
      if(!l)continue;
      fn(x,z,(u-x)/l,(v-z)/l,at,i);at+=l;
    }
  };
  for(const r of c.roads){
    const small=r.type==="alley",coastal=r.type==="port",mountain=r.type==="pass";
    for(const side of [-1,1]){
      let until=13;
      along(r,(a,b,tx,tz,s)=>{
        if(s<until)return;
        tx*=side;tz*=side;
        const old=small||a< -350&&b<210||b< -260;
        const w=old?4+rand()*4:coastal?14+rand()*12:6+rand()*8;
        const d=old?5+rand()*3:coastal?12+rand()*6:7+rand()*6;
        const off=r.width+r.walk+d+2.7+rand()*1.25,x=a-tz*off,z=b+tx*off;
        const business=!old&&!coastal&&z<275&&z> -230&&x> -315&&x<475;
        const kind=mountain?"house":coastal?"shed":old?(small?"izakaya":"house"):business&&rand()<.31?"office":"block";
        const floors=kind==="house"||kind==="izakaya"?2:kind==="shed"?1:kind==="office"?9+Math.floor(rand()*16):3+Math.floor(rand()*(business?7:4));
        const p={x,z,w,d,tx,tz,kind,floors,style:Math.floor(rand()*8)};
        if(mountain&&rand()<.95||rand()<(old?.1:.055)){until=s+w;return}
        if(valid(p)){insert(p);until=s+2*w+2.8}else until=s+5;
      });
    }
  }
  const place=(x,z,kind,r,tx=1,tz=0)=>{
    const f=field(x,z);
    if(f.d<(kind==="tree" && z< -310?5.7:r+.82)||coast(x,z)[0]<4)return;
    for(const o of items(x,z)){
      const dx=x-o.x,dz=z-o.z;
      if(Math.abs(dx*o.tx+dz*o.tz)<o.w+r+1.2 && Math.abs(-dx*o.tz+dz*o.tx)<o.d+r+1.2)return;
    }
    insert({x,z,kind,r,w:r,d:r,tx,tz,variant:rand()});
  };
  for(const s of c.roads)if(s.type==="main"||s.type==="ave"||s.type==="bay"){
    for(const dir of [1,-1]){
      const near=dir===1?s.b:s.a;
      if(c.arms[near].length<4||c.round[near])continue;
      const path=dir===1?s.points:s.points.slice().reverse();
      const p=path.at(-8),b=path.at(-7),l=Math.hypot(b[0]-p[0],b[1]-p[1]),tx=(b[0]-p[0])/l,tz=(b[1]-p[1])/l;
      const x=p[0]+tz*(s.width+1.6),z=p[1]-tx*(s.width+1.6);
      if(field(x,z).d>1)place(x,z,"signal",.17,-tx,-tz);
    }
  }
  for(const s of c.roads)for(const side of [-1,1]){
    let next=side>0?22:34;
    along(s,(x,z,u,v,a,i)=>{
      if(a<next)return;
      const off=side*(s.width+Math.min(s.walk*.68,2.1));
      const tree=s.type==="pass"||s.type!=="alley"&&rand()<.32;
      const gap=off+(tree&&z< -310?side*4.4:0);
      place(x-v*gap,z+u*gap,tree?"tree":"lamp",tree?.21:.14,u*side,v*side);
      next=a+(s.type==="pass"?12:s.type==="alley"?32:22);
    });
  }
  // Grove patches on the hillsides, pocket gardens behind the city blocks.
  for(let i=0;i<3200;i++){
    const x=-762+rand()*1660,z=-820+rand()*1540;
    if(z> -315 && (z>345||rand()<.7))continue;
    if(field(x,z).outer>2.8)place(x,z,"tree",.24);
  }
  function contact(x,z,R,push){
    const boundary=c.coast(x,z);
    if(boundary[0]<R+.27)push(boundary[1],boundary[2],R+.27-boundary[0]);
    for(const p of items(x,z)){
      const dx=x-p.x,dz=z-p.z;
      if(p.r){
        const h=Math.hypot(dx,dz);
        if(h<R+p.r)push(h?dx/h:1,h?dz/h:0,R+p.r-h);
        continue;
      }
      const u=dx*p.tx+dz*p.tz,v=-dx*p.tz+dz*p.tx;
      if(Math.abs(u)>p.w+R||Math.abs(v)>p.d+R)continue;
      const a=u-Math.max(-p.w,Math.min(p.w,u)),b=v-Math.max(-p.d,Math.min(p.d,v)),h=Math.hypot(a,b);
      if(h>=R)continue;
      if(h>1e-6)push((a*p.tx-b*p.tz)/h,(a*p.tz+b*p.tx)/h,R-h);
      else if(p.w-Math.abs(u)<p.d-Math.abs(v))push(Math.sign(u||1)*p.tx,Math.sign(u||1)*p.tz,p.w+R-Math.abs(u));
      else push(-Math.sign(v||1)*p.tz,Math.sign(v||1)*p.tx,p.d+R-Math.abs(v));
    }
  }
  Object.assign(c,{plots,props,contact,loc});
  return {city:c,islands:[],rounds:[],w:980,l:930};
}

// Reference loop for the existing drift opponents. Traffic AI uses the lane graph.
function driverLoop(c){
  const route=["AF-O!","N-AF!","N-I","I-R","R-H","H.4","O-H!"];
  const pts=[];
  for(const id of route){
    const s=c.streets.find(r=>r.id===id.replace("!","")), p=id.endsWith("!")?s.points.slice().reverse():s.points;
    for(let i=0;i<p.length-1;i+=3)if(i===0||p.length-1-i>1)pts.push(p[i]);
  }
  for(let n=0;n<6;n++){
    const copy=pts.slice();
    for(let i=0;i<pts.length;i++)pts[i]=[0,1].map(k=>(copy[(i+pts.length-1)%pts.length][k]+copy[i][k]*2+copy[(i+1)%pts.length][k])/4);
  }
  return pts;
}
const api={buildMidori,driverLoop};
if(typeof module==="object"&&module.exports)module.exports=api;
else globalThis.MidoriCity=api;
})();

