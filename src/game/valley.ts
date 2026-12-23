type C = CanvasRenderingContext2D;
const W=1200,H=160,round=Math.round,sin=Math.sin;
function box(c:C,col:string,x:number,y:number,w=1,h=1){
 c.fillStyle=col;c.fillRect(round(x),round(y),round(w),round(h));
}
function sheet(w=W,h=H){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 return canvas.getContext('2d')!;
}
function random(seed:number){
 return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
function pine(c:C,x:number,y:number,h:number,shade:string,light:string){
 box(c,shade,x,y-h,1,h);
 for(let i=2;i<h-1;i++){
  const r=Math.floor((i%4+2)*.42+i*.095);
  box(c,shade,x-r,y-h+i,r*2+1);
  if(i%4!==1) box(c,light,x+r-1,y-h+i,2);
 }
}
// A second, offset ridge line on each slope divides the sunlit face from the shadow.
function range(far:boolean){
 const c=sheet(),rand=random(far?91:307);
 const colors=far?['#7895b2','#94afc5','#b4c6d4','#d5deea','#fff1d6']:['#485f84','#5c7899','#8599ae','#b6cbdb','#ffedd2'];
 const stride=far?150:200;
 for(let n=-1;n<=W/stride;n++){
  const k=(n+W/stride)%(W/stride),r=random(810+k*15829);
  const px=n*stride+stride*(.18+.6*r()),py=(far?46:60)+r()*29;
  const spread=.85+r()*.6;
  for(let j=0;j<103;j++){
   const y=round(py+j);if(y>=H)break;
   const edge=px-j*.31+sin(j*.14+k)*j*.16+sin(j*.63)*1.6;
   const left=px-j*spread*(1+.09*sin(j*.25+k))-sin(j*1.4)*2;
   const right=px+j*(1.02+.13*sin(j*.22))+.9*sin(j*1.7);
   for(let x=round(left);x<=right;x++){
    const u=x-px,fold=sin((u+.54*j)*.27)+sin((u+.7*j)*.63)*.45+sin((u-.65*j)*.12);
    const sun=x>edge+fold*3;
    const snow=j+fold*4+sin(u*.86)*2+rand()*2 < (far?21:14)+6*sin(k*7);
    const idx=snow?(sun?4:3):sun?(fold>.1?2:1):(fold>.92?1:0);
    box(c,colors[idx],x,y);
   }
  }
 }
 const mist=c.createLinearGradient(0,80,0,145);
 mist.addColorStop(0,'rgba(255,221,180,0)');mist.addColorStop(1,far?'#f4ceb4':'#a8bfcc');
 c.globalCompositeOperation='source-atop';c.fillStyle=mist;c.fillRect(0,0,W,H);
 return c.canvas;
}
function woods(near:boolean){
 const c=sheet(),r=random(near?999:42);
 for(let x=0;x<W;x++){
  const t=x*2*Math.PI/W;
  const y=round((near?146:125)+sin(t*4)*8+sin(t*9)*4+sin(t*16)*2);
  const dark=near?'#203f50':'#416780',light=near?'#396461':'#628794';
  box(c,dark,x,y,1,H-y);
  if(r()<.32)pine(c,x,y+3,round(6+r()*(near?20:11)),dark,light);
  if(near && r()<.45)box(c,'#578075',x,y,2);
 }
 return c.canvas;
}
function clouds(){
 const c=sheet(),r=random(65);
 for(let i=0;i<10;i++){
  const x=55+i*120,y=18+r()*53;
  for(let k=0;k<3;k++)for(let dx=-42;dx<=42;dx+=2){
   const height=round((1-Math.abs(dx)/43)*(12+5*sin(dx*.16+i)+3*sin(dx*.3))+r()*2);
   if(height>k*3)box(c,['#d3cad0','#ffe3c6','#fff6dc'][k],x+dx,y-height-k,2,height-k*3);
  }
  box(c,'#ffedd2',x-31,y+3,23);box(c,'#ffedd2',x+24,y+2,24);
 }
 // Cache at display resolution so interpolation only softens moving edges.
 const full=sheet(W*2,H*2);
 full.imageSmoothingEnabled=false;
 full.drawImage(c.canvas,0,0,W*2,H*2);
 return full.canvas;
}
function mine(c:C,x:number,t:number){
 const ink='#364c61',lit='#aa8170';
 // Timber headframe and diagonal conveyor.
 for(let j=0;j<44;j++){
  const a=round(j*.22);
  box(c,ink,x-a,111+j,2);box(c,ink,x+5+a,111+j,2);
  box(c,lit,x+6+a,111+j);
  box(c,ink,x-a+((j%12)/12)*(5+2*a),111+j,2);
  if(j%12===0)box(c,ink,x-a,111+j,7+2*a,2);
  box(c,ink,x+6+j,119+j*.55,2,3);
 }
 box(c,ink,x-4,106,15,7);box(c,'#c39075',x-6,105,19,2);
 box(c,'#ffce83',x,108,2,2);box(c,'#ffce83',x+4,108,2,2);
 box(c,ink,x+30,128,5,24);box(c,lit,x+34,128,1,20);
 box(c,ink,x+22,140,32,18);box(c,lit,x+21,139,34,2);
 for(let j=0;j<5;j++)box(c,'#ffcd82',x+26+j*5,143,2,2);
 for(let j=0;j<9;j++){
  const p=(t*.17+j/9)%1;
  c.globalAlpha=.48*(1-p);
  box(c,'#ffdfbe',x+31+p*23+sin(p*11)*2,126-p*19,3+p*8,3+p*3);
 }
 c.globalAlpha=1;
}
let layers:HTMLCanvasElement[]|undefined;
export function drawValley(c:C,w:number,ground:number,cam:number,t:number){
 layers??=[clouds(),range(true),range(false),woods(false),woods(true)];
 c.save();c.translate(0,ground-320);c.scale(2,2);
 const width=Math.ceil(w/2),sky=c.createLinearGradient(0,0,0,136);
 sky.addColorStop(0,'#376a9e');sky.addColorStop(.44,'#82b9d2');sky.addColorStop(.78,'#ffd4ab');sky.addColorStop(1,'#ffaf83');
 c.fillStyle=sky;c.fillRect(0,0,width,H);
 const sx=round(width*.77-cam*.013);
 for(const radius of [34,23,13,10]){
  c.globalAlpha=radius===10?1:.15;
  for(let y=-radius;y<=radius;y++){
   const dx=round(Math.sqrt(radius*radius-y*y));box(c,'#fff3c4',sx-dx,51+y,dx*2+1);
  }
 }
 c.globalAlpha=1;
 function tile(i:number,offset:number){
  for(let x=-((round(offset)%W+W)%W);x<width;x+=W)c.drawImage(layers![i],x,0);
 }
 // Keep fractional motion for the clouds only, at six screen pixels per second.
 c.save();
 c.scale(.5,.5);
 c.imageSmoothingEnabled=true;
 c.imageSmoothingQuality='low';
 const period=W*2, shift=cam*.07-t*6;
 for(let x=-((shift%period+period)%period);x<w;x+=period)c.drawImage(layers[0],x,0);
 c.restore();
 tile(1,cam*.075);tile(2,cam*.145);
 for(let i=0;i<4;i++){
  const x=(t*12+width*.37+i*8)%(width+60)-25,y=54+i*3+sin(t+i);
  const wing=sin(t*5+i)>0?-1:1;
  box(c,'#425c79',x,y,2);box(c,'#425c79',x-2,y+wing,2);box(c,'#425c79',x+2,y+wing,2);
 }
 tile(3,cam*.21);
 for(let x=96-round(cam*.27)%450;x<width;x+=450)if(x>-60)mine(c,x,t);
 tile(4,cam*.34);c.restore();
}
