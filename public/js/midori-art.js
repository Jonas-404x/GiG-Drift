/* Shared facade atlas: masonry, glazing, curtains, window lights. Separate sign atlas keeps lettering proportional. */
import * as THREE from "three";
import {canvasTex,rng,FONT} from "./world.js";
const TAU=Math.PI*2;
export function art(q){
  const n=q>1?512:q?384:256;
  const make=(count,paint,lit)=>{
    const rows=count/4;
    return canvasTex(n*4,n*rows,(g,w,h)=>{
      for(let i=0;i<count;i++){
        const R=rng(521+i*917);
        g.save();g.translate((i%4)*n,Math.floor(i/4)*n);g.scale(n/512,n/512);
        g.beginPath();g.rect(0,0,512,512);g.clip();
        const rect=(color,x,y,a,b)=>{g.fillStyle=color;g.fillRect(x,y,a,b)};
        const text=(s,x,y,px,ink,max=485)=>{g.textBaseline="middle";g.textAlign="center";g.font="900 "+px+"px "+FONT;g.fillStyle=ink;g.fillText(s,x,y,max)};
        const gradient=(x,y,w,h,top,bottom)=>{
          const a=g.createLinearGradient(0,y,0,y+h);a.addColorStop(0,top);a.addColorStop(1,bottom);rect(a,x,y,w,h);
        };
        paint({g,i,R,lit,rect,text,gradient});
        if(!lit)for(let k=0;k<5200;k++){
          g.fillStyle=k%2?"#08081319":"#fff7dd13";
          g.fillRect(R()*512,R()*512,1+R()*3,R()*2);
        }
        g.restore();
      }
    },{aniso:8});
  };
  const walls=({i,R,lit,rect,gradient})=>{
    i%=8;
    const tint=["#b5aca2","#806761","#445463","#c5c6bf","#cba47c","#474548","#9aabaf","#695044"][i];
    rect(lit?"#000":tint,0,0,512,512);
    if(!lit){
      for(let j=0;j<512;j+=i===7?12:19)rect("#0f111c33",0,j,512,1.3);
      for(let j=0;j<512;j+=i===7?8:64)rect("#12161e31",j,0,1.4,512);
      for(let j=0;j<22;j++){const p=(j*83+19)%512;gradient(p,0,3+j%7,512,"#231c1b35","#231c1b00");}
      for(let j=0;j<4;j++)gradient(0,j*128,512,17,"#25232c66","#25232c00");
    }
    for(let j=0;j<4;j++)for(let k=0;k<4;k++){
      const full=i===2||i===6,home=i===4||i===7;
      const x=k*128+(full?3:14),y=j*128+(full?3:19),w=full?122:100,h=full?121:76;
      const warm=R()<.67,on=R()<(home?.42:.52),shade=R();
      if(!lit){
        rect("#181c24aa",x-3,y-3,w+6,h+9);rect("#e9e2d3a6",x-3,y+h+3,w+6,3);
        gradient(k*128,j*128,128,20,"#15121b66","#0000");
      }
      if(on){
        gradient(x,y,w,h,warm?"#ffeac5":"#e6f4ff",warm?"#b76b3d":"#697a98");
        rect("#fffaeb",x+7,y+6,w-14,4);
        rect("#231e2f80",x+8,y+h*.63,w*(.16+.47*shade),h*.37);
        rect("#201e2e88",x+w-23,y+h*.41,17,h*.59);
        if(shade<.6)for(let a=1;a<h*.52;a+=5)rect("#36283165",x,y+a,w,2);
        else rect("#fff2db6c",x,y,w*.38,h);
      }else if(!lit)gradient(x,y,w,h,"#506075","#19202e");
      rect(lit?"#000":"#242933",x+w/2-2,y,4,h);
      rect(lit?"#000":"#343a42",x,y+h*.25,w,3);
      if(!full&&!home){
        rect(lit?"#000":"#2d3239",x-8,y+h-18,w+16,4);
        for(let l=0;l<=w;l+=10)rect(lit?"#000":"#282732",x+l,y+h-18,2,23);
      }
    }
  };
  function material(rows,paint){
    const map=make(rows,paint,false),emissiveMap=make(rows,paint,true);
    return new THREE.MeshStandardMaterial({map,emissiveMap,emissive:0xffffff,emissiveIntensity:.84,side:THREE.DoubleSide,roughness:.72});
  }
  return {wall:material(16,walls)};
}

