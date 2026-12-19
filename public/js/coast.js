import * as THREE from "three";
const TAU=Math.PI*2;
export function buildWater({add,anim}){
  const sea=new THREE.ShaderMaterial({
    uniforms:{time:{value:0}}, vertexShader:`
    varying vec3 pos;
    void main(){vec4 p=modelMatrix*vec4(position,1.);pos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`
    varying vec3 pos;uniform float time;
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
      gl_FragColor=vec4(mix(c,vec3(.35,.25,.30),smoothstep(230.,1250.,d)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  add(new THREE.PlaneGeometry(4400,4400).rotateX(-Math.PI/2),sea,false,false).position.y=-.4;
  anim.push(t=>sea.uniforms.time.value=t);
}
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
  m.name="Fuji / sunset";root.add(m);
  anim.push((t,cam)=>m.position.set(cam.position.x*.89,0,cam.position.z*.89));
}
