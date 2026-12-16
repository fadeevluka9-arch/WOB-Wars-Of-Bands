{
const $=id=>document.getElementById(id);
const rnd=(a,b)=>a+Math.random()*(b-a), rint=(a,b)=>Math.floor(rnd(a,b+1)), pick=a=>a[Math.floor(Math.random()*a.length)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const wrapA=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
const d2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const V3=THREE.Vector3;
const CELL=70,N=8,H=280,LIM=296,XMIN=-560,ZLIM=520;
// ---- terrain outside the city: hills and forest ----
const sstep=k=>k<=0?0:k>=1?1:k*k*(3-2*k);
function hillAmt(x,z){if(x>1500)return 0;const d=Math.max(-x-300,Math.abs(z)-300);let k=sstep(d/60);if(x>150)k*=sstep((270-x)/120);return k;}
function rawH(x,z){return 6+5*Math.sin(x*0.021+1.3)*Math.cos(z*0.017)+3*Math.sin(x*0.047+z*0.031)+1.6*Math.cos(x*0.083-z*0.061);}
function groundY(x,z){const k=hillAmt(x,z);return k?k*Math.max(0,rawH(x,z)):0;}
const offCity=P=>P.x<1500&&(P.x<-288||Math.abs(P.z)>288);
const FROADS=[[[-283,0],[-420,0],[-480,-120],[-470,-380],[-300,-440],[-140,-440],[-140,-283]],[[-283,140],[-400,200],[-430,380],[-200,450],[0,440],[0,283]]];
function distRoad(x,z){let b=1e9;for(const L of FROADS)for(let i=0;i<L.length-1;i++){const [ax,az]=L[i],[bx,bz]=L[i+1];const vx=bx-ax,vz=bz-az;const t=clamp(((x-ax)*vx+(z-az)*vz)/(vx*vx+vz*vz),0,1);const d=Math.hypot(x-ax-vx*t,z-az-vz*t);if(d<b)b=d;}return b;}
const CABIN={x:-450,z:-250};
const R=i=>-H+i*CELL, bc=b=>-H+b*CELL+CELL/2;

if(!window.THREE){$('load').textContent='Не удалось загрузить 3D-движок. Обнови страницу.';}

// ---------- RENDERER ----------
const isTouch=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||(('ontouchstart' in window)&&navigator.maxTouchPoints>0);
if(isTouch)document.body.classList.add('touch');
const renderer=new THREE.WebGLRenderer({antialias:!isTouch});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,isTouch?1.25:1.5));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.domElement.id='cv';
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene();
scene.background=new THREE.Color('#8fd3ff');
scene.fog=new THREE.Fog('#bfe6ff',110,320);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,0.1,800);
scene.add(new THREE.HemisphereLight('#ffffff','#6d7d5e',0.8));
const sun=new THREE.DirectionalLight('#fff1d6',0.8);
sun.castShadow=true;sun.shadow.mapSize.set(isTouch?1024:2048,isTouch?1024:2048);
Object.assign(sun.shadow.camera,{left:-70,right:70,top:70,bottom:-70,near:1,far:320});
scene.add(sun,sun.target);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});

const matC=new Map();
function M(c){let m=matC.get(c);if(!m){m=new THREE.MeshLambertMaterial({color:c});matC.set(c,m);}return m;}

function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);return t;}
function textTex(txt,bg,fg){return canvasTex(512,96,(x,w,h)=>{x.fillStyle=bg;x.fillRect(0,0,w,h);x.strokeStyle=fg;x.lineWidth=6;x.strokeRect(4,4,w-8,h-8);x.fillStyle=fg;let fs=54;x.font=`${fs}px "Russo One",Rubik,sans-serif`;while(x.measureText(txt).width>w-30&&fs>20){fs-=2;x.font=`${fs}px "Russo One",Rubik,sans-serif`;}x.textAlign='center';x.textBaseline='middle';x.fillText(txt,w/2,h/2+3);});}
function iconTex(ch,bg,fg){return canvasTex(64,64,(x)=>{if(bg){x.fillStyle=bg;x.beginPath();x.arc(32,32,28,0,7);x.fill();x.lineWidth=4;x.strokeStyle='#000';x.stroke();}x.fillStyle=fg;x.font='bold 40px Rubik,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(ch,32,35);});}
const TEX={alert:iconTex('!','#ffd166','#e63946'),star:iconTex('★',null,'#ffd166'),talk:iconTex('…','#fff','#16161d')};

// ---------- CITY ----------
const cellRects=[];for(let i=0;i<N;i++){cellRects[i]=[];for(let j=0;j<N;j++)cellRects[i][j]=[];}
const outH=new Map(),OB=16;const okey=(i,j)=>i*10007+j;
function addRect(x0,z0,x1,z1){const bx=Math.floor(((x0+x1)/2+H)/CELL),bz=Math.floor(((z0+z1)/2+H)/CELL);const r={x0,z0,x1,z1};if(cellRects[bx]&&cellRects[bx][bz])cellRects[bx][bz].push(r);
  else{for(let i=Math.floor((x0-3)/OB);i<=Math.floor((x1+3)/OB);i++)for(let j=Math.floor((z0-3)/OB);j<=Math.floor((z1+3)/OB);j++){const k=okey(i,j);let L=outH.get(k);if(!L){L=[];outH.set(k,L);}L.push(r);}}return r;}
function cellOf(x,z){const bx=Math.floor((x+H)/CELL),bz=Math.floor((z+H)/CELL);return (bx>=0&&bz>=0&&bx<N&&bz<N)?cellRects[bx][bz]:(outH.get(okey(Math.floor(x/OB),Math.floor(z/OB)))||null);}
function pushOut(p,r){if(p.x>1500)return rectPush(p,r,intRects);const hit=rectPush(p,r,cellOf(p.x,p.z));return clampW(p)||hit;}
function clampW(p){let hit=false;if(p.x<XMIN){p.x=XMIN;hit=true}if(p.x>LIM){p.x=LIM;hit=true}if(p.z<-ZLIM){p.z=-ZLIM;hit=true}if(p.z>ZLIM){p.z=ZLIM;hit=true}return hit;}
function rectPush(p,r,L){let hit=false;
  if(L)for(const q of L){const cx=clamp(p.x,q.x0,q.x1),cz=clamp(p.z,q.z0,q.z1);let dx=p.x-cx,dz=p.z-cz;const d=Math.hypot(dx,dz);
    if(d<r){hit=true;if(d<1e-4){const l=p.x-q.x0,rr=q.x1-p.x,t=p.z-q.z0,b=q.z1-p.z;const m=Math.min(l,rr,t,b);if(m===l)p.x=q.x0-r;else if(m===rr)p.x=q.x1+r;else if(m===t)p.z=q.z0-r;else p.z=q.z1+r;}
    else{p.x=cx+dx/d*r;p.z=cz+dz/d*r;}}}
  return hit;}
function solid(x,z){const L=x>1500?intRects:cellOf(x,z);if(!L)return false;for(const q of L)if(x>q.x0&&x<q.x1&&z>q.z0&&z<q.z1)return true;return false;}
function los(a,b){const d=d2(a,b),n=Math.ceil(d/3);for(let i=1;i<n;i++){const t=i/n;if(solid(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t))return false;}return true;}

const SPEC=[
 {id:'home',name:'Дом Макса',bx:1,bz:5,col:'#f4a261',h:9,sign:'ДОМ МАКСА',blip:'#ffd166',L:'Д'},
 {id:'pizza',name:'Пицца Пепе',bx:3,bz:4,col:'#e63946',h:10,sign:'ПИЦЦА ПЕПЕ',blip:'#e63946',L:'П'},
 {id:'shop1',name:'Продукты «Ромашка»',bx:5,bz:2,col:'#ffffff',h:8,sign:'РОМАШКА',store:1,blip:'#7CFC8A',L:'$'},
 {id:'shop2',name:'Продукты «Колосок»',bx:1,bz:1,col:'#ffd166',h:8,sign:'КОЛОСОК',store:1,blip:'#7CFC8A',L:'$'},
 {id:'shop3',name:'Мини-Март',bx:6,bz:6,col:'#06d6a0',h:8,sign:'МИНИ-МАРТ',store:1,blip:'#7CFC8A',L:'$'},
 {id:'guns',name:'Пушки Пита',bx:4,bz:1,col:'#6c757d',h:10,sign:'ПУШКИ ПИТА',blip:'#adb5bd',L:'О'},
 {id:'clothes',name:'Модный Енот',bx:2,bz:6,col:'#ff8fab',h:10,sign:'МОДНЫЙ ЕНОТ',blip:'#ff8fab',L:'Е'},
 {id:'bar',name:'Бар «Кактус»',bx:5,bz:5,col:'#2a9d8f',h:10,sign:'БАР КАКТУС',blip:'#2a9d8f',L:'К'},
 {id:'hosp',name:'Больница',bx:6,bz:3,col:'#f1f3f5',h:22,sign:'БОЛЬНИЦА',blip:'#ff4d6d',L:'+'},
 {id:'police',name:'Полиция',bx:2,bz:3,col:'#3a86ff',h:14,sign:'ПОЛИЦИЯ',blip:'#3a86ff',L:'П'},
 {id:'base',name:'Гнездо Воронов',bx:7,bz:0,col:'#3d405b',h:12,sign:'СКЛАД ВОРОНОВ',yard:1,blip:'#222',L:'В'},
];
const SP={};SPEC.forEach(s=>{SP[s.id]=s;s.door=new V3(bc(s.bx),0,bc(s.bz)+(s.yard?24.5:20.2));});
const doorOf=id=>SP[id].door.clone();
const PARKS=[[0,3],[4,4],[3,7],[6,1]];
const isPark=(i,j)=>PARKS.some(p=>p[0]===i&&p[1]===j);
const specAt=(i,j)=>SPEC.find(s=>s.bx===i&&s.bz===j);
const CRATES=[[-10,6],[10,8],[-4,14],[6,16],[-15,13],[15,14],[0,19]];

function tex(w,h,draw,rep){const t=canvasTex(w,h,draw);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);return t;}
const STYLES=[
 tex(64,64,(x)=>{x.fillStyle='#fff';x.fillRect(0,0,64,64);x.fillStyle='#e8e8e8';x.fillRect(0,58,64,6);x.fillStyle='#55606e';x.fillRect(14,14,36,34);x.fillStyle='#8fb3dd';x.fillRect(17,17,30,28);x.fillStyle='#d6e6f7';x.fillRect(17,17,12,10);x.fillStyle='#55606e';x.fillRect(31,17,2,28);}),
 tex(64,64,(x)=>{x.fillStyle='#f3e3dc';x.fillRect(0,0,64,64);x.fillStyle='#d9c2b8';for(let r=0;r<8;r++){x.fillRect(0,r*8,64,1);for(let c=0;c<5;c++)x.fillRect(((c*16)+(r%2)*8)%64,r*8,1,8);}x.fillStyle='#fff';x.fillRect(19,15,26,32);x.fillStyle='#6d8fb8';x.fillRect(21,17,22,28);x.fillStyle='#cfe0f2';x.fillRect(21,17,9,9);}),
 tex(64,64,(x)=>{const g=x.createLinearGradient(0,0,64,64);g.addColorStop(0,'#9cc9ee');g.addColorStop(1,'#5d8fc4');x.fillStyle=g;x.fillRect(0,0,64,64);x.fillStyle='#fff';x.fillRect(0,0,64,5);x.fillRect(0,0,3,64);x.fillStyle='#ffffff55';x.beginPath();x.moveTo(10,60);x.lineTo(40,8);x.lineTo(48,8);x.lineTo(18,60);x.fill();}),
 tex(64,64,(x)=>{x.fillStyle='#fff';x.fillRect(0,0,64,64);x.fillStyle='#7f9cc4';x.fillRect(12,8,40,32);x.fillStyle='#dbe7f6';x.fillRect(12,8,16,10);x.fillStyle='#bbb';x.fillRect(6,44,52,4);for(let i=8;i<58;i+=6)x.fillRect(i,44,2,14);x.fillRect(6,56,52,3);}),
];
const BCOLS=[['#ffcad4','#ffd6a5','#fdffb6','#caffbf','#a0c4ff','#bdb2ff','#ffc6ff','#f4a261','#e9c46a'],['#e07a5f','#c8553d','#d68c45','#b5651d','#e5989b','#f2cc8f'],['#ffffff','#e0fbfc','#d0f4de','#fde4cf'],['#ffcad4','#a8dadc','#f1faee','#ffe8d6','#cdeac0','#ffd6e0']];
function bGeo(w,h,d){const g=new THREE.BoxGeometry(w,h,d);const uv=g.attributes.uv;
  for(let f=0;f<6;f++)for(let k=0;k<4;k++){const i=f*4+k;if(f===2||f===3)uv.setXY(i,0.02,0.98);else{const fw=(f<2?d:w);uv.setXY(i,uv.getX(i)*Math.max(1,Math.round(fw/5)),uv.getY(i)*Math.max(1,Math.round(h/3.6)));}}
  g.translate(0,h/2,0);return g;}
const BMATS=STYLES.map(t=>new THREE.MeshLambertMaterial({map:t}));
const winT=STYLES[0];
let mapBase=null;const footprints=[];
function solidBox(x,z,w,d){addRect(x-w/2,z-d/2,x+w/2,z+d/2);}
function buildCity(){
  const mt=new THREE.Matrix4(),col=new THREE.Color(),q=new THREE.Quaternion(),sc=new V3(),pos=new V3();
  const grassT=tex(128,128,(x)=>{x.fillStyle='#79b26a';x.fillRect(0,0,128,128);for(let i=0;i<500;i++){x.fillStyle=Math.random()<.5?'#6fa862':'#86bf75';x.fillRect(Math.random()*128,Math.random()*128,2,3);}},[160,160]);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(2400,2400),new THREE.MeshLambertMaterial({map:grassT}));ground.rotation.x=-Math.PI/2;ground.position.y=-0.3;scene.add(ground);buildTerrain(grassT);
  const asT=tex(128,128,(x)=>{x.fillStyle='#4d515a';x.fillRect(0,0,128,128);for(let i=0;i<900;i++){const v=70+Math.random()*30|0;x.fillStyle=`rgb(${v},${v+2},${v+8})`;x.fillRect(Math.random()*128,Math.random()*128,1.5,1.5);}},[(2*H+20)/12,(2*H+20)/12]);
  const asph=new THREE.Mesh(new THREE.PlaneGeometry(2*H+20,2*H+20),new THREE.MeshLambertMaterial({map:asT}));asph.rotation.x=-Math.PI/2;asph.position.y=-0.02;asph.receiveShadow=true;scene.add(asph);
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(500,1600),new THREE.MeshLambertMaterial({color:'#2f9bd6'}));sea.rotation.x=-Math.PI/2;sea.position.set(560,0.0,0);scene.add(sea);
  const pier=new THREE.Mesh(new THREE.BoxGeometry(14,0.6,1600),M('#a47148'));pier.position.set(304,0.05,0);pier.receiveShadow=true;scene.add(pier);
  // lane dashes + crosswalks
  const dash=tex(8,64,(x)=>{x.fillStyle='#ffd166';x.fillRect(0,0,8,30);},[1,(2*H+16)/7]);
  const dm=new THREE.MeshBasicMaterial({map:dash,transparent:true,alphaTest:0.5});
  for(let i=0;i<=N;i++){for(const o of [0,1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(0.35,2*H+16),dm);m.rotation.x=-Math.PI/2;if(o)m.rotation.z=Math.PI/2;m.position.set(o?0:R(i),0.01,o?R(i):0);scene.add(m);}}
  const cwT=canvasTex(64,16,(x)=>{for(let i=0;i<8;i++){x.fillStyle='#f4f4f4';x.fillRect(i*8+1,0,5,16);}});
  const cwG=new THREE.PlaneGeometry(14,3.4);cwG.rotateX(-Math.PI/2);
  const cwList=[];for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const X=R(i),Z=R(j);if(j>0)cwList.push([X,Z-10,0]);if(j<N)cwList.push([X,Z+10,0]);if(i>0)cwList.push([X-10,Z,1]);if(i<N)cwList.push([X+10,Z,1]);}
  const cw=new THREE.InstancedMesh(cwG,new THREE.MeshBasicMaterial({map:cwT,transparent:true,opacity:0.85,depthWrite:false}),cwList.length);
  cwList.forEach((c,n)=>{q.setFromAxisAngle(new V3(0,1,0),c[2]?Math.PI/2:0);mt.compose(pos.set(c[0],0.015,c[1]),q,sc.set(1,1,1));cw.setMatrixAt(n,mt);});scene.add(cw);
  // sidewalks
  const swT=tex(64,64,(x)=>{x.fillStyle='#d3d1c8';x.fillRect(0,0,64,64);x.fillStyle='#b9b6ab';x.fillRect(0,0,64,2);x.fillRect(0,0,2,64);x.fillRect(0,32,64,1);x.fillRect(32,0,1,64);},[54/4,54/4]);
  const sw=new THREE.InstancedMesh(new THREE.BoxGeometry(54,0.25,54),new THREE.MeshLambertMaterial({map:swT}),N*N);let k=0;
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){mt.makeTranslation(bc(i),0.12,bc(j));sw.setMatrixAt(k++,mt);}sw.receiveShadow=true;scene.add(sw);
  const HC=[10,16,24,34,48];const lists=[];for(let s=0;s<4;s++)lists[s]=HC.map(()=>[]);
  const treeP=[],houses=[],awn=[],acs=[],tanks=[],lamps=[];
  const lawnG=new THREE.BoxGeometry(46,0.3,46);
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const cx=bc(i),cz=bc(j);const s=specAt(i,j);
    for(const [sx,sz] of CORN)lamps.push([cx+sx*25.6,cz+sz*25.6]);
    if(isPark(i,j)){const g=new THREE.Mesh(lawnG,new THREE.MeshLambertMaterial({map:grassT}));g.position.set(cx,0.2,cz);g.receiveShadow=true;scene.add(g);
      for(let t=0;t<10;t++){let x,z;do{x=rnd(-19,19);z=rnd(-19,19);}while(Math.hypot(x,z)<10);treeP.push([cx+x,cz+z,rnd(0.8,1.3)]);}
      if(i===4&&j===4){const f=new THREE.Mesh(new THREE.CylinderGeometry(4,4.4,1,20),M('#adb5bd'));f.position.set(cx,0.6,cz);scene.add(f);const w=new THREE.Mesh(new THREE.CylinderGeometry(3.5,3.5,0.2,20),M('#4cc9f0'));w.position.set(cx,1.1,cz);scene.add(w);const c=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.7,2.4,10),M('#ced4da'));c.position.set(cx,1.8,cz);scene.add(c);solidBox(cx,cz,8,8);}
      for(const [bx,bz,r] of [[0,-8,0],[0,8,0],[-8,0,1],[8,0,1]]){const b=new THREE.Mesh(new THREE.BoxGeometry(r?0.8:3,0.5,r?3:0.8),M('#8b5a2b'));b.position.set(cx+bx,0.75,cz+bz);b.castShadow=true;scene.add(b);}
      footprints.push([cx,cz,46,46,'#5fb35a']);continue;}
    if(s){
      if(s.yard){const wh=new THREE.Mesh(bGeo(44,s.h,18),new THREE.MeshLambertMaterial({map:STYLES[1],color:'#8d99ae'}));wh.position.set(cx,0,cz-13);wh.castShadow=wh.receiveShadow=true;scene.add(wh);addRect(cx-22,cz-22,cx+22,cz-4);
        const yd=new THREE.Mesh(new THREE.BoxGeometry(46,0.3,26),M('#8d8d84'));yd.position.set(cx,0.2,cz+9);scene.add(yd);
        const sg=new THREE.Mesh(new THREE.PlaneGeometry(20,3.6),new THREE.MeshBasicMaterial({map:textTex(s.sign,'#16161d','#e63946')}));sg.position.set(cx,8,cz-3.95);scene.add(sg);
        for(const [x,z] of CRATES){const c=new THREE.Mesh(new THREE.BoxGeometry(2.6,2.2,2.6),M('#b5835a'));c.position.set(cx+x,1.1+0.3,cz+z);c.castShadow=true;scene.add(c);solidBox(cx+x,cz+z,2.6,2.6);}
        for(const sx of [-1,1]){const fe=new THREE.Mesh(new THREE.BoxGeometry(0.3,2,22),M('#6c757d'));fe.position.set(cx+sx*22.5,1.2,cz+9);scene.add(fe);solidBox(cx+sx*22.5,cz+9,0.4,22);}
        footprints.push([cx,cz-13,44,18,'#3d405b'],[cx,cz+9,44,26,'#8d8d84']);continue;}
      const b=new THREE.Mesh(bGeo(44,s.h,40),new THREE.MeshLambertMaterial({map:s.id==='hosp'?STYLES[2]:STYLES[0],color:s.col}));b.position.set(cx,0,cz-2);b.castShadow=b.receiveShadow=true;scene.add(b);addRect(cx-22,cz-22,cx+22,cz+18);
      const glass=new THREE.Mesh(new THREE.PlaneGeometry(40,3.2),new THREE.MeshLambertMaterial({map:STYLES[2]}));glass.material.map=STYLES[2];glass.position.set(cx,1.9,cz+18.05);scene.add(glass);
      const sg=new THREE.Mesh(new THREE.PlaneGeometry(18,3.4),new THREE.MeshBasicMaterial({map:textTex(s.sign,s.id==='hosp'?'#fff':'#16161d',s.id==='hosp'?'#e63946':'#ffd166')}));sg.position.set(cx,Math.min(s.h-2,6.6),cz+18.08);scene.add(sg);
      const dr=new THREE.Mesh(new THREE.BoxGeometry(3.2,3.4,0.3),M('#7a4b2a'));dr.position.set(cx,1.7+0.25,cz+18.1);scene.add(dr);
      const kn=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.2,0.2),M('#ffd166'));kn.position.set(cx+1.1,1.9,cz+18.3);scene.add(kn);
      const aw=new THREE.Mesh(new THREE.BoxGeometry(9,0.3,2.6),M(s.id==='pizza'?'#2a9d8f':s.id==='police'?'#1d3557':'#e63946'));aw.position.set(cx,3.9,cz+19.3);aw.castShadow=true;scene.add(aw);
      if(s.id==='hosp'){const cr=new THREE.Mesh(new THREE.BoxGeometry(8,2,0.3),M('#e63946'));cr.position.set(cx,s.h-4,cz+18.1);scene.add(cr);const cr2=cr.clone();cr2.scale.set(0.25,4,1);scene.add(cr2);}
      for(const sx of [-15,15]){treeP.push([cx+sx,cz+20.5,0.8]);}
      footprints.push([cx,cz-2,44,40,s.col]);continue;}
    const edge=Math.min(i,j,N-1-i,N-1-j);
    if(edge===0&&Math.random()<0.75){ // residential houses
      const g=new THREE.Mesh(lawnG,new THREE.MeshLambertMaterial({map:grassT}));g.position.set(cx,0.2,cz);g.receiveShadow=true;scene.add(g);
      for(const [qx,qz] of [[-11,-11],[11,-11],[-11,11],[11,11]]){const w=rint(10,13),hh=rnd(5,7);const x=cx+qx+rnd(-1.5,1.5),z=cz+qz+rnd(-1.5,1.5);const c=pick(BCOLS[3]);houses.push([x,z,w,hh,c,pick(['#c8553d','#6d597a','#355070','#b56576','#386641'])]);solidBox(x,z,w,w);footprints.push([x,z,w,w,c]);
        treeP.push([x+(qx>0?1:-1)*(w/2+2.5),z+(qz>0?1:-1)*(w/2+2.5),rnd(0.7,1)]);}
      continue;}
    const down=Math.max(Math.abs(i-3.5),Math.abs(j-3.5))<1.5;
    const style=down?(Math.random()<.6?2:0):rint(0,3)===2?pick([0,1,3]):rint(0,3);
    for(const [qx,qz] of [[-11,-11],[11,-11],[-11,11],[11,11]]){const st=down&&Math.random()<.5?2:(Math.random()<.35?style:rint(0,3));
      const hi=down?rint(2,4):(Math.random()<0.12?3:rint(0,2));const w=rnd(15,20),d=rnd(15,20);const x=cx+qx+(20-w)/2*Math.sign(qx)*0,z=cz+qz;
      const c=pick(BCOLS[st]);lists[st][hi].push([x,z,w,d,c]);solidBox(x,z,w,d);footprints.push([x,z,w,d,c]);
      const h=HC[hi];if(Math.random()<.7)acs.push([x+rnd(-w/4,w/4),h,z+rnd(-d/4,d/4)]);if(Math.random()<.3)tanks.push([x+rnd(-w/4,w/4),h,z+rnd(-d/4,d/4)]);
      if(h<=24&&Math.random()<.55){const sz=Math.sign(qz),sx=Math.sign(qx);if(Math.random()<.5)awn.push([x,z+sz*(d/2+1.1),0,pick(['#e63946','#2a9d8f','#ffd166','#3a86ff','#f77f00'])]);else awn.push([x+sx*(w/2+1.1),z,1,pick(['#e63946','#2a9d8f','#ffd166','#3a86ff','#f77f00'])]);}}
    if(Math.random()<.6)for(const [sx,sz] of [[0,1],[0,-1],[1,0],[-1,0]])for(const o of [-12,12])treeP.push([cx+(sx?sx*26:o),cz+(sz?sz*26:o),rnd(0.6,0.85)]);}
  lists.forEach((L2,st)=>HC.forEach((h,hi)=>{const L=L2[hi];if(!L.length)return;const im=new THREE.InstancedMesh(bGeo(20,h,20),BMATS[st],L.length);
    L.forEach((p,n)=>{mt.compose(pos.set(p[0],0.25,p[1]),q.set(0,0,0,1),sc.set(p[2]/20,1,p[3]/20));im.setMatrixAt(n,mt);im.setColorAt(n,col.set(p[4]));});im.castShadow=im.receiveShadow=true;scene.add(im);}));
  // houses
  if(houses.length){const hb=new THREE.InstancedMesh(bGeo(10,6,10),BMATS[3],houses.length);const rf=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,4).rotateY(Math.PI/4).translate(0,0.5,0),new THREE.MeshLambertMaterial({color:'#fff'}),houses.length);
    const dr=new THREE.InstancedMesh(new THREE.BoxGeometry(1.4,2.4,0.2),M('#7a4b2a'),houses.length*4);let dn=0;
    houses.forEach((p,n)=>{const [x,z,w,hh,c,rc]=p;mt.compose(pos.set(x,0.3,z),q.set(0,0,0,1),sc.set(w/10,hh/6,w/10));hb.setMatrixAt(n,mt);hb.setColorAt(n,col.set(c));
      mt.compose(pos.set(x,0.3+hh,z),q.set(0,0,0,1),sc.set(w*0.78,w*0.38,w*0.78));rf.setMatrixAt(n,mt);rf.setColorAt(n,col.set(rc));
      for(const [sx,sz] of [[0,1],[0,-1]]){mt.makeTranslation(x,1.5,z+sz*(w/2+0.1));dr.setMatrixAt(dn++,mt);}});
    dr.count=dn;hb.castShadow=rf.castShadow=hb.receiveShadow=true;scene.add(hb,rf,dr);}
  // awnings, rooftop stuff
  if(awn.length){const aw=new THREE.InstancedMesh(new THREE.BoxGeometry(1,0.25,1),new THREE.MeshLambertMaterial({color:'#fff'}),awn.length);awn.forEach((a,n)=>{mt.compose(pos.set(a[0],3.6,a[1]),q.set(0,0,0,1),sc.set(a[2]?2.2:10,1,a[2]?10:2.2));aw.setMatrixAt(n,mt);aw.setColorAt(n,col.set(a[3]));});aw.castShadow=true;scene.add(aw);}
  const ac=new THREE.InstancedMesh(new THREE.BoxGeometry(2.4,1.4,2),M('#adb5bd'),acs.length);acs.forEach((a,n)=>{mt.makeTranslation(a[0],a[1]+0.25+0.7,a[2]);ac.setMatrixAt(n,mt);});ac.castShadow=true;scene.add(ac);
  const tk=new THREE.InstancedMesh(new THREE.CylinderGeometry(1.4,1.4,3,10),M('#8d6e63'),tanks.length);tanks.forEach((a,n)=>{mt.makeTranslation(a[0],a[1]+0.25+2.5,a[2]);tk.setMatrixAt(n,mt);});tk.castShadow=true;scene.add(tk);
  // lamps
  const lp=new THREE.InstancedMesh(mergeG([new THREE.CylinderGeometry(0.1,0.16,6.2,8).translate(0,3.1,0),new THREE.CylinderGeometry(0.22,0.26,0.4,8).translate(0,0.2,0),new THREE.BoxGeometry(0.08,0.08,1.0).translate(0,6.15,0.45)]),M('#3d405b'),lamps.length);const lh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.5,0.22,0.7),new THREE.MeshBasicMaterial({color:'#fff3b0'}),lamps.length);
  lamps.forEach((l,n)=>{mt.makeTranslation(l[0],0.25,l[1]);lp.setMatrixAt(n,mt);mt.makeTranslation(l[0],6.28,l[1]+0.95);lh.setMatrixAt(n,mt);solidBox(l[0],l[1],0.35,0.35);});scene.add(lp,lh);
  // trees
  const tr=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3,0.4,2.4,6).translate(0,1.2,0),M('#8b5a2b'),treeP.length);
  const cr=new THREE.InstancedMesh(crownGeo(),new THREE.MeshLambertMaterial({color:'#fff'}),treeP.length);
  treeP.forEach((p,n)=>{mt.compose(pos.set(p[0],0.3,p[1]),q.set(0,0,0,1),sc.set(p[2],p[2],p[2]));tr.setMatrixAt(n,mt);cr.setMatrixAt(n,mt);cr.setColorAt(n,col.set(pick(['#2d9b4a','#38b000','#40916c','#52b788','#70a845'])));solidBox(p[0],p[1],0.7*p[2],0.7*p[2]);});tr.castShadow=cr.castShadow=true;scene.add(tr,cr);
  const lpk={x:bc(0),z:bc(3)};for(const [x,z] of [[-4,-3],[4,-3]]){const b=new THREE.Mesh(new THREE.CylinderGeometry(0.6,0.6,1.3,10),M('#38b000'));b.position.set(lpk.x+x,0.95,lpk.z+z);b.castShadow=true;scene.add(b);solidBox(lpk.x+x,lpk.z+z,1.2,1.2);}
  const ringG=new THREE.RingGeometry(1.1,1.5,24);ringG.rotateX(-Math.PI/2);
  SPEC.forEach(s=>{const r=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:'#ffd166',transparent:true,opacity:0.85}));r.position.set(s.door.x,0.3,s.door.z);scene.add(r);});
  mapBase=document.createElement('canvas');mapBase.width=mapBase.height=1200;const x=mapBase.getContext('2d');const O=600;
  for(let a=0;a<150;a++)for(let b=0;b<150;b++){const wx=a*8-O+4,wz=b*8-O+4;const k=hillAmt(wx,wz);if(k<0.05){x.fillStyle='#79b26a';}else{const y=groundY(wx,wz);x.fillStyle=`hsl(${115+y*0.6},${32+k*8}%,${Math.round(clamp(46-k*10+y*0.9,24,58))}%)`;}x.fillRect(a*8,b*8,8,8);}
  if(forestMap){x.fillStyle='#1b4332';for(const t of forestMap.pines)x.fillRect(t[0]+O-1.5,t[2]+O-1.5,3,3);x.fillStyle='#2d6a4f';for(const t of forestMap.oaks){x.beginPath();x.arc(t[0]+O,t[2]+O,2.4,0,7);x.fill();}}
  x.strokeStyle='#6b4f2a';x.lineWidth=9;x.lineJoin='round';for(const L of FROADS){x.beginPath();L.forEach((p,i2)=>i2?x.lineTo(p[0]+O,p[1]+O):x.moveTo(p[0]+O,p[1]+O));x.stroke();}
  x.strokeStyle='#d4b483';x.lineWidth=6;for(const L of FROADS){x.beginPath();L.forEach((p,i2)=>i2?x.lineTo(p[0]+O,p[1]+O):x.moveTo(p[0]+O,p[1]+O));x.stroke();}
  x.fillStyle='#7f5539';x.fillRect(CABIN.x+O-5,CABIN.z+O-4,10,8);
  x.fillStyle='#4a4e57';x.fillRect(O-H-10,O-H-10,2*H+20,2*H+20);
  for(let a=0;a<N;a++)for(let b=0;b<N;b++){const cx=bc(a)+O,cz=bc(b)+O;x.fillStyle=isPark(a,b)?'#6ab04c':'#bdbdb6';x.fillRect(cx-27,cz-27,54,54);}
  for(const f of footprints){x.fillStyle=f[4];x.fillRect(f[0]+O-f[2]/2,f[1]+O-f[3]/2,f[2],f[3]);x.strokeStyle='#0003';x.strokeRect(f[0]+O-f[2]/2,f[1]+O-f[3]/2,f[2],f[3]);}
  x.fillStyle='#a47148';x.fillRect(O+H+17,0,14,1200);x.fillStyle='#2f9bd6';x.fillRect(O+H+31,0,600,1200);
  buildInteriors();buildStreetProps();
}

// ---------- INTERIORS ----------
const INT={},intRects=[];
const IDEF={home:{floor:'wood',wall:'#fde2c8'},pizza:{floor:'check',wall:'#fff1e0'},shop1:{floor:'tile',wall:'#e0fbfc'},shop2:{floor:'tile',wall:'#fff3c4'},shop3:{floor:'tile',wall:'#d8f3dc'},guns:{floor:'dark',wall:'#7f5539'},clothes:{floor:'tile',wall:'#ffc8dd'},bar:{floor:'dark',wall:'#52796f'},hosp:{floor:'tile',wall:'#e9f5ff'}};
function buildInteriors(){
  const FT={wood:tex(64,64,(x)=>{x.fillStyle='#c8a27a';x.fillRect(0,0,64,64);x.fillStyle='#b08560';for(let i=0;i<4;i++){x.fillRect(0,i*16,64,1);x.fillRect((i*23)%64,i*16,1,16);}},[5,4]),
    check:tex(64,64,(x)=>{x.fillStyle='#fff';x.fillRect(0,0,64,64);x.fillStyle='#e63946';x.fillRect(0,0,32,32);x.fillRect(32,32,32,32);},[11,8]),
    tile:tex(64,64,(x)=>{x.fillStyle='#f1f3f5';x.fillRect(0,0,64,64);x.fillStyle='#ced4da';x.fillRect(0,0,64,2);x.fillRect(0,0,2,64);},[11,8]),
    dark:tex(64,64,(x)=>{x.fillStyle='#5e4b3c';x.fillRect(0,0,64,64);x.fillStyle='#4a3b2f';for(let i=0;i<4;i++){x.fillRect(0,i*16,64,1);x.fillRect((i*29)%64,i*16,1,16);}},[5,4])};
  Object.keys(IDEF).forEach((id,k)=>{const ox=2000+k*60,oz=0,W=22,D=16,Hh=5;const df=IDEF[id];const o=new V3(ox,0,oz);
    const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(ox+x,y,oz+z);scene.add(m);return m;};
    const box=(x,z,w,h,d,c,y0,solid)=>{const m=add(new THREE.BoxGeometry(w,h,d),M(c),x,(y0||0)+h/2,z);m.castShadow=false;m.receiveShadow=true;if(solid!==false)intRects.push({x0:ox+x-w/2,z0:oz+z-d/2,x1:ox+x+w/2,z1:oz+z+d/2});return m;};
    const fl=add(new THREE.PlaneGeometry(W,D),new THREE.MeshLambertMaterial({map:FT[df.floor]}),0,0.01,0);fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;
    const cl=add(new THREE.PlaneGeometry(W,D),new THREE.MeshBasicMaterial({color:'#e9e4da'}),0,Hh,0);cl.rotation.x=Math.PI/2;
    box(0,-D/2-0.5,W+2,Hh,1,df.wall);box(-W/2-0.5,0,1,Hh,D+2,df.wall);box(W/2+0.5,0,1,Hh,D+2,df.wall);
    box(-(W/4+0.9),D/2+0.5,W/2-1.8,Hh,1,df.wall);box(W/4+0.9,D/2+0.5,W/2-1.8,Hh,1,df.wall);box(0,D/2+0.5,3.6,Hh-3.4,1,df.wall,3.4,false);
    const ex=add(new THREE.PlaneGeometry(3.4,3.4),new THREE.MeshBasicMaterial({color:'#cfeeff'}),0,1.7,D/2+0.9);ex.rotation.y=Math.PI;
    intRects.push({x0:ox-1.8,z0:oz+D/2+1.2,x1:ox+1.8,z1:oz+D/2+2});
    const mat=add(new THREE.PlaneGeometry(3,1.6),M('#e63946'),0,0.02,D/2-1);mat.rotation.x=-Math.PI/2;
    const I={id,o,exit:new V3(ox,0,oz+D/2-1.2),spot:null,clerk:null};
    const clerk=(look,x,z)=>{const p=addPerson('clerk',look,ox+x,oz+z);p.g.rotation.y=0;p.keep=true;p.home=new V3(ox+x,0,oz+z);I.clerk=p;return p;};
    const counter=(x,z,w,c)=>{box(x,z,w,1.1,1.2,c||'#b5835a');box(x,z,w+0.2,0.1,1.4,'#6f4e37',1.1,false);};
    if(id==='home'){box(-8,-5,3.2,0.7,5,'#457b9d');box(-8,-7.1,3,0.6,0.8,'#fff',0.7,false);box(-8,-7.6,3.4,1.6,0.3,'#7a4b2a');box(6,-6.8,5,1,1.6,'#e63946');box(6,-7.6,5,2,0.4,'#c1121f');
      box(6,-2.2,3.2,1.6,0.25,'#111',0.7,false);box(6,-2.2,3.6,0.7,0.8,'#7a4b2a');box(0,0,2.6,0.8,1.6,'#b08560');const r=add(new THREE.PlaneGeometry(6,4),M('#e9c46a'),0,0.03,0);r.rotation.x=-Math.PI/2;box(-9.5,5,1,1.6,1,'#2d6a4f');box(9,3,2,2,1,'#adb5bd');
      I.spot=new V3(ox-6,0,oz-4);I.spotLabel='F — кровать: сохраниться и поспать';}
    if(id==='pizza'){counter(0,-3,10);box(-6,-7.2,4,3,1.4,'#9c3d2e');box(-6,-6.45,2,1,0.1,'#2b1b10',0.8,false);box(-6,-6.42,1.6,0.6,0.05,'#ff7b00',0.9,false);box(5,-7.4,5,2.4,0.8,'#adb5bd');
      for(const x of [-6,0,6]){box(x,3.5,1.8,0.8,1.8,'#fff');box(x,3.5,1.9,0.05,1.9,'#e63946',0.8,false);box(x-1.6,3.5,0.7,0.5,0.7,'#264653');box(x+1.6,3.5,0.7,0.5,0.7,'#264653');}
      clerk(NPC.pepe,0,-4.6);I.spot=new V3(ox,0,oz-1.8);}
    if(id.startsWith('shop')){counter(5,-4,6);box(5,-4,1.2,0.6,0.8,'#343a40',1.1,false);box(-6,-7.4,9,2.6,0.8,'#a8dadc');
      const prod=[];for(const sx of [-8,-4.5,-1]){box(sx,0.5,1.2,2.2,6,'#adb5bd');for(let y=0;y<3;y++)for(let z=-2.5;z<=2.5;z+=0.8)prod.push([sx,0.5+y*0.7,z+0.5]);}
      const im=new THREE.InstancedMesh(new THREE.BoxGeometry(1.3,0.5,0.6),new THREE.MeshLambertMaterial({color:'#fff'}),prod.length);const m4=new THREE.Matrix4(),c4=new THREE.Color();prod.forEach((p,n)=>{m4.makeTranslation(ox+p[0],p[1]+0.3,oz+p[2]);im.setMatrixAt(n,m4);im.setColorAt(n,c4.set(pick(['#e63946','#ffd166','#06d6a0','#3a86ff','#f77f00','#ff8fab','#fff'])));});scene.add(im);
      clerk({shirt:'#06d6a0',pants:'#22223b',skin:'#ffdbac',hair:'#e8c37a'},5,-5.4);I.spot=new V3(ox+5,0,oz-2.6);}
    if(id==='guns'){counter(0,-4,10,'#6f4e37');for(let i=-3;i<=3;i++){box(i*2.6,-7.85,2.2,0.25,0.2,'#222',2.2+(i%2)*0.6,false);box(i*2.6,-7.85,0.5,0.4,0.2,'#5e3b1f',1.9+(i%2)*0.6,false);}
      box(-8,4,3,1,3,'#3d405b');box(8,4,3,1,3,'#3d405b');const t=add(new THREE.PlaneGeometry(8,2.4),new THREE.MeshBasicMaterial({map:textTex('ТОЛЬКО БЕЗ ГЛУПОСТЕЙ','#3d2b1f','#ffd166')}),0,3.8,-7.95);
      clerk(NPC.pit,0,-5.4);I.spot=new V3(ox,0,oz-2.7);}
    if(id==='clothes'){counter(-5,-4.5,4,'#fff');for(const z of [-1,3])for(const x of [-6,0,6]){box(x,z,4,0.1,0.1,'#999',2,false);box(x-1.9,z,0.1,2,0.1,'#999',0,false);box(x+1.9,z,0.1,2,0.1,'#999',0,false);intRects.push({x0:ox+x-2,z0:oz+z-0.4,x1:ox+x+2,z1:oz+z+0.4});
        for(let s=-1.5;s<=1.5;s+=0.6)box(x+s,z,0.45,0.9,0.6,pick(OUTFITS).shirt,1.1,false);}
      box(-10.9,1,0.1,3,2.4,'#cfe8ff',0.5,false);box(7,-6,4,3,3,'#c9184a');clerk({shirt:'#ff8fab',pants:'#fff',skin:'#c68642',hair:'#111',hat:'#ff8fab'},-5,-5.8);I.spot=new V3(ox-5,0,oz-3.3);}
    if(id==='bar'){counter(0,-4,12,'#4a2c1a');for(let y=0;y<3;y++)box(0,-7.6,12,0.1,0.6,'#3d2b1f',1.2+y*0.9,false);
      const bt=[];for(let y=0;y<3;y++)for(let x=-5.5;x<=5.5;x+=0.7)bt.push([x,1.3+y*0.9]);const im=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15,0.15,0.6,6),new THREE.MeshLambertMaterial({color:'#fff'}),bt.length);const m4=new THREE.Matrix4(),c4=new THREE.Color();bt.forEach((b,n)=>{m4.makeTranslation(ox+b[0],b[1]+0.3,oz-7.6);im.setMatrixAt(n,m4);im.setColorAt(n,c4.set(pick(['#2a9d8f','#e9c46a','#e76f51','#8ecae6','#90be6d'])));});scene.add(im);
      for(const x of [-4.5,-2.5,2.5,4.5])box(x,-2.6,0.7,0.8,0.7,'#d00000');for(const [x,z] of [[-6,3],[6,3]]){box(x,z,2,0.9,2,'#6f4e37');}
      const sg=add(new THREE.PlaneGeometry(6,1.5),new THREE.MeshBasicMaterial({map:textTex('КАКТУС','#1b4332','#95d5b2')}),0,4,-7.95);
      clerk({shirt:'#1b4332',pants:'#111',skin:'#8d5524',hair:'#111',hat:'#95d5b2'},0,-5.4);I.spot=new V3(ox,0,oz-2.6);}
    if(id==='hosp'){counter(0,-3.2,8,'#fff');for(const [x,z] of [[-8,-5],[-8,0],[8,-5],[8,0]]){box(x,z,2.4,0.8,4,'#ade8f4');box(x,z-1.6,2.2,0.3,0.6,'#fff',0.8,false);}
      clerk({shirt:'#fff',pants:'#caf0f8',skin:'#f1c27d',hair:'#777'},0,-4.6);I.spot=new V3(ox,0,oz-1.9);}
    I.clerk&&(I.clerk.g.rotation.y=0);INT[id]=I;});}

function mergeG(list){let n=0;const ps=[],ns=[];for(const g0 of list){const g=g0.index?g0.toNonIndexed():g0;g.computeVertexNormals();ps.push(g.attributes.position.array);ns.push(g.attributes.normal.array);n+=g.attributes.position.count;}
  const P=new Float32Array(n*3),Nn=new Float32Array(n*3);let o=0;for(let k=0;k<ps.length;k++){P.set(ps[k],o);Nn.set(ns[k],o);o+=ps[k].length;}const r=new THREE.BufferGeometry();r.setAttribute('position',new THREE.BufferAttribute(P,3));r.setAttribute('normal',new THREE.BufferAttribute(Nn,3));return r;}
function crownGeo(){return mergeG([new THREE.IcosahedronGeometry(1.7,1).translate(0,3.9,0),new THREE.IcosahedronGeometry(1.3,1).translate(.9,3.3,.3),new THREE.IcosahedronGeometry(1.25,1).translate(-.8,3.4,-.4),new THREE.IcosahedronGeometry(1.1,1).translate(.1,4.9,.2)]);}
function buildTerrain(grassT){const W0=-640,W1=320,D0=-640,D1=640,S=8;const nx=(W1-W0)/S,nz=(D1-D0)/S;
  const geo=new THREE.PlaneGeometry(W1-W0,D1-D0,nx,nz).rotateX(-Math.PI/2).translate((W0+W1)/2,0,(D0+D1)/2);
  const p=geo.attributes.position,cols=new Float32Array(p.count*3),c=new THREE.Color(),c1=new THREE.Color('#ffffff'),c2=new THREE.Color('#7f9f6a'),c3=new THREE.Color('#c9b48a');
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);const k=hillAmt(x,z);const y=k?groundY(x,z):-0.06;p.setY(i,y);c.copy(c1).lerp(c2,k*0.6);if(k>0.2&&distRoad(x,z)<6)c.copy(c3);cols[i*3]=c.r;cols[i*3+1]=c.g;cols[i*3+2]=c.b;}
  geo.setAttribute('color',new THREE.BufferAttribute(cols,3));geo.computeVertexNormals();
  const gt=grassT.clone();gt.needsUpdate=true;gt.repeat.set((W1-W0)/10,(D1-D0)/10);
  const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:gt,vertexColors:true}));m.receiveShadow=true;scene.add(m);
  // dirt roads that follow the hills
  const dirtT=tex(64,64,(x)=>{x.fillStyle='#a9875a';x.fillRect(0,0,64,64);for(let i=0;i<300;i++){x.fillStyle=Math.random()<.5?'#97764c':'#bc9a6b';x.fillRect(Math.random()*64,Math.random()*64,2,2);}});
  const pos=[],uv=[],idx=[];let base=0;
  for(const L of FROADS)for(let s2=0;s2<L.length-1;s2++){const [ax,az]=L[s2],[bx,bz]=L[s2+1];const len=Math.hypot(bx-ax,bz-az),n=Math.ceil(len/4);const dx=(bx-ax)/len,dz=(bz-az)/len,rx=-dz*4.5,rz=dx*4.5;
    for(let k=0;k<=n;k++){const t=k/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t;for(const sd of [-1,1]){const X=x+rx*sd,Z=z+rz*sd;pos.push(X,groundY(X,Z)+0.08,Z);uv.push(sd<0?0:1,t*len/8);}
      if(k<n){const a=base+k*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}}base+=(n+1)*2;}
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));rg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));rg.setIndex(idx);rg.computeVertexNormals();
  const rm=new THREE.Mesh(rg,new THREE.MeshLambertMaterial({map:dirtT,side:THREE.DoubleSide}));rm.receiveShadow=true;scene.add(rm);
  // forest
  const pines=[],oaks=[],rocks=[];
  for(let k=0;k<5200&&pines.length+oaks.length<1500;k++){const x=rnd(XMIN-60,260),z=rnd(-ZLIM-60,ZLIM+60);const a=hillAmt(x,z);if(a<0.25||Math.random()>a)continue;if(distRoad(x,z)<8)continue;if(Math.hypot(x-CABIN.x,z-CABIN.z)<30)continue;
    const y=groundY(x,z),s3=rnd(0.8,1.5);(Math.random()<0.75?pines:oaks).push([x,y,z,s3]);if(x>XMIN&&x<LIM&&Math.abs(z)<ZLIM)solidBox(x,z,0.7*s3,0.7*s3);}
  for(let k=0;k<160;k++){const x=rnd(XMIN,200),z=rnd(-ZLIM,ZLIM);if(hillAmt(x,z)<0.5||distRoad(x,z)<8)continue;rocks.push([x,groundY(x,z),z,rnd(0.6,2.2)]);}
  const mt=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new V3(),ps=new V3(),col=new THREE.Color();
  const pineG=mergeG([new THREE.CylinderGeometry(.22,.3,2,6).translate(0,1,0),new THREE.ConeGeometry(2.2,3.2,8).translate(0,3,0),new THREE.ConeGeometry(1.7,2.8,8).translate(0,4.6,0),new THREE.ConeGeometry(1.1,2.4,8).translate(0,6.1,0)]);
  const pi=new THREE.InstancedMesh(pineG,new THREE.MeshLambertMaterial({color:'#fff'}),pines.length);
  pines.forEach((t,n)=>{mt.compose(ps.set(t[0],t[1]-0.2,t[2]),q.setFromAxisAngle(new V3(0,1,0),Math.random()*6),sc.set(t[3],t[3]*rnd(0.9,1.3),t[3]));pi.setMatrixAt(n,mt);pi.setColorAt(n,col.set(pick(['#2d6a4f','#1b4332','#40916c','#3a5a40'])));});
  pi.castShadow=true;scene.add(pi);
  const tr=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3,0.4,2.4,6).translate(0,1.2,0),M('#6f4518'),oaks.length),cr=new THREE.InstancedMesh(crownGeo(),new THREE.MeshLambertMaterial({color:'#fff'}),oaks.length);
  oaks.forEach((t,n)=>{mt.compose(ps.set(t[0],t[1]-0.1,t[2]),q.set(0,0,0,1),sc.set(t[3],t[3],t[3]));tr.setMatrixAt(n,mt);cr.setMatrixAt(n,mt);cr.setColorAt(n,col.set(pick(['#52b788','#40916c','#74c69d','#588157'])));});
  tr.castShadow=cr.castShadow=true;scene.add(tr,cr);
  const rk=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),M('#8d8d8d'),rocks.length);rocks.forEach((r,n)=>{mt.compose(ps.set(r[0],r[1]+r[3]*0.3,r[2]),q.setFromAxisAngle(new V3(0.3,1,0.2).normalize(),Math.random()*6),sc.set(r[3],r[3]*0.7,r[3]*1.1));rk.setMatrixAt(n,mt);solidBox(r[0],r[2],r[3]*1.6,r[3]*1.6);});scene.add(rk);
  // hunter's cabin (Toad's hideout)
  const cy=groundY(CABIN.x,CABIN.z);const cab=new THREE.Group();cab.position.set(CABIN.x,cy,CABIN.z);
  const lg=new THREE.Mesh(new THREE.BoxGeometry(9,4,7),M('#7f5539'));lg.position.y=2;lg.castShadow=true;cab.add(lg);
  const rf=new THREE.Mesh(new THREE.ConeGeometry(6.6,3,4).rotateY(Math.PI/4).scale(1,1,0.8),M('#5c3d2e'));rf.position.y=5.5;cab.add(rf);
  const dr=new THREE.Mesh(new THREE.BoxGeometry(1.4,2.4,0.1),M('#432818'));dr.position.set(0,1.2,3.55);cab.add(dr);scene.add(cab);solidBox(CABIN.x,CABIN.z,9,7);
  forestMap={pines,oaks};}
let forestMap=null;
// ---- street life: traffic lights, bus stops, hydrants, bins ----
let tlHead=null,tlAxis=[],tlPhase=-1;
function lightState(axis){const t=now%20;const g=axis===0?t<8:(t>=10&&t<18),y=axis===0?(t>=8&&t<10):t>=18;return g?'g':y?'y':'r';}
function redAhead(c){if(c.phase!=='seg'||!c.to||!c.from)return false;const axis=c.from[0]!==c.to[0]?0:1;const st=lightState(axis);if(st==='g')return false;const d=d2(c.g.position,nodeP(c.to));return d>10.5&&d<(st==='y'?15:20);}
function buildStreetProps(){const mt=new THREE.Matrix4(),pos=[],ax=[];
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++)for(const [sx,sz] of CORN){const x=R(i)+sx*8.7,z=R(j)+sz*11.2;if(Math.abs(x)>H+6||Math.abs(z)>H+6)continue;pos.push([x,z,sx,sz]);ax.push(sx*sz>0?0:1);solidBox(x,z,0.3,0.3);}
  const pole=new THREE.InstancedMesh(new THREE.CylinderGeometry(.08,.1,3.4,6).translate(0,1.7,0),M('#2b2d42'),pos.length),box2=new THREE.InstancedMesh(new THREE.BoxGeometry(.34,.9,.34),M('#16161d'),pos.length);
  tlHead=new THREE.InstancedMesh(new THREE.SphereGeometry(.15,8,6),new THREE.MeshBasicMaterial({color:'#fff'}),pos.length);
  pos.forEach((p,n)=>{mt.makeTranslation(p[0],0,p[1]);pole.setMatrixAt(n,mt);mt.makeTranslation(p[0],3.75,p[1]);box2.setMatrixAt(n,mt);mt.makeTranslation(p[0]-p[2]*0.18,3.75,p[1]-p[3]*0.18);tlHead.setMatrixAt(n,mt);tlHead.setColorAt(n,new THREE.Color('#38b000'));});
  scene.add(pole,box2,tlHead);tlAxis=ax;
  // bus stops
  const stops=[];for(let k=0;k<40&&stops.length<12;k++){const i=rint(1,N-2),j=rint(1,N-2);if(isPark(i,j)||specAt(i,j))continue;const sx=pick([-1,1]);const x=bc(i)+sx*24.4,z=bc(j)+6;if(stops.some(q=>Math.hypot(q[0]-x,q[1]-z)<30))continue;stops.push([x,z,sx]);}
  for(const [x,z,sx] of stops){const g=new THREE.Group();g.position.set(x,0,z);
    const rf=new THREE.Mesh(new THREE.BoxGeometry(1.8,.12,4.2),M('#2a9d8f'));rf.position.y=2.5;g.add(rf);const bk=new THREE.Mesh(new THREE.BoxGeometry(.08,2.2,4),glassM);bk.position.set(-sx*0.8,1.3,0);g.add(bk);
    for(const zz of [-2,2]){const p=new THREE.Mesh(new THREE.BoxGeometry(.1,2.5,.1),M('#555'));p.position.set(-sx*0.8,1.25,zz);g.add(p);}
    const bn=new THREE.Mesh(new THREE.BoxGeometry(.5,.12,3),M('#7f5539'));bn.position.set(-sx*0.45,.55,0);g.add(bn);
    const sg=new THREE.Mesh(new THREE.BoxGeometry(.05,.5,.9),new THREE.MeshBasicMaterial({map:textTex('АВТОБУС','#2a9d8f','#fff')}));sg.position.set(sx*0.85,2.1,-1.9);sg.rotation.y=Math.PI/2*sx;g.add(sg);scene.add(g);solidBox(x-sx*0.6,z,0.8,4.2);}
  // hydrants and bins
  const hy=[],bi=[];for(let i=0;i<N;i++)for(let j=0;j<N;j++){if(isPark(i,j))continue;for(const [sx,sz] of CORN){if(Math.random()<0.35){const x=bc(i)+sx*25.6,z=bc(j)+sz*5;if(!stops.some(q=>Math.hypot(q[0]-x,q[1]-z)<4))hy.push([x,z]);}
    if(Math.random()<0.3){const x=bc(i)+sx*5,z=bc(j)+sz*25.6;bi.push([x,z]);}}}
  const hm=new THREE.InstancedMesh(mergeG([new THREE.CylinderGeometry(.17,.2,.7,8).translate(0,.35,0),new THREE.SphereGeometry(.17,8,6).translate(0,.72,0),new THREE.CylinderGeometry(.07,.07,.5,6).rotateZ(Math.PI/2).translate(0,.5,0)]),M('#d62828'),hy.length);
  hy.forEach((p,n)=>{mt.makeTranslation(p[0],0,p[1]);hm.setMatrixAt(n,mt);solidBox(p[0],p[1],0.4,0.4);});
  const bm=new THREE.InstancedMesh(new THREE.BoxGeometry(.6,.9,.6).translate(0,.45,0),M('#2d6a4f'),bi.length);bi.forEach((p,n)=>{mt.makeTranslation(p[0],0,p[1]);bm.setMatrixAt(n,mt);solidBox(p[0],p[1],0.6,0.6);});
  scene.add(hm,bm);}
function updLights(){const t=Math.floor(now%20);const ph=t<8?0:t<10?1:t<18?2:3;if(ph===tlPhase||!tlHead)return;tlPhase=ph;const C={g:new THREE.Color('#38ff5a'),y:new THREE.Color('#ffd60a'),r:new THREE.Color('#ff2d2d')};
  for(let n=0;n<tlAxis.length;n++)tlHead.setColorAt(n,C[lightState(tlAxis[n])]);tlHead.instanceColor.needsUpdate=true;}
function curbSpot(min,max){for(let k=0;k<40;k++){const i=rint(0,N),j=rint(0,N-1);const alongZ=Math.random()<.5;const t=rnd(0.25,0.75),sd=pick([-1,1]);
    const x=alongZ?R(i)+sd*6.4:R(j)+ (R(j+1)-R(j))*t, z=alongZ?R(j)+(R(j+1)-R(j))*t:R(i)+sd*6.4;const p=new V3(x,0,z);const d=d2(p,WP);if(d<min||d>max)continue;if(cars.some(c=>d2(c.g.position,p)<7))continue;
    return {p,h:alongZ?(Math.random()<.5?0:Math.PI):(Math.random()<.5?Math.PI/2:-Math.PI/2)};}return null;}
function spawnParked(min,max){const s2=curbSpot(min,max);if(!s2)return null;const c=addCar(pick(['sedan','sedan','taxi','sport','pickup','van','truck']),null,s2.p.x,s2.p.z,s2.h,'parked');c.curb=true;return c;}
// ---------- HUMANS ----------
const G={thigh:new THREE.CylinderGeometry(.145,.12,.46,8).translate(0,-.23,0),shin:new THREE.CylinderGeometry(.12,.1,.44,8).translate(0,-.22,0),knee:new THREE.SphereGeometry(.12,8,6),shoe:new THREE.BoxGeometry(.2,.13,.34),hip:new THREE.CylinderGeometry(.3,.3,.26,10).scale(1,1,.62),
 body:new THREE.CylinderGeometry(.36,.29,.7,12).scale(1,1,.6),shoulder:new THREE.SphereGeometry(.13,8,6),upper:new THREE.CylinderGeometry(.1,.09,.36,8).translate(0,-.18,0),fore:new THREE.CylinderGeometry(.088,.078,.32,8).translate(0,-.16,0),elbow:new THREE.SphereGeometry(.09,8,6),hand:new THREE.SphereGeometry(.095,8,6),
 neck:new THREE.CylinderGeometry(.09,.1,.16,8),head:new THREE.SphereGeometry(.25,14,12).scale(.95,1.08,1),hair:new THREE.SphereGeometry(.265,14,8,0,Math.PI*2,0,Math.PI*.52).scale(.97,1.1,1.02),
 eye:new THREE.SphereGeometry(.035,6,5),nose:new THREE.ConeGeometry(.04,.1,6).rotateX(Math.PI/2),cap:new THREE.SphereGeometry(.275,12,6,0,Math.PI*2,0,Math.PI*.5),brim:new THREE.BoxGeometry(.46,.04,.26),gun:new THREE.BoxGeometry(.09,.4,.16)};
function makeHuman(o){const g=new THREE.Group();g.rotation.order='YXZ';const root=new THREE.Group();g.add(root);
  const add=(geo,mat,x,y,z,par)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;(par||root).add(m);return m;};
  const piv=(x,y,par)=>{const p=new THREE.Group();p.position.set(x,y,0);(par||root).add(p);return p;};
  const skin=M(o.skin||'#f1c27d'),pm=M(o.pants),sm=M(o.shirt);
  const legL=piv(-.15,.9),legR=piv(.15,.9),kneeL=piv(0,-.46,legL),kneeR=piv(0,-.46,legR);
  const lL=add(G.thigh,pm,0,0,0,legL),lR=add(G.thigh,pm,0,0,0,legR);
  const sL2=add(G.shin,pm,0,0,0,kneeL),sR2=add(G.shin,pm,0,0,0,kneeR),kL=add(G.knee,pm,0,0,0,kneeL),kR=add(G.knee,pm,0,0,0,kneeR);
  for(const p of [kneeL,kneeR])add(G.shoe,M('#2b2118'),0,-.38,.06,p);
  const torso=piv(0,0);
  const hip=add(G.hip,pm,0,.98,0);
  const body=add(G.body,sm,0,1.34,0,torso);
  const armL=piv(-.43,1.6,torso),armR=piv(.43,1.6,torso),elbL=piv(0,-.36,armL),elbR=piv(0,-.36,armR);
  const sL=add(G.shoulder,sm,0,-.02,0,armL),sR=add(G.shoulder,sm,0,-.02,0,armR);
  const aL=add(G.upper,sm,0,0,0,armL),aR=add(G.upper,sm,0,0,0,armR),fL=add(G.fore,sm,0,0,0,elbL),fR=add(G.fore,sm,0,0,0,elbR),eL=add(G.elbow,sm,0,0,0,elbL),eR=add(G.elbow,sm,0,0,0,elbR);
  add(G.hand,skin,0,-.35,0,elbL);add(G.hand,skin,0,-.35,0,elbR);
  const headG=piv(0,1.75,torso);
  add(G.neck,skin,0,0,0,headG);add(G.head,skin,0,.23,0,headG);
  add(G.eye,M('#111'),-.09,.27,.225,headG);add(G.eye,M('#111'),.09,.27,.225,headG);add(G.nose,skin,0,.2,.26,headG);
  const hair=add(G.hair,M(o.hair||'#3b2a1a'),0,.25,-.01,headG);
  const cap=add(G.cap,M(o.hat||'#000'),0,.29,0,headG),brim=add(G.brim,M(o.hat||'#000'),0,.33,.3,headG);cap.visible=brim.visible=!!o.hat;hair.visible=!o.hat;
  const gun=add(G.gun,M('#1b1b1b'),0,-.38,.08,elbR);gun.visible=false;
  g.userData={root,torso,headG,legL,legR,kneeL,kneeR,armL,armR,elbL,elbR,gun,parts:{lL,lR,body,aL,aR,cap,brim,hip,sL,sR,hair,sL2,sR2,kL,kR,fL,fR,eL,eR}};return g;}
function dress(g,o){const p=g.userData.parts;p.lL.material=p.lR.material=p.hip.material=p.sL2.material=p.sR2.material=p.kL.material=p.kR.material=M(o.pants);p.body.material=p.aL.material=p.aR.material=p.sL.material=p.sR.material=p.fL.material=p.fR.material=p.eL.material=p.eR.material=M(o.shirt);p.cap.visible=p.brim.visible=!!o.hat;p.hair.visible=!o.hat;if(o.hat)p.cap.material=p.brim.material=M(o.hat);}
function animHuman(g,spd,t,aim,talk){const u=g.userData;const s=Math.min(spd/3.8,1.25),run=spd>4.6;const ph=t*(run?10.5:7.2);const sn=Math.sin(ph),cs=Math.cos(ph);
  const sw=(run?0.95:0.62)*s;u.legL.rotation.x=sn*sw;u.legR.rotation.x=-sn*sw;
  const kb=run?1.35:0.75;u.kneeL.rotation.x=0.05+s*kb*Math.max(0,cs)*(run?1:0.9)+(run?0.25*s:0);u.kneeR.rotation.x=0.05+s*kb*Math.max(0,-cs)*(run?1:0.9)+(run?0.25*s:0);
  const breathe=Math.sin(t*2.2)*0.012;
  u.root.position.y=s>0.05?Math.abs(cs)*(run?0.09:0.045)*Math.min(1,s)-0.02*s:breathe;u.root.rotation.x=run?0.16*s:0.04*s;
  u.torso.rotation.y=sn*0.12*s;u.torso.rotation.z=s<0.05?Math.sin(t*1.1)*0.015:0;
  u.headG.rotation.x=talk?Math.sin(t*8)*0.09:(s<0.05?Math.sin(t*0.7)*0.04:0);u.headG.rotation.y=talk?Math.sin(t*2.3)*0.15:-u.torso.rotation.y*0.8;
  const ab=(run?0.9:0.55)*s;
  u.armL.rotation.x=talk?-0.6+Math.sin(t*9)*0.4:-sn*ab;u.armL.rotation.z=s<0.05?0.06:0.1;u.elbL.rotation.x=talk?-0.9:-(run?1.4:0.35)*Math.max(0.15,s)-(s<0.05?0.12:0);
  if(aim){u.armR.rotation.x=-Math.PI/2;u.armR.rotation.z=0;u.elbR.rotation.x=0;}
  else{u.armR.rotation.x=talk?-0.3+Math.sin(t*7)*0.3:sn*ab;u.armR.rotation.z=s<0.05?-0.06:-0.1;u.elbR.rotation.x=talk?-0.6:-(run?1.4:0.35)*Math.max(0.15,s)-(s<0.05?0.12:0);}}
function poseSit(g){const u=g.userData;u.legL.rotation.x=u.legR.rotation.x=-1.35;u.kneeL.rotation.x=u.kneeR.rotation.x=1.45;u.armL.rotation.x=u.armR.rotation.x=-1.0;u.elbL.rotation.x=u.elbR.rotation.x=-0.5;u.root.position.y=0;u.root.rotation.x=0.1;u.torso.rotation.y=0;}
function poseJump(g,vy){const u=g.userData;const k=vy>0?1:0.6;u.legL.rotation.x=-0.9*k;u.kneeL.rotation.x=1.5*k;u.legR.rotation.x=0.25;u.kneeR.rotation.x=1.0*k;u.armL.rotation.x=-2.3*k;u.armR.rotation.x=u.armR.rotation.x<-1.4?u.armR.rotation.x:-2.0*k;u.elbL.rotation.x=-0.3;u.root.position.y=0;}

const SKIN=['#f1c27d','#e0ac69','#c68642','#8d5524','#ffdbac'],HAIR=['#3b2a1a','#111','#a0522d','#e8c37a','#777','#e85d04'];
const SHIRT=['#ef476f','#118ab2','#06d6a0','#ffd166','#f78c6b','#8338ec','#3a86ff','#fb5607','#adb5bd','#fff','#2b9348'],PANTS=['#22223b','#4a4e69','#3d405b','#6b705c','#1d3557','#5e503f'];
const randLook=()=>({shirt:pick(SHIRT),pants:pick(PANTS),skin:pick(SKIN),hair:pick(HAIR),hat:Math.random()<0.25?pick(SHIRT):null});
const NPC={
 pepe:{shirt:'#fff',pants:'#e63946',skin:'#f1c27d',hair:'#111',hat:'#ffffff'},
 toad:{shirt:'#6a040f',pants:'#111',skin:'#90be6d',hair:'#90be6d',hat:'#111'},
 crow:{shirt:'#212529',pants:'#343a40',skin:'#e0ac69',hair:'#111',hat:'#d00000'},
 bingo:{shirt:'#38b000',pants:'#22223b',skin:'#c68642',hair:'#111',hat:'#004b23'},
 gena:{shirt:'#ffbe0b',pants:'#3a0ca3',skin:'#f1c27d',hair:'#6c584c',hat:null},thief:{shirt:'#111',pants:'#111',skin:'#e0ac69',hair:'#111',hat:'#ff006e'},racer:{shirt:'#ff006e',pants:'#111',skin:'#c68642',hair:'#111',hat:'#ff006e'},
 red:{shirt:'#70e000',pants:'#3d405b',skin:'#ffdbac',hair:'#e85d04'},
 den:{shirt:'#2b9348',pants:'#1d3557',skin:'#8d5524',hair:'#111'},
 pit:{shirt:'#6c757d',pants:'#343a40',skin:'#e0ac69',hair:'#bbb',hat:'#5e503f'},
 cop:{shirt:'#3a86ff',pants:'#1d3557',skin:'#e0ac69',hair:'#111',hat:'#1d3557'},
};
const OUTFITS=[
 {name:'форма курьера',shirt:'#e63946',pants:'#264653',hat:'#e63946',skin:'#f1c27d',hair:'#5a3825',price:0},
 {name:'синяя куртка',shirt:'#3a86ff',pants:'#22223b',hat:null,skin:'#f1c27d',hair:'#5a3825',price:150},
 {name:'зелёная толстовка',shirt:'#2a9d8f',pants:'#3d405b',hat:'#264653',skin:'#f1c27d',hair:'#5a3825',price:150},
 {name:'жёлтая футболка',shirt:'#ffd166',pants:'#577590',hat:null,skin:'#f1c27d',hair:'#5a3825',price:120},
 {name:'чёрный костюм',shirt:'#222',pants:'#111',hat:'#111',skin:'#f1c27d',hair:'#5a3825',price:400},
 {name:'розовая рубашка',shirt:'#ff8fab',pants:'#f1faee',hat:'#ff8fab',skin:'#f1c27d',hair:'#5a3825',price:200},
 {name:'спортивный костюм',shirt:'#f8f9fa',pants:'#1d3557',hat:'#e76f51',skin:'#f1c27d',hair:'#5a3825',price:250},
];

// ---------- PEOPLE ----------
const people=[];let uid=0;
function addPerson(kind,o,x,z){const g=makeHuman(o);g.position.set(x,0,z);scene.add(g);const p={kind,g,o,hp:100,max:100,t:Math.random()*9,state:'walk',timer:0,ko:false,id:++uid,spd:0,nextShot:0};people.push(p);return p;}
function removePerson(p){if(!p)return;scene.remove(p.g);if(p.icon)scene.remove(p.icon);const i=people.indexOf(p);if(i>=0)people.splice(i,1);}
function setIcon(p,tex){if(p.icon){scene.remove(p.icon);p.icon=null;}if(!tex)return;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthTest:false}));s.scale.set(0.8,0.8,0.8);s.renderOrder=9;p.icon=s;scene.add(s);}
function face(p,x,z){const g=p.g||p;g.rotation.y=Math.atan2(x-g.position.x,z-g.position.z);}
const CORN=[[1,1],[-1,1],[-1,-1],[1,-1]];
function cornerPt(bx,bz,ci){return new V3(bc(bx)+CORN[ci][0]*24.5,0,bc(bz)+CORN[ci][1]*24.5);}
function placePed(p,near){let bx,bz,tries=0;do{bx=rint(0,N-1);bz=rint(0,N-1);tries++;}while(near&&tries<40&&(Math.hypot(bc(bx)-near.x,bc(bz)-near.z)>150||Math.hypot(bc(bx)-near.x,bc(bz)-near.z)<45));
  p.bx=bx;p.bz=bz;p.ci=rint(0,3);p.dir=Math.random()<.5?1:-1;const c=cornerPt(bx,bz,p.ci);const n=cornerPt(bx,bz,(p.ci+p.dir+4)%4);const t=Math.random();p.g.position.set(c.x+(n.x-c.x)*t,0,c.z+(n.z-c.z)*t);p.ci=(p.ci+p.dir+4)%4;p.tgt=n;p.state='walk';p.ko=false;p.hp=p.max;p.g.rotation.x=0;p.g.position.y=0;p.g.visible=true;setIcon(p,null);p.walkSpd=rnd(1.2,1.8);}
function spawnPed(near){const p=addPerson('ped',randLook(),0,0);placePed(p,near);return p;}

// ---------- CARS ----------
const cars=[];
const CARCOL=[['#e63946','красный'],['#3a86ff','синий'],['#ffd166','жёлтый'],['#06d6a0','зелёный'],['#f8f9fa','белый'],['#2b2d42','чёрный'],['#ff8fab','розовый'],['#f77f00','оранжевый']];
const CT={sedan:{name:'седан',lat:24,rear:1.35,max:30,acc:15,turn:2.3,r:2.1,cs:[1.15,-1.15],hw:1.02,cruise:12},
 van:{name:'фургон',lat:18,rear:1.35,max:24,acc:11,turn:1.9,r:2.4,cs:[1.1,-1.1],hw:1.05,cruise:11},
 scooter:{name:'скутер',lat:22,rear:0.62,max:21,acc:16,turn:2.8,r:1.1,cs:[0.55,-0.55],hw:0.42,bike:1,cruise:11},
 police:{name:'полицейская машина',lat:24,rear:1.35,max:25,acc:12,turn:2.2,r:2.1,cs:[1.15,-1.15],hw:1.02,cruise:12},
 sport:{name:'спорткар',lat:30,rear:1.35,max:40,acc:24,turn:2.5,r:2.1,cs:[1.15,-1.15],hw:1.02,cruise:17},
 taxi:{name:'такси',lat:24,rear:1.35,max:31,acc:15,turn:2.3,r:2.1,cs:[1.15,-1.15],hw:1.02,cruise:13},
 pickup:{name:'пикап',lat:20,rear:1.5,max:27,acc:13,turn:2.0,r:2.3,cs:[1.25,-1.25],hw:1.05,cruise:12},
 truck:{name:'грузовик',lat:13,rear:2.5,max:19,acc:7,turn:1.5,r:3.6,cs:[2.6,0,-2.6],hw:1.25,cruise:9,big:1},
 bus:{name:'автобус',lat:12,rear:3.2,max:17,acc:6,turn:1.35,r:5,cs:[3.8,1.3,-1.3,-3.8],hw:1.3,cruise:8,big:1},
 moto:{name:'мотоцикл',lat:26,rear:0.7,max:36,acc:22,turn:3.0,r:1.1,cs:[0.6,-0.6],hw:0.42,bike:1,cruise:15}};
const TRAFFIC_MIX=[['sedan',30],['taxi',12],['sport',9],['van',10],['pickup',11],['truck',9],['bus',7],['moto',8]];
function pickType(){let r=Math.random()*TRAFFIC_MIX.reduce((a,b)=>a+b[1],0);for(const [t,w] of TRAFFIC_MIX){if((r-=w)<0)return t;}return 'sedan';}
function carPts(c){const h=c.heading,fx=Math.sin(h),fz=Math.cos(h),P=c.g.position;return c.T.cs.map(o=>({x:P.x+fx*o,z:P.z+fz*o}));}
function carHit(c){let hit=false;const P=c.g.position;for(const q of carPts(c)){const x0=q.x,z0=q.z;if(pushOut(q,c.T.hw)){hit=true;P.x+=q.x-x0;P.z+=q.z-z0;}}return hit;}
function nearCar(c,pos,r){return carPts(c).some(q=>Math.hypot(q.x-pos.x,q.z-pos.z)<c.T.hw+r);}
function extr(pts,w,bev){const sh=new THREE.Shape();sh.moveTo(pts[0][0],pts[0][1]);for(const p of pts.slice(1))sh.lineTo(p[0],p[1]);
  const b=bev||0;const geo=new THREE.ExtrudeGeometry(sh,{depth:w-2*b,bevelEnabled:b>0,bevelThickness:b,bevelSize:b,bevelSegments:2,curveSegments:4});geo.translate(0,0,-(w-2*b)/2);geo.rotateY(-Math.PI/2);return geo;}
const PM=new Map();function PMat(c){let m=PM.get(c);if(!m){m=new THREE.MeshPhongMaterial({color:c,shininess:70,specular:'#555'});PM.set(c,m);}return m;}
const glassM=new THREE.MeshPhongMaterial({color:'#24323f',shininess:120,specular:'#bbb'}),chromeM=new THREE.MeshPhongMaterial({color:'#d9dde2',shininess:100,specular:'#fff'}),tyreM=M('#1a1a1a'),trimM=M('#2a2a2e');
const headM=new THREE.MeshBasicMaterial({color:'#fff8d0'}),tailM=new THREE.MeshBasicMaterial({color:'#d00000'}),plateM=M('#f4f4f4');
const CG={sedanBody:extr([[-2.15,.32],[-2.22,.72],[-2.12,1.0],[-1.5,1.06],[1.15,1.04],[2.02,.9],[2.2,.62],[2.14,.32]],1.86,.06),
 sedanCab:extr([[-1.5,1.0],[-1.02,1.6],[.42,1.6],[1.15,1.0]],1.66,.04),
 vanBody:extr([[-2.3,.34],[-2.34,2.3],[1.15,2.3],[1.95,1.38],[2.3,1.18],[2.32,.34]],1.92,.06),
 vanGlass:extr([[1.2,2.2],[1.9,1.42],[1.97,1.47],[1.27,2.25]],1.78),
 tyre:new THREE.CylinderGeometry(.42,.42,.3,14).rotateZ(Math.PI/2),rim:new THREE.CylinderGeometry(.25,.25,.32,10).rotateZ(Math.PI/2),
 sTyre:new THREE.CylinderGeometry(.3,.3,.16,14).rotateZ(Math.PI/2),sRim:new THREE.CylinderGeometry(.17,.17,.18,8).rotateZ(Math.PI/2),
 scBody:extr([[-1.0,.42],[-1.06,.78],[-.85,1.0],[-.2,.98],[-.12,.5],[.42,.46],[.56,1.32],[.7,1.36],[.74,.42]],.56,.05),
 fender:extr([[.5,.62],[.62,.78],[1.0,.72],[1.08,.6]],.3,.03),
 sportBody:extr([[-2.2,.3],[-2.26,.68],[-2.05,.86],[1.0,.82],[2.12,.6],[2.24,.3]],1.9,.06),sportCab:extr([[-1.6,.8],[-0.75,1.26],[.3,1.26],[1.1,.8]],1.6,.04),
 pickBody:extr([[-2.42,.35],[-2.44,1.08],[2.05,1.04],[2.3,.78],[2.33,.35]],1.95,.06),pickCab:extr([[-.35,1.0],[-.1,1.78],[.85,1.78],[1.5,1.0]],1.74,.04),
 motoBody:extr([[-.9,.55],[-.75,.95],[-.1,.95],[.35,1.1],[.75,1.05],[.55,.6]],.34,.05),
 bigTyre:new THREE.CylinderGeometry(.52,.52,.4,14).rotateZ(Math.PI/2),bigRim:new THREE.CylinderGeometry(.3,.3,.42,10).rotateZ(Math.PI/2)};
const taxiSignT=textTex('ТАКСИ','#ffd60a','#16161d'),busT=tex(64,32,(x)=>{x.fillStyle='#24323f';x.fillRect(0,0,64,32);x.fillStyle='#4e6a85';x.fillRect(4,4,24,24);x.fillRect(34,4,24,24);x.fillStyle='#8fb3dd';x.fillRect(6,6,8,8);x.fillRect(36,6,8,8);});
function makeCarMesh(type,col){const g=new THREE.Group();g.rotation.order='YXZ';const add=(geo,m,x,y,z,p)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;(p||g).add(o);return o;};const box=(w,h,d,m,x,y,z)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z);const wheels=[];
  const paint=PMat(col);
  if(type==='moto'){add(CG.motoBody,paint,0,0,0);box(.3,.12,.7,M('#1d1d1d'),0,1.0,-.4);box(.06,.6,.06,chromeM,0,1.0,.72);box(.7,.05,.05,M('#222'),0,1.3,.68);add(new THREE.SphereGeometry(.11,10,8),headM,0,1.1,.82);box(.14,.07,.04,tailM,0,.9,-.95);
    box(.12,.12,.7,chromeM,.22,.45,-.45);for(const z of [.8,-.7]){const t=add(CG.sTyre,tyreM,0,.3,z);add(CG.sRim,chromeM,0,0,0,t);wheels.push(t);}}
  else if(type==='truck'||type==='bus'){const bus=type==='bus',L2=bus?5:3.75;
    if(bus){box(2.5,2.6,10,paint,0,1.75,0);const w1=new THREE.MeshLambertMaterial({map:busT});busT.wrapS=THREE.RepeatWrapping;busT.repeat.set(5,1);for(const x of [-1.26,1.26])box(.04,.9,8.6,w1,x,2.3,-.3);box(2.3,1.1,.05,glassM,0,2.2,5.01);box(2.52,.3,10.02,M('#fff'),0,1.45,0);}
    else{box(2.4,2.3,2.2,paint,0,1.6,2.6);box(2.2,.9,.05,glassM,0,2.2,3.71);for(const x of [-1.21,1.21])box(.04,.7,1.1,glassM,x,2.2,2.8);box(2.5,3.0,5.4,M('#e9ecef'),0,2.05,-1.15);box(2.52,.5,5.42,paint,0,3.3,-1.15);box(2.5,.4,7.4,trimM,0,.65,-.1);}
    box(2.3,.3,.2,trimM,0,.55,L2+.05);for(const x of [-.85,.85]){box(.4,.22,.05,headM,x,.95,L2+.02);box(.35,.2,.05,tailM,x,1.0,-L2-.02);}
    const zs=bus?[3.4,-3.2]:[2.6,-1.6,-3.0];for(const z of zs)for(const x of [-1.05,1.05]){const t=add(CG.bigTyre,tyreM,x,.52,z);add(CG.bigRim,chromeM,0,0,0,t);wheels.push(t);}}
  else if(type==='scooter'){add(CG.scBody,paint,0,0,0);add(CG.fender,paint,0,0,0);
    box(.4,.14,.85,M('#1d1d1d'),0,1.06,-.45);box(.07,.75,.07,chromeM,0,1.05,.8);box(.78,.06,.06,M('#222'),0,1.47,.8);
    for(const x of [-.37,.37])box(.08,.09,.14,M('#111'),x,1.47,.8);
    add(new THREE.SphereGeometry(.12,10,8),headM,0,1.36,.86);box(.16,.08,.04,tailM,0,.86,-1.06);
    box(.04,.5,.04,chromeM,.18,.85,.78);box(.04,.5,.04,chromeM,-.18,.85,.78);
    box(.62,.05,.62,chromeM,0,1.0,-.75);box(.72,.42,.72,M('#f4d35e'),0,1.24,-.75);box(.5,.02,.3,M('#e63946'),0,1.46,-.75);
    for(const z of [.82,-.7]){const t=add(CG.sTyre,tyreM,0,.3,z);add(CG.sRim,chromeM,0,0,0,t);wheels.push(t);}}
  else{const van=type==='van',pol=type==='police';
    const sport=type==='sport',pick2=type==='pickup',taxi=type==='taxi';
    if(sport){add(CG.sportBody,paint,0,0,0);add(CG.sportCab,glassM,0,0,0);add(new THREE.BoxGeometry(1.5,.06,1.05),paint,0,1.28,-.25);box(1.8,.06,.4,trimM,0,1.0,-2.05);for(const x of [-.7,.7])box(.06,.2,.1,trimM,x,.9,-2.05);box(.3,.04,1.6,M('#fff'),0,.86,.3);}
    else if(pick2){add(CG.pickBody,paint,0,0,0);add(CG.pickCab,glassM,0,0,0);add(new THREE.BoxGeometry(1.7,.07,0.95),paint,0,1.8,.38);box(1.9,.05,2.0,M('#333'),0,1.05,-1.3);for(const x of [-.95,.95])box(.08,.35,2.1,paint,x,1.25,-1.3);box(1.9,.35,.08,paint,0,1.25,-2.38);}
    else if(van){add(CG.vanBody,paint,0,0,0);add(CG.vanGlass,glassM,0,0,0);
      for(const x of [-.97,.97])box(.03,.5,.75,glassM,x,1.72,1.1);box(1.94,.06,4.5,M('#ddd'),0,1.25,0);}
    else{if(taxi){const sg=new THREE.Mesh(new THREE.BoxGeometry(.9,.3,.3),new THREE.MeshBasicMaterial({map:taxiSignT}));sg.position.set(0,1.82,-.3);g.add(sg);}add(CG.sedanBody,pol?PMat('#16161d'):paint,0,0,0);add(CG.sedanCab,glassM,0,0,0);
      add(new THREE.BoxGeometry(1.56,.07,1.4),pol?PMat('#f8f9fa'):paint,0,1.63,-.3);
      for(const x of [-.82,.82])box(.05,.56,.07,pol?PMat('#f8f9fa'):paint,x,1.3,-.28);
      if(pol){for(const x of [-.94,.94])box(.04,.38,1.9,PMat('#f8f9fa'),x,.72,-.1);}
      for(const x of [-1.0,1.0])box(.16,.1,.12,pol?PMat('#16161d'):paint,x,1.06,.9);}
    const fz=van?2.33:(pick2?2.34:2.21),rz=van?-2.35:(pick2?-2.45:-2.23);
    box(1.9,.22,.16,trimM,0,.4,fz);box(1.9,.22,.16,trimM,0,.4,rz);
    box(.9,.2,.04,trimM,0,.66,fz+.02);
    for(const x of [-.66,.66]){box(.36,.16,.05,headM,x,.78,fz);box(.34,.15,.05,tailM,x,van?.95:.88,rz);}
    box(.5,.14,.03,plateM,0,.42,fz+.09);box(.5,.14,.03,plateM,0,.62,rz-.02);
    for(const [x,z] of [[-.93,1.35],[.93,1.35],[-.93,-1.35],[.93,-1.35]]){const t=add(CG.tyre,tyreM,x,.42,z);add(CG.rim,chromeM,0,0,0,t);wheels.push(t);}
    if(pol){const a=box(.55,.16,.32,new THREE.MeshBasicMaterial({color:'#e63946'}),-.3,1.75,-.3),b=box(.55,.16,.32,new THREE.MeshBasicMaterial({color:'#3a86ff'}),.3,1.75,-.3);g.userData.lights=[a,b];}}
  g.userData.wheels=wheels;return g;}
let cid=0;
function addCar(type,ci,x,z,heading,ai){const col=type==='police'?['#16161d','полицейская']:type==='taxi'?['#ffd60a','жёлтое']:type==='bus'?pick([['#e63946','красный'],['#3a86ff','синий'],['#2a9d8f','зелёный']]):CARCOL[ci==null?rint(0,CARCOL.length-1):ci];const g=makeCarMesh(type,col[0]);g.position.set(x,0,z);g.rotation.y=heading;scene.add(g);
  const c={id:++cid,g,type,T:CT[type],col:col[0],colName:col[1],heading,speed:0,ai,stuck:0,rev:0,blockT:0};cars.push(c);return c;}
function removeCar(c){scene.remove(c.g);const i=cars.indexOf(c);if(i>=0)cars.splice(i,1);}
const carDesc=c=>c.type==='police'?'полицейская машина':`${c.colName} ${c.T.name}`;
function driveCar(c,thr,steer,brake,dt,trick){const T=c.T;let a=0;
  if(c.ai==='player')return playerDrive(c,thr,steer,brake,dt,trick);
  if(c.vx!=null){c.vx=null;c.wl=0;c.yawV=0;c.g.rotation.x=c.g.rotation.z=0;c.g.position.y=0;}
  if(offCity(c.g.position)||c.g.position.y){const s0=slope(c);c.g.position.y=s0.y;c.g.rotation.x=-s0.p;c.g.rotation.z=s0.r;}
  if(thr>0)a=c.speed<-0.5?28:T.acc*thr;else if(thr<0)a=c.speed>0.5?-28*-thr:-T.acc*0.6*-thr;
  c.speed+=a*dt;if(!thr)c.speed*=1-1.1*dt;if(brake)c.speed*=1-3.5*dt;
  c.speed=clamp(c.speed,-T.max*0.4,T.max);
  const sf=clamp(Math.abs(c.speed)/7,0,1)*Math.sign(c.speed);
  c.heading=wrapA(c.heading+steer*T.turn*sf*dt*(brake?1.5:1));
  const p=c.g.position;p.x+=Math.sin(c.heading)*c.speed*dt;p.z+=Math.cos(c.heading)*c.speed*dt;
  if(carHit(c)){if(Math.abs(c.speed)>12&&c.ai==='player')shake=0.3;c.speed*=-0.25;}
  c.g.rotation.y=c.heading;for(const w of c.g.userData.wheels)w.rotation.x+=c.speed*dt/0.42;}

const DMODES={normal:{n:'Обычный',d:'Держит дорогу, ручник даёт занос'},drift:{n:'Дрифт',d:'Скользкие колёса, легко уходить в занос'},wheelie:{n:'Вилли',d:'Только на мотоцикле и скутере: синяя кнопка (Shift) поднимает на заднее колесо'}};
let skid=null,skidN=0,skidT=0;
function skidMark(x,z,h){if(!skid){skid=new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3,0.75).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#111',transparent:true,opacity:0.45,depthWrite:false}),400);skid.count=0;skid.frustumCulled=false;scene.add(skid);}
  const m=new THREE.Matrix4().makeRotationY(h);m.setPosition(x,0.07,z);skid.setMatrixAt(skidN%400,m);skidN++;skid.count=Math.min(400,skidN);skid.instanceMatrix.needsUpdate=true;}
function slope(c){const P=c.g.position;if(!offCity(P))return {y:0,p:0,r:0};const h=c.heading,fx=Math.sin(h),fz=Math.cos(h),L=c.T.rear||1.3;
  const yf=groundY(P.x+fx*L,P.z+fz*L),yb=groundY(P.x-fx*L,P.z-fz*L),yl=groundY(P.x+fz*0.9,P.z-fx*0.9),yr=groundY(P.x-fz*0.9,P.z+fx*0.9);return {y:(yf+yb)/2,p:Math.atan2(yf-yb,2*L),r:Math.atan2(yl-yr,1.8)*-1};}
function playerDrive(c,thr,steer,brake,dt,trick){const T=c.T,mode=player.driveMode==='wheelie'&&!T.bike?'normal':player.driveMode,drift=mode==='drift';const P=c.g.position;
  let h=c.heading,fx=Math.sin(h),fz=Math.cos(h);
  if(c.vx==null){c.vx=fx*c.speed;c.vz=fz*c.speed;c.wl=0;c.yawV=0;c.sliding=false;}
  let vf=c.vx*fx+c.vz*fz,vl=c.vx*fz-c.vz*fx;
  // engine and brakes
  const wlOn=c.wl>0.15;
  if(thr>0)vf+=(vf<-0.5?28:T.acc*(wlOn?1.15:1))*thr*dt;else if(thr<0){if(vf>0.5)vf-=26*-thr*dt;else vf-=T.acc*0.6*-thr*dt;}
  else vf*=1-0.8*dt;
  if(brake&&mode!=='wheelie')vf*=1-0.9*dt;
  if(offCity(P)){const sp=slope(c).p;vf-=Math.sin(sp)*9*dt;}
  vf=clamp(vf,-T.max*0.4,T.max*(wlOn?1.08:1));
  // steering
  const spd=Math.hypot(vf,vl);let yr=steer*T.turn*clamp(Math.abs(vf)/7,0,1)*Math.sign(vf||1);
  const hb=brake&&mode!=='wheelie'&&Math.abs(vf)>6;
  if(!drift&&!hb&&!c.sliding&&spd>4)yr=clamp(yr,-T.lat*0.92/spd,T.lat*0.92/spd);
  if(hb||c.sliding)yr*=drift?1.45:1.2;
  if(wlOn)yr*=0.55;
  c.yawV+=(yr-c.yawV)*Math.min(1,dt*(c.sliding?4:9));
  // rotate body, velocity keeps going the old way (that makes the slide)
  const vx=fx*vf+fz*vl,vz=fz*vf-fx*vl;
  h=wrapA(h+c.yawV*dt);c.heading=h;fx=Math.sin(h);fz=Math.cos(h);
  vf=vx*fx+vz*fz;vl=vx*fz-vz*fx;
  // tyre grip pulls the velocity back in line
  let lat=T.lat*(drift?0.5:1);if(hb)lat=drift?2.5:5;if(c.sliding)lat*=drift?0.45:0.6;
  const al=Math.abs(vl);if(al>(drift?2.2:4))c.sliding=true;else if(al<1)c.sliding=false;
  const nl=Math.max(0,al-lat*dt);const gain=(al*al-nl*nl)*(c.sliding?0.75:0.95);vl=Math.sign(vl)*nl;vf=Math.sign(vf||1)*Math.sqrt(vf*vf+Math.max(0,gain));
  c.vx=fx*vf+fz*vl;c.vz=fz*vf-fx*vl;
  // move + walls
  const ox=P.x,oz=P.z;P.x+=c.vx*dt;P.z+=c.vz*dt;const bx=P.x,bz=P.z;
  if(carHit(c)){let nx=P.x-bx,nz=P.z-bz;const nn=Math.hypot(nx,nz);
    if(nn>1e-5){nx/=nn;nz/=nn;const vn=c.vx*nx+c.vz*nz;if(vn<0){if(vn<-12)shake=0.3;c.vx-=1.3*vn*nx;c.vz-=1.3*vn*nz;c.vx*=0.85;c.vz*=0.85;}}else{c.vx*=-0.25;c.vz*=-0.25;}
    vf=c.vx*fx+c.vz*fz;vl=c.vx*fz-c.vz*fx;}
  c.speed=vf;c.slip=vl;
  // wheelie
  const canW=mode==='wheelie'&&trick&&vf>3;const wmax=c.T.bike?0.62:(c.type==='van'?0.22:0.34);
  if(canW)c.wl+=(wmax*(thr>0?1:0.75)-c.wl)*dt*2.6;else c.wl=Math.max(0,c.wl-dt*(c.wl>0.05?1.6:3));
  if(c.wl>0.15){player.wlT=(player.wlT||0)+dt;const el=$('wheelie');el.classList.remove('hide');el.textContent='ВИЛЛИ '+player.wlT.toFixed(1)+' сек';}
  else if(player.wlT){const t=player.wlT;player.wlT=0;$('wheelie').classList.add('hide');if(c.wl<0.05)shake=0.12;
    if(t>1.5){const best=+localStorage.getItem('gd-wheelie-best')||0;if(t>best){localStorage.setItem('gd-wheelie-best',t.toFixed(1));toast('Новый рекорд вилли: '+t.toFixed(1)+' сек!');sfx.ok();}else toast('Вилли '+t.toFixed(1)+' сек (рекорд '+best.toFixed(1)+')');}}
  // pose: pitch for wheelie, roll in turns
  const roll=c.T.bike?-clamp(c.yawV*vf*0.016,-0.45,0.45):clamp(c.yawV*vf*0.0045+vl*0.004,-0.07,0.07);
  const s0=slope(c);c.g.rotation.x=-c.wl-s0.p;c.sRoll=(c.sRoll||0)+(roll-(c.sRoll||0))*Math.min(1,dt*8);c.g.rotation.z=c.sRoll+s0.r;c.g.position.y=s0.y+T.rear*Math.sin(c.wl);c.g.rotation.y=h;
  for(const w of c.g.userData.wheels)w.rotation.x+=vf*dt/0.42;
  // skid marks and tyre squeal
  if((al>3.2&&spd>6)||(hb&&spd>8)){skidT-=dt;if(skidT<=0){skidT=0.035;const rr=-T.rear,bx2=P.x+fx*rr,bz2=P.z+fz*rr;
      if(c.T.bike)skidMark(bx2,bz2,h);else for(const sd of [-0.9,0.9])skidMark(bx2+fz*sd,bz2-fx*sd,h);}
    if(now>(player.scrT||0)){player.scrT=now+0.16;noise(.18,2600+Math.random()*900,.06);}}}
// road graph
const nodeP=(n)=>new V3(R(n[0]),0,R(n[1]));
function nbrs(n){const r=[];const [i,j]=n;if(i>0)r.push([i-1,j]);if(i<N)r.push([i+1,j]);if(j>0)r.push([i,j-1]);if(j<N)r.push([i,j+1]);return r;}
function laneWp(a,b,atEnd){const A=nodeP(a),B=nodeP(b);const dx=Math.sign(B.x-A.x),dz=Math.sign(B.z-A.z);const rx=-dz,rz=dx;
  return atEnd?new V3(B.x+rx*4-dx*10,0,B.z+rz*4-dz*10):new V3(A.x+rx*4+dx*10,0,A.z+rz*4+dz*10);}
function nearNode(p){return [clamp(Math.round((p.x+H)/CELL),0,N),clamp(Math.round((p.z+H)/CELL),0,N)];}
function setupTraffic(c,from,to,t){c.ai='traffic';c.from=from;c.to=to;c.phase='seg';c.wp=laneWp(from,to,true);
  if(t!=null){const s=laneWp(from,to,false);c.g.position.lerpVectors(s,c.wp,t);c.heading=Math.atan2(c.wp.x-s.x,c.wp.z-s.z);c.g.rotation.y=c.heading;c.speed=8;}}
function trafficFromHere(c){const n=nearNode(c.g.position);const nb=nbrs(n);let best=nb[0],bs=-9;const f=new V3(Math.sin(c.heading),0,Math.cos(c.heading));
  for(const m of nb){const d=nodeP(m).sub(nodeP(n)).normalize();const s=d.dot(f);if(s>bs){bs=s;best=m;}}setupTraffic(c,n,best);}
function trafficNext(c){const opts=nbrs(c.to).filter(n=>!(n[0]===c.from[0]&&n[1]===c.from[1]));const nx=opts.length?pick(opts):c.from;c.from=c.to;c.to=nx;c.wp2=laneWp(c.from,c.to,false);c.wp=laneWp(c.from,c.to,true);c.phase='turn';}
function spawnTraffic(near){for(let k=0;k<30;k++){const n=[rint(0,N),rint(0,N)];const P=nodeP(n);const d=d2(P,near);if(d<80||d>200)continue;const to=pick(nbrs(n));const c=addCar(pickType(),null,0,0,0,'traffic');setupTraffic(c,n,to,rnd(0.1,0.9));c.driver=true;return c;}return null;}
function aheadBlocked(c,range){const fx=Math.sin(c.heading),fz=Math.cos(c.heading),P=c.g.position;
  const chk=q=>{const dx=q.x-P.x,dz=q.z-P.z;const ah=dx*fx+dz*fz;if(ah<0.8||ah>range)return false;return Math.abs(-dx*fz+dz*fx)<2.4;};
  for(const o of cars)if(o!==c&&chk(o.g.position))return true;
  if(!player.car&&chk(ppos))return true;
  for(const p of people)if(!p.ko&&p.g.visible&&chk(p.g.position))return true;return false;}

// ---------- PLAYER ----------
const player={g:makeHuman(OUTFITS[0]),hp:100,armor:0,car:null,yaw:0,pitch:0.18,vy:0,money:0,weapons:{fists:1},ammo:{pistol:0,smg:0,shotgun:0},cur:'fists',outfit:0,owned:[0],lastCar:null,lastCarT:-99,nextShot:0,t:0,spd:0,bustT:0,mouseT:-9};
player.driveMode=localStorage.getItem('gd-drive-mode')||'normal';if(!DMODES[player.driveMode])player.driveMode='normal';
player.g.rotation.order='YXZ';scene.add(player.g);
const ppos=player.g.position;
const WEAP={fists:{name:'Кулаки',dmg:34,rate:.45,range:2.6,melee:1},pistol:{name:'Пистолет',dmg:40,rate:.3,range:60,price:300,ap:60,pack:30},smg:{name:'Автомат',dmg:22,rate:.1,range:55,price:900,ap:120,pack:90},shotgun:{name:'Дробовик',dmg:24,pell:6,rate:.85,range:24,price:1200,ap:90,pack:16}};
const WORDER=['fists','pistol','smg','shotgun'];
let save={story:0,side:{},stats:{deliv:0,rob:0,contracts:0}};

// ---------- AUDIO ----------
let AC=null,siren=null,voiceOn=true;
function audio(){if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){AC=null;}}if(AC&&AC.state==='suspended'){try{AC.resume();}catch(e){}}}
function noise(dur,freq,vol){if(!AC)return;try{const n=AC.sampleRate*dur,b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**2;
  const s=AC.createBufferSource();s.buffer=b;const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=freq;const g=AC.createGain();g.gain.value=vol;s.connect(f);f.connect(g);g.connect(AC.destination);s.start();}catch(e){}}
function beep(fr,dur,type,vol,delay){if(!AC)return;try{const o=AC.createOscillator(),g=AC.createGain();o.type=type||'sine';o.frequency.value=fr;g.gain.setValueAtTime(vol||0.12,AC.currentTime+(delay||0));g.gain.exponentialRampToValueAtTime(0.001,AC.currentTime+(delay||0)+dur);o.connect(g);g.connect(AC.destination);o.start(AC.currentTime+(delay||0));o.stop(AC.currentTime+(delay||0)+dur+0.05);}catch(e){}}
const sfx={gun:(v=1)=>noise(.14,2200,.35*v),shot:(v=1)=>noise(.3,1100,.45*v),punch:()=>noise(.07,500,.5),cash:()=>{beep(988,.1,'square',.07);beep(1319,.25,'square',.07,.09);},ko:()=>beep(330,.25,'triangle',.12),ok:()=>{beep(523,.12,'square',.08);beep(659,.12,'square',.08,.12);beep(784,.3,'square',.08,.24);},bad:()=>{beep(300,.2,'sawtooth',.08);beep(200,.4,'sawtooth',.08,.2);}};
function sirenOn(on){if(!AC)return;try{if(on&&!siren){const o=AC.createOscillator(),l=AC.createOscillator(),lg=AC.createGain(),g=AC.createGain();o.type='square';o.frequency.value=700;l.frequency.value=1.6;lg.gain.value=180;l.connect(lg);lg.connect(o.frequency);g.gain.value=0.025;o.connect(g);g.connect(AC.destination);o.start();l.start();siren={o,l,g};}
  else if(!on&&siren){siren.o.stop();siren.l.stop();siren=null;}}catch(e){}}

let eng=null,amb=null;
function engineStart(type){audio();if(!AC)return;engineStop();try{const o=AC.createOscillator(),o2=AC.createOscillator(),f=AC.createBiquadFilter(),g=AC.createGain();o.type='sawtooth';o2.type='square';f.type='lowpass';f.frequency.value=type==='scooter'?1500:650;g.gain.value=0;o.connect(f);o2.connect(f);f.connect(g);g.connect(AC.destination);o.start();o2.start();eng={o,o2,g,type};}catch(e){}}
function engineStop(){if(eng){try{eng.o.stop();eng.o2.stop();}catch(e){}eng=null;}}
function engineUpd(c,thr){if(!eng||!AC)return;const sc=eng.type==='scooter';const s=Math.abs(c.speed);const f=(sc?75:38)+s*(sc?7:3.2)+(thr>0?10:0);const t=AC.currentTime;
  eng.o.frequency.setTargetAtTime(f,t,0.06);eng.o2.frequency.setTargetAtTime(f*(sc?2.01:1.01),t,0.06);eng.g.gain.setTargetAtTime(cut.active?0.008:(0.03+(thr>0?0.03:0)),t,0.08);}
function engineMute(){if(eng&&AC)eng.g.gain.setTargetAtTime(0,AC.currentTime,0.05);}
function ambStart(){if(!AC||amb)return;try{const n=AC.sampleRate*3,b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){l=l*0.985+(Math.random()*2-1)*0.015;d[i]=l*4;}
  const s=AC.createBufferSource();s.buffer=b;s.loop=true;const g=AC.createGain();g.gain.value=0.05;s.connect(g);g.connect(AC.destination);s.start();amb={s,g};}catch(e){}}
function vol3d(pos,r){return clamp(1-d2(pos,ppos)/(r||60),0,1);}
function honk(pos){const v=vol3d(pos,70);if(v<0.05)return;beep(392,.32,'square',.05*v);beep(494,.32,'square',.05*v);}
function chirp(){beep(2900,.06,'sine',.025);beep(3500,.05,'sine',.025,.08);beep(3100,.07,'sine',.02,.2);}
const clunk=()=>noise(.09,650,.35);
// ---------- VOICES ----------
const VOX={max:{n:'Макс',p:1.0,r:1.05,c:'#ffd166'},pepe:{n:'Синьор Пепе',p:0.75,r:1.12,c:'#ff6b6b'},toad:{n:'Жаба',p:0.2,r:0.85,c:'#a7c957'},crow:{n:'Ворон',p:0.55,r:1.0,c:'#ced4da'},
 bingo:{n:'Бинго',p:1.05,r:1.05,c:'#38b000'},red:{n:'Рыжий',p:1.5,r:1.15,c:'#f77f00'},den:{n:'Дэн',p:0.65,r:0.95,c:'#4cc9f0'},pit:{n:'Пит',p:0.45,r:0.9,c:'#adb5bd'},cashier:{n:'Кассир',p:1.8,r:1.3,c:'#ffafcc'},bar:{n:'Бармен',p:0.8,r:1,c:'#2a9d8f'},cop:{n:'Полицейский',p:0.7,r:1.1,c:'#3a86ff'},gena:{n:'Гена Скользкий',p:1.2,r:1.1,c:'#ffbe0b'}};
let ruVoices=[];
function loadVoices(){try{ruVoices=speechSynthesis.getVoices().filter(v=>/^ru/i.test(v.lang));}catch(e){}}
try{loadVoices();speechSynthesis.onvoiceschanged=loadVoices;}catch(e){}
const VKEYS=Object.keys(VOX);
function utter(who,text){if(!voiceOn||!window.speechSynthesis)return null;try{speechSynthesis.cancel();const v=VOX[who];const u=new SpeechSynthesisUtterance(text);u.lang='ru-RU';
  if(ruVoices.length)u.voice=ruVoices[VKEYS.indexOf(who)%ruVoices.length];u.pitch=v.p;u.rate=v.r;speechSynthesis.speak(u);return u;}catch(e){return null;}}
function vh(s){let h=5381;for(const ch of s)h=((h*33)^ch.codePointAt(0))>>>0;return h.toString(36);}
const voBuf={};let voSrc=null;
function loadVo(who,text){const k=vh(who+'|'+text);if(voBuf[k]&&voBuf[k].then)return voBuf[k];if(voBuf[k]!==undefined)return Promise.resolve(voBuf[k]);
  const pr=fetch('vo/'+k+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer();}).then(ab=>{audio();if(!AC)throw 0;return new Promise((res,rej)=>AC.decodeAudioData(ab,res,rej));}).then(b=>voBuf[k]=b,()=>voBuf[k]=false);
  voBuf[k]=pr;return pr;}
function voReady(who,text){const b=voBuf[vh(who+'|'+text)];return b&&!b.then?b:null;}
function stopVo(){if(voSrc){try{voSrc.onended=null;voSrc.stop();}catch(e){}voSrc=null;}}
function playVo(buf){stopVo();audio();try{const s=AC.createBufferSource();s.buffer=buf;const g=AC.createGain();g.gain.value=1.6;s.connect(g);g.connect(AC.destination);s.start();voSrc=s;return s;}catch(e){return null;}}
const NPCL={"ped_flee":["Ай!","Помогите!","Бежим!","Мама!","Спасите!"],"ped_call":["Алло, полиция?","Я всё видел!"],"ped_hurt":["Ой!","Эй, осторожнее!","Больно же!"],"cop":["Стоять! Полиция!","Руки вверх!","Ты арестован!","Не уйдёшь!"],"crow":["Вон он!","Взять его!","Это курьер!","Ах ты!"]};
const PEDV=['pedm1','pedm2','pedf1','pedf2'];
function npcWho(p,cat){return cat==='cop'||cat==='crow'?cat:(p.voice||(p.voice=pick(PEDV)));}
function preloadNpc(){for(const cat in NPCL)for(const t of NPCL[cat]){if(cat.startsWith('ped'))PEDV.forEach(w=>loadVo(w,t));else loadVo(cat,t);}}
let npcSayT=0;
function playBuf(b,vol){audio();if(!AC)return;try{const s=AC.createBufferSource();s.buffer=b;const g=AC.createGain();g.gain.value=vol;s.connect(g);g.connect(AC.destination);s.start();}catch(e){}}
function npcSay(p,cat){if(!voiceOn||cut.active||now<npcSayT||!p||!p.g)return;const v=vol3d(p.g.position,42);if(v<0.06)return;const who=npcWho(p,cat),text=pick(NPCL[cat]);const b=voReady(who,text);if(!b)return;npcSayT=now+1.2;playBuf(b,v*1.4);}
function showSub(who,text){const v=VOX[who];$('sub').innerHTML='';const b=document.createElement('b');b.style.color=v.c;b.textContent=v.n+':';$('sub').append(b,document.createTextNode(text));$('sub').classList.remove('hide');}
let barkT=null;
function bark(who,text){showSub(who,text);if(voiceOn){const t0=Date.now();loadVo(who,text).then(b=>{if(b&&Date.now()-t0<1500)playVo(b);else if(!b)utter(who,text);});}clearTimeout(barkT);barkT=setTimeout(()=>{if(!cut.active)$('sub').classList.add('hide');},2200+text.length*60);}

// ---------- CUTSCENES ----------
const cut={active:false,skip:null,skipAll:false,cam:null,look:null,cast:{},speaker:null};
function say(who,text,vt){return new Promise(res=>{let done=false,to=null;const fin=()=>{if(done)return;done=true;clearTimeout(to);stopVo();cut.skip=null;res();};cut.skip=fin;
  showSub(who,text);cut.speaker=who==='max'?player:cut.cast[who];
  const buf=voiceOn?voReady(who,vt||text):null;if(buf){const s=playVo(buf);if(s){s.onended=()=>setTimeout(fin,280);to=setTimeout(fin,buf.duration*1000+2500);return;}}
  const u=ruVoices.length?utter(who,text):null;
  if(u){u.onend=()=>setTimeout(fin,300);to=setTimeout(fin,5000+text.length*110);}else to=setTimeout(fin,1600+text.length*62);});}
const waitReal=s=>new Promise(r=>setTimeout(r,s*1000));
async function cutscene(lines){cut.active=true;cut.skipAll=false;document.body.classList.add('cine');exitLock();
  if(voiceOn)await Promise.race([Promise.all(lines.filter(L=>L.t).map(L=>loadVo(L.who,L.vt||L.t))),waitReal(4)]);
  try{for(const L of lines){if(L.do)L.do();if(cut.skipAll)continue;if(L.cam){const cm=typeof L.cam==='function'?L.cam():L.cam;cut.cam=new V3(cm[0],cm[1],cm[2]);cut.look=new V3(cm[3],cm[4],cm[5]);if(L.snap){camera.position.copy(cut.cam);camLook.copy(cut.look);}}
    if(L.until){let brk=false;cut.skip=()=>{brk=true;};const t0=now,r0=performance.now();while(!brk&&!cut.skipAll&&!L.until()&&now-t0<(L.max||6)&&performance.now()-r0<25000)await waitReal(0.05);cut.skip=null;}
    if(L.t)await say(L.who,L.t,L.vt);else if(L.wait)await waitReal(L.wait);}}
  finally{stopVo();cut.active=false;cut.cam=null;cut.speaker=null;document.body.classList.remove('cine');$('sub').classList.add('hide');try{speechSynthesis.cancel();}catch(e){}}}
function actor(o,x,z,fx,fz){const p=addPerson('actor',o,x,z);if(fx!=null)face(p,fx,fz);return p;}

// ---------- UI ----------
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;$('toasts').append(d);setTimeout(()=>d.remove(),3200);while($('toasts').children.length>4)$('toasts').firstChild.remove();}
let bigT=null;function big(t,s,dur){$('bigt').textContent=t;$('bigs').textContent=s||'';$('big').classList.remove('hide');clearTimeout(bigT);bigT=setTimeout(()=>$('big').classList.add('hide'),(dur||3)*1000);}
let objText='';function objective(t){objText=t||'';if(isTouch)objText=objText.replace(/нажми E/g,'нажми МАШИНА').replace(/Нажми F/g,'Нажми ДЕЙСТВИЕ').replace(/нажми E/gi,'нажми МАШИНА');$('obj').textContent=objText;$('obj').classList.toggle('hide',!objText);}
function give(n){player.money=Math.max(0,player.money+n);}
let shake=0;
function hurtFlash(){$('hit').style.opacity=0.8;setTimeout(()=>$('hit').style.opacity=0,120);}
const fade=(on)=>{$('fade').style.opacity=on?1:0;};

// ---------- MISSIONS ----------
const waiters=[];let mission=null,now=0,dt=0;
function until(cond){const m=mission;return new Promise((res,rej)=>waiters.push({cond,res,rej,m}));}
const sleep=s=>{const t=now+s;return until(()=>now>=t);};
function tickWaiters(){for(let i=waiters.length-1;i>=0;i--){const w=waiters[i];if(w.m&&w.m.dead){waiters.splice(i,1);w.rej('abort');continue;}let ok=false;try{ok=w.cond();}catch(e){console.error(e);}if(ok){waiters.splice(i,1);w.res();}}}
let target=null,deadlineT=0,deadlineMsg='';
function setTarget(p){target=p;}
function deadline(s,msg){deadlineT=now+s;deadlineMsg=msg;}
function clearDeadline(){deadlineT=0;$('timer').classList.add('hide');}
function failMission(reason){if(!mission||mission.dead)return;mission.dead=true;mission.reason=reason;}
async function startMission(name,fn){if(mission)return false;const m={name,cleanup:[],dead:false};mission=m;let ok=false;
  try{await fn(m);ok=!m.dead;}catch(e){if(e!=='abort')console.error(e);}
  finally{m.cleanup.forEach(f=>{try{f()}catch(e){}});if(mission===m)mission=null;objective('');target=null;clearDeadline();hideProg();}
  if(!ok&&m.reason){sfx.bad();big('Задание провалено',m.reason,3.5);}
  return ok;}
function goTo(pos,text,o={}){setTarget(pos);objective(text);return until(()=>d2(o.foot&&player.car?player.car.g.position:ppos,pos)<(o.r||4)&&(!o.foot||!player.car));}
function holdAt(pos,sec,label){let t=0;$('progt').textContent=label;$('prog').classList.remove('hide');
  return until(()=>{if(!player.car&&d2(ppos,pos)<4.5)t+=dt;else t=Math.max(0,t-dt*0.5);$('prog').querySelector('i').style.width=(t/sec*100)+'%';if(t>=sec){hideProg();return true;}return false;});}
function hideProg(){$('prog').classList.add('hide');}
const WP=new V3();
function enterGoal(id,text){setTarget(SP[id].door);objective(text+(isTouch?': подойди к двери и нажми ДЕЙСТВИЕ':': подойди к двери и нажми F'));return until(()=>player.inside===id);}
function placeInside(id,x,z,fx,fz){player.inside=id;placePlayer(x,z,fx,fz,true);}
let busyDoor=false;
async function goInside(id){if(busyDoor||player.inside)return;busyDoor=true;fade(1);clunk();await waitReal(0.35);const I=INT[id];player.inside=id;ppos.set(I.exit.x,0,I.exit.z-0.5);player.yaw=Math.PI;player.g.rotation.y=Math.PI;
  camera.position.set(ppos.x,3,ppos.z+3);beep(1319,.12,'sine',.05);beep(988,.25,'sine',.05,.12);fade(0);busyDoor=false;}
async function goOutside(){if(busyDoor||!player.inside)return;busyDoor=true;fade(1);clunk();await waitReal(0.35);const s=SP[player.inside];player.inside=null;ppos.set(s.door.x,0,s.door.z+1.6);player.yaw=0;player.g.rotation.y=0;
  camera.position.set(ppos.x,4,ppos.z-6);fade(0);busyDoor=false;}
function placePlayer(x,z,fx,fz,keepInside){if(player.car)exitCar();player.anim=null;if(!keepInside)player.inside=null;ppos.set(x,0,z);if(fx!=null){player.g.rotation.y=Math.atan2(fx-x,fz-z);player.yaw=player.g.rotation.y;}}

// ---------- WANTED ----------
const W={level:0,state:'none',last:new V3(),seenT:0,searchT:0,outfit:-1,carId:null,carDesc:'',crimeId:0,reported:{}};
let crimeSeq=0,lastShootCrime=-9;
function crimeCar(pos){if(player.car)return player.car;if(player.lastCar&&now-player.lastCarT<70&&d2(player.lastCar.g.position,pos)<50)return player.lastCar;return null;}
function report(sev,pos,car,cid){if(cid&&W.reported[cid])return;if(cid)W.reported[cid]=1;W.level=clamp(W.level+sev,1,5);W.outfit=player.outfit;W.carId=car?car.id:null;W.carDesc=car?carDesc(car):'';W.last.copy(pos);if(W.state==='none')W.state='search';W.searchT=0;
  toast(car?`Полиции сообщили приметы: ${OUTFITS[player.outfit].name} и ${W.carDesc}`:`Полиции сообщили приметы: ${OUTFITS[player.outfit].name}`);}
function copNear(pos,r){for(const p of people)if(p.kind==='cop'&&!p.ko&&d2(p.g.position,pos)<r&&los(p.g.position,pos))return true;for(const c of cars)if(c.type==='police'&&c.ai==='police'&&d2(c.g.position,pos)<r&&los(c.g.position,pos))return true;return false;}
function crime(sev,pos){if(mission&&mission.noCops)return;const cid=++crimeSeq;const car=crimeCar(pos);
  if(copNear(pos,45)){report(sev,pos,car,cid);W.state='chase';W.seenT=0;return;}
  let callers=0;const willCall=Math.random()<(sev>=2?0.55:0.3);
  for(const p of people){if(p.kind!=='ped'||p.ko)continue;const d=d2(p.g.position,pos);if(d>32)continue;
    if(willCall&&p.state!=='calling'&&callers<2&&Math.random()<0.5&&los(p.g.position,pos)){p.state='calling';p.timer=rnd(3,4.5);p.rep={sev,pos:pos.clone(),car,cid};setIcon(p,TEX.alert);callers++;if(callers===1)npcSay(p,'ped_call');beep(1400,.08,'square',.03*vol3d(p.g.position),.3);}
    else if(p.state!=='calling'){p.state='flee';p.timer=rnd(5,8);p.threat=pos.clone();if(Math.random()<0.5)npcSay(p,'ped_flee');}}}
function clearWanted(msg){if(W.level&&msg)toast(msg);W.level=0;W.state='none';W.outfit=-1;W.carId=null;W.carDesc='';W.reported={};
  for(const c of cars)if(c.type==='police'&&c.ai==='police'){trafficFromHere(c);c.retire=true;c.driver=true;}
  for(const p of people)if(p.kind==='cop'){p.state='leave';p.leaveDir=rnd(0,6.28);}}
function matches(){if(player.car)return player.car.id===W.carId;return player.outfit===W.outfit;}
let seeTick=0;
function updWanted(){if(!W.level){sirenOn(false);return;}
  seeTick-=dt;if(seeTick<=0){seeTick=0.25;const m=matches();const rng=W.state==='chase'?(m?60:22):(m?42:7);let seen=false;if(player.inside)seen=false;else
    for(const p of people)if(p.kind==='cop'&&!p.ko&&p.state!=='leave'&&d2(p.g.position,ppos)<rng&&los(p.g.position,ppos)){seen=true;break;}
    if(!seen)for(const c of cars)if(c.type==='police'&&c.ai==='police'&&d2(c.g.position,ppos)<rng&&los(c.g.position,ppos)){seen=true;break;}
    W.seen=seen;}
  if(W.seen&&!player.inside){if(W.state!=='chase'){toast('Полиция тебя заметила!');const cp=people.find(p=>p.kind==='cop'&&!p.ko);if(cp)npcSay(cp,'cop');}W.state='chase';W.seenT=0;W.searchT=0;W.last.copy(WP);}
  else{W.seenT+=dt;if(W.state==='chase'&&W.seenT>5){W.state='search';W.searchT=0;toast('Полиция потеряла тебя из виду. Спрячься!');}
    if(W.state==='search'){W.searchT+=dt;if(W.searchT>12+W.level*6)clearWanted('Полиция прекратила поиски');}}
  let near=false;for(const c of cars)if(c.type==='police'&&c.ai==='police'&&d2(c.g.position,ppos)<90)near=true;sirenOn(near&&W.state==='chase');}
let polSpawnT=0;
function updPoliceSpawn(){if(!W.level)return;polSpawnT-=dt;if(polSpawnT>0)return;polSpawnT=5;
  const n=cars.filter(c=>c.type==='police'&&c.ai==='police').length;const foot=people.filter(p=>p.kind==='cop'&&!p.ko&&p.state!=='leave').length;
  if(n+foot*0.5>=Math.min(1+W.level,4))return;
  const ref=W.state==='chase'?WP:W.last;
  for(let k=0;k<30;k++){const nd=[rint(0,N),rint(0,N)];const P=nodeP(nd);const d=d2(P,ref);if(d<70||d>150)continue;const c=addCar('police',null,P.x,P.z,0,'police');c.driver=true;c.nav=null;c.heading=Math.atan2(ref.x-P.x,ref.z-P.z);return;}}
function updPoliceCar(c){const P=c.g.position;const tgt=W.state==='chase'?WP:(c.sp&&d2(P,c.sp)>8?c.sp:(c.sp=new V3(W.last.x+rnd(-40,40),0,W.last.z+rnd(-40,40))));
  const d=d2(P,tgt);let aim;
  if(d<28&&los(P,tgt))aim=tgt;else{if(!c.nav||d2(P,nodeP(c.nav))<7){const cur=nearNode(P);let best=null,bd=1e9;for(const m of nbrs(cur)){const q=nodeP(m);const dd=d2(q,tgt)+(c.prevNav&&m[0]===c.prevNav[0]&&m[1]===c.prevNav[1]?40:0);if(dd<bd){bd=dd;best=m;}}
    if(d2(P,nodeP(cur))>7)best=cur;c.prevNav=c.nav;c.nav=best;}aim=nodeP(c.nav);}
  let diff=wrapA(Math.atan2(aim.x-P.x,aim.z-P.z)-c.heading);let thr=1;
  if(W.state==='chase'&&d<12)thr=Math.abs(c.speed)>3?-0.6:0;
  if(Math.abs(diff)>1.2&&c.speed>14)thr=-0.4;
  if(c.rev>0){c.rev-=dt;thr=-1;diff=-diff;}else if(thr>0&&Math.abs(c.speed)<1.2){c.stuck+=dt;if(c.stuck>1.2){c.rev=1;c.stuck=0;}}else c.stuck=0;
  driveCar(c,thr,clamp(diff*2.2,-1,1),false,dt);
  if(W.state==='chase'&&d<16&&!c.deployed&&(!player.car||Math.abs(player.car.speed)<4)&&Math.abs(c.speed)<4){c.deployed=true;c.ai='parked';c.driver=false;
    for(let k=0;k<(W.level>=3?2:1);k++){const cp=addPerson('cop',NPC.cop,P.x+rnd(-2,2),P.z+rnd(-2,2));pushOut(cp.g.position,0.4);cp.state='hunt';cp.hp=cp.max=80;}}
  if(player.car&&d<6.5&&Math.abs(player.car.speed)<2&&W.state==='chase')player.bustT+=dt*0.8;}

// ---------- COMBAT ----------
const tracers=[];
const trMat=new THREE.LineBasicMaterial({color:'#fff3a0'});
function tracer(a,b){const g=new THREE.BufferGeometry().setFromPoints([a,b]);const l=new THREE.Line(g,trMat);scene.add(l);tracers.push({l,t:0.07});}
function hurtPlayer(d){if(cut.active||busyRespawn)return;if(player.car)d*=0.5;if(player.armor>0){const a=Math.min(player.armor,d*0.7);player.armor-=a;d-=a;}player.hp-=d;hurtFlash();if(player.hp<=0){player.hp=0;respawn('hosp');}}
function damage(p,d,byPlayer){if(p.ko||p.kind==='actor')return;if(p.invuln){p.hp=Math.max(30,p.hp-d);return;}p.hp-=d;
  if(p.kind==='ped'&&p.state!=='calling'){p.state='flee';p.timer=8;p.threat=ppos.clone();if(p.hp>0)npcSay(p,'ped_hurt');}
  if(p.kind==='enemy'||p.kind==='target')p.aggro=true;
  if(p.hp<=0)knockOut(p,byPlayer);}
function knockOut(p,byPlayer){p.ko=true;p.koT=0;setIcon(p,TEX.star);sfx.ko();
  if(byPlayer){if(p.kind==='ped')crime(1,p.g.position.clone());else if(p.kind==='cop')crime(2,p.g.position.clone());else if(p.kind==='target')crime(2,p.g.position.clone());else if(p.kind==='enemy'&&p.crimeKO)crime(1,p.g.position.clone());}
  if(p.onKO)p.onKO();}
function findTarget(from,dir,range,cone,filter){let best=null,bs=1e9;for(const p of people){if(p.ko||!p.g.visible||p.kind==='actor'||p.kind==='ally'||p.kind==='friend'||p.kind==='clerk')continue;if(filter&&!filter(p))continue;
  const dx=p.g.position.x-from.x,dz=p.g.position.z-from.z;const d=Math.hypot(dx,dz);if(d>range||d<0.1)continue;const ang=Math.abs(wrapA(Math.atan2(dx,dz)-dir));if(ang>cone+0.6/d)continue;const s=ang*10+d*0.05;if(s<bs&&los(from,p.g.position)){bs=s;best=p;}}return best;}
function playerShoot(){const w=WEAP[player.cur];if(now<player.nextShot||player.car)return;
  if(!w.melee&&!(player.ammo[player.cur]>0)){if(now-(player.noAmmoT||0)>1){toast('Нет патронов! Купи в «Пушках Пита»');player.noAmmoT=now;}return;}
  player.nextShot=now+w.rate;player.g.rotation.y=player.yaw;player.aimT=now+0.6;
  const from=ppos.clone();from.y=1.4;
  if(w.melee){player.punchT=now+0.2;const t=findTarget(from,player.yaw,w.range,0.9);if(t){sfx.punch();damage(t,w.dmg,true);t.g.position.x+=Math.sin(player.yaw)*0.6;t.g.position.z+=Math.cos(player.yaw)*0.6;}return;}
  player.ammo[player.cur]--;(player.cur==='shotgun'?sfx.shot:sfx.gun)();
  if(now-lastShootCrime>4){lastShootCrime=now;crime(1,ppos.clone());}
  const n=w.pell||1;for(let k=0;k<n;k++){const dir=player.yaw+(n>1?rnd(-0.12,0.12):rnd(-0.02,0.02));const t=findTarget(from,dir,w.range,(n>1?0.1:0.14)*(isTouch?1.8:1));
    const muzzle=new V3(from.x+Math.sin(player.yaw)*0.7,1.45,from.z+Math.cos(player.yaw)*0.7);
    if(t){const e=t.g.position.clone();e.y=1.3;tracer(muzzle,e);damage(t,w.dmg,true);}
    else{let L=w.range;for(let s=1;s<w.range;s+=1.5)if(solid(from.x+Math.sin(dir)*s,from.z+Math.cos(dir)*s)){L=s;break;}tracer(muzzle,new V3(from.x+Math.sin(dir)*L,1.4-player.pitch*2,from.z+Math.cos(dir)*L));}}}
function npcShoot(p,tgtPos,hitChance,dmg,onHit){const a=p.g.position.clone();a.y=1.45;const b=tgtPos.clone();b.y=1.2;if(Math.random()>hitChance){b.x+=rnd(-2,2);b.z+=rnd(-2,2);}else onHit();tracer(a,b);const v=clamp(1-d2(a,ppos)/80,0.05,1);sfx.gun(v*0.6);p.aimT=now+0.5;}

// ---------- ENTER / EXIT CAR ----------
let allies=[];
function enterCar(animate){if(player.anim)return;let best=null,bd=4.5;for(const c of cars){const d=d2(c.g.position,ppos);if(d<bd){bd=d;best=c;}}if(!best)return;
  const c=best;if(c.ai==='traffic'||(c.ai==='police'&&c.driver)){const ped=addPerson(c.type==='police'?'cop':'ped',c.type==='police'?NPC.cop:randLook(),c.g.position.x+Math.cos(c.heading)*2,c.g.position.z-Math.sin(c.heading)*2);pushOut(ped.g.position,0.4);
    if(ped.kind==='ped'){ped.bx=0;ped.bz=0;ped.state='flee';ped.timer=6;ped.threat=ppos.clone();placeLater(ped);}else ped.state='hunt';
    if(!mission||!mission.noCrime)crime(c.type==='police'?2:1,c.g.position.clone());}
  if(animate){c.ai='parked';c.driver=false;c.hold=true;player.anim={type:'in',car:c,t:0,from:ppos.clone()};clunk();return;}
  finishEnter(c);}
function carDoor(c){const h=c.heading,o=c.T.bike?1.0:1.9;return new V3(c.g.position.x+Math.cos(h)*o,0,c.g.position.z-Math.sin(h)*o);}
function finishEnter(c){c.hold=false;c.ai='player';c.driver=true;player.car=c;player.g.visible=!!c.T.bike;player.anim=null;c.speed*=0.5;engineStart(c.T.bike?'scooter':c.type);
  if(c.type!=='scooter')clunk();else beep(180,.25,'sawtooth',.05);
  for(const a of allies)if(d2(a.g.position,ppos)<30){a.inCar=true;a.g.visible=false;}}
function placeLater(p){const n=nearNode(p.g.position);p.bx=clamp(n[0],0,N-1);p.bz=clamp(n[1],0,N-1);p.ci=0;p.dir=1;p.tgt=cornerPt(p.bx,p.bz,0);p.walkSpd=1.5;}
function exitCar(animate){const c=player.car;if(!c)return;const h=c.heading;const door=carDoor(c);door.x+=Math.cos(h)*0.3;door.z-=Math.sin(h)*0.3;pushOut(door,0.5);engineStop();
  player.anim=null;player.g.userData.legL.rotation.x=player.g.userData.legR.rotation.x=0;
  if(animate){player.anim={type:'out',car:c,t:0,from:c.T.bike?ppos.clone():c.g.position.clone(),to:door};ppos.copy(player.anim.from);clunk();}else ppos.copy(door);ppos.y=0;
  c.ai='parked';c.driver=false;player.car=null;player.g.rotation.x=player.g.rotation.z=0;player.wlT=0;$('wheelie').classList.add('hide');player.g.visible=true;player.lastCar=c;player.lastCarT=now;player.g.rotation.y=h;
  allies.forEach((a,i)=>{if(a.inCar){a.inCar=false;a.g.visible=true;a.g.position.set(c.g.position.x-Math.cos(h)*2.2+rnd(-1,1),0,c.g.position.z+Math.sin(h)*2.2+i*1.2-1);pushOut(a.g.position,0.4);}});}

// ---------- NPC UPDATE ----------
function moveTo(p,tx,tz,spd){const P=p.g.position;const dx=tx-P.x,dz=tz-P.z;const d=Math.hypot(dx,dz);if(d<0.05){p.spd=0;return d;}const s=Math.min(spd*dt,d);P.x+=dx/d*s;P.z+=dz/d*s;const ry=Math.atan2(dx,dz);p.g.rotation.y+=wrapA(ry-p.g.rotation.y)*Math.min(1,dt*10);p.spd=spd;pushOut(P,0.4);return d;}
function updPerson(p){const P=p.g.position;p.t+=dt;const gy=offCity(P)?groundY(P.x,P.z):0;
  if(p.ko){p.koT+=dt;p.g.rotation.x+=(-Math.PI/2-p.g.rotation.x)*Math.min(1,dt*8);P.y=gy+0.25;if(p.icon){p.icon.position.set(P.x,1.4,P.z);p.icon.material.rotation+=dt*3;}
    if(p.koT>7&&!p.keep){if(p.kind==='ped'&&d2(P,ppos)>25){placePed(p,ppos);}else if(p.kind==='cop'||p.kind==='enemy'&&!p.mission)removePerson(p);}return;}
  if(p.lie){p.g.rotation.x+=(-Math.PI/2-p.g.rotation.x)*Math.min(1,dt*4);P.y=gy+0.25;return;}
  if(!p.inCar)P.y=gy;
  p.spd=0;let aim=p.aimT>now;
  if(p.icon){p.icon.position.set(P.x,2.75,P.z);}
  if(p.cutGo){const G2=p.cutGo;const d=moveTo(p,G2.x,G2.z,G2.spd||3);animHuman(p.g,p.spd,p.t,!!G2.aim,false);if(d<0.25){p.cutGo=null;if(G2.face)face(p,G2.face.x,G2.face.z);}return;}
  if(cut.active&&p.kind!=='ped'){animHuman(p.g,0,p.t,!!p.cutAim,cut.speaker===p);return;}
  switch(p.kind){
  case 'ped':case 'target':
    if(p.kind==='target'&&p.aggro){p.state='flee';p.threat=ppos.clone();p.timer=3;}
    if(p.state==='calling'){p.timer-=dt;p.g.userData.armL.rotation.x=-2.6;face(p,ppos.x,ppos.z);if(p.timer<=0){setIcon(p,null);report(p.rep.sev,p.rep.pos,p.rep.car,p.rep.cid);p.state='flee';p.timer=6;p.threat=p.rep.pos;}return;}
    if(p.state==='flee'){p.timer-=dt;const dx=P.x-p.threat.x,dz=P.z-p.threat.z,d=Math.hypot(dx,dz)||1;moveTo(p,P.x+dx/d*3,P.z+dz/d*3,4.6);if(p.timer<=0){p.state='walk';placeLater(p);}break;}
    if(p.tgt){const d=moveTo(p,p.tgt.x,p.tgt.z,p.walkSpd||1.5);if(d<0.6){if(Math.random()<0.12){const [sx,sz]=CORN[p.ci];const ax=Math.random()<.5;const nbx=p.bx+(ax?sx:0),nbz=p.bz+(ax?0:sz);
        if(nbx>=0&&nbz>=0&&nbx<N&&nbz<N){p.bx=nbx;p.bz=nbz;const ns=[ax?-sx:sx,ax?sz:-sz];p.ci=CORN.findIndex(c=>c[0]===ns[0]&&c[1]===ns[1]);p.tgt=cornerPt(p.bx,p.bz,p.ci);break;}}
      if(Math.random()<0.1)p.dir*=-1;p.ci=(p.ci+p.dir+4)%4;p.tgt=cornerPt(p.bx,p.bz,p.ci);}}
    break;
  case 'cop':{
    if(p.state==='leave'){moveTo(p,P.x+Math.sin(p.leaveDir)*5,P.z+Math.cos(p.leaveDir)*5,2);if(d2(P,ppos)>70)removePerson(p);break;}
    if(!W.level){p.state='leave';break;}
    const chase=W.state==='chase'&&!player.inside;const tg=chase?ppos:W.last;const d=d2(P,tg);const shooter=W.level>=3;
    if(chase&&!player.car&&d<1.9)player.bustT+=dt*(shooter?0.6:1);
    if(d>(shooter&&chase?10:1.4))moveTo(p,tg.x,tg.z,chase?4.3:2.6);
    if(chase){face(p,ppos.x,ppos.z);if(now>(p.sayT||0)){p.sayT=now+rnd(5,9);npcSay(p,'cop');}}
    if(shooter&&chase&&d<32&&now>p.nextShot&&los(P,ppos)){p.nextShot=now+rnd(1.1,1.7);npcShoot(p,ppos,0.4,5,()=>hurtPlayer(5));}
    aim=aim||(shooter&&chase);break;}
  case 'enemy':{
    if(!p.aggro){if(d2(P,ppos)<(p.aggroR||24)&&los(P,ppos))p.aggro=true;else if(p.leader&&!p.leader.ko){const L=p.leader.g.position;if(d2(P,L)>2.6)moveTo(p,L.x+1.5,L.z+1,p.leader.spd||1.5);}else if(p.leader&&p.leader.ko)p.aggro=true;break;}
    if(now>(p.sayT||0)){p.sayT=now+rnd(6,12);npcSay(p,'crow');}
    let tg=player.car?player.car.g.position:ppos,isP=true;let bd=d2(P,tg);for(const a of allies){if(a.inCar||a.ko)continue;const d=d2(P,a.g.position);if(d<bd-6){bd=d;tg=a.g.position;isP=false;}}
    if(p.useCover&&covers.length){coverAI(p,tg,bd,isP);aim=p.peek||!p.cov;break;}
    if(bd>(p.range||11))moveTo(p,tg.x,tg.z,4.2);else if(bd<5)moveTo(p,P.x-(tg.x-P.x),P.z-(tg.z-P.z),2.5);
    face(p,tg.x,tg.z);aim=true;
    if(bd<36&&now>p.nextShot&&los(P,tg)){p.nextShot=now+rnd(1.0,1.7)*(p.boss?0.6:1);const T=tg;npcShoot(p,T,isP?0.38:0.5,p.dmg||6,()=>{if(isP)hurtPlayer(p.dmg||6);else{const a=allies.find(x=>x.g.position===T);if(a)damage(a,10);}});}
    break;}
  case 'ally':{
    if(p.inCar){P.copy(player.car?player.car.g.position:ppos);break;}
    let en=null,bd=34;for(const e of people){if(e.kind!=='enemy'||e.ko||!e.aggro)continue;const d=d2(P,e.g.position);if(d<bd){bd=d;en=e;}}
    const pd=d2(P,ppos);
    if(en){if(bd>14)moveTo(p,en.g.position.x,en.g.position.z,4.5);face(p,en.g.position.x,en.g.position.z);aim=true;if(now>p.nextShot&&los(P,en.g.position)){p.nextShot=now+rnd(0.8,1.3);npcShoot(p,en.g.position,0.55,0,()=>damage(en,28,false));}}
    else if(pd>4.5&&!(player.inside&&P.x<1500)){const a=p.slot||0;moveTo(p,ppos.x+Math.sin(a)*2.5,ppos.z+Math.cos(a)*2.5,pd>9?6:3.5);}
    if(player.inside&&P.x<1500){p.spd=0;break;}
    if(pd>60&&!player.car){P.set(ppos.x+rnd(-3,3),0,ppos.z+rnd(-3,3));pushOut(P,0.4);}
    p.hp=Math.min(p.max,p.hp+dt*6);break;}
  case 'friend':face(p,ppos.x,ppos.z);break;
  case 'clerk':if(d2(P,ppos)<9)p.g.rotation.y+=wrapA(Math.atan2(ppos.x-P.x,ppos.z-P.z)-p.g.rotation.y)*Math.min(1,dt*5);
    if(p.scared){animHuman(p.g,0,p.t,false,false);p.g.userData.armL.rotation.x=p.g.userData.armR.rotation.x=-2.9+Math.sin(p.t*14)*0.12;return;}break;
  }
  const u=p.g.userData;u.gun.visible=p.kind==='cop'||p.kind==='enemy'||(p.kind==='ally'&&save.story>=4);
  if(p.state!=='calling')animHuman(p.g,p.spd,p.t,aim,cut.speaker===p);
  if(p.crouch&&p.kind==='enemy'&&p.spd<0.5){u.legL.rotation.x=u.legR.rotation.x=-1.1;u.kneeL.rotation.x=u.kneeR.rotation.x=1.9;u.root.position.y=-0.36;u.root.rotation.x=0.25;}}

function updTrafficCar(c){const tg=c.phase==='turn'?c.wp2:c.wp;const P=c.g.position;
  if(d2(P,tg)<3.2){if(c.phase==='turn')c.phase='seg';else trafficNext(c);}
  const diff=wrapA(Math.atan2(tg.x-P.x,tg.z-P.z)-c.heading);let want=Math.abs(diff)>0.35?(c.T.big?4.5:6):(c.retire?16:c.T.cruise);if(redAhead(c))want=0;
  let bl=false;if(c.blockT<4)bl=aheadBlocked(c,9+(c.T.cs[0]-1.15));
  if(bl){c.blockT+=dt;want=0;if(c.blockT>1.3&&!c.honked&&d2(P,ppos)<20){c.honked=true;honk(P);}}else c.honked=false;
  if(bl){}else{c.blockT=Math.max(0,c.blockT-dt*0.5);if(c.blockT>=4)c.blockT=c.blockT>5.5?0:c.blockT+dt*2;}
  const thr=c.speed<want-0.5?1:0;driveCar(c,thr,clamp(diff*3,-1,1),want===0||c.speed>want+2,dt);}

function updScriptCar(c){const P=c.g.position;if(!c.path||!c.path.length){driveCar(c,c.speed>0.5?-1:0,0,false,dt);return;}
  const tg=c.path[0];const d=d2(P,tg);
  if(d<(c.path.length>1?(c.race?7:4):1.6)){c.path.shift();if(c.onPt)c.onPt(c);if(!c.path.length){c.speed=Math.min(c.speed,c.keepSpeed?c.speed:2);if(c.onDone){const f=c.onDone;c.onDone=null;f(c);}}return;}
  const diff=wrapA(Math.atan2(tg.x-P.x,tg.z-P.z)-c.heading);let want=c.want||14;if(Math.abs(diff)>0.45)want=Math.min(want,c.race?11:8);
  if(c.path.length>1&&!c.race){const n2=c.path[1];const a1=Math.atan2(tg.x-P.x,tg.z-P.z),a2=Math.atan2(n2.x-tg.x,n2.z-tg.z);if(Math.abs(wrapA(a2-a1))>0.6&&d<18)want=Math.min(want,9);}
  if(c.race&&c.path.length>1){const n2=c.path[1];const a1=Math.atan2(tg.x-P.x,tg.z-P.z),a2=Math.atan2(n2.x-tg.x,n2.z-tg.z);if(Math.abs(wrapA(a2-a1))>0.6&&d<22)want=Math.min(want,12);}
  if(c.path.length===1&&!c.keepSpeed)want=Math.min(want,Math.max(2.5,d*1.2));
  const thr=c.speed<want-0.5?1:(c.speed>want+1.5?-1:0);driveCar(c,thr,clamp(diff*3,-1,1),false,dt);}
function updChaser(c){const P=c.g.position;const tg=player.car?player.car.g.position:ppos;const d=d2(P,tg);const diff=wrapA(Math.atan2(tg.x-P.x,tg.z-P.z)-c.heading);
  let want=d<8?4:c.want||22;if(Math.abs(diff)>0.6)want=Math.min(want,10);const thr=c.speed<want-0.5?1:(c.speed>want+1.5?-1:0);driveCar(c,thr,clamp(diff*3,-1,1),false,dt);
  if(Math.abs(c.speed)<1&&d>9){c.stuck=(c.stuck||0)+dt;if(c.stuck>2){c.speed=-6;c.stuck=0;}}}
function scriptCar(c,pts,want,onDone){c.ai='script';c.path=pts.map(p=>new V3(p.x,0,p.z));c.want=want;c.onDone=onDone||null;c.driver=true;return c;}
// ---- cover fighting ----
let covers=[];
function coverAI(p,tg,bd,isP){const P=p.g.position;
  if(!p.cov||now>p.covT||d2(p.cov,tg)<4){let best=null,bs=1e9;for(const C of covers){const dc=d2(C,tg);if(dc<6||dc>36)continue;const sc=d2(P,C)+Math.abs(dc-15)*0.7+(C.taken&&C.taken!==p&&!C.taken.ko?60:0);if(sc<bs){bs=sc;best=C;}}
    if(p.cov&&p.cov.taken===p)p.cov.taken=null;p.cov=best;if(best)best.taken=p;p.covT=now+rnd(9,15);p.side=Math.random()<.5?-1:1;p.peekT=now+rnd(0.8,2);p.peek=false;}
  const C=p.cov;if(!C){if(bd>11)moveTo(p,tg.x,tg.z,4.2);face(p,tg.x,tg.z);p.peek=true;}
  else{let dx=C.x-tg.x,dz=C.z-tg.z;const dl=Math.hypot(dx,dz)||1;dx/=dl;dz/=dl;const hx=C.x+dx*(C.r+0.9),hz=C.z+dz*(C.r+0.9);
    if(now>p.peekT){p.peek=!p.peek;p.peekT=now+(p.peek?rnd(1.3,2.3):rnd(1.2,2.8));}
    const gx=p.peek?hx-dz*p.side*(C.r+0.9):hx,gz=p.peek?hz+dx*p.side*(C.r+0.9):hz;const far=Math.hypot(P.x-hx,P.z-hz)>3;
    if(Math.hypot(P.x-gx,P.z-gz)>0.25)moveTo(p,gx,gz,far?4.8:2.6);if(!far||p.peek)face(p,tg.x,tg.z);}
  if((p.peek||!C)&&bd<38&&now>p.nextShot&&los(P,tg)){p.nextShot=now+rnd(0.9,1.6);const T=tg;npcShoot(p,T,isP?0.36:0.5,p.dmg||6,()=>{if(isP)hurtPlayer(p.dmg||6);else{const a=allies.find(x=>x.g.position===T);if(a)damage(a,10);}});}
  p.crouch=!!C&&!p.peek;}
function addCover(x,z,r,kind){const g=new THREE.Group();g.position.set(x,groundY(x,z),z);
  if(kind==='barrel'){for(const [a,b] of [[-.45,-.3],[.45,.2],[0,.5]]){const m=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,1.25,10),M(pick(['#2a9d8f','#e76f51','#3d405b'])));m.position.set(a,.63,b);m.castShadow=true;g.add(m);}}
  else if(kind==='logs'){for(let k=0;k<3;k++){const m=new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,r*2,8).rotateZ(Math.PI/2),M('#7f5539'));m.position.set(0,.35+k*.6,(k%2)*.1);m.castShadow=true;g.add(m);}}
  else{const m=new THREE.Mesh(new THREE.BoxGeometry(r*2,1.5,r*2*0.55),M('#adb5bd'));m.position.y=.75;m.castShadow=true;g.add(m);}
  scene.add(g);solidBox(x,z,r*2,kind==='logs'?1.6:r*2*0.55+(kind==='barrel'?0.9:0));const C={x,z,r,g};covers.push(C);return C;}
// ---------- INPUT ----------
const keys={};let mouseDown=false,locked=false,hadLock=false;
const canvas=renderer.domElement;
function exitLock(){try{if(document.pointerLockElement)document.exitPointerLock();}catch(e){}}
canvas.addEventListener('click',()=>{audio();if(!isTouch&&state==='play'&&!paused&&!cut.active){try{const r=canvas.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch(e){}}});
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;if(locked)hadLock=true;else if(state==='play'&&!paused&&!cut.active&&hadLock&&!panelOpen&&!mapOpen)pause(true);});
canvas.addEventListener('mousedown',e=>{if(e.button===0)mouseDown=true;});
addEventListener('mouseup',e=>{if(e.button===0)mouseDown=false;});
addEventListener('mousemove',e=>{if(state!=='play'||paused||cut.active)return;if(locked||(e.buttons&2)){player.yaw-=e.movementX*0.0024;player.pitch=clamp(player.pitch+e.movementY*0.002,-0.25,0.9);player.mouseT=now;}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;mouseDown=false;});
addEventListener('keydown',e=>{audio();if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  if(keys[e.code]&&e.repeat)return;keys[e.code]=true;handleKey(e);});
function handleKey(e){
  if(cut.active){if(e.code==='Space'&&cut.skip)cut.skip();if(e.code==='Enter'){cut.skipAll=true;if(cut.skip)cut.skip();}return;}
  if(state!=='play')return;
  if(e.code==='Escape'||e.code==='KeyP'){if(panelOpen)closePanel();else if(mapOpen)toggleMap();else pause(!paused);return;}
  if(paused)return;
  if(e.code==='KeyM'){toggleMap();return;}
  if(e.code==='KeyV'||e.code==='Tab'){if(e.preventDefault)e.preventDefault();if(player.car&&!cut.active)carMenu();return;}
  if(mapOpen||panelOpen)return;
  if(e.code==='KeyE'){if(busyRespawn||player.anim)return;if(player.car){if(Math.abs(player.car.speed)<14)exitCar(true);else toast('Сначала притормози!');}else enterCar(true);}
  if(e.code==='KeyF')interact();
  const wi=['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code);if(wi>=0){const w=WORDER[wi];if(player.weapons[w]){player.cur=w;}else toast(`У тебя нет: ${WEAP[w].name}`);}
  if(e.code==='KeyQ'){const own=WORDER.filter(w=>player.weapons[w]);player.cur=own[(own.indexOf(player.cur)+1)%own.length];if(isTouch)toast(WEAP[player.cur].name);}}
const doKey=code=>handleKey({code});
// ---------- TOUCH ----------
const joy={x:0,y:0,id:null,ox:0,oy:0},look={id:null,x:0,y:0},tbtn={fire:false,jump:false};
{const jz=$('joyz'),lz=$('lookz'),jb=$('joyb'),jk=$('joyk');
 const tfind=(e,id)=>{if(id==null)return null;for(const t of e.changedTouches)if(t.identifier===id)return t;return null;};
 jz.addEventListener('touchstart',e=>{e.preventDefault();audio();const t=e.changedTouches[0];joy.id=t.identifier;joy.ox=t.clientX;joy.oy=t.clientY;joy.x=joy.y=0;jb.style.left=t.clientX+'px';jb.style.top=t.clientY+'px';jb.style.display='block';jk.style.transform='';},{passive:false});
 lz.addEventListener('touchstart',e=>{e.preventDefault();audio();const t=e.changedTouches[0];look.id=t.identifier;look.x=t.clientX;look.y=t.clientY;},{passive:false});
 addEventListener('touchmove',e=>{const t=tfind(e,joy.id);if(t){let dx=t.clientX-joy.ox,dy=t.clientY-joy.oy;const l=Math.hypot(dx,dy),m=55;if(l>m){dx*=m/l;dy*=m/l;}joy.x=dx/m;joy.y=dy/m;jk.style.transform=`translate(${dx}px,${dy}px)`;}
   const u=tfind(e,look.id);if(u&&state==='play'&&!paused&&!cut.active){player.yaw-=(u.clientX-look.x)*0.007;player.pitch=clamp(player.pitch+(u.clientY-look.y)*0.004,-0.25,0.9);look.x=u.clientX;look.y=u.clientY;player.mouseT=now;}},{passive:true});
 const tend=e=>{if(tfind(e,joy.id)){joy.id=null;joy.x=joy.y=0;jb.style.display='none';}if(tfind(e,look.id))look.id=null;};
 addEventListener('touchend',tend);addEventListener('touchcancel',tend);
 const tb=(id,down,up)=>{const b=$(id);b.addEventListener('touchstart',e=>{e.preventDefault();e.stopPropagation();audio();b.classList.add('on');if(down)down();},{passive:false});const u=e=>{e.preventDefault();b.classList.remove('on');if(up)up();};b.addEventListener('touchend',u);b.addEventListener('touchcancel',u);};
 tb('tFire',()=>tbtn.fire=true,()=>tbtn.fire=false);tb('tCloth',()=>tbtn.cloth=true,()=>tbtn.cloth=false);tb('tLeft',()=>tbtn.left=true,()=>tbtn.left=false);tb('tRight',()=>tbtn.right=true,()=>tbtn.right=false);tb('tGas',()=>tbtn.gas=true,()=>tbtn.gas=false);tb('tBrake',()=>tbtn.brake=true,()=>tbtn.brake=false);tb('tJump',()=>tbtn.jump=true,()=>tbtn.jump=false);
 tb('tTrick',()=>tbtn.trick=true,()=>tbtn.trick=false);tb('tCarMenu',()=>doKey('KeyV'));
 tb('tCar',()=>doKey('KeyE'));tb('tAct',()=>doKey('KeyF'));tb('tWeap',()=>doKey('KeyQ'));tb('tMap',()=>doKey('KeyM'));tb('tPause',()=>doKey('Escape'));}
$('skipBtn').onclick=e=>{e.stopPropagation();cut.skipAll=true;if(cut.skip)cut.skip();};
document.addEventListener('pointerdown',e=>{if(cut.active&&e.target!==$('skipBtn')&&cut.skip)cut.skip();});
// ---------- TILT ----------
const tilt={on:false,steer:0,got:false};
function onMotion(e){const g=e.accelerationIncludingGravity;if(!g||g.y==null)return;tilt.got=true;const ang=(screen.orientation&&screen.orientation.angle!=null)?screen.orientation.angle:(window.orientation||0);
  let v=ang===90?-g.y:(ang===270||ang===-90)?g.y:-g.x;v/=4.5;if(Math.abs(v)<0.08)v=0;tilt.steer=clamp(v,-1,1);}
function setTilt(on){tilt.on=on;$('bTilt').textContent='Руль наклоном: '+(on?'вкл':'выкл');if(!on){tilt.steer=0;return;}
  const go=()=>{addEventListener('devicemotion',onMotion);setTimeout(()=>{if(tilt.on&&!tilt.got){toast('Наклон здесь не работает. Рули джойстиком (в версии на GitHub наклон работает)');setTilt(false);}},2500);};
  try{if(window.DeviceMotionEvent&&typeof DeviceMotionEvent.requestPermission==='function'){DeviceMotionEvent.requestPermission().then(r=>{if(r==='granted')go();else{toast('Наклон не разрешён');setTilt(false);}}).catch(()=>setTilt(false));}else go();}catch(e){setTilt(false);}}

$('bTilt').onclick=()=>setTilt(!tilt.on);
addEventListener('keyup',e=>{keys[e.code]=false;});

// ---------- INTERACT / SHOPS ----------
const ICO={
 fire:'<circle cx="24" cy="24" r="14"/><circle class="f" cx="24" cy="24" r="3.5"/><path d="M24 4v9M24 35v9M4 24h9M35 24h9"/>',
 left:'<path class="f" d="M31 9L13 24l18 15z"/>',right:'<path class="f" d="M17 9l18 15-18 15z"/>',
 gas:'<rect x="15" y="5" width="18" height="30" rx="5"/><path d="M20 13h8M20 20h8M20 27h8M24 35v8"/>',
 brake:'<rect x="7" y="12" width="34" height="19" rx="6"/><path d="M14 21.5h20M24 31v11"/>',
 hand:'<path d="M14 42L33 10"/><circle class="f" cx="34" cy="9" r="5"/><path d="M6 42h22"/>',
 wheelie:'<circle cx="13" cy="36" r="7"/><circle cx="35" cy="15" r="7"/><path d="M13 36L35 15M22 27l-4-9h7"/><path d="M4 45h20"/>',
 menu:'<path d="M8 13h32M8 24h32M8 35h32"/><circle class="f" cx="16" cy="13" r="4"/><circle class="f" cx="31" cy="24" r="4"/><circle class="f" cx="21" cy="35" r="4"/>',
 jump:'<circle class="f" cx="24" cy="8" r="4.5"/><path d="M24 14v13M24 27l-7 9M24 27l7 9M15 18l9 3 9-3"/><path d="M8 44h32"/>',
 car:'<path d="M5 31v-7l6-9h21l8 9h3v7z"/><circle class="f" cx="14" cy="33" r="4.5"/><circle class="f" cx="34" cy="33" r="4.5"/><path d="M14 16v8M24 15v9"/>',
 act:'<path d="M17 26V12a3 3 0 0 1 6 0v11M23 22V9a3 3 0 0 1 6 0v13M29 22v-9a3 3 0 0 1 6 0v15c0 9-5 14-12 14s-10-4-13-9l-3-6a3 3 0 0 1 5-3l4 5"/>',
 weap:'<path class="f" d="M5 13h34v9H23l-2 4h-4l-2 13H8l2-13-5-4z"/><path d="M39 13v-3"/>',
 cloth:'<path d="M17 8L6 14l4 9 5-2v19h18V21l5 2 4-9-11-6c-1 4-4 6-7 6s-6-2-7-6z"/>',
 map:'<path d="M6 12l11-4 14 4 11-4v28l-11 4-14-4-11 4z"/><path d="M17 8v28M31 12v28"/>',
 pause:'<rect class="f" x="13" y="10" width="7" height="28" rx="2"/><rect class="f" x="28" y="10" width="7" height="28" rx="2"/>'};
const svgI=k=>'<svg viewBox="0 0 48 48">'+ICO[k]+'</svg>';
for(const [id,k] of [['tFire','fire'],['tLeft','left'],['tRight','right'],['tGas','gas'],['tBrake','brake'],['tTrick','hand'],['tCarMenu','menu'],['tJump','jump'],['tCar','car'],['tAct','act'],['tWeap','weap'],['tCloth','cloth'],['tMap','map'],['tPause','pause']])$(id).innerHTML=svgI(k);
let panelOpen=false,mapOpen=false;
function nearDoor(){if(player.inside)return null;for(const s of SPEC)if(d2(ppos,s.door)<2.8)return s;return null;}
function promptText(){const t=promptText0();return isTouch?t.replace(/^F —/,'ДЕЙСТВИЕ:').replace(/^E —/,'МАШИНА:').replace('(1–4)','(кнопка ОРУЖИЕ)'):t;}
function promptText0(){if(player.car||cut.active||busyRespawn||busyDoor||player.anim)return '';
  if(player.inside){const I=INT[player.inside];if(d2(ppos,I.exit)<2.6)return 'F — выйти на улицу';if(I.spot&&d2(ppos,I.spot)<2.2)return spotLabel(player.inside);return '';}
  const smn=nearSide();if(smn)return 'F — начать миссию «'+smn.name+'»';
  const s=nearDoor();
  if(s){if(s.id==='police')return 'Полиция: туда лучше не заходить';if(s.yard)return '';return 'F — войти: '+s.name;}
  for(const p of people)if(p.kind==='friend'&&d2(p.g.position,ppos)<3)return 'F — поговорить';
  let c=null;for(const k of cars)if(nearCar(k,ppos,2.6)){c=k;break;}if(c)return 'E — сесть: '+carDesc(c);return '';}
function spotLabel(id){if(SP[id].store){if(mission&&mission.robSpot)return '';return save.story>=5?(player.cur==='fists'?'Возьми оружие (1–4), чтобы ограбить кассу':'F — ограбить кассу'):'Кассир: «Здравствуйте! Хорошего дня!»';}
  return {home:'F — кровать: сохраниться и поспать',pizza:save.story>=5?(mission&&mission.pizza?'F — закончить смену':'F — работа курьером'):'Пепе: «Работай хорошо, Макс!»',guns:'F — купить оружие',clothes:'F — выбрать одежду',bar:save.story>=5?'F — взять заказ у бармена':'Бармен: «Заходи позже»',hosp:'F — вылечиться ($100)'}[id]||'';}
function interact(){if(player.car||busyRespawn||busyDoor||player.anim)return;
  if(player.inside){const id=player.inside,I=INT[id];if(d2(ppos,I.exit)<2.6)return goOutside();if(!I.spot||d2(ppos,I.spot)>2.2)return;
    if(SP[id].store){if(save.story<5)return;if(player.cur==='fists')return toast('Без оружия кассир не испугается');if(mission)return toast('Сначала закончи текущее дело');startMission('Ограбление',m=>robStore(m,SP[id]));return;}
    switch(id){case 'home':openHome();break;case 'guns':openGuns();break;case 'clothes':openClothes();break;
     case 'hosp':if(player.hp>=100)toast('Ты и так здоров!');else if(player.money<100)toast('Нужно $100');else{give(-100);player.hp=100;sfx.ok();toast('Доктор тебя подлечил');}break;
     case 'pizza':if(save.story<5)break;if(mission&&mission.pizza){mission.stop=true;failMission('');}else if(mission)toast('Сначала закончи текущее дело');else startMission('Смена курьера',pizzaJob);break;
     case 'bar':if(save.story<5)break;if(mission)toast('Сначала закончи текущее дело');else startMission('Заказ',contract);break;}return;}
  const smn=nearSide();if(smn){startSide(smn);return;}
  const s=nearDoor();
  if(!s){const f=people.find(p=>p.kind==='friend'&&d2(p.g.position,ppos)<3);if(f)bark(f.who,pick(f.lines));return;}
  if(s.id==='police'){toast('Полицейский участок закрыт для гостей');return;}if(s.yard)return;
  if(INT[s.id])goInside(s.id);}
function openPanel(t,s,items){panelOpen=true;exitLock();beep(1175,.15,'sine',.06);beep(880,.3,'sine',.06,.12);engineMute();$('pt').textContent=t;$('ps').textContent=s;const L=$('pl');L.innerHTML='';
  for(const it of items){const d=document.createElement('div');d.className='item';if(it.col){const sw=document.createElement('span');sw.className='sw';sw.style.background=it.col;d.append(sw);}
    const tx=document.createElement('div');tx.textContent=it.label;const sm=document.createElement('small');sm.textContent=it.sub||'';tx.append(sm);d.append(tx);
    const b=document.createElement('button');b.className='btn';b.textContent=it.btn;b.disabled=!!it.dis;b.onclick=()=>{it.act();if(panelOpen&&it.reopen)it.reopen();};d.append(b);L.append(d);}
  $('panel').classList.remove('hide');}
function carMenu(){const items=[];
  const bk=player.car&&player.car.T.bike;for(const k of Object.keys(DMODES))if(k!=='wheelie'||bk)items.push({label:'Езда: '+DMODES[k].n,sub:DMODES[k].d,btn:player.driveMode===k?'Выбран':'Выбрать',dis:player.driveMode===k,act:()=>{player.driveMode=k;localStorage.setItem('gd-drive-mode',k);toast('Режим езды: '+DMODES[k].n);},reopen:carMenu});
  for(const w of WORDER)if(player.weapons[w])items.push({label:'Оружие: '+WEAP[w].name,sub:w==='fists'?'':'Патроны: '+(player.ammo[w]||0),btn:player.cur===w?'В руках':'Взять',dis:player.cur===w,act:()=>{player.cur=w;},reopen:carMenu});
  items.push({label:'Карта города',sub:'Посмотреть, куда ехать',btn:'Открыть',act:()=>{closePanel();toggleMap();}});
  items.push({label:'Пауза',sub:'Сохранение и выход',btn:'Открыть',act:()=>{closePanel();pause(true);}});
  openPanel('Меню машины','Выбери режим езды, оружие или открой карту',items);}
function closePanel(){panelOpen=false;$('panel').classList.add('hide');}
$('pclose').onclick=closePanel;
function buy(price){if(player.money<price){toast('Не хватает денег');sfx.bad();return false;}give(-price);sfx.cash();return true;}
function openGuns(){const it=[];
  for(const k of ['pistol','smg','shotgun']){const w=WEAP[k];if(!player.weapons[k])it.push({label:w.name,sub:`$${w.price} · ${w.pack} патронов в комплекте`,btn:'Купить',act:()=>{if(buy(w.price)){player.weapons[k]=1;player.ammo[k]+=w.pack;player.cur=k;toast(`Куплено: ${w.name}`);}},reopen:openGuns});
    else it.push({label:`Патроны: ${w.name}`,sub:`$${w.ap} · +${w.pack} (сейчас ${player.ammo[k]})`,btn:'Купить',act:()=>{if(buy(w.ap)){player.ammo[k]+=w.pack;}},reopen:openGuns});}
  it.push({label:'Бронежилет',sub:`$400 · защищает от пуль (сейчас ${Math.round(player.armor)})`,btn:'Купить',dis:player.armor>=100,act:()=>{if(buy(400))player.armor=100;},reopen:openGuns});
  openPanel('Пушки Пита',`У тебя $${player.money}. Пит: «Выбирай, только без глупостей в моём магазине».`,it);}
function openClothes(){const it=OUTFITS.map((o,i)=>({col:o.shirt,label:o.name[0].toUpperCase()+o.name.slice(1),sub:player.outfit===i?'Надето сейчас':player.nextOutfit===i?'Выбрано: держи кнопку смены одежды 5 секунд':player.owned.includes(i)?'Уже куплено':`$${o.price}`,btn:player.outfit===i?'Надето':player.owned.includes(i)?'Выбрать':'Купить',dis:player.outfit===i,
  act:()=>{if(!player.owned.includes(i)){if(!buy(o.price))return;player.owned.push(i);}player.nextOutfit=i;toast(isTouch?'Зажми кнопку ОДЕЖДА на 5 секунд, чтобы переодеться':'Зажми C на 5 секунд, чтобы переодеться');},reopen:openClothes}));
  openPanel('Модный Енот',`У тебя $${player.money}. Выбери одежду, потом зажми ${isTouch?'кнопку ОДЕЖДА':'C'} на 5 секунд. Полиция ищет человека в той одежде, в которой его видели.`,it);}
function setOutfit(i){player.outfit=i;dress(player.g,OUTFITS[i]);}
function openHome(){openPanel('Дом Макса','Здесь можно сохраниться и отдохнуть.',[
  {label:'Сохранить игру',sub:mission?'Нельзя во время задания':'Прогресс, деньги, оружие и одежда',btn:'Сохранить',dis:!!mission,act:()=>{saveGame();closePanel();}},
  {label:'Поспать',sub:'Здоровье станет полным',btn:'Поспать',act:()=>{player.hp=100;toast('Макс выспался. Здоровье полное!');closePanel();}}]);}

// ---------- SAVE ----------
const SKEY='goryachaya-dostavka-save-v1';
function saveGame(silent){const d={v:1,story:save.story,side:save.side||{},stats:save.stats,money:player.money,hp:player.hp,armor:player.armor,weapons:player.weapons,ammo:player.ammo,cur:player.cur,outfit:player.outfit,owned:player.owned,t:Date.now()};
  try{localStorage.setItem(SKEY,JSON.stringify(d));if(!silent)toast('Игра сохранена!');else toast('Автосохранение');}catch(e){toast('Браузер не дал сохранить игру');}}
function loadData(){try{const d=JSON.parse(localStorage.getItem(SKEY));return d&&d.v===1?d:null;}catch(e){return null;}}

// ---------- RESPAWN ----------
let busyRespawn=false;
async function respawn(kind){if(busyRespawn)return;busyRespawn=true;failMission(kind==='hosp'?'Макс потерял сознание':'Макса поймала полиция');
  sfx.bad();big(kind==='hosp'?'Ты в отключке':'Тебя поймали!',kind==='hosp'?'Врачи уже едут…':'Полиция забирает часть денег…',2.6);
  await waitReal(1.6);fade(1);await waitReal(0.8);
  if(player.car)exitCar();player.anim=null;engineStop();const lost=Math.min(player.money,kind==='hosp'?100:Math.round(player.money*0.1)+50);give(-lost);
  clearWanted();for(const p of [...people])if(p.kind==='cop')removePerson(p);for(const c of [...cars])if(c.type==='police'&&(c.ai==='police'||c.retire))removeCar(c);
  player.inside=null;const d=doorOf(kind==='hosp'?'hosp':'police');ppos.set(d.x,0,d.z+2);player.yaw=0;player.g.rotation.set(0,0,0);player.hp=100;player.bustT=0;player.vy=0;
  allies.forEach((a,i)=>{a.inCar=false;a.g.visible=true;a.g.position.set(d.x-2+i*2,0,d.z+4);});
  fade(0);toast(lost?`Потеряно $${lost}`:'Ты снова в строю');busyRespawn=false;}

// ---------- STORY ----------
function ensureAllies(){if(allies.length)return;const pk={x:bc(0),z:bc(3)};[['bingo',-1.5],['red',0],['den',1.5]].forEach(([w,o],i)=>{const near=d2(ppos,pk)>40?ppos:pk;const a=addPerson('ally',NPC[w],near.x+o*1.5,near.z+2);a.who=w;a.slot=Math.PI+(i-1)*0.9;a.hp=a.max=150;a.keep=true;cut.cast[w]=a;allies.push(a);});}
function removeAllies(){allies.forEach(removePerson);allies=[];}
function ensureScooter(){const P=doorOf('pizza');let sc=cars.find(c=>c.T.bike&&c.story);if(sc&&d2(sc.g.position,P)>40&&player.car!==sc){removeCar(sc);sc=null;}
  if(!sc){sc=addCar('scooter',0,P.x+5,P.z+9.5,Math.PI/2,'parked');sc.story=true;}return sc;}
function walkIn(p,x,z,spd,fx,fz){p.cutGo={x,z,spd:spd||3,face:fx!=null?{x:fx,z:fz}:null};}
const arrived=(...ps)=>()=>ps.every(p=>!p||!p.cutGo);
function ambushPlan(){const c=player.car;if(!c||Math.abs(c.speed)<3)return null;const P=c.g.position;const F=roadProj(P);if(d2(F.pt,P)>7)return null;
  const A=nodeP(F.a),B=nodeP(F.b);const fx=Math.sin(c.heading),fz=Math.cos(c.heading);const n=((B.x-A.x)*fx+(B.z-A.z)*fz)>0?F.b:F.a;const NP=nodeP(n);const d=d2(NP,P);if(d<28||d>55)return null;
  const ax=Math.abs(NP.x-P.x)>Math.abs(NP.z-P.z);const rdx=ax?Math.sign(NP.x-P.x):0,rdz=ax?0:Math.sign(NP.z-P.z);
  const sides=[[rdz,-rdx],[-rdz,rdx]].filter(([sx,sz])=>{const i=n[0]+sx,j=n[1]+sz;return i>=0&&j>=0&&i<=N&&j<=N;});if(!sides.length)return null;const [sx,sz]=pick(sides);
  const rx=sz,rz=-sx;const v=Math.abs(c.speed),stopD=Math.min(d-8,v*v/48+12);const start=new V3(NP.x+sx*46+rx*4,0,NP.z+sz*46+rz*4),mid=new V3(NP.x+sx*9+rx*4,0,NP.z+sz*9+rz*4),corner=new V3(NP.x-rdx*4+sx*2,0,NP.z-rdz*4+sz*2),stop=new V3(P.x+rdx*stopD+sx*1.5,0,P.z+rdz*stopD+sz*1.5);
  return {start,pts:[mid,corner,stop],stop,NP,sx,sz,rdx,rdz};}
let baseCovers=null;
function baseCoverSetup(){if(baseCovers)return;const cx=bc(7),cz=bc(0);const keep=covers;covers=[];
  for(const [x,z] of CRATES)covers.push({x:cx+x,z:cz+z,r:1.35});
  addCover(cx-8,cz+21.5,1.3,'barrel');addCover(cx+9,cz+22,1.3,'barrel');addCover(cx-17,cz+7,1.6,'block');addCover(cx+18,cz+6,1.6,'block');addCover(cx-3,cz+9,1.3,'barrel');addCover(cx+12,cz+1,1.6,'block');addCover(cx-11,cz+0.5,1.6,'block');
  baseCovers=covers;covers=keep;}
const STORY=[
{name:'Горячая пицца',run:async m=>{
  const I=INT.pizza,o=I.o;
  if(player.inside!=='pizza')await enterGoal('pizza','Иди на работу в пиццерию «Пицца Пепе»');
  placeInside('pizza',o.x+0.6,o.z-1.6,o.x,o.z-4.6);
  const pepe=I.clerk;cut.cast.pepe=pepe;const ph=pepe.home||pepe.g.position.clone();pepe.g.position.set(ph.x-2.6,0,ph.z-0.6);walkIn(pepe,ph.x,ph.z,2.2,ppos.x,ppos.z);
  const sc=ensureScooter();
  await cutscene([
   {cam:[o.x+4,2.6,o.z+2.5,o.x,1.4,o.z-3.5],snap:1,until:arrived(pepe),max:3},
   {who:'pepe',t:'Макс! Наконец-то! У нас срочный заказ: четыре большие пиццы.'},
   {who:'max',t:'Куда везти, синьор Пепе?'},
   {cam:[o.x-2.5,2,o.z-1,o.x,1.8,o.z-4.6],who:'pepe',t:'В порт, на старый склад. Там живёт какой-то Жаба. Говорят, он очень не любит ждать.'},
   {cam:[o.x+2.5,1.9,o.z-3.6,o.x+0.6,1.8,o.z-1.6],who:'max',t:'Жаба? Смешное имя. Уже лечу!'},
  ]);
  setTarget(I.exit);objective('Выйди на улицу: подойди к двери и нажми F');
  await until(()=>!player.inside);
  setTarget(sc.g.position);objective('Садись на скутер с пиццей: подойди к нему и нажми E');
  await until(()=>player.car===sc);
  const B=doorOf('base');deadline(170,'Пицца остыла, Жаба очень зол.');
  await goTo(B,'Отвези пиццу на склад в порту. Быстрее, пока горячая! Голубая линия покажет дорогу.',{r:7});
  clearDeadline();
  const y={x:B.x,z:B.z-14};placePlayer(y.x,y.z+6,y.x,y.z);
  const toad=actor(NPC.toad,y.x,y.z-9,y.x,y.z+6);toad.g.scale.setScalar(1.25);const c1=actor(NPC.crow,y.x-1.5,y.z-10,y.x,y.z+6),c2=actor(NPC.crow,y.x+1.5,y.z-10,y.x,y.z+6);
  walkIn(toad,y.x,y.z-1,1.8,y.x,y.z+6);walkIn(c1,y.x-2.8,y.z,2.4,y.x,y.z+6);walkIn(c2,y.x+2.8,y.z,2.4,y.x,y.z+6);face(player,y.x,y.z);
  cut.cast.toad=toad;cut.cast.crow=c1;m.cleanup.push(()=>{[toad,c1,c2].forEach(removePerson);});
  await cutscene([
   {cam:[y.x+6,3,y.z+11,y.x,1.6,y.z-3],snap:1,until:arrived(toad,c1,c2),max:5},
   {cam:[y.x+6,3,y.z+11,y.x,1.6,y.z+1],who:'toad',t:'Ква-ха-ха! Пицца приехала. А ты быстрый, курьер.'},
   {cam:[y.x-2,2,y.z+9.5,y.x,1.7,y.z+6],who:'max',t:'С вас сорок монет, пожалуйста.'},
   {cam:[y.x+1.5,2.4,y.z+3.5,y.x,2.1,y.z-1],who:'toad',t:'Денег не будет. Будет работа. Видишь эту коробку? Это моя особая посылка.'},
   {cam:[y.x-5,2.2,y.z+3,y.x-2.8,1.8,y.z],who:'crow',t:'Шеф, а вдруг он сбежит?'},
   {cam:[y.x+1.5,2.4,y.z+3.5,y.x,2.1,y.z-1],who:'toad',t:'Не сбежит. Если сбежит, мои Вороны найдут его, его скутер и его пиццерию.'},
   {who:'toad',t:'Отвезёшь посылку Гене Скользкому в Солнечный квартал. И чтобы ни один полицейский тебя не заметил!'},
   {cam:[y.x+2,1.9,y.z+9,y.x,1.7,y.z+6],who:'max',t:'Во что я ввязался…'},
  ]);
}},
{name:'Подозрительная посылка',run:async m=>{
  const dest=new V3(R(1),0,R(6)+12);m.noCrime=true;
  deadline(240,'Посылка не доставлена вовремя.');
  m.watch=()=>{if(W.level>=2)failMission('Полиция заметила посылку!');};
  const d0=Math.max(150,d2(WP,dest));
  if(!player.car){const sc=cars.find(c=>c.T.bike&&c.story);if(sc&&d2(sc.g.position,ppos)<60){setTarget(sc.g.position);objective('Садись на скутер: подойди и нажми E');await until(()=>!!player.car);}}
  setTarget(dest);objective('Отвези посылку Жабы Гене Скользкому в Солнечный квартал. Не нарушай правила!');
  let plan=null;await until(()=>{if(player.inside)return false;const dd=d2(ppos,dest);if(dd<d0*0.62||dd<45){plan=ambushPlan();if(plan)return true;}return dd<d0*0.4||dd<35;});
  clearDeadline();m.watch=null;
  for(const c of [...cars])if(c.ai==='traffic'&&d2(c.g.position,ppos)<70)removeCar(c);
  const pc=player.car;const h0=pc?pc.heading:player.g.rotation.y;
  if(!plan){const F=roadProj(ppos);const A=nodeP(F.a),B2=nodeP(F.b);const ax=Math.abs(A.x-B2.x)>1;let dx=ax?1:0,dz=ax?0:1;const far=(k)=>{const x=F.pt.x+dx*k,z=F.pt.z+dz*k;return Math.abs(x)<=H&&Math.abs(z)<=H;};if(!far(45)){dx=-dx;dz=-dz;}
    const st=new V3(F.pt.x+dx*45-dz*4,0,F.pt.z+dz*45+dx*4);const tx=ppos.x-F.pt.x,tz=ppos.z-F.pt.z,tl=Math.hypot(tx,tz)||1;const stop=new V3(F.pt.x+dx*7+tx/tl*2.5,0,F.pt.z+dz*7+tz/tl*2.5);
    plan={start:st,pts:[stop],stop,sx:-dz,sz:dx,rdx:-dx,rdz:-dz};}
  const van=addCar('van',3,plan.start.x,plan.start.z,Math.atan2(plan.pts[0].x-plan.start.x,plan.pts[0].z-plan.start.z),'parked');van.lizard=true;van.home=true;
  scriptCar(van,plan.pts,17,()=>{van.ai='parked';honk(van.g.position);});
  const b=actor(NPC.bingo,0,-999,0,0),r=actor(NPC.red,0,-999,0,0),dn=actor(NPC.den,0,-999,0,0);[b,r,dn].forEach(a=>a.g.visible=false);
  Object.assign(cut.cast,{bingo:b,red:r,den:dn});
  let ok=false;m.cleanup.push(()=>{if(!ok){[b,r,dn].forEach(removePerson);removeCar(van);}});
  let P=ppos.clone(),fx=Math.sin(h0),fz=Math.cos(h0),sx=Math.cos(h0),sz=-Math.sin(h0);
  const vanCam=()=>{const V=van.g.position,C=player.car?player.car.g.position:ppos;return [C.x-plan.rdx*7-plan.sx*2.5,3.6,C.z-plan.rdz*7-plan.sz*2.5,V.x,1.2,V.z];};
  const maxCam=()=>{const C=player.car?player.car.g.position:ppos;return [C.x-fx*7+sx*4,2.6,C.z-fz*7+sz*4,C.x+fx*6,1.2,C.z+fz*6];};
  await cutscene([
   {cam:vanCam,snap:1,wait:0.6},
   {cam:vanCam,until:()=>van.ai==='parked'||d2(van.g.position,plan.stop)<2.5,max:7},
   {do:()=>{shake=0.2;noise(.4,2400,.12);},cam:maxCam,until:()=>!player.car||Math.abs(player.car.speed)<0.6,max:3},
   {do:()=>{const C=player.car?player.car.g.position:ppos;P=C.clone();P.y=0;const V=van.g.position;let ddx=V.x-P.x,ddz=V.z-P.z;const dl=Math.hypot(ddx,ddz)||1;fx=ddx/dl;fz=ddz/dl;sx=fz;sz=-fx;
     const vh=van.heading,vrx=Math.cos(vh),vrz=-Math.sin(vh),vfx=Math.sin(vh),vfz=Math.cos(vh);
     const pl=[[b,V.x+vrx*1.7+vfx*0.8,V.z+vrz*1.7+vfz*0.8,0],[r,V.x-vfx*2.9,V.z-vfz*2.9,2.4],[dn,V.x-vrx*1.7+vfx*0.2,V.z-vrz*1.7+vfz*0.2,-2.4]];
     const dd=clamp(dl*0.45,3.5,6);pl.forEach(([a,x,z,o])=>{a.g.position.set(x,0,z);pushOut(a.g.position,0.4);a.g.visible=true;walkIn(a,P.x+fx*dd+sx*o,P.z+fz*dd+sz*o,3.4,P.x,P.z);});clunk();},
    cam:()=>[P.x-fx*4+sx*3,2.4,P.z-fz*4+sz*3,P.x+fx*7,1.4,P.z+fz*7],snap:1,until:arrived(b,r,dn),max:7},
   {do:()=>{if(player.car)exitCar(true);},wait:0.9},
   {do:()=>{face(player,b.g.position.x,b.g.position.z);}},
  ]);
  const cam=(dx,dy,dz,lx,lz)=>[P.x+fx*dz+sx*dx,dy,P.z+fz*dz+sz*dx,P.x+fx*lz+sx*lx,1.5,P.z+fz*lz+sz*lx];
  await cutscene([
   {cam:cam(6,3,-4,0,4),snap:1,who:'bingo',t:'Стоять! Приехали, курьер. Вылезай!'},
   {cam:cam(-4,2.2,2,2.4,6.5),who:'den',t:'Гони деньги и скутер. Это наш район!'},
   {cam:cam(2.5,2,4,0,0),who:'max',t:'Подождите! Это не мой скутер и не мои деньги. Я простой курьер пиццы.'},
   {cam:cam(4.5,2.2,2,-2.4,6.5),who:'red',t:'А что это за коробка у тебя? Посылка Воронов?'},
   {cam:cam(2.5,2,4,0,0),who:'max',t:'Да. Жаба заставляет меня её возить. Сказал, если откажусь, его Вороны меня найдут.'},
   {cam:cam(-3,2.2,2,0,6),who:'bingo',t:'Жаба… Этот зелёный гад и нам жить не даёт.'},
   {cam:cam(-4,2.2,2,2.4,6.5),who:'den',t:'Его Вороны захватили весь порт и пугают весь город.'},
   {cam:cam(-3,2.2,2,0,6),who:'bingo',t:'Ладно, курьер, извини за наезд. Я Бинго, это Рыжий и Дэн. Мы банда Ящериц.'},
   {who:'bingo',t:'Давай вместе выгоним Воронов из Пальмограда.'},
   {cam:cam(2.5,2,4,0,0),who:'max',t:'Я за! Но у них пушки, а у меня только пицца.'},
   {cam:cam(4.5,2.2,2,-2.4,6.5),who:'red',t:'Значит, нужны деньги на оружие. Я знаю один магазин… Продукты «Ромашка». Касса там всегда полная.'},
   {cam:cam(6,3,-4,0,4),who:'bingo',t:'Решено. К Гене не поедем. Садись в наш фургон, поехали!'},
  ]);
  ok=true;[[b,'bingo'],[r,'red'],[dn,'den']].forEach(([a,w],i)=>{a.kind='ally';a.who=w;a.slot=Math.PI+(i-1)*0.9;a.hp=a.max=150;a.keep=true;allies.push(a);});
}},
{name:'Касса «Ромашки»',run:async m=>{
  ensureAllies();const S=doorOf('shop1');const I=INT.shop1;m.robSpot=true;
  await goTo(S,'Едь с бандой к магазину «Ромашка». Можно взять фургон Ящериц или любую машину (E)',{r:6});
  if(player.car)exitCar(true);allies.forEach((a,i)=>{if(a.inCar){a.inCar=false;a.g.visible=true;a.g.position.set(ppos.x+rnd(-1,1),0,ppos.z+rnd(-1,1));pushOut(a.g.position,0.4);}walkIn(a,S.x-3+i*3,S.z+3,2.6,S.x,S.z);});
  await cutscene([
   {cam:[S.x+6,2.6,S.z+7,S.x,1.6,S.z],snap:1,do:()=>{setTimeout(()=>{player.cutGo={x:S.x,z:S.z+1.8,spd:3,face:{x:S.x,z:S.z}};},500);},until:()=>arrived(...allies)()&&!player.cutGo,max:5},
   {who:'bingo',t:'Макс, заходи и требуй кассу. Мы постоим на шухере!'},
   {who:'max',t:'Ладно… Только быстро!'},
  ]);
  await enterGoal('shop1','Зайди в магазин «Ромашка»');
  setTarget(I.spot);objective('Подойди к кассиру и пригрози ему!');
  await until(()=>d2(ppos,I.spot)<2.5);
  bark('max','Это ограбление! Деньги в пакет, быстро!');I.clerk.scared=true;m.cleanup.push(()=>I.clerk.scared=false);
  const t0=now;until(()=>now>t0+2.6).then(()=>bark('cashier','Ой-ой-ой! Берите всё, только не трогайте мои булочки!')).catch(()=>{});
  await holdAt(I.spot,6,'Кассир складывает деньги в пакет… не отходи!');
  give(1500);sfx.cash();toast('+$1500');bark('cashier','Алло, полиция! Нас грабят!');
  report(2,S.clone(),crimeCar(S),++crimeSeq);W.state='chase';W.level=Math.max(W.level,2);
  setTarget(I.exit);objective('Выбегай на улицу, полиция уже едет!');
  await until(()=>!player.inside);setTarget(null);objective(isTouch?'Оторвись от полиции! Спрячься, смени машину или переоденься (держи ОДЕЖДА 5 секунд).':'Оторвись от полиции! Спрячься, смени машину или переоденься (держи C 5 секунд).');
  await until(()=>W.level===0);
  if(player.car)exitCar(true);
  allies.forEach((a,i)=>{if(a.inCar||d2(a.g.position,ppos)>15){a.inCar=false;a.g.visible=true;a.g.position.set(ppos.x+Math.sin(i*2.1)*6,0,ppos.z+Math.cos(i*2.1)*6);pushOut(a.g.position,0.4);}const tx=ppos.x+Math.sin(i*2.1)*2.4,tz=ppos.z+Math.cos(i*2.1)*2.4;walkIn(a,tx,tz,4.5,ppos.x,ppos.z);});
  await cutscene([
   {cam:[ppos.x+5,3,ppos.z+5,ppos.x,1.5,ppos.z],snap:1,until:arrived(...allies),max:4},
   {who:'den',t:'Фух! Кажется, оторвались!'},
   {who:'bingo',t:'Полторы тысячи! Этого хватит на пушки.'},
   {who:'red',t:'Едем к Питу. Он продаёт оружие и не задаёт лишних вопросов.'},
  ]);
}},
{name:'Пушки Пита',run:async m=>{
  ensureAllies();const S=doorOf('guns');const I=INT.guns,o=I.o;
  await goTo(S,'Едь в оружейный магазин «Пушки Пита»',{r:6});
  await enterGoal('guns','Заходи в «Пушки Пита»');
  placeInside('guns',o.x+0.6,o.z-2.6,o.x,o.z-5.4);
  allies.forEach((a,i)=>{a.inCar=false;a.g.visible=true;a.g.position.set(I.exit.x+(i-1)*0.8,0,I.exit.z-0.3);walkIn(a,o.x-3+i*1.6,o.z+0.5,2.6,o.x,o.z-5);});
  const pit=I.clerk;cut.cast.pit=pit;const ph=pit.home||pit.g.position.clone();pit.g.position.set(ph.x+2.6,0,ph.z-0.8);walkIn(pit,ph.x,ph.z,2,ppos.x,ppos.z);
  await cutscene([
   {cam:[o.x+5,2.6,o.z+3,o.x,1.6,o.z-4],snap:1,until:()=>arrived(pit,...allies)(),max:4},
   {who:'pit',t:'О, новые лица. Чего надо, ребята?'},
   {who:'max',t:'Нам нужно оружие. Мы идём против Воронов.'},
   {cam:[o.x+1.5,2,o.z-2.2,o.x,1.9,o.z-5.4],who:'pit',t:'Против Жабы? Тогда вам скидка! Держите пистолеты и автомат.'},
   {do:()=>{give(-1200);player.weapons.pistol=1;player.weapons.smg=1;player.ammo.pistol+=60;player.ammo.smg+=150;player.cur='pistol';}},
   {cam:[o.x-5,2.2,o.z+3,o.x-1,1.6,o.z+0.5],who:'bingo',t:'Ну всё, Жаба. Мы идём за тобой.'},
   {who:'den',t:'Только осторожно. Вороны просто так не сдадутся.'},
  ]);
  toast(isTouch?'Кнопка ОРУЖИЕ меняет пистолет и автомат. ОГОНЬ — стрелять':'Оружие: 1 — кулаки, 2 — пистолет, 3 — автомат. ЛКМ — стрелять');
}},
{name:'Гнездо Воронов',run:async m=>{
  ensureAllies();const B=doorOf('base');const cx=bc(7),cz=bc(0);
  await goTo(B,'Едь к Гнезду Воронов в порту. Пора покончить с Жабой!',{r:16});
  baseCoverSetup();covers=baseCovers.slice();m.cleanup.push(()=>{covers=[];});m.noCops=true;m.noCrime=true;clearWanted();
  const en=[];m.cleanup.push(()=>en.forEach(removePerson));
  const crow=(x,z,hp)=>{const e=addPerson('enemy',NPC.crow,x,z);e.hp=e.max=hp||45;e.dmg=4;e.mission=true;e.keep=true;e.aggroR=40;e.useCover=true;en.push(e);return e;};
  const red=allies.find(a=>a.who==='red');if(red)red.invuln=true;
  if(player.car){exitCar(true);}
  // wave 1: crows run out of the warehouse
  const w1=[];for(let k=0;k<4;k++){const e=crow(cx-3+k*1.8,cz-9);w1.push(e);}
  const toad=actor(NPC.toad,cx,cz-9.5,B.x,B.z);toad.g.scale.setScalar(1.3);cut.cast.toad=toad;m.cleanup.push(()=>removePerson(toad));
  walkIn(toad,cx,cz-3,1.8,B.x,B.z);w1.forEach((e,k)=>{e.cutGo={x:cx-12+k*7.2,z:cz+rnd(-1,3),spd:4,face:{x:B.x,z:B.z},aim:true};});
  await cutscene([
   {cam:[cx+7,3.2,cz+8,cx,1.6,cz-5],snap:1,until:arrived(toad,...w1),max:5},
   {cam:[cx+3,2.2,cz+1,cx,2,cz-3],who:'toad',t:'Опять этот курьер! И Ящерицы с ним! Вороны, взять их!'},
   {do:()=>{walkIn(toad,cx,cz-10,2.4);},cam:()=>[ppos.x-4,2.6,ppos.z+5,ppos.x,1.5,ppos.z-6],who:'bingo',t:'Вперёд, Ящерицы! За Пальмоград!'},
  ]);
  removePerson(toad);
  toast(isTouch?'Прячься за ящиками и бочками! Вороны тоже прячутся.':'Прячься за ящиками и бочками! Вороны тоже прячутся.');
  const waveObj=(w)=>until(()=>{const left=en.filter(e=>!e.ko).length;objective(`Волна ${w} из 3. Осталось Воронов: ${left}`);const nx=en.find(e=>!e.ko);setTarget(nx?nx.g.position:null);return left===0;});
  w1.forEach(e=>e.aggro=true);big('Волна 1','Вороны прячутся за ящиками',2);
  await waveObj(1);player.hp=100;toast('Волна пройдена! Здоровье восстановлено');
  // wave 2: reinforcements in black vans
  big('Волна 2','Подкрепление Воронов!',2.5);sfx.bad();
  const vans=[];for(const [k,sd] of [[0,-1],[1,1]]){const sxp=cx+sd*70,szp=cz+35+(sd>0?-4:4);const v=addCar('van',null,sxp,szp,sd>0?-Math.PI/2:Math.PI/2,'parked');v.g.traverse(o=>{if(o.material&&o.material.color&&o.material.type==='MeshPhongMaterial'&&o.material!==glassM&&o.material!==chromeM)o.material=PMat('#16161d');});
    vans.push(v);m.cleanup.push(()=>removeCar(v));scriptCar(v,[{x:cx+sd*12,z:szp},{x:cx+sd*5,z:cz+29}],16,()=>{v.ai='parked';for(let q=0;q<2;q++){const e=crow(v.g.position.x+rnd(-2,2),v.g.position.z-2-q);e.aggro=true;}honk(v.g.position);});}
  await until(()=>vans.every(v=>v.ai==='parked'));await sleep(0.5);
  await waveObj(2);player.hp=100;toast('Волна пройдена! Здоровье восстановлено');
  // wave 3: Toad himself
  big('Волна 3','Жаба выходит сам!',2.5);
  const boss=addPerson('enemy',NPC.toad,cx,cz-9.5);boss.g.scale.setScalar(1.3);boss.hp=boss.max=280;boss.boss=true;boss.dmg=6;boss.mission=true;boss.keep=true;boss.range=14;en.push(boss);cut.cast.toad=boss;
  const w3=[];for(let k=0;k<2;k++){const e=crow(cx-4+k*5.2,cz-10,55);w3.push(e);e.cutGo={x:cx-9+k*12,z:cz-2,spd:4,face:{x:B.x,z:B.z},aim:true};}
  boss.cutGo={x:cx,z:cz-4,spd:1.8,face:{x:B.x,z:B.z}};
  await cutscene([
   {cam:[cx+6,2.6,cz+4,cx,2,cz-6],snap:1,until:arrived(boss,...w3),max:5},
   {cam:[cx+2,2.3,cz-0.5,cx,2.2,cz-4],who:'toad',t:'Вы разгромили моих Воронов?! Ну всё, теперь я сам вами займусь!'},
  ]);
  en.forEach(e=>e.aggro=true);
  await until(()=>{const left=en.filter(e=>!e.ko).length;objective(`Волна 3 из 3. Победи Жабу! ${boss.ko?'':'Здоровье Жабы: '+Math.max(0,Math.round(boss.hp/boss.max*100))+'%'}${left-(boss.ko?0:1)>0?' · Воронов: '+(left-(boss.ko?0:1)):''}`);setTarget(boss.ko?(en.find(e=>!e.ko)||{g:{position:null}}).g.position:boss.g.position);return left===0;});
  if(player.car)exitCar();
  const P=ppos.clone();
  if(red){red.invuln=false;red.inCar=false;red.g.visible=true;red.g.position.set(P.x+2,0,P.z+1.5);pushOut(red.g.position,0.4);red.kind='actor';red.lie=true;}
  const others=allies.filter(a=>a!==red);others.forEach((a,i)=>{a.inCar=false;a.g.visible=true;a.kind='actor';a.g.position.set(P.x+(i?4:0),0,P.z+(i?1:3.4));pushOut(a.g.position,0.4);const rp=red?red.g.position:P;face(a,rp.x,rp.z);});
  const rp=red?red.g.position:P;face(player,rp.x,rp.z);
  await cutscene([
   {cam:[P.x+7,3,P.z+6,P.x+1,1,P.z+1],snap:1,who:'bingo',t:'Мы сделали это! Воронов больше нет!'},
   {who:'den',t:'Ребята… Рыжий! Рыжего ранило!'},
   {cam:[rp.x+1.8,1.6,rp.z+1.8,rp.x,0.4,rp.z],who:'red',t:'Ничего… Главное, что мы победили…'},
   {who:'red',t:'Макс… береги ребят. И пиццу… всегда вози горячей…'},
   {cam:[P.x-3,2,P.z+4,P.x+1,1,P.z+1.5],who:'bingo',t:'Рыжий! Нет… Держись, брат!'},
   {do:()=>fade(1),wait:1.4},
   {who:'max',t:'Мы никогда тебя не забудем, друг.'},
   {do:()=>{if(red){allies=allies.filter(a=>a!==red);removePerson(red);}},wait:0.5},
   {do:()=>fade(0),cam:[P.x+5,2.6,P.z+5,P.x,1.5,P.z],snap:1,who:'bingo',t:'Город свободен, Макс. Теперь он наш. Если что, ищи нас в Старом парке.'},
   {who:'max',t:'Спасибо, ребята. Рыжий был настоящим другом.'},
  ]);
  fade(0);removeAllies();give(2000);
}},
];
async function storyLoop(){while(save.story<STORY.length){const s=STORY[save.story];big(s.name,`Миссия ${save.story+1} из ${STORY.length}`,2.5);
  const ok=await startMission(s.name,s.run);
  if(ok){sfx.ok();save.story++;big('Миссия пройдена!',save.story<STORY.length?'':'',2.5);saveGame(true);if(save.story>=STORY.length)openWorld(true);await sleep(2.5);}
  else{await until(()=>!busyRespawn);await sleep(3);}}}
function spawnFriends(){const pk={x:bc(0),z:bc(3)};const lines=['Как дела, Макс? В парке всё спокойно.','Заходи почаще! Рыжий бы этому радовался.','Говорят, в баре «Кактус» есть работа.','В «Модном Еноте» новая одежда. Полиция тебя не узнает!'];
  [['bingo',-1.2],['den',1.2]].forEach(([w,o])=>{if(people.find(p=>p.kind==='friend'&&p.who===w))return;const f=addPerson('friend',NPC[w],pk.x+o,pk.z-2);f.who=w;f.lines=lines;f.keep=true;});}
function openWorld(first){spawnFriends();if(first){big('Открытый мир!','Пальмоград теперь твой',4);setTimeout(()=>{toast('На карте появились буквы — это 5 новых миссий! Подойди к букве и нажми F');},2500);
  const H2=doorOf('home');if(!cars.some(c=>c.home)){const c=addCar('sedan',1,H2.x+6,H2.z+9.5,Math.PI/2,'parked');c.home=true;toast('У дома тебя ждёт твоя машина');}}}


// ---------- NEW MISSIONS (after the story) ----------
function nodePath(start,n,avoid){const pts=[];let cur=start,prev=avoid||null;for(let k=0;k<n;k++){const opts=nbrs(cur).filter(q=>!prev||q[0]!==prev[0]||q[1]!==prev[1]);const nx=pick(opts.length?opts:nbrs(cur));prev=cur;cur=nx;pts.push(nodeP(cur));}return {pts,last:cur,prev};}
function ensureDuo(){removeAllies();[['bingo',-1],['den',1]].forEach(([w,o],i)=>{const a=addPerson('ally',NPC[w],ppos.x+o*1.5,ppos.z+2);a.who=w;a.slot=Math.PI+(i-0.5)*0.9;a.hp=a.max=150;a.keep=true;cut.cast[w]=a;allies.push(a);});
  people.filter(p=>p.kind==='friend').forEach(f=>f.g.visible=false);}
function duoDone(){removeAllies();people.filter(p=>p.kind==='friend').forEach(f=>f.g.visible=true);}
function boxMesh(x,z){const b=new THREE.Mesh(new THREE.BoxGeometry(.7,.5,.7),M('#c8a27a'));b.position.set(x,0.25+groundY(x,z),z);b.castShadow=true;scene.add(b);return b;}
async function raceMission(m,sm){const bingo=people.find(p=>p.kind==='friend'&&p.who==='bingo');const b=bingo||actor(NPC.bingo,sm.pos.x+2,sm.pos.z+1,ppos.x,ppos.z);cut.cast.bingo=b;if(!bingo)m.cleanup.push(()=>removePerson(b));face(b,ppos.x,ppos.z);face(player,b.g.position.x,b.g.position.z);
  await cutscene([
   {cam:[ppos.x+4,2.4,ppos.z+4,b.g.position.x,1.6,b.g.position.z],snap:1,who:'bingo',t:'Макс! Банда Тараканов вызвала нас на гонку. Победитель получает тысячу долларов!'},
   {who:'max',t:'Гонка? Я же курьер. Я быстрее всех в этом городе!'},
   {who:'bingo',t:'Вот и докажи. Бери мой спорткар и жми на газ. Проезжай все жёлтые метки!'},
  ]);
  const order=[[1,3],[1,1],[4,1],[4,4],[7,4],[7,7],[3,7],[3,5],[1,5],[1,3]];const cps=order.slice(1).map(n=>nodeP(n));const total=cps.length;
  for(const c of [...cars])if(c.ai==='traffic'&&d2(c.g.position,nodeP([1,3]))<60)removeCar(c);
  const st=nodeP([1,3]);const startZ=st.z+22;
  const mine=addCar('sport',4,st.x-3.5,startZ,Math.PI,'parked');m.cleanup.push(()=>{if(player.car!==mine&&!m.won)removeCar(mine);});
  const riv=[addCar('sport',0,st.x+3.5,startZ,Math.PI,'parked'),addCar('sport',6,st.x,startZ+9,Math.PI,'parked')];riv.forEach(c=>{c.driver=true;m.cleanup.push(()=>removeCar(c));});
  if(player.car)exitCar();placePlayer(st.x-5.5,startZ,st.x,startZ-10);finishEnter(mine);
  let go=false,pc=0;const sp=mine.g.position.clone();
  m.watch=()=>{if(!go){mine.g.position.copy(sp);mine.heading=Math.PI;mine.vx=mine.vz=0;mine.speed=0;}};
  await cutscene([{cam:[st.x+9,4,startZ-14,st.x,1,startZ+3],snap:1,who:'bingo',t:'На старт! Внимание!'}]);
  for(const n of ['3','2','1']){big(n,'',0.8);beep(660,.2,'square',.08);await sleep(0.9);}
  big('МАРШ!','',1);beep(1320,.4,'square',.1);go=true;
  riv.forEach((c,k)=>{scriptCar(c,cps.map(p=>({x:p.x+(k?-1.5:1.5),z:p.z})),k?24:26);c.race=true;c.keepSpeed=true;c.onDone=()=>{c.done=true;c.ai='parked';};});
  m.watch=()=>{const rp=c=>c.done?total:total-c.path.length;for(const c of riv){if(c.ai!=='script')continue;const lead=rp(c)-pc;c.want=clamp((riv.indexOf(c)?24:26)-lead*2.2,17,33);}
    if(riv.some(c=>c.done)&&pc<total)failMission('Тараканы приехали первыми!');};
  while(pc<total){const cp=cps[pc];setTarget(cp);const place=1+riv.filter(c=>(c.done?total:total-c.path.length)>pc||((c.done?total:total-c.path.length)===pc&&d2(c.g.position,cp)<d2(WP,cp))).length;
    objective(`Гонка! Метка ${pc+1} из ${total} · Ты на ${place} месте`);
    await until(()=>{const pl=1+riv.filter(c=>(c.done?total:total-c.path.length)>pc).length;objective(`Гонка! Метка ${pc+1} из ${total} · Ты на ${pl} месте`);return d2(WP,cp)<13;});pc++;beep(1046,.12,'square',.07);}
  m.watch=null;m.won=true;mine.home=true;give(1000);toast('+$1000! Спорткар Бинго теперь твой');}
async function pizzaMarathon(m,sm){const D=doorOf('pizza');const pepe=actor(NPC.pepe,D.x,D.z-0.5,ppos.x,ppos.z);cut.cast.pepe=pepe;m.cleanup.push(()=>removePerson(pepe));walkIn(pepe,ppos.x+1.5,ppos.z-1.2,2.4,ppos.x,ppos.z);
  await cutscene([
   {cam:[ppos.x+5,2.6,ppos.z+3,D.x,1.6,D.z],snap:1,until:arrived(pepe),max:4},
   {who:'pepe',t:'Макс, спаси! В городе праздник, и все хотят пиццу. Шесть заказов сразу!'},
   {who:'max',t:'Шесть? Синьор Пепе, это же марафон!'},
   {who:'pepe',t:'Да, пицца-марафон! За каждую доставку дам ещё немного времени. Вперёд!'},
  ]);
  walkIn(pepe,D.x,D.z-0.5,2.4);const sc=ensureScooter();setTarget(sc.g.position);objective('Садись на скутер с пиццей (или в любую машину)');await until(()=>!!player.car);
  deadline(75,'Время вышло! Пицца остыла.');let earned=0;
  for(let k=1;k<=6;k++){const dest=randomDoorPt(80,220);await goTo(dest,`Пицца-марафон: доставка ${k} из 6`,{r:5});deadlineT+=30;const tip=60+k*10;give(tip);earned+=tip;save.stats.deliv++;sfx.cash();toast(`Доставлено! +$${tip} и +30 секунд`);}
  clearDeadline();give(600);big('Марафон пройден!',`+$${earned+600}`,3);}
async function truckMission(m,sm){const dn=actor(NPC.den,sm.pos.x+6,sm.pos.z,ppos.x,ppos.z);cut.cast.den=dn;m.cleanup.push(()=>removePerson(dn));walkIn(dn,ppos.x+1.8,ppos.z+0.6,2.6,ppos.x,ppos.z);
  await cutscene([
   {cam:[ppos.x-4,2.4,ppos.z+4,ppos.x+2,1.6,ppos.z],snap:1,until:arrived(dn),max:4},
   {who:'den',t:'Макс, Вороны, которые остались, украли грузовик с игрушками для детского дома!'},
   {who:'max',t:'Игрушки у детей? Вот гады! Где грузовик?'},
   {who:'den',t:'В порту, у причала. Его охраняют. Угони грузовик и пригони его в Старый парк, к нашему гаражу.'},
  ]);
  const T0=new V3(276,0,-150);const truck=addCar('truck',null,T0.x,T0.z,Math.PI,'parked');truck.g.traverse(o=>{if(o.material===PMat(truck.col))o.material=PMat('#f8f9fa');});truck.story=true;m.cleanup.push(()=>removeCar(truck));
  const en=[];for(const [x,z] of [[-5,4],[-5,-5],[-8,0],[4,9]]){const e=addPerson('enemy',NPC.crow,T0.x+x,T0.z+z);e.hp=e.max=70;e.mission=true;e.keep=true;e.aggroR=26;en.push(e);}m.cleanup.push(()=>en.forEach(removePerson));
  await goTo(T0,'Едь в порт, к грузовику Воронов',{r:30});
  setTarget(truck.g.position);objective('Угони грузовик с игрушками: победи охрану или просто садись (E)');
  await until(()=>player.car===truck);en.forEach(e=>e.aggro=true);
  let hp=100;const chs=[];const spawnCh=()=>{const h=truck.heading;const c=addCar('sedan',null,truck.g.position.x-Math.sin(h)*60,truck.g.position.z-Math.cos(h)*60,h,'chaser');pushOut(c.g.position,1.2);c.g.traverse(o=>{if(o.material&&o.material.type==='MeshPhongMaterial'&&o.material!==glassM&&o.material!==chromeM)o.material=PMat('#16161d');});c.want=21;c.driver=true;chs.push(c);m.cleanup.push(()=>removeCar(c));};
  spawnCh();big('Погоня!','Вороны гонятся за грузовиком',2.2);sleep(6).then(spawnCh).catch(()=>{});
  const dest=new V3(R(1)-4,0,bc(3));
  m.watch=()=>{for(const c of chs){if(player.car===truck&&d2(c.g.position,truck.g.position)<5.2){hp-=dt*7;if(Math.random()<dt*3)shake=0.15;}}if(hp<=0)failMission('Вороны отбили грузовик!');};
  await until(()=>{const inT=player.car===truck;setTarget(inT?dest:truck.g.position);objective(inT?`Пригони грузовик в Старый парк. Прочность грузовика: ${Math.max(0,Math.round(hp))}%`:'Вернись в грузовик!');return inT&&d2(truck.g.position,dest)<9;});
  m.watch=null;for(const c of chs){c.ai='parked';}
  exitCar(true);const d2n=actor(NPC.den,dest.x-8,dest.z+3,ppos.x,ppos.z);cut.cast.den=d2n;m.cleanup.push(()=>removePerson(d2n));walkIn(d2n,dest.x-3,dest.z+1.5,3,ppos.x,ppos.z);
  await cutscene([
   {cam:[dest.x-9,3,dest.z+7,dest.x,1.5,dest.z],snap:1,until:arrived(d2n),max:4},
   {who:'den',t:'Ты сделал это! Завтра отвезём игрушки детям. Держи награду, герой.'},
  ]);give(1200);toast('+$1200');}
async function thiefMission(m,sm){const g=actor(NPC.gena,sm.pos.x+1.6,sm.pos.z,ppos.x,ppos.z);cut.cast.gena=g;m.cleanup.push(()=>removePerson(g));face(player,g.g.position.x,g.g.position.z);
  const pkg=new THREE.Mesh(new THREE.BoxGeometry(.5,.35,.5),M('#c8a27a'));pkg.position.set(0,-.5,.25);g.g.userData.elbL.add(pkg);
  const F0=roadProj(g.g.position);const rd=F0.pt.clone();const ax=Math.abs(nodeP(F0.a).x-nodeP(F0.b).x)>1;const dx=ax?1:0,dz=ax?0:1;
  const moto=addCar('moto',2,rd.x-dx*55,rd.z-dz*55,Math.atan2(dx,dz),'parked');const th=addPerson('actor',NPC.thief,0,0);th.inCar=true;m.cleanup.push(()=>{removeCar(moto);removePerson(th);});
  const myCar=addCar('sedan',5,rd.x+dz*5+dx*8,rd.z+dx*5+dz*8,Math.atan2(dx,dz),'parked');myCar.story=true;
  await cutscene([
   {cam:[ppos.x+4,2.4,ppos.z+4,g.g.position.x,1.6,g.g.position.z],snap:1,who:'gena',t:'А, тот самый курьер! Посылку Жабы ты так и не привёз. Ну и хорошо.'},
   {who:'gena',t:'Смотри, что у меня есть: коллекция редких марок. Хочу подарить её городскому музею.'},
   {do:()=>{scriptCar(moto,[{x:rd.x-dx*2+dz*0.5,z:rd.z-dz*2+dx*0.5},{x:rd.x+dx*60,z:rd.z+dz*60}],20);moto.keepSpeed=true;},cam:[ppos.x+5,2,ppos.z-3,rd.x-dx*20,1,rd.z-dz*20],until:()=>d2(moto.g.position,rd)<6,max:6},
   {do:()=>{pkg.parent&&pkg.parent.remove(pkg);noise(.3,900,.3);},who:'gena',t:'Эй! Мои марки! Держи вора!'},
   {cam:()=>[ppos.x+3,2.4,ppos.z+3,ppos.x,1.5,ppos.z],who:'max',t:'Не волнуйся, Гена. Я его догоню!'},
   {who:'gena',t:'Бери мою машину, вон она стоит!'},
  ]);
  const ext=()=>{const n=nearNode(moto.g.position);const r2=nodePath(n,10,moto.lastN);moto.lastN=r2.prev;moto.path.push(...r2.pts);};
  moto.path=[];ext();moto.want=21;moto.ai='script';moto.onPt=c=>{if(c.path.length<3)ext();};moto.onDone=()=>{moto.ai='script';ext();};
  m.watch=()=>{const mh=moto.heading;th.g.position.set(moto.g.position.x-Math.sin(mh)*0.3,moto.g.position.y+0.2,moto.g.position.z-Math.cos(mh)*0.3);th.g.rotation.y=mh;poseSit(th.g);th.g.userData.armL.rotation.x=th.g.userData.armR.rotation.x=-1.2;if(d2(moto.g.position,WP)>230)failMission('Вор скрылся!');};
  await until(()=>{setTarget(moto.g.position);objective(player.car?'Догони вора на мотоцикле и тарань его!':'Садись в машину (E) и догони вора на мотоцикле!');return player.car&&d2(player.car.g.position,moto.g.position)<4.8&&Math.hypot(player.car.vx||0,player.car.vz||0)>4;});
  m.watch=null;moto.ai='parked';moto.speed=0;moto.g.rotation.z=1.4;shake=0.4;noise(.4,500,.4);
  removePerson(th);const t=addPerson('target',NPC.thief,moto.g.position.x+1.5,moto.g.position.z);t.hp=t.max=60;t.walkSpd=2.6;t.keep=true;t.aggro=true;m.cleanup.push(()=>removePerson(t));
  bark('max','Попался! Отдавай марки!');
  await until(()=>{setTarget(t.g.position);objective('Вор убегает! Догони и победи его');if(d2(t.g.position,WP)>150)failMission('Вор убежал!');return t.ko;});
  const bx=boxMesh(t.g.position.x+0.8,t.g.position.z);m.cleanup.push(()=>scene.remove(bx));
  await goTo(bx.position,'Подбери коробку с марками',{r:2.2,foot:true});scene.remove(bx);sfx.ok();
  await goTo(g.g.position,'Верни марки Гене Скользкому',{r:4,foot:true});
  face(player,g.g.position.x,g.g.position.z);
  await cutscene([{cam:[ppos.x+4,2.4,ppos.z+4,g.g.position.x,1.6,g.g.position.z],snap:1,who:'gena',t:'Мои марки! Спасибо, курьер. Ты настоящий герой Пальмограда!'}]);give(900);toast('+$900');}
let cabinCovers=null;
async function cabinMission(m,sm){const fb=people.find(p=>p.kind==='friend'&&p.who==='bingo');
  const b=actor(NPC.bingo,ppos.x+7,ppos.z+3,ppos.x,ppos.z),dn=actor(NPC.den,ppos.x+7,ppos.z-3,ppos.x,ppos.z);Object.assign(cut.cast,{bingo:b,den:dn});walkIn(b,ppos.x+2,ppos.z+1.2,3,ppos.x,ppos.z);walkIn(dn,ppos.x+2,ppos.z-1.2,3,ppos.x,ppos.z);
  await cutscene([
   {cam:[ppos.x-5,2.6,ppos.z,ppos.x+3,1.5,ppos.z],snap:1,until:arrived(b,dn),max:4},
   {who:'bingo',t:'Макс, плохие новости. Жаба очнулся и сбежал в лес!'},
   {who:'den',t:'В глубине леса у него хижина. Там тайник с деньгами и последние Вороны.'},
   {who:'max',t:'Тогда поехали. Пора закончить это навсегда!'},
   {who:'bingo',t:'Бери пикап, по лесной дороге на нём удобно. Мы с тобой!'},
  ]);removePerson(b);removePerson(dn);ensureDuo();m.cleanup.push(duoDone);
  const pk=addCar('pickup',3,R(0)-4,bc(4)+8,Math.PI/2,'parked');pk.story=true;
  const C0=new V3(CABIN.x-23,0,CABIN.z);
  await goTo(C0,'Едь по лесной дороге к хижине Жабы (метка на карте)',{r:14});
  if(!cabinCovers){const keep=covers;covers=[];for(const [x,z,k,r] of [[-12,10,'logs',1.6],[-6,16,'barrel',1.3],[6,15,'logs',1.6],[12,8,'block',1.6],[-14,-4,'logs',1.6],[0,22,'barrel',1.3],[10,-6,'block',1.6],[-4,8,'logs',1.6]])addCover(CABIN.x+x,CABIN.z+z,r,k);cabinCovers=covers;covers=keep;}
  covers=cabinCovers.slice();m.cleanup.push(()=>{covers=[];});m.noCops=true;m.noCrime=true;clearWanted();
  const en=[];m.cleanup.push(()=>en.forEach(removePerson));const crow=(x,z,hp)=>{const e=addPerson('enemy',NPC.crow,x,z);e.hp=e.max=hp||50;e.dmg=4;e.mission=true;e.keep=true;e.aggroR=45;e.useCover=true;en.push(e);return e;};
  if(player.car)exitCar(true);
  const w1=[];for(let k=0;k<4;k++){const a=k/4*Math.PI*2;w1.push(crow(CABIN.x+Math.cos(a)*30,CABIN.z+Math.sin(a)*30));}
  w1.forEach((e,k)=>{e.cutGo={x:CABIN.x+Math.cos(k/4*6.28)*16,z:CABIN.z+Math.sin(k/4*6.28)*16,spd:4,face:{x:ppos.x,z:ppos.z},aim:true};});
  await cutscene([
   {cam:[ppos.x-6,4,ppos.z+6,CABIN.x,2,CABIN.z],snap:1,until:arrived(...w1),max:5},
   {cam:()=>[ppos.x-3,2.4,ppos.z+3,ppos.x,1.5,ppos.z],who:'den',t:'Засада! Вороны прячутся за деревьями!'},
   {who:'max',t:'Прячемся за брёвнами и бочками. Вперёд!'},
  ]);
  const waveObj=(w)=>until(()=>{const left=en.filter(e=>!e.ko).length;objective(`Лесной бой. Волна ${w} из 3. Осталось Воронов: ${left}`);const nx=en.find(e=>!e.ko);setTarget(nx?nx.g.position:null);return left===0;});
  w1.forEach(e=>e.aggro=true);big('Волна 1','',1.8);await waveObj(1);player.hp=100;
  big('Волна 2','Вороны выбегают из хижины!',2.2);for(let k=0;k<3;k++){const e=crow(CABIN.x-2+k*2,CABIN.z+4.5);e.aggro=true;}await waveObj(2);player.hp=100;
  const boss=addPerson('enemy',NPC.toad,CABIN.x,CABIN.z+4.5);boss.g.scale.setScalar(1.3);boss.hp=boss.max=340;boss.boss=true;boss.dmg=6;boss.mission=true;boss.keep=true;boss.range=14;en.push(boss);cut.cast.toad=boss;
  for(let k=0;k<2;k++){const e=crow(CABIN.x-3+k*6,CABIN.z+5,55);e.cutGo={x:CABIN.x-8+k*16,z:CABIN.z+10,spd:4,aim:true};}boss.cutGo={x:CABIN.x,z:CABIN.z+8,spd:1.8,face:{x:ppos.x,z:ppos.z}};
  await cutscene([
   {cam:[CABIN.x+7,3,CABIN.z+16,CABIN.x,2,CABIN.z+5],snap:1,until:arrived(boss),max:4},
   {cam:[CABIN.x+2,2.4,CABIN.z+12,CABIN.x,2.2,CABIN.z+8],who:'toad',t:'Ква! Опять вы?! Мой тайник вы не получите никогда!'},
  ]);
  en.forEach(e=>e.aggro=true);big('Волна 3','Последний бой с Жабой!',2.2);
  await until(()=>{const left=en.filter(e=>!e.ko).length;objective(`Волна 3 из 3. ${boss.ko?'':'Здоровье Жабы: '+Math.max(0,Math.round(boss.hp/boss.max*100))+'% · '}Воронов: ${left-(boss.ko?0:1)}`);const nx=boss.ko?en.find(e=>!e.ko):boss;setTarget(nx?nx.g.position:null);return left===0;});
  const T=boss.g.position.clone();const tq=actor(NPC.toad,T.x,T.z,ppos.x,ppos.z);tq.g.scale.setScalar(1.3);removePerson(boss);cut.cast.toad=tq;m.cleanup.push(()=>removePerson(tq));
  const [ab,ad]=[allies.find(a=>a.who==='bingo'),allies.find(a=>a.who==='den')];[ab,ad].forEach((a,i)=>{if(a){a.kind='actor';walkIn(a,T.x+(i?2:-2),T.z+2.5,3,T.x,T.z);}});face(player,T.x,T.z);
  const chest=boxMesh(CABIN.x+2,CABIN.z+5.5);chest.scale.set(1.6,1.4,1.1);chest.material=M('#b08968');m.cleanup.push(()=>scene.remove(chest));
  await cutscene([
   {cam:[T.x+4,2.4,T.z+5,T.x,1.4,T.z],snap:1,until:arrived(ab,ad),max:4},
   {who:'toad',t:'Ква… всё, сдаюсь! Забирайте мой тайник, только не бейте!'},
   {who:'bingo',t:'Полиция уже едет. Пусть теперь она с тобой разбирается, Жаба.'},
   {cam:[CABIN.x+5,2.2,CABIN.z+9,CABIN.x+2,0.8,CABIN.z+5.5],who:'max',t:'Сундук! Тут целая куча денег. Половину отдадим больнице и детскому дому.'},
   {who:'den',t:'Ты лучший курьер на свете, Макс. И лучший друг.'},
  ]);
  give(5000);big('КОНЕЦ',"Пальмоград спасён! Гуляй по городу дальше",6);toast('+$5000 из тайника Жабы');}
const SIDE=[
 {id:'race',L:'Б',name:'Гонка с Тараканами',run:raceMission},
 {id:'pizza2',L:'П',name:'Пицца-марафон',run:pizzaMarathon},
 {id:'truck',L:'Д',name:'Грузовик с игрушками',run:truckMission},
 {id:'thief',L:'Г',name:'Погоня за вором',run:thiefMission},
 {id:'cabin',L:'Т',name:'Тайник Жабы',run:cabinMission,final:1}];
function sidePos(){SIDE[0].pos=new V3(bc(0)+7,0,bc(3)+6);const d=doorOf('pizza');SIDE[1].pos=new V3(d.x+6,0,d.z+2.5);SIDE[2].pos=new V3(bc(5)+24.5,0,bc(1)+5);SIDE[3].pos=new V3(bc(1)+5,0,bc(6)+24.5);SIDE[4].pos=new V3(bc(0)-24.5,0,bc(4)+3);
  for(const sm of SIDE){const g=new THREE.Group();const ring=new THREE.Mesh(new THREE.RingGeometry(1.3,1.8,32).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#ff7b00',transparent:true,opacity:0.85,depthWrite:false}));ring.position.y=0.08;g.add(ring);
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:iconTex(sm.L,'#ff7b00','#fff'),depthTest:true}));sp.scale.set(1.4,1.4,1.4);sp.position.y=2.6;g.add(sp);g.userData.sp=sp;g.position.copy(sm.pos);g.visible=false;scene.add(g);sm.g=g;}}
function sideAvail(){if(!save||save.story<STORY.length)return [];const sd=save.side||{};const base=SIDE.filter(x=>!x.final);return SIDE.filter(x=>!sd[x.id]&&(!x.final||base.every(y=>sd[y.id])));}
function nearSide(){if(mission||player.inside||player.car)return null;return sideAvail().find(x=>d2(x.pos,ppos)<2.6)||null;}
function updSideMarkers(){const av=sideAvail();for(const sm of SIDE){if(!sm.g)continue;const on=av.includes(sm)&&!mission&&!player.inside&&!cut.active;sm.g.visible=on;if(on)sm.g.userData.sp.position.y=2.6+Math.sin(now*3)*0.25;}}
function startSide(sm){big(sm.name,'Новая миссия',2.5);startMission(sm.name,async m=>{m.side=true;await sm.run(m,sm);}).then(ok=>{if(ok){save.side=save.side||{};save.side[sm.id]=1;sfx.ok();if(!sm.final)big('Миссия пройдена!',sideAvail().some(x=>x.final)?'Открыта последняя миссия «Т» — Тайник Жабы!':'',3.5);saveGame(true);}});}

// ---------- OPEN WORLD JOBS ----------
function randomDoorPt(min,max){for(let k=0;k<60;k++){const i=rint(0,N-1),j=rint(0,N-1);if(isPark(i,j)||specAt(i,j))continue;const sd=pick([[0,1],[0,-1],[1,0],[-1,0]]);const p=new V3(bc(i)+sd[0]*24.5+(sd[1]?rnd(-12,12):0),0,bc(j)+sd[1]*24.5+(sd[0]?rnd(-12,12):0));const d=d2(p,ppos);if(d>=min&&d<=max)return p;}return new V3(bc(4),0,bc(4)+24.5);}
async function pizzaJob(m){m.pizza=true;let earned=0;toast('Смена началась! Возьми скутер или любую машину.');
  if(!cars.some(c=>c.T.bike&&d2(c.g.position,ppos)<30))ensureScooter();
  for(let k=1;k<=5;k++){if(m.stop)break;const dest=randomDoorPt(90,260);const tl=Math.round(d2(dest,ppos)/8+20);deadline(tl,'Пицца остыла! Клиент отказался.');
    await goTo(dest,`Доставка ${k} из 5: отвези пиццу к метке. Чтобы закончить смену, зайди к Пепе.`,{r:5});
    const left=Math.max(0,deadlineT-now);const tip=40+Math.round(left*4);give(tip);earned+=tip;save.stats.deliv++;sfx.cash();toast(`Пицца доставлена! +$${tip}`);clearDeadline();}
  big('Смена окончена',`Заработано $${earned}`,3);}
const NAMES=['Гоша Шнурок','Толик Бульдог','Вася Кирпич','Жора Таракан','Стасик Пончик','Лёха Ведро','Кеша Сосиска'];
async function contract(m){const name=pick(NAMES);const rew=rint(8,15)*100;
  await cutscene([{cam:[camera.position.x,camera.position.y,camera.position.z,ppos.x,1.6,ppos.z],who:'bar',t:`Есть заказ. Хулиган ${name} обижает людей в нашем районе. Разберись с ним, и получишь ${rew} долларов.`,vt:'Есть заказ. Один хулиган обижает людей в нашем районе. Разберись с ним, и получишь хорошую награду.'}]);
  const p=randomDoorPt(120,250);const t=addPerson('target',{shirt:'#7209b7',pants:'#222',skin:pick(SKIN),hair:'#111',hat:'#f72585'},p.x,p.z);placeLater(t);t.hp=t.max=120;t.walkSpd=1.3;t.keep=true;
  const gs=[0,1].map(i=>{const g=addPerson('enemy',{shirt:'#3c096c',pants:'#222',skin:pick(SKIN),hair:'#111'},p.x+1+i,p.z+1);g.leader=t;g.hp=g.max=70;g.crimeKO=true;g.keep=true;g.aggroR=14;return g;});
  m.cleanup.push(()=>{removePerson(t);gs.forEach(removePerson);});
  t.onKO=()=>gs.forEach(g=>g.aggro=true);
  setTarget(t.g.position);objective(`Заказ: найди и победи хулигана ${name} (метка на карте). С ним охрана!`);
  await until(()=>t.ko);give(rew);save.stats.contracts++;sfx.cash();big('Заказ выполнен',`+$${rew}`,2.5);await sleep(1);}
async function robStore(m,s){if(now<(s.cool||0)){toast('Касса пустая. Приходи позже.');return;}m.robSpot=true;s.cool=now+150;const rew=rint(4,9)*100;const I=INT[s.id];I.clerk.scared=true;m.cleanup.push(()=>I.clerk.scared=false);
  bark('cashier',pick(['Ой! Не стреляйте! Берите деньги!','Опять грабители! Ладно, ладно…','Только не трогайте мои булочки!']));
  const t0=now;until(()=>now>t0+2.5).then(()=>{report(2,s.door.clone(),crimeCar(s.door),++crimeSeq);}).catch(()=>{});
  await holdAt(I.spot,6,'Кассир складывает деньги… не отходи!');give(rew);save.stats.rob++;sfx.cash();toast(`+$${rew}! Беги, полиция уже едет!`);}

// ---------- MAP ----------
const mini=$('mini').getContext('2d'),bmc=$('bmc').getContext('2d');
function drawMap(ctx,size,cx,cz,scale,full){ctx.save();ctx.clearRect(0,0,size,size);ctx.fillStyle='#79b26a';ctx.fillRect(0,0,size,size);
  ctx.translate(size/2,size/2);ctx.scale(scale,scale);ctx.translate(-(cx+600),-(cz+600));ctx.drawImage(mapBase,0,0);
  const dot=(x,z,c,r)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(x+600,z+600,r/scale,0,7);ctx.fill();};
  for(const c of cars)if(c.type==='police'&&(c.ai==='police'))dot(c.g.position.x,c.g.position.z,(now*4|0)%2?'#e63946':'#3a86ff',4);
  for(const p of people){if(p.ko)continue;if(p.kind==='cop'&&p.state!=='leave')dot(p.g.position.x,p.g.position.z,'#3a86ff',3);else if(p.kind==='enemy'&&(p.aggro||p.mission))dot(p.g.position.x,p.g.position.z,'#e63946',3);else if(p.kind==='ally'&&!p.inCar)dot(p.g.position.x,p.g.position.z,'#38b000',3);}
  ctx.font=`${12/scale}px "Russo One",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  const isz=(full?11:9)/scale;for(const s2 of SPEC)mapIcon(ctx,s2.id,s2.door.x+600,s2.door.z+600,isz,s2.blip);
  for(const sm of sideAvail())mapLetter(ctx,sm.L,sm.pos.x+600,sm.pos.z+600,isz*1.1);
  if(save.story<5){dot(bc(0),bc(3),'#38b000',5);}
  if(W.level&&W.state==='search'){ctx.strokeStyle='#3a86ff';ctx.lineWidth=2/scale;ctx.beginPath();ctx.arc(W.last.x+600,W.last.z+600,40,0,7);ctx.stroke();}
  if(gpsPts){ctx.strokeStyle='#16161d';ctx.lineWidth=7/scale;ctx.lineJoin='round';ctx.beginPath();gpsPts.forEach((q,i)=>i?ctx.lineTo(q.x+600,q.z+600):ctx.moveTo(q.x+600,q.z+600));ctx.stroke();ctx.strokeStyle='#2de2ff';ctx.lineWidth=4/scale;ctx.stroke();}
  if(target){dot(target.x,target.z,'#16161d',8);dot(target.x,target.z,'#ffd166',6);}
  ctx.restore();
  // player arrow
  if(full)drawLegend(ctx,size);
  ctx.save();const px=size/2+(WP.x-cx)*scale,pz=size/2+(WP.z-cz)*scale;ctx.translate(px,pz);const h=player.car?player.car.heading:player.g.rotation.y;ctx.rotate(-h+Math.PI);
  ctx.fillStyle='#fff';ctx.strokeStyle='#000';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  if(target&&!full){const dx=(target.x-cx)*scale,dz=(target.z-cz)*scale;const r=Math.hypot(dx,dz);if(r>size/2-8){const a=Math.atan2(dz,dx);ctx.fillStyle='#ffd166';ctx.strokeStyle='#000';ctx.beginPath();ctx.arc(size/2+Math.cos(a)*(size/2-10),size/2+Math.sin(a)*(size/2-10),6,0,7);ctx.fill();ctx.stroke();}}}
// map pictograms (drawn in a 48x48 box)
const MAPI={home:'M10 25L24 12l14 13M14 22v14h20V22M21 36v-8h6v8',pizza:'M24 38L12 12c8-3 16-3 24 0z',shop1:'M8 12h5l4 16h18l4-12H15M19 36a2 2 0 1 0 .1 0M33 36a2 2 0 1 0 .1 0',
 guns:'M9 17h28v6H24l-2 3h-3l-2 10h-6l2-10-4-3z',clothes:'M18 11l-9 5 3 7 4-2v16h16V21l4 2 3-7-9-5c-1 3-3 5-6 5s-5-2-6-5z',bar:'M12 12h24L24 26zM24 26v10M17 37h14',
 hosp:'M20 10h8v10h10v8H28v10h-8V28H10v-8h10z',police:'M24 9l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z',base:'M6 22c6-6 12-6 18 2 6-8 12-8 18-2-6 1-10 4-12 10-2-3-4-4-6-4s-4 1-6 4c-2-6-6-9-12-10z'};
MAPI.shop2=MAPI.shop3=MAPI.shop1;
const MAPP={};
function mapIcon(ctx,id,X,Y,r,bg){ctx.save();ctx.translate(X,Y);ctx.fillStyle='#16161d';ctx.beginPath();ctx.arc(0,0,r*1.18,0,7);ctx.fill();ctx.fillStyle=bg;ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.fill();
  const p=MAPP[id]||(MAPP[id]=new Path2D(MAPI[id]));ctx.scale(r/20,r/20);ctx.translate(-24,-24);const light=id==='hosp'||id==='shop1'||id==='home'||id==='clothes'||id==='pizza';
  ctx.lineWidth=3.2;ctx.lineJoin='round';ctx.lineCap='round';
  if(id==='hosp'){ctx.fillStyle='#e63946';ctx.fill(p);}else if(id==='pizza'){ctx.fillStyle='#ffd166';ctx.fill(p);ctx.strokeStyle='#7a3b00';ctx.stroke(p);ctx.fillStyle='#c1121f';for(const [a,b] of [[22,18],[27,24],[22,28]]){ctx.beginPath();ctx.arc(a,b,2.2,0,7);ctx.fill();}}
  else if(id==='guns'||id==='police'||id==='base'){ctx.fillStyle=id==='base'?'#fff':'#16161d';ctx.fill(p);}
  else{ctx.strokeStyle=light?'#16161d':'#fff';ctx.stroke(p);}
  ctx.restore();}
function mapLetter(ctx,L,X,Y,r){ctx.save();ctx.translate(X,Y);const pulse=1+0.12*Math.sin(now*5);ctx.fillStyle='#16161d';ctx.beginPath();ctx.arc(0,0,r*1.2*pulse,0,7);ctx.fill();ctx.fillStyle='#ff7b00';ctx.beginPath();ctx.arc(0,0,r*pulse,0,7);ctx.fill();
  ctx.fillStyle='#fff';ctx.font=`${r*1.35}px "Russo One",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(L,0,r*0.08);ctx.restore();}
const LEGEND=[['home','Дом Макса (сохранение)'],['pizza','Пиццерия Пепе (работа)'],['shop1','Магазин (можно ограбить)'],['guns','Оружие'],['clothes','Одежда'],['bar','Бар «Кактус» (заказы)'],['hosp','Больница'],['police','Полиция'],['base','Гнездо Воронов']];
function drawLegend(ctx,size){const h=LEGEND.length*24+16+(sideAvail().length?24:0);ctx.save();ctx.fillStyle='#16161dd9';ctx.fillRect(10,size-h-10,250,h);ctx.font='14px "Russo One",sans-serif';ctx.textBaseline='middle';
  LEGEND.forEach(([id,t],k)=>{const y=size-h+6+k*24+10;mapIcon(ctx,id,28,y,9,(SP[id]||{}).blip);ctx.fillStyle='#fff';ctx.fillText(t,46,y+1);});
  if(sideAvail().length){const y=size-22;mapLetter(ctx,'Б',28,y,9);ctx.fillStyle='#ffb366';ctx.fillText('Буквы — новые миссии',46,y+1);}ctx.restore();}
function toggleMap(){mapOpen=!mapOpen;$('bigmap').classList.toggle('hide',!mapOpen);if(mapOpen){exitLock();drawMap(bmc,800,-120,0,800/1060,true);}}
$('bigmap').onclick=toggleMap;

// ---------- MARKER ----------
const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.6,40,16,1,true),new THREE.MeshBasicMaterial({color:'#ffd166',transparent:true,opacity:0.28,side:THREE.DoubleSide,depthWrite:false}));beam.position.y=20;scene.add(beam);
const arrow=new THREE.Mesh(new THREE.ConeGeometry(0.7,1.4,4).rotateX(Math.PI),M('#ffd166'));scene.add(arrow);

// ---------- GPS ----------
function roadProj(p){const i=clamp(Math.round((p.x+H)/CELL),0,N),j=clamp(Math.round((p.z+H)/CELL),0,N);const dx=Math.abs(p.x-R(i)),dz=Math.abs(p.z-R(j));
  if(dx<dz){const z=clamp(p.z,-H,H);const j0=clamp(Math.floor((z+H)/CELL),0,N-1);return {pt:new V3(R(i),0,z),a:[i,j0],b:[i,j0+1]};}
  const x=clamp(p.x,-H,H);const i0=clamp(Math.floor((x+H)/CELL),0,N-1);return {pt:new V3(x,0,R(j)),a:[i0,j],b:[i0+1,j]};}
function route(from,to){const F=roadProj(from),T=roadProj(to);
  if(F.a+''===T.a+''&&F.b+''===T.b+'')return [from.clone(),F.pt,T.pt,to.clone()];
  const NN=N+1,ix=n=>n[0]*NN+n[1],dist=new Float64Array(NN*NN).fill(1e9),done=new Uint8Array(NN*NN);
  for(const n of [T.a,T.b])dist[ix(n)]=d2(nodeP(n),T.pt);
  for(let k=0;k<NN*NN;k++){let bi=-1,bd=1e9;for(let q=0;q<NN*NN;q++)if(!done[q]&&dist[q]<bd){bd=dist[q];bi=q;}if(bi<0)break;done[bi]=1;for(const m of nbrs([Math.floor(bi/NN),bi%NN])){const q=ix(m);if(bd+CELL<dist[q])dist[q]=bd+CELL;}}
  let cur=null,bs=1e9;for(const n of [F.a,F.b]){const v=d2(nodeP(n),F.pt)+dist[ix(n)];if(v<bs){bs=v;cur=n;}}
  const pts=[from.clone(),F.pt];let pd=null;
  for(let g=0;g<40;g++){pts.push(nodeP(cur));const here=dist[ix(cur)];const opts=nbrs(cur).filter(m=>Math.abs(dist[ix(m)]-(here-CELL))<0.01);if(!opts.length)break;
    const st=pd&&opts.find(m=>m[0]-cur[0]===pd[0]&&m[1]-cur[1]===pd[1]);const nx=st||opts[0];pd=[nx[0]-cur[0],nx[1]-cur[1]];cur=nx;}
  pts.push(T.pt,to.clone());return pts;}
const gpsMat=new THREE.MeshBasicMaterial({color:'#2de2ff',transparent:true,opacity:0.8,depthWrite:false,side:THREE.DoubleSide});
const gpsMesh=new THREE.Mesh(new THREE.BufferGeometry(),gpsMat);gpsMesh.renderOrder=2;gpsMesh.frustumCulled=false;scene.add(gpsMesh);
let gpsPts=null,gpsT=0;
function updGps(){gpsT-=dt;if(!target||d2(target,ppos)<10){gpsMesh.visible=false;gpsPts=null;return;}if(gpsT>0&&gpsPts)return;gpsT=0.4;
  if(target.x>1500||player.inside){gpsMesh.visible=false;gpsPts=player.inside&&target.x<1500?[WP.clone(),...route(WP,new V3(target.x,0,target.z)).slice(1)]:null;return;}
  gpsPts=route(new V3(ppos.x,0,ppos.z),new V3(target.x,0,target.z));const v=[],w=0.7,y=0.09;
  for(let i=0;i<gpsPts.length-1;i++){const a=gpsPts[i],b=gpsPts[i+1];const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);if(l<0.01)continue;const nx=-dz/l*w,nz=dx/l*w;const ex=dx/l*w,ez=dz/l*w;
    const A=[a.x-ex+nx,a.z-ez+nz],B=[a.x-ex-nx,a.z-ez-nz],C=[b.x+ex+nx,b.z+ez+nz],D=[b.x+ex-nx,b.z+ez-nz];v.push(A[0],y,A[1],B[0],y,B[1],C[0],y,C[1],B[0],y,B[1],D[0],y,D[1],C[0],y,C[1]);}
  gpsMesh.geometry.dispose();const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));gpsMesh.geometry=g;gpsMesh.visible=true;}
// ---------- HUD ----------
let hudTick=0;
function updHud(){$('money').textContent='$'+player.money;$('hp').firstChild.style.width=Math.max(0,player.hp)+'%';$('arm').classList.toggle('hide',player.armor<=0);$('arm').firstChild.style.width=player.armor+'%';
  const w=WEAP[player.cur];$('weap').textContent=w.melee?w.name:`${w.name} · ${player.ammo[player.cur]}`;
  let s='';for(let i=1;i<=5;i++)s+=i<=W.level?'<b>★</b>':'★';$('stars').innerHTML=W.level?s:'';$('stars').classList.toggle('flash',W.state==='chase');
  const wd=$('wdesc');if(W.level){const om=player.outfit===W.outfit;const cm=player.car&&player.car.id===W.carId;
    let h=`<div class="h">${W.state==='chase'?'ПОГОНЯ!':'Тебя ищут'}</div>`;h+=`<div>Одежда: ${om?'':'<s>'}${OUTFITS[W.outfit]?OUTFITS[W.outfit].name:'?'}${om?'':'</s> (переоделся!)'}</div>`;
    if(W.carId)h+=`<div>Машина: ${cm?'':'<s>'}${W.carDesc}${cm?'':'</s> (не в ней)'}</div>`;wd.innerHTML=h;wd.classList.remove('hide');}else wd.classList.add('hide');
  const pt=promptText();$('prompt').textContent=pt;$('prompt').classList.toggle('hide',!pt);
  if(deadlineT){const l=Math.max(0,deadlineT-now);$('timer').textContent=`${Math.floor(l/60)}:${String(Math.floor(l%60)).padStart(2,'0')}`;$('timer').classList.remove('hide');}
  $('cross').classList.toggle('hide',!!player.car||cut.active);document.body.classList.toggle('incar',!!player.car);}

// ---------- MAIN UPDATE ----------
const camLook=new V3();let state='load',paused=false;
const tmpV=new V3();
function updAnim(){const A=player.anim;const u=player.g.userData;A.t+=dt;const c=A.car;
  if(A.type==='in'){const door=carDoor(c);const T1=Math.max(0.15,Math.min(0.7,d2(A.from,door)/4.5));
    if(A.t<T1){const k=A.t/T1;ppos.set(A.from.x+(door.x-A.from.x)*k,0,A.from.z+(door.z-A.from.z)*k);face(player,door.x,door.z);animHuman(player.g,4,player.t+=dt,false,false);return;}
    const k=Math.min(1,(A.t-T1)/0.4);player.g.rotation.y+=wrapA(c.heading-player.g.rotation.y)*Math.min(1,dt*14);
    if(c.T.bike){const seat=scooterSeat(c);ppos.set(door.x+(seat.x-door.x)*k,Math.sin(k*Math.PI)*0.7+seat.y*k,door.z+(seat.z-door.z)*k);u.legL.rotation.x=-1.3*k;u.legR.rotation.x=-1.3*k;u.kneeL.rotation.x=u.kneeR.rotation.x=1.4*k;}
    else{ppos.set(door.x+(c.g.position.x-door.x)*k*0.7,-0.9*k*k,door.z+(c.g.position.z-door.z)*k*0.7);u.legL.rotation.x=-1.5*k;u.legR.rotation.x=-1.5*k;u.kneeL.rotation.x=u.kneeR.rotation.x=1.5*k;u.armL.rotation.x=-1.2*k;}
    if(k>=1){u.legL.rotation.x=u.legR.rotation.x=0;finishEnter(c);}return;}
  if(A.type==='out'){const k=Math.min(1,A.t/0.4);ppos.set(A.from.x+(A.to.x-A.from.x)*k,c.T.bike?Math.sin(k*Math.PI)*0.5:-0.8*(1-k)*(1-k),A.from.z+(A.to.z-A.from.z)*k);
    animHuman(player.g,2,player.t+=dt,false,false);if(k>=1){ppos.y=0;pushOut(ppos,0.4);player.anim=null;}}}
function scooterSeat(c){const h=c.heading;return new V3(c.g.position.x-Math.sin(h)*0.3,0.15+c.g.position.y,c.g.position.z-Math.cos(h)*0.3);}
function updPlayer(){if(busyRespawn)return;const c=player.car;if(player.anim&&!c){updAnim();return;}
  if(!locked){if(keys.ArrowLeft){player.yaw+=dt*2.2;player.mouseT=now;}if(keys.ArrowRight){player.yaw-=dt*2.2;player.mouseT=now;}}
  if(c){const thr=clamp((keys.KeyW||keys.ArrowUp||tbtn.gas?1:0)-(keys.KeyS||keys.ArrowDown||tbtn.brake?1:0),-1,1);const st=clamp((keys.KeyA||tbtn.left?1:0)-(keys.KeyD||tbtn.right?1:0),-1,1);
    if((keys.KeyC||tbtn.cloth)&&now>(player.chMsgT||0)){player.chMsgT=now+3;toast('Чтобы переодеться, выйди из машины');}
    const trickB=!!(keys.ShiftLeft||keys.ShiftRight||tbtn.trick),hbB=!!(keys.Space||tbtn.jump||(tbtn.trick&&!(player.driveMode==='wheelie'&&c.T.bike)));
    if(!cut.active)driveCar(c,thr,st,hbB,dt,trickB);else driveCar(c,c.speed>0.5?-1:0,0,false,dt);
    if(c.T.bike){ppos.copy(scooterSeat(c));ppos.y+=0.35*Math.sin(c.wl||0);player.g.rotation.x=-(c.wl||0);player.g.rotation.z=c.g.rotation.z;player.g.visible=true;player.g.rotation.y=c.heading;const u=player.g.userData;poseSit(player.g);u.armL.rotation.x=u.armR.rotation.x=-1.15;u.elbL.rotation.x=u.elbR.rotation.x=-0.35;u.gun.visible=false;}else ppos.copy(c.g.position);
    engineUpd(c,cut.active?0:thr);const wm=player.driveMode==='wheelie'&&c.T.bike;$('drvMode').textContent='Режим: '+(player.driveMode==='wheelie'&&!c.T.bike?'Обычный (вилли — только на мотоцикле)':DMODES[player.driveMode].n);if(player.trickI!==wm){player.trickI=wm;$('tTrick').innerHTML=svgI(wm?'wheelie':'hand');}
    if(now-player.mouseT>1.2)player.yaw+=wrapA(c.heading+(c.speed<-2?Math.PI:0)-player.yaw)*Math.min(1,dt*2.5);
    return;}
  if(cut.active){if(player.cutGo){const G2=player.cutGo;const dx=G2.x-ppos.x,dz=G2.z-ppos.z,d=Math.hypot(dx,dz);const sp=G2.spd||3;if(d<0.25){player.cutGo=null;if(G2.face)face(player,G2.face.x,G2.face.z);}else{const st=Math.min(d,sp*dt);ppos.x+=dx/d*st;ppos.z+=dz/d*st;player.g.rotation.y=Math.atan2(dx,dz);animHuman(player.g,sp,player.t+=dt,false,false);return;}}
    animHuman(player.g,0,player.t+=dt,false,cut.speaker===player);return;}
  const f=clamp((keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-joy.y,-1,1),s=clamp((keys.KeyD?1:0)-(keys.KeyA?1:0)+joy.x,-1,1);
  const fx=Math.sin(player.yaw),fz=Math.cos(player.yaw);let vx=fx*f-fz*s*-1*-1,vz=fz*f;
  vx=fx*f+(-fz)*s;vz=fz*f+fx*s;
  const l=Math.hypot(vx,vz);const run=keys.ShiftLeft||keys.ShiftRight||Math.hypot(joy.x,joy.y)>0.9;const sp=l?(run?7:3.8):0;
  const holdC=keys.KeyC||tbtn.cloth;
  if(holdC&&!player.chDone){if(player.owned.length<2&&player.nextOutfit==null){if(now>(player.chMsgT||0)){player.chMsgT=now+3;toast('Сначала купи одежду в «Модном Еноте»');}}
    else{if(l)player.chT=0;player.chT=(player.chT||0)+(l?0:dt);$('progt').textContent=l?'Стой на месте, чтобы переодеться':'Переодеваешься… держи кнопку';$('prog').classList.remove('hide');$('prog').querySelector('i').style.width=(player.chT/5*100)+'%';
      if(player.chT>=5){let nx=player.nextOutfit;if(nx==null||nx===player.outfit){const ow=[...player.owned].sort((a,b)=>a-b);nx=ow[(ow.indexOf(player.outfit)+1)%ow.length];}setOutfit(nx);player.nextOutfit=null;player.chT=0;player.chDone=true;hideProg();sfx.ok();
        toast(W.level&&W.outfit!==nx?'Переоделся! Полиции будет сложнее тебя узнать.':'Ты переоделся: '+OUTFITS[nx].name);}}}
  else if(!holdC){if(player.chT){player.chT=0;hideProg();}player.chDone=false;}
  if(l){vx/=l;vz/=l;ppos.x+=vx*sp*dt;ppos.z+=vz*sp*dt;player.stepT=(player.stepT||0)-dt;if(player.stepT<=0&&ppos.y===0){player.stepT=run?0.3:0.45;noise(.035,380,.1);}}
  const firing=mouseDown||tbtn.fire;const aiming=firing||player.aimT>now;
  if(aiming)player.g.rotation.y+=wrapA(player.yaw-player.g.rotation.y)*Math.min(1,dt*15);else if(l)player.g.rotation.y+=wrapA(Math.atan2(vx,vz)-player.g.rotation.y)*Math.min(1,dt*10);
  const gy=groundY(ppos.x,ppos.z);if(ppos.y<gy-0.5)ppos.y=gy;if((keys.Space||tbtn.jump)&&ppos.y<=gy+0.001)player.vy=6;player.vy-=18*dt;ppos.y=Math.max(gy,ppos.y+player.vy*dt);if(ppos.y===gy)player.vy=Math.max(0,player.vy);
  pushOut(ppos,0.4);
  player.t+=dt;animHuman(player.g,sp,player.t,aiming&&player.cur!=='fists',false);if(ppos.y>gy+0.05)poseJump(player.g,player.vy);
  if(player.punchT>now)player.g.userData.armR.rotation.x=-1.5;
  player.g.userData.gun.visible=player.cur!=='fists';
  if(firing&&!panelOpen)playerShoot();
  if(player.bustT>0){player.bustT=Math.max(0,player.bustT-dt*0.4);}}
function updCamera(){if(cut.active&&cut.cam){camera.position.lerp(cut.cam,1-Math.exp(-dt*3));camLook.lerp(cut.look,1-Math.exp(-dt*4));camera.lookAt(camLook);return;}
  const c=player.car;const dist=c?(c.T.bike?7:c.T.big?15:10):6.2;const pitch=c?Math.max(0.22,player.pitch*0.8):player.pitch;
  const gyc=player.inside?0:groundY(ppos.x,ppos.z);const tgt=tmpV.set(ppos.x,(c?1.6:1.7)+gyc+(ppos.y-gyc)*0.5,ppos.z);
  let cp=new V3(tgt.x-Math.sin(player.yaw)*Math.cos(pitch)*dist,tgt.y+Math.sin(pitch)*dist+0.4,tgt.z-Math.cos(player.yaw)*Math.cos(pitch)*dist);
  for(let i=1;i<=10;i++){const t=i/10;const x=tgt.x+(cp.x-tgt.x)*t,z=tgt.z+(cp.z-tgt.z)*t;if(solid(x,z)){const tt=Math.max(0.15,(i-1.5)/10);cp.set(tgt.x+(cp.x-tgt.x)*tt,tgt.y+(cp.y-tgt.y)*tt,tgt.z+(cp.z-tgt.z)*tt);break;}}
  if(!player.inside)cp.y=Math.max(cp.y,groundY(cp.x,cp.z)+1.2);camera.position.lerp(cp,1-Math.exp(-dt*14));if(shake>0){shake-=dt;camera.position.x+=rnd(-.2,.2);camera.position.y+=rnd(-.2,.2);}
  camLook.copy(tgt);camLook.x+=Math.sin(player.yaw)*2;camLook.z+=Math.cos(player.yaw)*2;camera.lookAt(camLook);}
let recycleT=0,chirpT=5;
function update(){now+=dt;
  if(player.inside)WP.copy(SP[player.inside].door);else WP.copy(ppos);
  updPlayer();
  for(const c of [...cars]){if(c===player.car)continue;
    if(c.ai==='script')updScriptCar(c);else if(c.ai==='chaser')updChaser(c);else if(c.ai==='traffic')updTrafficCar(c);else if(c.ai==='police'){if(W.level&&!cut.active)updPoliceCar(c);else driveCar(c,0,0,true,dt);}else driveCar(c,0,0,true,dt);
    if(c.type==='police'&&c.g.userData.lights){const on=(c.ai==='police'||c.deployed)&&W.level;const f=(now*6|0)%2;c.g.userData.lights[0].material.color.set(on&&f?'#ff2030':'#7a1d24');c.g.userData.lights[1].material.color.set(on&&!f?'#3a86ff':'#1d3557');}}
  // car collisions
  for(let i=0;i<cars.length;i++){const a=cars[i];const pa=carPts(a);for(let j=i+1;j<cars.length;j++){const b=cars[j];if(d2(a.g.position,b.g.position)>6)continue;const pb=carPts(b);let dx=0,dz=0,d=99,mn=a.T.hw+b.T.hw;
      for(const u of pa)for(const v of pb){const ex=v.x-u.x,ez=v.z-u.z,e=Math.hypot(ex,ez);if(e<d){d=e;dx=ex;dz=ez;}}
      if(d<mn&&d>0.01){const push=(mn-d)/2;a.g.position.x-=dx/d*push;a.g.position.z-=dz/d*push;b.g.position.x+=dx/d*push;b.g.position.z+=dz/d*push;const rel=Math.abs(a.speed-b.speed);a.speed*=0.4;b.speed*=0.4;
        if((a===player.car||b===player.car)&&rel>10){shake=0.25;noise(.2,600,.3);}}}
    if(Math.abs(a.speed)>5){for(const p of people){if(p.ko||p.inCar||!p.g.visible||p.kind==='actor'||p.kind==='friend'||p.kind==='ally'||p.kind==='clerk')continue;if(a===player.car&&p.kind==='ped'&&Math.abs(a.speed)>9&&now>(p.missT||0)&&nearCar(a,p.g.position,2.2)){p.missT=now+6;npcSay(p,'ped_hurt');}if(nearCar(a,p.g.position,0.35)){damage(p,999,a===player.car);if(p.ko){p.g.position.x+=Math.sin(a.heading)*2;p.g.position.z+=Math.cos(a.heading)*2;}}}
      if(!player.car&&!player.inside&&a.ai!=='player'&&nearCar(a,ppos,0.35)&&Math.abs(a.speed)>7){hurtPlayer(Math.abs(a.speed));ppos.x+=Math.sin(a.heading)*2.5;ppos.z+=Math.cos(a.heading)*2.5;a.speed*=0.3;}}}
  for(const p of [...people])updPerson(p);
  if(!cut.active){updWanted();updPoliceSpawn();if(player.bustT>2.2&&!busyRespawn)respawn('police');}
  if(mission){if(mission.watch)mission.watch();if(deadlineT&&now>deadlineT){failMission(deadlineMsg);clearDeadline();}}
  tickWaiters();updLights();updSideMarkers();
  chirpT-=dt;if(chirpT<=0){chirpT=rnd(3,8);if(PARKS.some(([i,j])=>Math.hypot(bc(i)-WP.x,bc(j)-WP.z)<70)&&!player.inside)chirp();}
  // recycle world
  recycleT-=dt;if(recycleT<=0){recycleT=1;
    for(const p of people)if(p.kind==='ped'&&!p.ko&&p.state==='walk'&&d2(p.g.position,WP)>170)placePed(p,WP);
    for(const c of [...cars]){const d=d2(c.g.position,WP);if(c.ai==='traffic'&&d>230){if(c.retire)removeCar(c);else{removeCar(c);spawnTraffic(WP);}}
      else if(c.ai==='parked'&&d>260&&!c.home&&!c.story&&c!==player.lastCar)removeCar(c);}
    const tc=cars.filter(c=>c.ai==='traffic'&&!c.retire).length;if(tc<(isTouch?15:22))spawnTraffic(WP);
    if(!player.inside&&!offCity(WP)){const pk=cars.filter(c=>c.curb&&c.ai==='parked'&&d2(c.g.position,WP)<200).length;if(pk<(isTouch?10:16))spawnParked(70,190);}
    const pc=people.filter(p=>p.kind==='ped').length;if(pc<(isTouch?28:42))spawnPed(WP);}
  for(const t of [...tracers]){t.t-=dt;if(t.t<=0){scene.remove(t.l);t.l.geometry.dispose();tracers.splice(tracers.indexOf(t),1);}}
  if(target){beam.visible=d2(target,ppos)>18&&target.x<1500;arrow.visible=true;beam.position.x=arrow.position.x=target.x;beam.position.z=arrow.position.z=target.z;arrow.position.y=4+Math.sin(now*4)*0.4;arrow.rotation.y+=dt*2;}else beam.visible=arrow.visible=false;
  updGps();
  sun.position.set(ppos.x+50,100,ppos.z+35);sun.target.position.copy(ppos);
  updCamera();
  hudTick-=dt;if(hudTick<=0){hudTick=0.1;updHud();drawMap(mini,180,WP.x,WP.z,0.75);}}
let menuA=0;
function menuCam(){menuA+=dt*0.05;camera.position.set(Math.sin(menuA)*170,90,Math.cos(menuA)*170);camera.lookAt(0,0,0);
  for(const c of cars)if(c.ai==='traffic')updTrafficCar(c);for(const p of people)if(p.kind==='ped')updPerson(p);}
let last=performance.now();
function loop(t){requestAnimationFrame(loop);dt=Math.min((t-last)/1000,0.05);last=t;
  try{if(state==='menu')menuCam();else if(state==='play'&&!paused&&!panelOpen&&!mapOpen)update();else engineMute();renderer.render(scene,camera);}catch(e){console.error(e);}}

// ---------- MENUS ----------
function pause(on){paused=on;$('pause').classList.toggle('hide',!on);if(on){exitLock();$('pinfo').textContent=`Сюжет: ${Math.min(save.story,STORY.length)} из ${STORY.length} миссий · Новые миссии: ${Object.keys(save.side||{}).length} из ${SIDE.length} · Доставлено пицц: ${save.stats.deliv} · Ограблений: ${save.stats.rob} · Заказов: ${save.stats.contracts}`;$('bSave').disabled=!!mission;$('bSave').textContent=mission?'Сохранить (не во время задания)':'Сохранить игру';}}
$('bRes').onclick=()=>pause(false);
$('bSave').onclick=()=>{saveGame();};
$('bVoice').onclick=()=>{voiceOn=!voiceOn;$('bVoice').textContent='Голоса: '+(voiceOn?'вкл':'выкл');stopVo();try{speechSynthesis.cancel();}catch(e){}};
$('bHelp').onclick=$('bHelp2').onclick=()=>$('help').classList.remove('hide');
$('bHelpOk').onclick=()=>$('help').classList.add('hide');
$('bMenu').onclick=()=>location.reload();
function resetWorld(){player.inside=null;for(const p of [...people])if(p.kind!=='ped'&&p.kind!=='clerk')removePerson(p);for(const id in INT){if(INT[id].clerk)INT[id].clerk.scared=false;}for(const c of [...cars])if(c.ai!=='traffic'||c.type==='police')removeCar(c);allies=[];clearWanted();}
function startGame(d){audio();loadVoices();ambStart();preloadNpc();engineStop();document.body.classList.add('playing');
  if(isTouch){try{const el=document.documentElement;const r=el.requestFullscreen&&el.requestFullscreen();if(r&&r.then)r.then(()=>{try{screen.orientation.lock('landscape').catch(()=>{});}catch(e){}}).catch(()=>{});}catch(e){}}$('menu').classList.add('hide');$('help').classList.add('hide');['hud','right'].forEach(i=>$(i).classList.remove('hide'));resetWorld();
  if(d){save.story=d.story;save.side=d.side||{};save.stats=d.stats||save.stats;Object.assign(player,{money:d.money,hp:Math.max(30,d.hp||100),armor:d.armor||0,weapons:d.weapons||{fists:1},ammo:Object.assign({pistol:0,smg:0,shotgun:0},d.ammo),cur:d.cur||'fists',owned:d.owned||[0]});setOutfit(d.outfit||0);
    const h=doorOf('home');player.inside='home';ppos.set(INT.home.o.x-4,0,INT.home.o.z-2);player.yaw=Math.PI;if(save.story>=2&&save.story<5)ensureAllies();if(save.story>=5)openWorld(false);
    const hc=addCar('sedan',1,h.x+6,h.z+9.5,Math.PI/2,'parked');hc.home=true;}
  else{save={story:0,side:{},stats:{deliv:0,rob:0,contracts:0}};Object.assign(player,{money:50,hp:100,armor:0,weapons:{fists:1},ammo:{pistol:0,smg:0,shotgun:0},cur:'fists',owned:[0]});setOutfit(0);player.inside='pizza';ppos.set(INT.pizza.o.x+0.6,0,INT.pizza.o.z-1.6);player.yaw=Math.PI;}
  player.g.visible=true;player.car=null;camera.position.set(ppos.x,8,ppos.z-10);state='play';
  if(save.story<STORY.length)storyLoop();
  if(!d)setTimeout(()=>toast(isTouch?'Левый палец — ходить, правый — крутить камеру':'Кликни по игре, чтобы управлять камерой мышкой'),600);}
$('bNew').onclick=()=>{if(loadData()&&!$('bNew').dataset.sure){$('bNew').dataset.sure=1;$('bNew').textContent='Точно? Старое сохранение сотрётся';return;}startGame(null);};
$('bCont').onclick=()=>{const d=loadData();if(d)startGame(d);};

// ---------- BOOT ----------
async function boot(){try{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1500))]);}catch(e){}
  buildCity();sidePos();
  for(let i=0;i<42;i++)spawnPed({x:0,z:0});
  for(let i=0;i<22;i++)spawnTraffic({x:rnd(-150,150),z:rnd(-150,150)})||spawnTraffic({x:0,z:0});for(let i=0;i<16;i++)spawnParked(0,400);
  for(let i=0;i<10;i++){const r=rint(0,N),j=rint(0,N-1);const z=R(j)+rnd(20,50);addCar(Math.random()<.3?'van':'sedan',null,R(r)+(Math.random()<.5?6.3:-6.3),z,Math.random()<.5?0:Math.PI,'parked');}
  $('load').classList.add('hide');$('menu').classList.remove('hide');$('bCont').classList.toggle('hide',!loadData());state='menu';requestAnimationFrame(loop);}
if(window.THREE)boot();
window.__game={player,W,people,cars,save,startGame,STORY,get mission(){return mission},cut,setDt:v=>dt=v,update,tickOnce:()=>{update();renderer.render(scene,camera);},get state(){return state},get target(){return target},INT,goInside,goOutside,interact,route,get gpsPts(){return gpsPts},joy,tbtn,tilt,voBuf,damage,clearWanted,enterCar,exitCar,carMenu,DMODES,get skidN(){return skidN},camera,scene,SIDE,startSide,sideAvail,finishEnter,covers:()=>covers};
}
