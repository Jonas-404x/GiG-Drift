import * as THREE from "three";
import {canvasTex,FONT} from "./world.js";

// Original shop names. Lettering is drawn at its natural proportions; the
// physical sign boards use the same aspect ratio as their atlas cells.
export const labels=[
 ["炭火焼 鳥松","TORIMATSU","#8e2724","#fff0d6"],["中華そば","RAMEN 88","#e9bc64","#572920"],["喫茶 青葉","KISSA AOBA","#25463c","#fbecd0"],["南口薬局","PHARMACY","#126e61","#eaf8de"],
 ["そらマート","SORA MART","#e9eee2","#18594b"],["中古レコード","SOUND RECORDS","#2d3e64","#fbf1da"],["大衆酒場","酒・肴 YOKOCHO","#8f2722","#ffe2a2"],["緑電器","MIDORI ELECTRIC","#355d99","#effaff"],
 ["北自動車整備","KITA WORKS","#21252c","#fff6df"],["みどり石油","MIDORI OIL","#f7eee2","#b52d22"],["大黒パーキング","DAIKOKU P.A.","#2c5355","#f8efc6"],["第七埠頭","PIER 07","#334354","#f7e5cd"],
 ["日の出展望台","HINODE","#684737","#ffeece"],["昭和市場","SHOWA MARKET","#8e3925","#f7e8d0"],["港運輸","MINATO LOGISTICS","#3a5369","#e9eee7"],["東湾サービス","BAYSIDE SERVICE","#253c61","#ffefd9"],
 ["車検・整備","SERVICE & INSPECTION","#314457","#fff2d6"],["用品・部品","PARTS & WHEELS","#8c2824","#fff1d2"],["受付","RECEPTION","#ecdfcb","#33333a"],["洗車","CAR WASH","#236a92","#f4ffff"],
 ["営業中","OPEN","#792c2d","#fff3dd"],["現金・カード","CASH / CARD","#eee9df","#293944"],["自動販売機","DRINKS","#a33731","#fff1e0"],["青葉神社","AOBA JINJA","#815339","#fff0d0"],
 ["レギュラー","REGULAR  168","#22272c","#ff7855"],["ハイオク","PREMIUM  179","#25262a","#ffda59"],["軽油","DIESEL  145","#26352e","#b1eea9"],["入口","ENTRANCE","#21495e","#f4f3e8"],
 ["立入禁止","STAFF ONLY","#6c2523","#ffefcd"],["定食・丼","TEISHOKU","#e6d3af","#593226"],["クリーニング","CLEANING","#406075","#ffebdc"],["月極駐車場","PARKING","#e5e9dd","#274751"]
];
export const signUV=(i,vertical=false)=>{
 const cols=vertical?8:4,rows=vertical?4:8,x=(i%cols+.012)/cols,X=(i%cols+.988)/cols,y=1-(Math.floor(i/cols)+.018)/rows,Y=1-(Math.floor(i/cols)+.982)/rows;
 return [x,Y,X,Y,X,y,x,y];
};
export function signage(q){
 const cell=q>1?512:q?384:256;
 function atlas(vertical){
   const cw=vertical?cell/2:cell,ch=vertical?cell:cell*3/8,cols=vertical?8:4,rows=vertical?4:8;
   return canvasTex(cw*cols,ch*rows,(g)=>{
     for(let i=0;i<labels.length;i++){
       const [jp,en,bg,fg]=labels[i];
       g.save();g.translate(i%cols*cw,Math.floor(i/cols)*ch);g.scale(cw/(vertical?256:512),ch/(vertical?512:192));
       const w=vertical?256:512,h=vertical?512:192;
       g.fillStyle=bg;g.fillRect(0,0,w,h);
       g.strokeStyle=fg;g.globalAlpha=.79;g.lineWidth=3;g.strokeRect(10,10,w-20,h-20);g.globalAlpha=1;
       g.fillStyle=fg;g.textAlign="center";g.textBaseline="middle";
       const fit=(txt,x,y,size,max)=>{
         g.font="800 "+size+"px "+FONT;
         const width=g.measureText(txt).width;
         if(width>max)g.font="800 "+Math.floor(size*max/width)+"px "+FONT;
         g.fillText(txt,x,y);
       };
       if(vertical){
         const chars=Array.from(jp.replaceAll(" ","")),size=Math.min(116,395/chars.length);
         chars.forEach((s,j)=>fit(s,128,56+size*(j+.45),size*.9,209));
         fit(i===8?"KITA":i===9?"OIL":i===4?"SORA":"営業中",128,473,34,205);
       }else{
         fit(jp,256,69,75,462);fit(en,256,145,35,460);
         if(i===8){g.fillStyle="#d34d37";g.fillRect(12,111,488,6)}
         if(i===9||i===4){g.fillStyle=i===9?"#c63425":"#24816c";g.fillRect(12,111,488,6)}
       }
       g.restore();
     }
   },{aniso:8})
 }
 const mat=map=>new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.75,roughness:.65,side:THREE.DoubleSide});
 return {sign:mat(atlas(false)),vertical:mat(atlas(true))};
}
