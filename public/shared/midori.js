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
  const baseElevation=(x,z)=>2.6+7*smooth(276,34,z)+10*smooth(-90,-300,z)+
    41*smooth(-290,-737,z)+smooth(-172,-670,z)*(4*Math.sin(x*.008)+2.5*Math.cos(x*.015+z*.01))+
    6*smooth(-350,-680,x)*smooth(340,-45,z)+4*smooth(310,600,x)*smooth(320,25,z);
  // Private grading is isolated from the road graph.
  const grades=[],sitePads=[],buildingGrades=[],buildingGrid=new Map();
  function elevation(x,z,f=null){
    let h=baseElevation(x,z);
    f=f||field(x,z);
    // Road and driveway coordinates remain exactly as authored. Outside
    // the sidewalk, blocks roll gradually into natural terraces and gardens.
    if(f.outer>0){
      const blend=smooth(0,23,f.outer),hill=smooth(-260,-650,z);
      const relief=(.72*Math.sin(x*.027+z*.012)+.67*Math.cos(z*.036-x*.008)+.44*Math.sin((x-z)*.054))*(1+hill*1.6);
      h+=blend*relief;
      const cp=coast(x,z),d=cp[0],natural=cp[3]+cp[4];
      if(natural>0&&d<125){
        const beach=-.66+.017*clamp(d,0,24)+(h+.66-.017*24)*smooth(18,96,d);
        const rock=1.8+(h-1.8)*smooth(0,115,d);
        h+=((beach-h)*cp[3]+(rock-h)*cp[4])*smooth(0,11,f.outer);
      }
    }
    // Each parcel's floor is established from the actual street entrance,
    // not from the highest rear corner of a long building on a hillside.
    // Cap earthworks near the public pavement and blend into the block.
    if(f.outer>0){
      const candidates=buildingGrid.get(key(x,z))||[];
      let best=0,target=h;
      for(const g of candidates){
        const dx=x-g.x,dz=z-g.z;
        const u=Math.abs(dx*g.tx+dz*g.tz)-g.w,v=Math.abs(-dx*g.tz+dz*g.tx)-g.d;
        const d=hypot(max(0,u),max(0,v)),w=1-smooth(0,g.blend,d);
        if(w>best){best=w;target=g.y}
      }
      const limit=.32*f.outer+.015;
      h+=clamp((target-h)*best,-limit,limit)*smooth(0,1.2,f.outer);
    }
    for(const g of grades){
      const dx=x-g.x,dz=z-g.z;
      const u=Math.abs(dx*g.tx+dz*g.tz)-g.w,v=Math.abs(-dx*g.tz+dz*g.tx)-g.d;
      const d=Math.hypot(Math.max(0,u),Math.max(0,v));
      if(d<g.blend)h+=(g.y-h)*(1-smooth(0,g.blend,d));
    }
    return h;
  }
  const shore=[[-787,-235],[-631,-817],[-104,-922],[405,-832],[723,-672],[946,-310],[965,70],[834,335],[674,510],[635,610],[443,672],[230,634],[165,685],[42,792],[-298,804],[-509,672],[-720,540],[-819,282],[-746,-10]];
  // Keep the original harbor reference points; the actual coast is organic.
  // Gentle coves on the east/west, forested cliffs to the north, engineered
  // quays only where the fishing/industrial harbor needs them.
  const shoreKinds=["rock","rock","rock","rock","rock","beach","beach","beach","quay","quay","quay","quay","quay","quay","quay","quay","beach","beach","rock"];
  const coastSegments=[],coastline=[];
  for(let i=0;i<shore.length;i++){
    const [a,b]=shore[i],[c,d]=shore[(i+1)%shore.length],u=c-a,v=d-b,len=hypot(u,v),kind=shoreKinds[i];
    const n=kind==="quay"?1:Math.ceil(len/24);
    const pt=t=>{
      const envelope=Math.sin(Math.PI*t)**2;
      const inset=kind==="quay"?0:envelope*((kind==="beach"?11:6)+5*Math.sin(t*TAU*(kind==="beach"?1:3)+i)+2.5*Math.sin(t*TAU*7));
      return [a+u*t-v/len*inset,b+v*t+u/len*inset];
    };
    const factors=t=>{
      const k=kind==="beach"?[1,0]:kind==="rock"?[0,1]:[0,0];
      const prev=shoreKinds[(i+shore.length-1)%shore.length],next=shoreKinds[(i+1)%shore.length];
      // At transitions use a 45m feather, continuous even where the type changes.
      const w0=(1-smooth(0,Math.min(.45,45/len),t))*.5,w1=(1-smooth(0,Math.min(.45,45/len),1-t))*.5;
      return [k[0]*(1-w0-w1)+(prev==="beach"?w0:0)+(next==="beach"?w1:0),k[1]*(1-w0-w1)+(prev==="rock"?w0:0)+(next==="rock"?w1:0)];
    };
    // Subdivide quay edge as well: transition weights must not stretch along it.
    const count=Math.max(n,Math.ceil(len/26));
    for(let j=0;j<count;j++){
      const A=pt(j/count),B=pt((j+1)/count),U=B[0]-A[0],V=B[1]-A[1];
      coastline.push(A);coastSegments.push({a:A,b:B,u:U,v:V,inv:1/(U*U+V*V),kind,edge:i,f0:factors(j/count),f1:factors((j+1)/count)});
    }
  }
  // The curved shoreline has many segments. Cache a conservative set of
  // nearest candidates per 64m cell; no approximation of distance or sign.
  // This keeps terrain generation and the frame-by-frame collision query fast.
  const coastCells=new Map(),coastCell=64,coastRadius=Math.SQRT2*coastCell*.5;
  function shoreDistance(e,x,z){
    const t=clamp(((x-e.a[0])*e.u+(z-e.a[1])*e.v)*e.inv,0,1);
    return (x-e.a[0]-e.u*t)**2+(z-e.a[1]-e.v*t)**2;
  }
  function insideShore(x,z){
    let inside=false;
    for(const e of coastSegments)if((e.a[1]>z)!==(e.b[1]>z)&&x<e.a[0]+e.u*(z-e.a[1])/e.v)inside=!inside;
    return inside;
  }
  function coast(x,z){
    const ix=Math.floor(x/coastCell),iz=Math.floor(z/coastCell),id=ix*65536+iz;
    let cache=coastCells.get(id);
    if(!cache){
      const X=(ix+.5)*coastCell,Z=(iz+.5)*coastCell,ds=coastSegments.map(e=>shoreDistance(e,X,Z)),d=Math.sqrt(Math.min(...ds)),bound=(d+2*coastRadius+1e-8)**2;
      cache={list:coastSegments.filter((e,i)=>ds[i]<=bound),inside:d>coastRadius?insideShore(X,Z):null};
      if(coastCells.size>10000)coastCells.clear();
      coastCells.set(id,cache);
    }
    const inside=cache.inside===null?insideShore(x,z):cache.inside;
    let best=Infinity,dx=0,dz=0,seg=null,along=0;
    for(const e of cache.list){
      const a=e.a[0],b=e.a[1],u=e.u,v=e.v,t=clamp(((x-a)*u+(z-b)*v)*e.inv,0,1),p=x-a-u*t,q=z-b-v*t,l=p*p+q*q;
      if(l<best){best=l;dx=p;dz=q;seg=e;along=t}
    }
    const l=Math.sqrt(best),sgn=inside?1:-1;
    return [l*sgn,sgn*dx/(l||1),sgn*dz/(l||1),
      seg.f0[0]+(seg.f1[0]-seg.f0[0])*along,seg.f0[1]+(seg.f1[1]-seg.f0[1])*along,seg.kind,seg.edge];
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
  function addSitePad(p){
    sitePads.push(p);
    put(grid,p.x,p.z,Math.hypot(p.w,p.d)+(p.walk||2)+18,{pad:p});
  }
  // Signed union. Negative inside the asphalt. No collision against road edges.
  function field(x,z,ignore=null){
    let best=99,outer=99,owner=null;
    const list=grid.get(key(x,z));
    if(list)for(let i=0;i<list.length;i++){
      const e=list[i],s=e.s||e.p||e.pad;
      if(s===ignore)continue;
      let d;
      if(e.pad){
        const dx=x-s.x,dz=z-s.z,r=s.radius||1.2;
        const a=Math.abs(dx*s.tx+dz*s.tz)-s.w+r,b=Math.abs(-dx*s.tz+dz*s.tx)-s.d+r;
        d=Math.hypot(max(a,0),max(b,0))+min(0,max(a,b))-r;
      }else if(e.p){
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
  // 145mm stone curb, narrow visual bevel; a much softer 1.24m physical ramp.
  const curb=d=>.145*smooth(-.26,.98,d),visualCurb=d=>.145*smooth(-.045,.14,d);
  function height(x,z){
    const f=field(x,z);
    return elevation(x,z,f)+curb(f.d);
  }
  const surfaceHeight=(x,z)=>{const f=field(x,z);return elevation(x,z,f)+visualCurb(f.d)};
  function addBuildingGrade(g){buildingGrades.push(g);put(buildingGrid,g.x,g.z,hypot(g.w,g.d)+g.blend,g)}
  const city={addBuildingGrade,buildingGrades,nodes,names,round,arms,streets,roads,lots,drives,shore,coastline,coastSegments,field,elevation,height,surfaceHeight,coast,curb,visualCurb,
    gridKey:key,put,addSitePad,sitePads,grades,baseElevation,version:"midori-2.0",direction:"left"};
  return city;
}

// Solid geometry is the only source of collisions. Pavement and forecourts stay open.
function buildMidori(){
  const hypot=Math.hypot,TAU=Math.PI*2; const c=createMidori(), solids=new Map(), plots=[], props=[], {field,coast,put,gridKey,nodes}=c;
  let seed=93171;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const items=(x,z)=>solids.get(gridKey(x,z))||[];
  const loc=(p,u,v)=>[p.x+p.tx*u-p.tz*v,p.z+p.tz*u+p.tx*v];
  function insert(p){
    put(solids,p.x,p.z,Math.hypot(p.w,p.d)+6,p);
    (p.kind==="tree"||p.kind==="lamp"||p.kind==="signal"||p.kind==="delineator"?props:plots).push(p);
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
      if(valid(p)){
        insert(p);lot.shop=p;
        if(lot.id==="tune"){
          const floor=c.baseElevation(p.x,p.z),[gx,gz]=loc(p,0,-4.5);
          c.grades.push({x:gx,z:gz,tx:p.tx,tz:p.tz,w:p.w+1.25,d:p.d+4.5,blend:12,y:floor});
          c.addSitePad({id:"kita-service-apron",type:"drive",x:gx,z:gz,tx:p.tx,tz:p.tz,w:p.w+.9,d:p.d+4.5,walk:1.55,radius:1.0});
          const g={id:"kita-works",floor,doorHalf:4.7,entry:loc(p,0,-p.d),zone:{center:loc(p,0,2),halfWidth:2.6,halfLength:3.3,heading:Math.atan2(-p.tz,p.tx)},walls:[],fixtures:[],colliders:[]};
          const rect=(id,u,v,w,d,h,kind)=>{
            const [x,z]=loc(p,u,v);
            const shape={id,u,v,w,d,h,kind,x,z,tx:p.tx,tz:p.tz};
            (kind==="wall"?g.walls:g.fixtures).push(shape);g.colliders.push(shape);return shape;
          };
          rect("west-wall",-p.w+.19,0,.19,p.d,5.35,"wall");
          rect("east-wall",p.w-.19,0,.19,p.d,5.35,"wall");
          rect("rear-wall",0,p.d-.2,p.w-.35,.20,5.35,"wall");
          const fw=(p.w-g.doorHalf)/2;
          for(const a of [-1,1])rect("front-"+a,a*(g.doorHalf+fw),-p.d+.19,fw,.20,5.35,"wall");
          for(const a of [-1,1]){
            rect("lift-"+a,a*3.65,1.05,.25,.38,3.8,"lift");
            rect("rack-front-"+a,a*(p.w-1.10),-4.8,.72,2.4,2.65,"rack");
            rect("rack-rear-"+a,a*(p.w-1.10),2.1,.72,2.65,2.65,"rack");
            rect("back-bench-"+a,a*9.5,p.d-1.22,3.1,.70,2.15,"bench");
            rect("tool-cart-"+a,a*6.9,3.5,.58,.42,1.05,"cart");
            rect("parts-display-"+a,a*13.8,-1.7,1.27,1.1,1.5,"display");
          }
          rect("inspection-desk",0,p.d-1.05,2.25,.68,1.10,"desk");
          p.garage=g;c.garage=g;
        }
        break;
      }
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
  // New private parcels behind the existing street frontage. Independent
  // deterministic sequence keeps all prior roadside buildings and lamps.
  let urbanSeed=1975309;
  const uRand=()=>((urbanSeed=Math.imul(urbanSeed,1664525)+1013904223>>>0)/4294967296);
  const cityInfill=[];
  const roadsNear=c.roads.filter(s=>s.type!=="pass");
  const samples=roadsNear.flatMap(s=>s.points.filter((_,i)=>i%5===0||i===s.points.length-1).map((pt,i,arr)=>{
    const a=arr[Math.max(0,i-1)],b=arr[Math.min(arr.length-1,i+1)],n=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    return {x:pt[0],z:pt[1],tx:(b[0]-a[0])/n,tz:(b[1]-a[1])/n,street:s};
  }));
  function nearSample(x,z){
    let best=null,dd=Infinity;
    for(const p of samples){const d=(p.x-x)**2+(p.z-z)**2;if(d<dd){dd=d;best=p}}
    return {p:best,d:Math.sqrt(dd)};
  }
  function infill(x,z,priority){
    if(coast(x,z)[0]<25||field(x,z).outer<4.2)return;
    const {p:nearest,d:dist}=nearSample(x,z);
    if(!nearest||dist>89||dist<nearest.street.width+nearest.street.walk+9)return;
    const onCoast=z>410||x>645,nearSpawn=Math.hypot(x+75,z+66)<260;
    const r=uRand(),angle=Math.atan2(nearest.tz,nearest.tx)+(uRand()-.5)*.49;
    const tx=Math.cos(angle),tz=Math.sin(angle),industrial=onCoast&&r<.37;
    const kind=industrial?"shed":r<.73?"house":r<.93?"block":"izakaya";
    const p={x,z,w:industrial?7+uRand()*3.5:kind==="block"?5.5+uRand()*2.2:3.5+uRand()*2.1,
      d:industrial?7+uRand()*4:4.0+uRand()*2.6,
      tx,tz,kind,floors:kind==="shed"?1:kind==="block"?3+Math.floor(uRand()*3):2,style:Math.floor(uRand()*8),infill:true};
    if(valid(p)){insert(p);cityInfill.push(p)}
    else if(priority&&nearSpawn&&r>.62){
      const bed={x,z,w:2.1+uRand()*2.6,d:1.3+uRand()*1.25,tx,tz,kind:"median",style:Math.floor(uRand()*8),pocket:true};
      if(valid(bed)){insert(bed);cityInfill.push(bed)}
    }
  }
  for(let z=-284;z<188;z+=17.5)for(let x=-334;x<210;x+=17.5){
    const u=x+(uRand()-.5)*5,v=z+(uRand()-.5)*5;
    if(Math.hypot(u+75,v+66)<276&&uRand()>.20)infill(u,v,true);
  }
  for(let z=-342;z<669;z+=25.5)for(let x=-721;x<864;x+=25.5){
    const u=x+(uRand()-.5)*8,v=z+(uRand()-.5)*8;
    if(Math.hypot(u+75,v+66)<248||uRand()<(v>400?.45:.29))continue;
    infill(u,v,false);
  }
  // Cargo yards on the quiet side of port streets. Every stack is a
  // solid footprint and leaves the designated drift lots open.
  const portStacks=[];
  for(let z=385;z<737;z+=26.5)for(let x=-704;x<687;x+=31.0){
    if(portStacks.length>=70||uRand()<.34)continue;
    const px=x+(uRand()-.5)*8,pz=z+(uRand()-.5)*7,{p:street,d:dist}=nearSample(px,pz);
    if(!street||!["port","bay","local"].includes(street.street.type)||dist>94||dist<17)continue;
    const count=1+Math.floor(uRand()*3),layers=1+Math.floor(uRand()*3),p={x:px,z:pz,tx:street.tx,tz:street.tz,w:6.1,d:count*1.23,kind:"container",count,layers,style:Math.floor(uRand()*8)};
    if(valid(p)){insert(p);portStacks.push(p)}
  }
  // White and red delineators on the shoulders of the mountain roads.
  // They are small physical roadside objects and do not narrow a lane.
  for(const s of c.roads.filter(s=>s.type==="pass"))for(const dir of [-1,1]){
    let next=16;
    along(s,(x,z,u,v,a)=>{
      if(a<next)return;next=a+18;
      const off=dir*(s.width+s.walk+.85);
      place(x-v*off,z+u*off,"delineator",.115,u*dir,v*dir);
    });
  }
  // Parking islands stay off road lanes, access drives and existing props.
  const parking=[];
  function lotIsland(lot,u,v,w,d,tx=1,tz=0){
    const p={x:lot.x+u,z:lot.z+v,w,d,tx,tz,kind:"median",style:Math.floor(uRand()*8),lot:lot.id};
    if(Math.abs(u)+Math.hypot(w,d)>lot.w-5||Math.abs(v)+Math.hypot(w,d)>lot.d-5)return;
    for(const a of [-1,0,1])for(const b of [-1,0,1]){
      const [x,z]=loc(p,a*w,b*d);
      if(field(x,z,lot).d<3.2)return;
      for(const ob of items(x,z)){
        const dx=x-ob.x,dz=z-ob.z;
        if(Math.abs(dx*ob.tx+dz*ob.tz)<ob.w+1&&Math.abs(-dx*ob.tz+dz*ob.tx)<ob.d+1)return;
      }
    }
    insert(p);parking.push(p);
  }
  for(const lot of c.lots){
    if(lot.id==="meet"){
      lotIsland(lot,0,17,14,1.55);
      lotIsland(lot,-18,17,2.4,1.55);
      lotIsland(lot,18,17,2.4,1.55);
    }
    if(lot.id==="bay"){lotIsland(lot,-14,-13,15,1.65,0,1);lotIsland(lot,-14,22,10,1.65,0,1)}
    if(lot.id==="market"){lotIsland(lot,-15,14,11,1.5);lotIsland(lot,15,26,10,1.5)}
    if(lot.id==="view")lotIsland(lot,-18,16,10,1.7);
    if(lot.id==="store")lotIsland(lot,-11,-12,8,1.45);
    if(lot.id==="wharf")lotIsland(lot,13,-15,11,1.4,0,1);
    if(lot.id==="fuel"){lotIsland(lot,-29,0,4.0,1.15,0,1);lotIsland(lot,29,0,4.0,1.15,0,1)}
  }
  // Open public pocket parks in remaining larger block interiors. Only
  // the raised beds are solid; paths, plazas and grass are traversable.
  const parkSpaces=[];
  for(let z=-284;z<351;z+=46)for(let x=-620;x<650;x+=46){
    if(parkSpaces.length>=39||uRand()<.34)continue;
    const px=x+(uRand()-.5)*12,pz=z+(uRand()-.5)*12,{p:street,d:dist}=nearSample(px,pz);
    if(!street||dist<23||dist>123)continue;
    const p={x:px,z:pz,tx:street.tx,tz:street.tz,w:9+uRand()*5,d:7+uRand()*4,kind:"park"};
    if(!valid(p)||parkSpaces.some(q=>Math.hypot(q.x-px,q.z-pz)<32))continue;
    parkSpaces.push(p);
    for(const a of [-1,1]){
      const [x,z]=loc(p,a*(p.w-2.0),0),q={x,z,w:1.55,d:p.d*.66,tx:p.tx,tz:p.tz,kind:"median",style:Math.floor(uRand()*8),pocket:true};
      if(valid(q))insert(q);
    }
    const [bx,bz]=loc(p,0,p.d-1.6),q={x:bx,z:bz,w:p.w*.47,d:1.15,tx:p.tx,tz:p.tz,kind:"median",style:Math.floor(uRand()*8),pocket:true};
    if(valid(q))insert(q);
  }
  // Three residual coastal / hillside open areas become landscaped
  // overlooks and groves. Explicit positions keep them useful scenery.
  for(const [x,z,tx,tz] of [[748,390,1,0],[-680,-246,.78,.625],[-716,-126,0,1]]){
    const norm=Math.hypot(tx,tz),p={x,z,tx:tx/norm,tz:tz/norm,w:13,d:9,kind:"park"};
    if(valid(p)){
      parkSpaces.push(p);
      for(const a of [-1,1]){
        const [u,v]=loc(p,a*10.8,0),b={x:u,z:v,w:1.75,d:6.5,tx:p.tx,tz:p.tz,kind:"median",style:2,pocket:true};
        if(valid(b))insert(b);
      }
    }
    for(let i=0;i<28;i++){
      const angle=i*2.399963,rad=12+Math.sqrt(i)*5.5;
      const u=x+Math.cos(angle)*rad,v=z+Math.sin(angle)*rad;
      if(field(u,v).outer>4.5)place(u,v,"tree",.24);
    }
  }
  function hitRect(p,x,z,R,push){
    const dx=x-p.x,dz=z-p.z;
    const u=dx*p.tx+dz*p.tz,v=-dx*p.tz+dz*p.tx;
    if(Math.abs(u)>p.w+R||Math.abs(v)>p.d+R)return;
    const a=u-Math.max(-p.w,Math.min(p.w,u)),b=v-Math.max(-p.d,Math.min(p.d,v)),h=Math.hypot(a,b);
    if(h>=R)return;
    if(h>1e-6)push((a*p.tx-b*p.tz)/h,(a*p.tz+b*p.tx)/h,R-h);
    else if(p.w-Math.abs(u)<p.d-Math.abs(v))push(Math.sign(u||1)*p.tx,Math.sign(u||1)*p.tz,p.w+R-Math.abs(u));
    else push(-Math.sign(v||1)*p.tz,Math.sign(v||1)*p.tx,p.d+R-Math.abs(v));
  }
  function contact(x,z,R,push){
    const boundary=c.coast(x,z);
    if(boundary[0]<R+.27)push(boundary[1],boundary[2],R+.27-boundary[0]);
    for(const p of items(x,z)){
      const dx=x-p.x,dz=z-p.z;
      if(p.r){
        const h=Math.hypot(dx,dz);
        if(h<R+p.r)push(h?dx/h:1,h?dz/h:0,R+p.r-h,p.r<1.2);
        continue;
      }
      if(p.garage){for(const f of p.garage.colliders)hitRect(f,x,z,R,push);continue}
      hitRect(p,x,z,R,push);
    }
  }
  // Calculate all parcel levels against unmodified terrain first so the
  // result is independent of generation order. Keep special workshop grade.
  const groundPads=[];
  for(const p of plots){
    if(p.garage||p.kind==="median"||p.kind==="pump"||p.kind==="container"||(p.kind==="garden"&&c.round[p.id]))continue;
    const front=loc(p,0,-p.d-1.6),center=loc(p,0,-p.d);
    const y=c.elevation(...front)*.63+c.elevation(...center)*.37;
    p.floor=y+.16;
    groundPads.push({x:p.x,z:p.z,tx:p.tx,tz:p.tz,w:p.w+.55,d:p.d+.75,y,blend:Math.max(7,Math.min(15,Math.max(p.w,p.d)*.7)),id:p.id||null});
  }
  for(const g of groundPads)c.addBuildingGrade(g);
  // Parking metadata is authoritative for markings and future parked cars.
  // Each pair of rows has a >=7m unobstructed aisle. Entries, loading
  // approaches and the central Pier 7 meeting/drift area are reserved.
  const parkingSlots=[];
  for(const lot of c.lots){
    const rowDir=lot.shop?.tx===0?0:1,tx=rowDir,tz=1-rowDir;
    const w=tx?lot.w:lot.d,d=tx?lot.d:lot.w;
    const pos=(u,v)=>[lot.x+tx*u-tz*v,lot.z+tz*u+tx*v];
    const rows=Math.floor((2*d-17)/12.6)+1;
    for(let j=0;j<rows;j++){
      const v=(j-(rows-1)/2)*12.6,dir=j%2?1:-1;
      for(let k=0;k<Math.floor((2*w-11)/3.12);k++){
        const count=Math.floor((2*w-11)/3.12),u=(k-(count-1)/2)*3.12;
        if(lot.id==="drift"&&Math.abs(v)<d-16)continue;
        if(lot.id==="fuel"&&Math.abs(u)<w-12&&Math.abs(v)<d-12)continue;
        if(lot.id==="tune"&&lot.shop){
          const [x,z]=pos(u,v),p=lot.shop,dx=x-p.x,dz=z-p.z;
          if(Math.abs(dx*p.tx+dz*p.tz)<9&&(-dx*p.tz+dz*p.tx)<-p.d+2)continue;
        }
        let ok=true;const center=pos(u,v);
        for(const a of [-1.52,0,1.52])for(const b of [-3.02,0,3.02]){
          const [x,z]=pos(u+a,v+b);
          if(field(x,z).d>-.9||field(x,z,lot).d<2.1||coast(x,z)[0]<8)ok=false;
          contact(x,z,.38,()=>ok=false);
        }
        if(!ok)continue;
        // Keep a free aisle in front of each stall, not just an empty footprint.
        for(const a of [-1.3,0,1.3])for(const b of [3.6,5.1]){
          const [x,z]=pos(u+a,v-b*dir);contact(x,z,.65,()=>ok=false);
        }
        if(!ok)continue;
        const id=lot.id+"-r"+j+"-p"+k;
        parkingSlots.push({id,lot:lot.id,row:j,center,position:[center[0],c.height(...center),center[1]],heading:Math.atan2(-tz*dir,tx*dir),width:3.02,length:5.7,parkedSuggested:((k*13+j*7+lot.id.length*3)%11)<(lot.id==="meet"||lot.id==="market"?3:2)});
      }
    }
  }
  // Coastal footpaths and forest walks are scenery only, not public graph edges.
  const footpaths=[];
  function footpath(id,points,width,kind){
    let path=[];
    function flush(){if(path.length>=5)footpaths.push({id:id+"-"+footpaths.length,points:path,width,kind});path=[]}
    for(const v of points){
      let ok=field(...v).outer>width*.5+1&&coast(...v)[0]>width+6;
      contact(...v,width*.5+.35,()=>ok=false);
      if(ok)path.push(v);else flush();
    }
    flush();
  }
  for(const [id,edge,inset,width] of [["sunset-walk",5,26,2.7],["bayside-promenade",6,32,3.1],["sandy-cove",7,31,2.5],["ferry-coast",16,33,2.6],["pine-coast",17,37,2.8],["north-lookout",1,35,2.4],["sora-ridge",3,40,2.4],["west-ridge",0,34,2.4]]){
    const [a,b]=c.shore[edge],[u,v]=c.shore[(edge+1)%c.shore.length],dx=u-a,dz=v-b,len=hypot(dx,dz),points=[];
    for(let i=1;i<Math.floor(len/3.5);i++){const t=i*3.5/len,off=inset+5*Math.sin(t*TAU*2+edge);points.push([a+dx*t-dz/len*off,b+dz*t+dx/len*off])}
    footpath(id,points,width,id.includes("ridge")||id.includes("lookout")?"gravel":"paver");
  }
  // Off-road groves on empty hills. Path corridors and pavement stay clear.
  for(let z=-815;z<760;z+=19)for(let x=-770;x<940;x+=19){
    const a=x+(uRand()-.5)*12,b=z+(uRand()-.5)*12,cp=coast(a,b);
    if(cp[0]<14||field(a,b).outer<13||uRand()<.22)continue;
    if(cp[3]>.45&&cp[0]<44)continue;
    if(Math.sin(a*.019+Math.sin(b*.009))*.6+Math.cos(b*.025-a*.006)<.25)continue;
    if(footpaths.some(path=>path.points.some(pt=>hypot(a-pt[0],b-pt[1])<path.width+2)))continue;
    place(a,b,"tree",.24);
  }
  const coastAmenities=[];
  for(const path of footpaths){
    for(let i=8;i<path.points.length-3;i+=19){
      const p=path.points[i],next=path.points[i+1],len=hypot(next[0]-p[0],next[1]-p[1]),tx=(next[0]-p[0])/len,tz=(next[1]-p[1])/len;
      for(const dir of [-1,1]){
        const x=p[0]-tz*(path.width*.5+2.35)*dir,z=p[1]+tx*(path.width*.5+2.35)*dir;
        const ob={x,z,w:1.28,d:.42,tx,tz,kind:"landscape",feature:"bench"};
        if(!valid(ob)||footpaths.some(p=>p.points.some(v=>hypot(v[0]-x,v[1]-z)<p.width*.5+1.15)))continue;
        insert(ob);coastAmenities.push(ob);break;
      }
    }
  }
  // A single signed ground-dressing field is consumed by the terrain
  // triangulator. Aprons, park paths and coastal trails never overlay
  // another surface, so slopes cannot create jagged intersecting patches.
  const pavingGrid=new Map(),pavements=[];
  function pave(p,u,v,w,d,kind="paver"){
    const [x,z]=loc(p,u,v),q={x,z,w:w*.5,d:d*.5,tx:p.tx,tz:p.tz,kind};
    put(pavingGrid,x,z,hypot(q.w,q.d)+6,q);pavements.push(q);
  }
  for(const p of plots){
    if(!Number.isFinite(p.floor)||p.garage)continue;
    const near=hypot(p.x+75,p.z+66)<285;
    if(p.infill||near||p.id||p.style%3===0){
      pave(p,0,-p.d-1.05,p.w*2+2.6,2.1);
      for(const a of [-1,1])pave(p,a*(p.w+.77),0,1.54,p.d*2);
      if(near||p.id)pave(p,0,p.d+.77,p.w*2,1.54);
    }
    let reach=2;
    for(let v=2;v<14;v+=.5){const xz=loc(p,0,-p.d-v);if(field(...xz).outer<.1){reach=v+.5;break}reach=v}
    pave(p,0,-p.d-reach/2,Math.min(p.w*1.6,p.id?8.2:3.3),reach+.24);
  }
  for(const p of parkSpaces){
    pave(p,0,0,2.8,p.d*2);
    pave(p,0,p.d*.67,p.w*1.55,2.5);
    pave(p,0,-p.d*.68,p.w*1.5,2.5);
  }
  for(const p of footpaths)for(let i=1;i<p.points.length;i++){
    const [x,z]=p.points[i-1],[X,Z]=p.points[i],u=X-x,v=Z-z,l=u*u+v*v;
    const q={x,z,u,v,inv:1/l,width:p.width*.5,kind:p.kind};
    if(l>1e-8)put(pavingGrid,x+u/2,z+v/2,Math.sqrt(l)*.5+q.width+7,q);
  }
  function pavingField(x,z){
    let a=99,b=99;const qs=pavingGrid.get(gridKey(x,z));
    if(qs)for(const p of qs){
      const u=x-p.x,v=z-p.z;let d;
      if(p.inv){const t=Math.max(0,Math.min(1,(u*p.u+v*p.v)*p.inv));d=hypot(u-p.u*t,v-p.v*t)-p.width}
      else {const A=Math.abs(u*p.tx+v*p.tz)-p.w,B=Math.abs(-u*p.tz+v*p.tx)-p.d;d=hypot(Math.max(A,0),Math.max(B,0))+Math.min(0,Math.max(A,B))}
      if(p.kind==="gravel")b=Math.min(b,d);else a=Math.min(a,d);
    }
    return [a,b];
  }
  Object.assign(c,{plots,props,contact,loc,cityInfill,parking,portStacks,parkSpaces,parkingSlots,footpaths,coastAmenities,pavements,pavingField});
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

