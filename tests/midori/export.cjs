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

function traffic(city){
  const lanes=[],turns=[], dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const unit=(a,b)=>{const l=dist(a,b);return [(b[0]-a[0])/l,(b[1]-a[1])/l]};
  const xyz=([x,z])=>[x,city.elevation(x,z),z].map(n=>Math.round(n*1000)/1000);
  const junctions={};
  const port=(id,link)=>city.round[id]?id+":"+link:id;
  for(const s of city.streets){
    const circle=s.type==="round";
    for(const dir of circle?[1]:[1,-1])for(let index=0;index<s.lanes;index++){
      const path=dir===1?s.points:s.points.slice().reverse();
      const a=port(dir===1?s.a:s.b,s.from||s.id),b=port(dir===1?s.b:s.a,s.to||s.id);
      const points=path.map((p,i)=>{
        const [u,v]=unit(path[Math.max(0,i-1)],path[Math.min(path.length-1,i+1)]);
        const left=circle?0:s.lanes===2?2.65+index*5.2:Math.min(4.5,s.width*.47);
        return [p[0]+v*left,p[1]-u*left];
      });
      const trim=circle?3:Math.min(4,Math.floor((points.length-3)/3));
      const lane={id:s.id+(dir>0?"+":"-")+index,street:s.id,from:a,to:b,index,speed:s.speed,points:points.slice(trim,-trim),next:[]};
      for(const [k,p] of [[a,path[0]],[b,path.at(-1)]]){
        if(!junctions[k])junctions[k]={pos:xyz(p),rule:circle||k.includes(":")?"round":city.arms[k].length>=4?"signals":"yield"};
      }
      lanes.push(lane);
    }
  }
  for(const l of lanes){
    const end=l.points.at(-1),v=unit(l.points.at(-2),end);
    for(const r of lanes.filter(e=>e.from===l.to && e.street!==l.street)){
      const start=r.points[0],u=unit(start,r.points[1]),dot=u[0]*v[0]+u[1]*v[1],cross=v[1]*u[0]-v[0]*u[1];
      if(dot<-.86)continue;
      const ls=city.streets.find(s=>s.id===l.street),rs=city.streets.find(s=>s.id===r.street);
      const kind=dot>.8?"straight":cross>0?"left":"right";
      if(ls.lanes===2&&rs.lanes===2&&l.index!==r.index)continue;
      if(ls.lanes===2&&rs.lanes===1&&l.index!==(kind==="left"?1:0))continue;
      if(ls.lanes===1&&rs.lanes===2&&r.index!==(kind==="left"?1:0))continue;
      const len=dist(end,start),h=Math.min(13,len*.45);
      const points=Array.from({length:15},(_,j)=>{
        const t=j/14,f=1-t;
        return [0,1].map(k=>end[k]*f*f*(1+2*t)+start[k]*t*t*(1+2*f)+3*h*t*f*(f*v[k]-t*u[k]));
      });
      if(points.some(([x,z])=>city.field(x,z).d> -1.6))continue;
      const id=l.id+">"+r.id;
      const rule=l.to.includes(":")?(ls.type==="round"?"priority":"yield"):junctions[l.to].rule;
      turns.push({id,from:l.id,to:r.id,at:l.to,kind,rule,points:points.map(xyz)});
      l.next.push(id);
    }
  }
  for(const l of lanes)l.points=l.points.map(xyz);
  return {version:city.version,traffic:"left",units:"m",speedUnit:"km/h",pointOrder:"x,y,z",heading:"atan2(dx,dz)",junctions,
    roads:city.streets.map(({id,name,type,speed,width,walk,lanes,points})=>({id,name,type,speed,width,walk,lanes,points:points.map(xyz)})),
    parking:city.lots.map(p=>({...p,entry:xyz(p.entry),center:xyz([p.x,p.z])})),lanes,turns};
}
function validate(graph){
  const {lanes,turns}=graph;
  for(const reverse of [false,true]){
    const seen=new Set([lanes[0].id]);
    for(const id of seen)for(const edge of turns)if(edge[reverse?"to":"from"]===id)seen.add(edge[reverse?"from":"to"]);
    if(seen.size!==lanes.length)throw Error("Disconnected: "+lanes.filter(l=>!seen.has(l.id)).map(l=>l.id));
  }
  for(const edge of turns)for(const [id,index] of [[edge.from,-1],[edge.to,0]]){
    const p=lanes.find(l=>l.id===id).points.at(index),q=edge.points.at(index===0?-1:0);
    if(p.some((v,i)=>v!==q[i]))throw Error("Gap "+edge.id);
  }
  return "OK";
}
const fs=require("fs"),path=require("path"),c=createMidori(),g=traffic(c);
validate(g);const save=(name,data)=>fs.writeFileSync(path.join(__dirname,name),data);
save("midori-traffic.json",JSON.stringify(g));
const points=p=>p.map(a=>a.map(v=>v.toFixed(2)).join(",")).join(" ");
let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-980 -1040 2120 2010" style="background:#0b2836;font-family:Arial"><rect x="-980" y="-1040" width="2120" height="2010" fill="#0b2836"/><polygon fill="#203943" points="'+points(c.shore)+'"/>';
for(const p of c.lots)svg+='<rect x="'+(p.x-p.w)+'" y="'+(p.z-p.d)+'" width="'+(p.w*2)+'" height="'+(p.d*2)+'" rx="9" fill="#8f5036"/>';
for(const r of [...c.streets,...c.drives])svg+='<polyline stroke-linecap="round" stroke-linejoin="round" fill="none" stroke="'+({ave:"#f1b266",bay:"#ff8559",main:"#f2dfb6",pass:"#91c9ac",alley:"#79929f"}[r.type]||"#b5cdd2")+'" stroke-width="'+2*r.width+'" points="'+points(r.points)+'"><title>'+r.name+' '+r.id+'</title></polyline>';
for(const l of g.lanes)svg+='<polyline fill="none" stroke="#154552" stroke-width="1" points="'+points(l.points.map(([x,y,z])=>[x,z]))+'"/>';
for(const [id,[x,z]]of Object.entries(c.nodes))svg+='<text x="'+x+'" y="'+(z+5)+'" text-anchor="middle" fill="#fff" stroke="#071a26" stroke-width="6" paint-order="stroke" font-size="21" font-weight="bold">'+id+'</text>';
for(const p of c.lots)svg+='<text text-anchor="middle" x="'+p.x+'" y="'+p.z+'" font-size="17" font-weight="bold" fill="#ffcf96" stroke="#142631" stroke-width="5" paint-order="stroke">'+p.name+'</text>';
svg+='<g fill="#e1edee"><text font-weight="bold" font-size="56" x="-910" y="-934">MIDORI  /  みどり市</text><text x="-910" y="-885" font-size="24">ROAD ATLAS     02     /     LEFT-HAND TRAFFIC</text><text x="-910" y="896" font-size="25">CHUO  +  BAYS H O R E  16     •     CITY     •     HINODE PASS     /     196 LANES</text><path d="M715 866h200" stroke="#fff" stroke-width="6"/><text x="765" y="911" font-size="28">200 m</text></g></svg>';
save("netz.svg",svg.replace("BAYS H O R E","BAYSHORE"));
console.log(g.lanes.length,g.turns.length);

