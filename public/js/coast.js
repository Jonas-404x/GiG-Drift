/* Midori waterfront, pass and viaduct. All geometry is in metres.
   Clip a sparse grid against the same distance function used by the simulation. */
import * as THREE from "three";
import { canvasTex, FONT, rng } from "./world.js";
const TAU=Math.PI*2;
export function buildCoast({track,add,inst,q,anim,asphalt,Quads,trees,M}) {
  const C=track.lot.city.coast, D=C.distance, H=C.height,R=rng(5843);
  const road=new Quads(), rails=new Quads(true), lines=new Quads(true), frames=new Quads(true), lights=new Quads(true);
  const color=c=>new THREE.Color(c), white=color(0xf6e9d7), gold=color(0xf6ac37), dark=color(0x282e3b), steel=color(0x67778c), pale=color(0xa6acb4), orange=color(0xdb5030), red=color(0xb22623);
  const lamp=color(0xffcb89).multiplyScalar(3.2),ice=color(0x72e7ff).multiplyScalar(2.4);
  const box=(buf,x,y,z,w,h,d,c)=>buf.box(x,y,z,w,h,d,c);
  const point=([x,z],h=0)=>[x,H(x,z)+h,z];
  const strip=(buf,a,b,width,c,y=.03)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],s=width*.5/Math.hypot(dx,dz);
    if(!isFinite(s))return;
    const k=(p,j)=>point([p[0]+dz*s*j,p[1]-dx*s*j],y);
    buf.quad(k(a,1),k(a,-1),k(b,-1),k(b,1),undefined,c);
  };
  const beam=(a,b,w,c,buf=frames)=>{
    const axis=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const u=new THREE.Vector3(0,1,0);if(Math.abs(axis.y)>.95)u.set(1,0,0);
    u.cross(axis).normalize().multiplyScalar(w*.5);
    const v=new THREE.Vector3().crossVectors(axis,u);
    const edge=(p,i)=>{const a=i%4<2?1:-1,b=(i+1)%4<2?1:-1;return [p[0]+a*u.x+b*v.x,p[1]+a*u.y+b*v.y,p[2]+a*u.z+b*v.z]};
    for(let i=0;i<4;i++)buf.quad(edge(a,i),edge(b,i),edge(b,i+1),edge(a,i+1),undefined,c);
  };
  const walls=[], tiles=new Set(),step=3;
  function cover(x,z,r){
    for(let i=Math.floor((x-r-3)/step);i<=(x+r+3)/step;i++)
      for(let j=Math.floor((z-r-3)/step);j<=(z+r+3)/step;j++)tiles.add((i+200)*1000+j+200);
  }
  for(const {nodes,width} of C.routes) for(const [x,z] of nodes)cover(x,z,width);
  for(const {x,z,r} of C.zones)cover(x,z,r);
  const cut=(a,b)=>{
    const t=a[2]/(a[2]-b[2]);
    return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  };
  function face(poly){
    const verts=poly.map(p=>point(p));
    if(verts.length===3)verts.push(verts[2]);
    road.quad(...verts,verts.flatMap(p=>[p[0]/11,p[2]/11]));
  }
  function slice(poly){
    const out=[],border=[];
    for(let i=0;i<3;i++){
      const a=poly[i],b=poly[(i+1)%3];
      if(a[2]<0)out.push(a);
      if((a[2]<0)!==(b[2]<0)){const p=cut(a,b);out.push(p);border.push(p)}
    }
    if(out.length>=3)face(out);
    if(border.length===2)walls.push(border);
  }
  const sample=(x,z)=>[x,z,D(x,z)];
  for(const k of tiles){
    let x=(Math.floor(k/1000)-200)*step,z=(k%1000-200)*step;
    if(x+step<=320&&z+step<=320)continue;
    if(x<320&&z<320){if(x===318)x=320;else z=320}
    const u=(Math.floor(k/1000)-199)*step,v=(k%1000-199)*step;
    const a=sample(x,z),b=sample(x,v),c=sample(u,v),d=sample(u,z);
    if([a,b,c,d].every(p=>p[2]<0))face([a,b,c,d]);
    else {slice([a,b,c]);slice([a,c,d])}
  }
  const surface=add(road.geo(),asphalt);
  const soffit=add(surface.geometry,new THREE.MeshStandardMaterial({color:0x454451,side:THREE.BackSide}),false,false);
  soffit.position.y=-.32;
  anim.push((t,cam)=>{soffit.visible=cam.position.y<6});
  surface.name="Midori / coast";
  // A low continuous wall, aluminium crash strip and red/white clipping paint.
  let count=0;
  for(const [a,b] of walls){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.001)continue;
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,high=x>384&&z<156;
    const panel=(low,top,c,buf=rails)=>buf.quad(point(a,low),point(b,low),point(b,top),point(a,top),undefined,c);
    panel(-1.3,.57,high?dark:steel);
    panel(.57,.74,pale);
    const nx=D(x-.2,z)-D(x+.2,z),nz=D(x,z-.2)-D(x,z+.2),inv=1/(Math.hypot(nx,nz)||1);
    const offset=(p,k)=>[p[0]+k*nx*inv,p[1]+k*nz*inv];
    strip(lines,offset(a,.55),offset(b,.55),high?.82:.19,high?(Math.floor((x+z*.55)/3)%2?white:red):white);
    if(++count%3===0){
      box(rails,x,H(x,z)-.1,z,.17,1.08,.17,dark);
      box(lights,x,H(x,z)+.89,z,.19,.09,.19,high?lamp:ice);
    }
  }
  for(const {nodes,width,name} of C.routes){
    for(let i=1;i<nodes.length;i++){
      const a=nodes[i-1],b=nodes[i], [x,z]=a;
      if(Math.max(x,z)<323||C.zones.some(o=>Math.hypot(x-o.x,z-o.z)<o.r+1))continue;
      if(i%3!==0)strip(lines,a,b,.16,name==="Hinode Pass"?gold:white);
      const n=Math.hypot(b[0]-x,b[1]-z)||1,dx=(b[1]-z)/n,dz=(x-b[0])/n;
      if(i%8===0){
        const side=i%16?1:-1, px=x+side*dx*(width+.48),pz=z+side*dz*(width+.48),y=H(px,pz);
        if(D(px,pz)<-.1)continue;
        box(frames,px,-5,pz,.21,y+13.1,.21,steel);
        beam([px,y+.12,pz],[px-side*dx*.76,y+.12,pz-side*dz*.76],.42,steel);
        const end=[px-side*dx*2.35,y+8.1,pz-side*dz*2.35];
        beam([px,y+7.5,pz],end,.16,dark);
        box(lights,end[0],end[1]-.12,end[2],.54,.15,.54,lamp);
      }
    }
  }
  const drums=[];
  for(const [x,z,r] of C.edges){
    const y=H(x,z);
    for(let k=0;k<64;k++){
      const a=k*TAU/64,b=(k+1)*TAU/64,p=(t,r)=>[x+Math.cos(t)*r,z+Math.sin(t)*r];
      const u=p(a,r),v=p(b,r);
      rails.quad(point(u),point(v),point(v,1),point(u,1),undefined,k%4<2?white:orange);
      rails.quad(point(u,1),point(v,1),[x,y+1,z],[x,y+1,z],undefined,dark);
      for(const rad of [r+1,r+6,r+10])if(rad===r+1||k%2)strip(lines,p(a,rad),p(b,rad),.19,rad===r+1?gold:white);
      for(let j=0;j<4;j++)strip(lines,p(a,r+3.1+j*1.65+Math.sin(a*2+j)),p(b,r+3.1+j*1.65+Math.sin(b*2+j)),.28,color(0x24252a),.019);
    }
    if(x<0)drums.push([x,y,z]);
    else if(z<0){
      for(const s of [-1,1])box(frames,x+3*s,y,z,.67,8,.67,red);
      for(const h of [6.4,8.2])box(frames,x,y+h,z,10,.5,.75,red);
      box(frames,x,y+8.7,z,11,.25,1,dark);
      for(let i=-2;i<=2;i++)box(lights,x+i*1.25,y+5.4,z,.46,1.05,.46,lamp);
    }else{
      box(frames,x,y,z,.6,15,.6,dark);
      for(const s of [-1,1])for(const axis of [0,1]){
        const end=[x+(axis?0:s*3),y+14,z+(axis?s*3:0)];
        beam([x,y+13,z],end,.22,steel);
        box(lights,end[0],y+13.8,end[2],1.3,.32,1.3,ice);
      }
    }
  }
  inst(new THREE.CylinderGeometry(3.8,3.8,7.6,32),new THREE.MeshStandardMaterial({color:0xb6b8bf,metalness:.44}),drums,([x,y,z],o)=>o.position.set(x,y+4.7,z));
  for(const [x,y,z] of drums)for(const h of [1.2,6.8,8.5]){
    const m=add(new THREE.TorusGeometry(3.82,.12,6,40),new THREE.MeshStandardMaterial({color:0xb33826}));
    m.rotation.x=Math.PI/2;m.position.set(x,y+h,z);
  }
  // Port breakwater. Cranes, container stacks and a waterfront service apron.
  const quay=color(0x515663), cargo=[0x354c66,0x337b79,0xb64c35,0xd18c35,0xddd0aa].map(color);
  box(frames,-157,-9,488,344,14.7,266,quay);
  box(frames,75,-9,486,155,14.7,176,quay);
  // Minato promenade: the two rims turn as one mesh; the cabins stay upright.
  {
    const cx=-38,cy=47,cz=374,r=34, rim=new Quads(true), count=24;
    const at=(a,k,z)=>[k*Math.cos(a),k*Math.sin(a),z];
    box(frames,cx,5.7,cz,79,1.3,26,steel);
    box(frames,cx,7,cz,42,3.8,11,white);
    for(const s of [-1,1]){
      const axle=[cx,cy,cz+s*4.2];
      for(const dir of [-1,1])beam([cx+dir*16,7,cz+s*9],axle,1.65,white);
      beam(axle,[cx,cy,cz],1.7,dark);
      box(lights,cx,9,cz+5.55*s,41,1.1,.18,ice);
      for(let j=0;j<count*4;j++){
        const a=j*TAU/(count*4),b=(j+1)*TAU/(count*4);
        const c=j%16<8?ice:lamp;
        beam(at(a,r,2*s),at(b,r,2*s),.32,c,rim);
        beam(at(a,r-2,2*s),at(b,r-2,2*s),.2,c,rim);
        beam(at(a,r,2*s),at(b,r-2,2*s),.12,pale,rim);
        if(j%4===0){
          beam(at(a,r,2*s),at(a,0,s),.13,c,rim);
          if(s===1)beam(at(a,r,-2),at(a,r,2),.23,white,rim);
        }
      }
    }
    const ferris=add(rim.geo(),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),false,false);
    ferris.position.set(cx,cy,cz);
    const cabin=new Quads(true);
    box(cabin,0,-2.8,0,2.4,1,2.75,orange);
    box(cabin,0,-1.8,0,2.25,1.27,2.6,ice);
    box(cabin,0,-.53,0,2.42,.27,2.75,red);
    box(cabin,0,-.26,0,.26,.38,.26,steel);
    const cabins=inst(cabin.geo(),new THREE.MeshBasicMaterial({vertexColors:true}),Array.from({length:count},(_,i)=>i),(i,o)=>o.position.set(cx+r*Math.cos(i*TAU/count),cy+r*Math.sin(i*TAU/count)-1,cz));
    cabins.boundingSphere=new THREE.Sphere(new THREE.Vector3(cx,cy,cz),r+4);
    const matrix=new THREE.Matrix4();
    anim.push(t=>{
      ferris.rotation.z=t*.055;
      for(let i=0;i<count;i++){
        const a=i*TAU/count+ferris.rotation.z;
        cabins.setMatrixAt(i,matrix.makeTranslation(cx+r*Math.cos(a),cy+r*Math.sin(a),cz));
      }
      cabins.instanceMatrix.needsUpdate=true;
    });
  }
  const stacks=new Set();
  for(let i=0;i<180;i++){
    const x=-314+Math.floor(R()*34)*15,z=370+Math.floor(R()*18)*13;
    if((Math.abs(x+38)<47&&Math.abs(z-374)<16)||D(x,z)<13||x>138||z>603||(x>7&&(z<405||z>568)))continue;
    const key=x*1000+z;if(stacks.has(key))continue;stacks.add(key);
    const h=1+Math.floor(R()*3);
    for(let n=0;n<h;n++){
      const c=cargo[Math.floor(R()*5)],y=5.7+2.65*n;
      box(frames,x,y,z,12.1,2.6,2.5,c);
      for(const s of [-1,1]){
        box(frames,x,y+2.46,z+1.25*s,12.2,.12,.1,dark);
        if(q)for(let k=-5.8;k<=5.9;k+=.64){
          const a=x+k,b=z+1.265*s;
          frames.quad([a,y+.14,b],[a+.12,y+.14,b],[a+.12,y+2.42,b],[a,y+2.42,b],undefined,c.clone().multiplyScalar(.64));
        }
      }
    }
  }
  for(const [x,z] of [[-257,640],[-188,640],[-78,637],[40,657]]){
    box(frames,x,-8,z,57,13.7,36,quay);
    for(const s of [-1,1]){
      const head=[x+5*s,39,z];
      for(const t of [-1,1])beam([x+s*11,5.7,z+t*10],head,1.6,orange);
      beam(head,[x+5*s,55,z+6],1.1,orange);
      for(const t of [-1,1])beam([x+5*s,55,z+6],[x+5*s,39,z+6+t*32],.21,dark);
      box(frames,x+s*5,38,z+8,1.4,1.5,83,orange);
      box(lights,x+s*5,55,z+6,.5,.5,.5,lamp);
      for(let j=-29;j<46;j+=7)box(frames,x+s*5,37.85,z+j,1.6,.24,.45,white);
      beam([x+s*4,38,z+24],[x+s*4,19,z+24],.12,dark);
    }
    box(frames,x,18,z+24,12,1.2,3.8,gold);
    box(frames,x,35,z,14,4,8,orange);
    box(lights,x,35.6,z-4.1,8,1.4,.15,ice);
  }
  // Twin cable-stayed pylons on the curved Kaikyo link.
  const bridge=C.routes.find(r=>r.name==="Kaikyo Bridge").nodes;
  for(const idx of [14,bridge.length-15]){
    const [x,z]=bridge[idx],[xx,zz]=bridge[idx+1],len=Math.hypot(xx-x,zz-z);
    const pt=(i,side,y)=>[bridge[i][0]+side*13.4*(zz-z)/len,y,bridge[i][1]-side*13.4*(xx-x)/len];
    for(const s of [-1,1]){
      const top=pt(idx,s,47);
      beam(pt(idx,s,-6),top,1.7,white);
      box(lights,top[0],47,top[2],.54,.6,.54,red.clone().multiplyScalar(5));
      for(const dir of [-1,1])for(let n=3;n<14;n+=2){
        const i=idx+n*dir,a=bridge[i],b=bridge[i+1],m=Math.hypot(b[0]-a[0],b[1]-a[1]);
        beam(pt(idx,s,28+n*1.35),[a[0]+s*12.3*(b[1]-a[1])/m,6.3,a[1]-s*12.3*(b[0]-a[0])/m],.115,pale);
      }
    }
    beam(pt(idx,1,25),pt(idx,-1,25),2,white);
    beam(pt(idx,1,23.9),pt(idx,-1,23.9),.18,ice,lights);
  }
  // Piers carry the viaduct down into the bay, treelines frame the pass.
  for(const {nodes} of C.routes)for(let i=4;i<nodes.length-1;i+=7){
    const [x,z]=nodes[i]; if(Math.max(x,z)<328)continue;
    box(frames,x,-12,z,4.2,H(x,z)+11.68,4.2,steel);
  }
  const hill=(x,z)=>H(x,z)-.48+Math.max(0,Math.min(1,(D(x,z)-1)/28))*(4+5*Math.sin(x*.041)+6*Math.cos(z*.035)+4*Math.cos(x*.054+z*.072));
  const earth=new Quads(true);
  for(let x=320;x<880;x+=8)for(let z=-407;z<205;z+=8){
    const h=(a,b)=>[a,Math.min(hill(a,b),D(a,b)<13?H(a,b)-.8:80)-Math.max(0,b-134)*.98-Math.max(0,-b-313)*.81-Math.max(0,a-790)*.92-Math.max(0,346-a)*Math.min(1,Math.max(0,D(a,b)/14))*1.6,b];
    earth.quad(h(x,z),h(x,z+8),h(x+8,z+8),h(x+8,z),undefined,color([0x3e5449,0x495947,0x455b48,0x525948][Math.floor(R()*4)]));
    if(D(x,z)>6&&x>330&&z<145&&z>-336&&x<810&&R()<(q?.24:.10))trees.push([x,z,.95+R()*1.1,R()*TAU,R()<.08?2:1,h(x,z)[1]-.65]);
  }
  add(earth.geo(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  // Water with two superimposed ripple directions and a long broken sunset reflection.
  const sea=new THREE.ShaderMaterial({
    uniforms:{time:{value:0},amb:M.sea={value:1}}, vertexShader:`
    varying vec3 pos;
    void main(){vec4 p=modelMatrix*vec4(position,1.);pos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`
    varying vec3 pos;uniform float time,amb;
    void main(){
      vec2 p=pos.xz;vec3 v=normalize(cameraPosition-pos);
      float a=sin(dot(p,vec2(.72,2.5))+time*1.2+sin(p.x*.62+time));
      float b=sin(dot(p,vec2(1.63,-.43))-time*1.4+sin(p.y*.51));
      float d=distance(pos,cameraPosition);
      vec3 n=normalize(vec3(.09*a,1.,.045*b+.025*a));
      float f=pow(clamp(1.-dot(v,n),0.,1.),3.);
      vec3 sky=mix(vec3(.025,.085,.118),vec3(.37,.32,.43),f);
      float glint=pow(max(0.,dot(reflect(-v,n),normalize(vec3(.62,.28,.66)))),90.);
      vec3 c=sky+vec3(2.,.87,.39)*glint+vec3(.012,.017,.024)*(a+b);
      gl_FragColor=vec4(mix(c,vec3(.35,.25,.30),smoothstep(230.,1250.,d))*amb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  add(new THREE.PlaneGeometry(3600,3600).rotateX(-Math.PI/2),sea,false,false).position.y=-3.5;
  anim.push(t=>sea.uniforms.time.value=t);
  // Routes are readable at speed, both from the ring and from the returning lane.
  function sign(x,z,angle,jp,en,ink){
    const texture=canvasTex(768,224,(g,w,h)=>{
      g.fillStyle=ink;g.fillRect(0,0,w,h);g.lineWidth=7;g.strokeStyle="#f1f3df";g.strokeRect(11,11,w-22,h-22);
      g.fillStyle="#fffbe7";g.font="bold 80px "+FONT;g.fillText(jp,35,102,528);
      g.font="600 49px sans-serif";g.fillText(en,38,172,545);
      g.beginPath();g.moveTo(668,167);g.lineTo(668,53);g.moveTo(617,105);g.lineTo(668,53);g.lineTo(719,105);g.lineWidth=14;g.stroke();
    });
    const m=add(new THREE.PlaneGeometry(10.3,3),new THREE.MeshBasicMaterial({map:texture}));
    m.position.set(x,14.5,z);m.rotation.y=angle;
    for(const s of [-1,1]){
      const px=x+s*13.6*Math.cos(angle),pz=z-s*13.6*Math.sin(angle);
      box(frames,px,-4,pz,.47,19,.47,steel);
      beam([px,14,pz],[x-.2*Math.sin(angle),14,z-.2*Math.cos(angle)],.4,steel);
    }
  }
  for(const s of [-1,1]){
    sign(326,124*s,-Math.PI/2,"日の出峠","Hinode Pass","#19574e");
    sign(s*124,326,Math.PI,"みなと埠頭","Minato  /  Pier 7","#214d73");
  }
  const solid=(buf,opts={})=>add(buf.geo(),new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,...opts}));
  solid(rails,{roughness:.65});solid(frames,{metalness:.18,roughness:.68});
  solid(lines,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  add(lights.geo(),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),false,false);
}

// Bake relief, snow channels and warm western light once. Distant ridge layers
// move more slowly than the foreground. All three profiles share one draw call.
export function buildHorizon({root,anim,q}){
  const vertices=[],colors=[],indices=[],sin=Math.sin,cos=Math.cos;
  const tint=c=>new THREE.Color(c),sat=x=>Math.min(1,Math.max(0,x));
  function ring(cols,rows,sample){
    const first=vertices.length/3;
    for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
      const [x,y,z,c]=sample(j*TAU/cols,i/rows);
      vertices.push(x,y,z);colors.push(c.r,c.g,c.b);
      if(i){
        const a=first+i*cols+j,b=first+i*cols+(j+1)%cols;
        indices.push(a,b,b-cols,a,b-cols,a-cols);
      }
    }
  }
  const shade=tint("#444871"),sun=tint("#ae7774"),frost=tint("#a4b4dd"),
    peach=tint("#ffdbc3").multiplyScalar(1.48),haze=tint("#da9e8d");
  function ridge(a,t){
    const w=a+.024*sin(9*t+3*a)+.006*sin(t*34+14*a);
    return .41*sin(11*w)+.27*cos(26*w+1.4)+.19*sin(51*w+t*5)+.095*cos(102*w+t*4)+.055*sin(159*w);
  }
  ring(q?384:192,q?76:40,(a,t)=>{
    const g=ridge(a,t),dr=(ridge(a+.007,t)-ridge(a-.007,t))/.014;
    const r=51+720*Math.pow(t,1.43)+g*(5+83*t);
    const y=408-449*t+g*(6+21*t)+3.6*cos(a*8+t*4)+1.4*sin(42*a-6*t);
    const light=sat(.49+.48*cos(a-.58)+.014*dr+.12*g);
    const coverage=sat((.38-t+.105*g+.04*sin(7*a)+.017*sin(a*61+t*8))*43);
    const c=shade.clone().lerp(sun,light*.82).lerp(frost.clone().lerp(peach,light),coverage);
    c.lerp(haze,.1+.66*t*t);
    return [-685+r*cos(a),y,1340+r*sin(a),c];
  });
  for(let layer=0;layer<2;layer++){
    const lo=tint(layer?"#a88b93":"#d29f95"),hi=tint(layer?"#545b7c":"#857894");
    ring(640,4,(a,t)=>{
      const w=a+layer*2.7;
      const f=sin(9*w)+.56*sin(17*w)+.34*sin(45*w)+.23*sin(88*w)+.12*sin(190*w);
      const r=1260-layer*210+32*f+130*t;
      return [cos(a)*r,-32+t*(156-layer*43+f*32),sin(a)*r,lo.clone().lerp(hi,t*.81+f*.045)];
    });
  }
  const g=new THREE.BufferGeometry();
  for(const [name,arr] of [["position",vertices],["color",colors]])g.setAttribute(name,new THREE.Float32BufferAttribute(arr,3));
  g.setIndex(indices);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false}));
  m.material.userData.far=true;m.name="Fuji / sunset";root.add(m);
  anim.push((t,cam)=>m.position.set(cam.position.x*.89,0,cam.position.z*.89));
}
