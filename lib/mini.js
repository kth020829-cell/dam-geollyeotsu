// 시뮬레이션 모드에 쓰는 간단한 작은 지도. 실제 대청호가 아니라 알아보기 쉽게 줄여 그린 가상 지형이다. 실제 지도는 world.js
import*as T from'three';
import{OrbitControls}from'three/examples/jsm/controls/OrbitControls.js';
import{mergeGeometries}from'three/examples/jsm/utils/BufferGeometryUtils.js';
import{DEF}from'./sim.js';
// 대시보드 지도 좌표(px)를 그대로 3D 좌표로 옮김
const X=p=>(p-380)/10,Z=p=>(p-265)/10,V=(px,py,y=0)=>new T.Vector3(X(px),y,Z(py));
let seed=7;const rnd=()=>{seed=seed*1664525+1013904223|0;return(seed>>>0)/4294967296};
const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),ss=(a,b,v)=>{v=cl((v-a)/(b-a));return v*v*(3-2*v)},mix=(a,b,k)=>a+(b-a)*k;
const hash=(x,y)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)};
const quad=(a,c,b,n=9)=>Array.from({length:n+1},(_,i)=>{const t=i/n,q=1-t;return[q*q*a[0]+2*q*t*c[0]+t*t*b[0],q*q*a[1]+2*q*t*c[1]+t*t*b[1]]});
const W=[[[[-520,-640],[-160,-250],[60,-40],[240,118]],23],[[[-760,760],[-240,610],[20,500],[250,382]],23],[quad([455,290],[380,262],[330,205]).concat([[235,112]]),56],[quad([455,290],[380,305],[330,345]).concat([[240,386]]),56],[quad([590,345],[592,270],[608,215]).concat([[626,100],[640,-40]]),53],[[[640,-40],[610,-180],[540,-520]],30],[quad([700,385],[620,385],[560,312]).concat(quad([560,312],[500,298],[440,290],4)),76]];
const SEG=W.flatMap(([p,w])=>p.slice(1).map((q,i)=>[X(p[i][0]),Z(p[i][1]),X(q[0]),Z(q[1]),w/10]));
const segD=(x,z,s)=>{const dx=s[2]-s[0],dz=s[3]-s[1],t=cl(((x-s[0])*dx+(z-s[1])*dz)/(dx*dx+dz*dz||1));return Math.hypot(x-s[0]-dx*t,z-s[1]-dz*t)-s[4]};
const lake=(x,z)=>{let d=1e9;for(const s of SEG)d=Math.min(d,segD(x,z,s));return d+(noise(x*.35,z*.35)-.5)*1.1};
const DX=33.4,LOW=-6.4,x0=-92,x1=104,z0=-66,z1=52;
const PAD=[[244,230,1.9],[540,184,1.9],[306,436,1.9],[560,432,2.6],[644,500,3.4],[604,506,2]].map(p=>[X(p[0]),Z(p[1]),p[2]]);
function land(x,z){
 const up=()=>{const d=lake(x,z);return d<1.2?Math.max(d,-5)*.55:.66+ss(0,17,d-1.2)*(6+7*noise(x*.07+9,z*.07))+(noise(x*.4,z*.4)-.4)*Math.min(d-1.2,3)*.35};
 const dn=()=>{const c=12+(x-DX)*.12+Math.sin((x-DX)*.2)*.8,w=mix(7.5,2.7,ss(DX,46,x)),d=Math.abs(z-c)-w;return LOW+(d<1?Math.max(d,-1.6)*.6:.6+ss(0,15,d-1)*(11+7*noise(x*.07+9,z*.07)))};
 const bw=mix(.01,4,ss(14.5,23,Math.abs(z-12)));let h=x<DX-bw?up():x>DX+bw?dn():mix(up(),dn(),ss(DX-bw,DX+bw,x));
 for(const q of[-1.6,25.6]){const r=Math.hypot(x-DX,(z-q)*.9);h+=ss(8,1,r)*4.2}
 for(const[a,b,r]of PAD){const q=Math.hypot(x-a,z-b);h=mix(h,.75,ss(r+2.2,r,q))}
 return h}

const SP={ // 차단막 위치, 상류 방향, 굴삭기 위치
 A:{c:[[256,217],[318,200],[345,121]],up:[-.71,-.7],ex:[244,230],yaw:-.8,pile:[232,246],node:[352,205]},
 B:{c:[[556,197],[612,226],[668,205]],up:[.12,-.99],ex:[540,184],yaw:.2,pile:[524,196],node:[612,232]},
 C:{c:[[268,310],[322,352],[319,409]],up:[-.91,.41],ex:[306,436],yaw:2.4,pile:[324,452],node:[346,338]}};
const DOCK=[575,393];
const LEG={SA:[DOCK,[520,345],[440,287],[352,205]],SB:[DOCK,[590,335],[600,285],[612,232]],SC:[DOCK,[515,350],[430,318],[346,338]],AB:[[352,205],[430,272],[520,305],[588,292],[612,232]],AC:[[352,205],[408,262],[410,302],[346,338]],BC:[[612,232],[584,302],[490,322],[410,322],[346,338]]};
const curve={};for(const k in LEG){const p=LEG[k].map(q=>V(...q));curve[k]=new T.CatmullRomCurve3(p);curve[k[1]+k[0]]=new T.CatmullRomCurve3([...p].reverse())}
const OUT={A:[[340,196],[430,280],[510,325],[600,370]],B:[[612,222],[602,300],[630,350],[662,372]],C:[[330,344],[410,312],[500,335],[560,350]]};
for(const k in OUT)OUT[k]=new T.CatmullRomCurve3(OUT[k].map(q=>V(...q)));
const DEN=3.2,U2=77; // 바닥 1칸에 조각 3.2개, 1칸 = 77㎡로 통일해 넓이를 비교할 수 있게 함

export function mini(el){
 const R=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
 R.setPixelRatio(Math.min(devicePixelRatio||1,2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.autoClear=false;
 R.domElement.setAttribute('aria-hidden','true');el.prepend(R.domElement);
 const S=new T.Scene,cam=new T.PerspectiveCamera(34,1,1,600),dcam=new T.PerspectiveCamera(52,16/10,.5,80);dcam.layers.enable(1);
 const mat=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.85,...o}),add=(o,p=S)=>(p.add(o),o),mesh=(g,m,p=S,sh=true)=>{const o=new T.Mesh(g,m);o.castShadow=sh;o.receiveShadow=true;return add(o,p)};
 const box=(w,h,d,m,x,y,z,p)=>{const o=mesh(new T.BoxGeometry(w,h,d),m,p);o.position.set(x,y,z);return o};
 const hemi=add(new T.HemisphereLight('#f4f9ff','#b9cdb4',2.1)),sun=add(new T.DirectionalLight('#fff3dc',2.5));
 sun.position.set(-34,52,30);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.06;Object.assign(sun.shadow.camera,{left:-60,right:60,top:52,bottom:-52,far:150});
 const M={navy:mat('#2f3c7e'),white:mat('#fbfcff'),coral:mat('#e5604f'),boom:mat('#f0894f',{roughness:.6}),conc:mat('#dde1ec'),conc2:mat('#b9bfd4'),dark:mat('#3a4162'),yel:mat('#f3b63f'),wood:mat('#c9a877'),glass:mat('#7fcdd1',{roughness:.3})};

 // 땅
 {const nx=218,nz=131,g=new T.PlaneGeometry(1,1,nx,nz),p=g.attributes.position;
  for(let i=0;i<p.count;i++){let x=mix(x0,x1,p.getX(i)+.5),z=mix(z0,z1,.5-p.getY(i));const e=x<=x0+.01||x>=x1-.01||z<=z0+.01||z>=z1-.01;if(!e){x+=(hash(i,1)-.5)*.35;z+=(hash(i,2)-.5)*.35}p.setXYZ(i,x,land(x,z),z)}
  const q=g.toNonIndexed(),a=q.attributes.position,c=new Float32Array(a.count*3),C=new T.Color,g1=new T.Color('#cfe5c4'),g2=new T.Color('#9ccba0'),sand=new T.Color('#eadfbe'),bed=new T.Color('#86c3c9'),rock=new T.Color('#c4c6cf');
  for(let i=0;i<a.count;i+=3){const x=(a.getX(i)+a.getX(i+1)+a.getX(i+2))/3,y=(a.getY(i)+a.getY(i+1)+a.getY(i+2))/3,z=(a.getZ(i)+a.getZ(i+1)+a.getZ(i+2))/3,b=x<DX?y:y-LOW,dy=Math.max(a.getY(i),a.getY(i+1),a.getY(i+2))-Math.min(a.getY(i),a.getY(i+1),a.getY(i+2));
   if(b<-.05)C.copy(bed);else if(b<.55)C.copy(sand);else{C.copy(g1).lerp(g2,ss(.6,8,b)*.8+noise(x*.3,z*.3)*.35);if(dy>1.25)C.lerp(rock,ss(1.25,2.2,dy)*.8)}
   C.multiplyScalar(.95+hash(x,z)*.08);for(let j=0;j<3;j++)C.toArray(c,(i+j)*3)}
  q.setAttribute('color',new T.BufferAttribute(c,3));q.computeVertexNormals();mesh(q,new T.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true}));
  // 잘린 옆면
  const v=[],B=-10,side=(n,f)=>{for(let i=0;i<n;i++){const[a1,b1]=f(i/n),[a2,b2]=f((i+1)/n),h1=land(a1,b1),h2=land(a2,b2);v.push(a1,h1,b1,a1,B,b1,a2,h2,b2,a2,h2,b2,a1,B,b1,a2,B,b2)}};
  side(nx,t=>[mix(x0,x1,t),z1]);side(nz,t=>[x1,mix(z1,z0,t)]);side(nx,t=>[mix(x1,x0,t),z0]);side(nz,t=>[x0,mix(z0,z1,t)]);
  const s=new T.BufferGeometry;s.setAttribute('position',new T.Float32BufferAttribute(v,3));s.computeVertexNormals();mesh(s,mat('#c8b795',{side:T.DoubleSide}),S,false)}

 // 물
 const wg=new T.PlaneGeometry(DX-x0-.15,z1-z0-.1,120,112);wg.rotateX(-Math.PI/2);wg.translate((DX+x0)/2,0,(z0+z1)/2);
 const wp=wg.attributes.position,w0=wp.array.slice(),wm=new T.MeshStandardMaterial({color:'#58b7cd',transparent:true,opacity:.84,roughness:.28,metalness:.05,flatShading:true});
 mesh(wg,wm,S,false);
 const wc=[new T.Color('#58b7cd'),new T.Color('#6f9fa6')];
 {const g=new T.PlaneGeometry(x1-DX-.1,18);g.rotateX(-Math.PI/2);const o=mesh(g,new T.MeshStandardMaterial({color:'#6cc0d2',transparent:true,opacity:.85,roughness:.3}),S,false);o.position.set((x1+DX)/2,LOW-.02,13)}

 // 댐
 const falls=[];
 {const sh=new T.Shape([[-1.1,-8.5],[-1.1,2.1],[.7,2.1],[.9,1],[5.6,-8.5]].map(p=>new T.Vector2(...p))),lo=new T.Shape([[-1.1,-8.5],[-1.1,-.9],[.2,-.7],[1.3,-1.6],[5.6,-8.5]].map(p=>new T.Vector2(...p)));
  const ex=(s,a,b,m)=>{const g=new T.ExtrudeGeometry(s,{depth:b-a,bevelEnabled:false}),o=mesh(g,m);o.position.set(DX,0,a);return o};
  ex(sh,-.6,7.4,M.conc);ex(sh,17,24.6,M.conc);ex(lo,7.4,17,M.conc);
  for(let i=0;i<=4;i++){const z=7.5+i*2.35;box(2.2,3.6,.42,M.conc2,DX-.1,.4,z);box(.9,1.1,.9,M.conc,DX-.1,2.9,z)}
  for(let i=0;i<4;i++){const z=8.67+i*2.35;box(.3,2.4,1.9,M.navy,DX-.75,.05,z);
   const f=[];for(let j=0;j<=10;j++){const t=j/10,x=mix(-.4,5.4,t),y=t<.25?mix(-.45,-1.2,t*4):mix(-1.2,LOW,(t-.25)/.75);f.push([x,y+.22])}
   const g=new T.BufferGeometry,v=[];for(let j=0;j<10;j++){const[a,b]=f[j],[c,d]=f[j+1];v.push(a,b,-.9,a,b,.9,c,d,-.95,c,d,-.95,a,b,.9,c,d,.95)}g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();
   const o=mesh(g,new T.MeshBasicMaterial({color:'#f2faff',transparent:true,opacity:.92,side:T.DoubleSide}),S,false);o.position.set(DX,0,z);falls.push(o)}
  box(1.5,.22,25,M.white,DX-.2,2.22,12);
  const foam=mesh(new T.CircleGeometry(4.6,18),new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:.75}),S,false);foam.rotation.x=-Math.PI/2;foam.scale.set(.6,1,1);foam.position.set(DX+7,LOW+.05,12.2);falls.push(foam)}
 // 취수탑
 {const g=add(new T.Group);g.position.copy(V(668,372));const c=(a,b,h,m,y,n=14)=>{const o=mesh(new T.CylinderGeometry(a,b,h,n),m,g);o.position.y=y;return o};c(1.15,1.3,6,M.conc,.2);c(1.5,1.5,.3,M.conc2,3.2);c(1.05,1.05,1.4,M.white,4);c(0,1.6,1,M.navy,5.2);const b=box(DX-X(668)-1,.18,.7,M.conc2,(DX-X(668))/2+.2,2.4,0,g);b.castShadow=true}
 // 선착장과 관리동
 {const a=V(560,424);box(1.5,.25,5.4,M.wood,a.x,.86,a.z-2.3);box(6.4,.25,1.3,M.wood,a.x+1.2,.86,a.z-4.6);for(const[x,z]of[[-.6,0],[.6,0],[-.6,-3],[.6,-3],[-1.6,-4.9],[4,-4.9]])mesh(new T.CylinderGeometry(.12,.12,2.4,6),M.dark).position.set(a.x+x,0,a.z+z);
  const h=V(648,500);box(5,2.2,3,M.white,h.x,1.8,h.z);box(5.3,.35,3.3,M.navy,h.x,3.05,h.z);box(4.2,.7,.1,M.glass,h.x,2,h.z+1.53);box(1.8,3.4,1.8,M.white,h.x-2.7,2.4,h.z-.8);box(2.1,.3,2.1,M.navy,h.x-2.7,4.2,h.z-.8)}

 // 나무
 {const paint=(g,c)=>{const n=g.attributes.position.count,a=new Float32Array(n*3),C=new T.Color(c);for(let i=0;i<n;i++)C.toArray(a,i*3);g.setAttribute('color',new T.BufferAttribute(a,3));return g.index?g.toNonIndexed():g};
  const cone=(r,h,y,c)=>{const g=new T.ConeGeometry(r,h,6);g.translate(0,y,0);return paint(g,c)},cyl=()=>{const g=new T.CylinderGeometry(.12,.16,.8,5);g.translate(0,.3,0);return paint(g,'#a98a6b')};
  const ico=new T.IcosahedronGeometry(.95,0);ico.translate(0,1.5,0);
  const G=[mergeGeometries([cyl(),cone(.95,1.5,1.2,'#fff'),cone(.72,1.3,2,'#fff')].map(g=>(g.deleteAttribute('uv'),g))),mergeGeometries([cyl(),paint(ico,'#fff')].map(g=>(g.deleteAttribute('uv'),g)))],pts=[[],[]];
  for(let i=0;i<22000&&pts[0].length+pts[1].length<1750;i++){const x=mix(x0+1,x1-1,rnd()),z=mix(z0+1,z1-1,rnd()),h=land(x,z);if(noise(x*.13+4,z*.13)<.42+rnd()*.2)continue;
   if(x<DX?h<1.3:h<LOW+2.2)continue;if(Math.abs(x-DX)<6.5&&z>-3&&z<27)continue;if(PAD.some(p=>Math.hypot(x-p[0],z-p[1])<p[2]+1.7))continue;pts[rnd()<.62?0:1].push([x,h,z])}
  const o=new T.Object3D,C=new T.Color;pts.forEach((p,k)=>{const m=add(new T.InstancedMesh(G[k],new T.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true}),p.length));m.castShadow=m.receiveShadow=true;p.forEach(([x,y,z],i)=>{const s=.75+rnd()*.75;o.position.set(x,y-.15,z);o.rotation.y=rnd()*6;o.scale.set(s,s*(.9+rnd()*.35),s);o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,C.setHSL(.35+rnd()*.05,.33+rnd()*.12,(k?.53:.43)+rnd()*.1))})})}

 // 부유물 조각
 const lg=new T.CylinderGeometry(.11,.13,1,6);lg.rotateZ(Math.PI/2);
 const cols=['#8a6238','#a97b48','#6d4a2a','#c39a63','#7a6a3a','#b98a55','#f7f7fb'].map(c=>new T.Color(c)),lm=mat('#fff',{roughness:.95}),mg=new T.CircleGeometry(.62,9);mg.rotateX(-Math.PI/2);const mm=new T.MeshBasicMaterial({color:'#e5604f'});
 const dummy=new T.Object3D,HID=new T.Matrix4().makeScale(0,0,0);
 const logs=(n)=>{const m=add(new T.InstancedMesh(lg,lm,n));m.castShadow=true;m.frustumCulled=false;const p=[];for(let i=0;i<n;i++){const t=rnd()<.1;p.push({len:t?.35:.55+rnd()*1.15,w:t?1.8:.7+rnd()*.8,ry:rnd()*3.14,y:rnd()*.16,ph:rnd()*6,a:rnd(),b:rnd()*2-1});m.setColorAt(i,cols[t?6:rnd()*6|0])}return{m,p}};
 const B={};
 for(const k in SP){const s=SP[k],cv=new T.QuadraticBezierCurve3(V(...s.c[0]),V(...s.c[1].map((v,i)=>2*v-(s.c[0][i]+s.c[2][i])/2)),V(...s.c[2])),bp=cv.getPoints(30),up=new T.Vector3(s.up[0],0,s.up[1]).normalize(),mid=cv.getPoint(.5);
  // 차단막 부표
  const L=cv.getLength(),n=Math.round(L/.95),fg=new T.CapsuleGeometry(.3,.5,4,8);fg.rotateZ(Math.PI/2);const f=add(new T.InstancedMesh(fg,M.boom,n));f.castShadow=true;
  for(const e of[bp[0],bp[30]]){const h=Math.max(land(e.x,e.z),0);mesh(new T.CylinderGeometry(.2,.25,2.2,8),M.dark).position.set(e.x,h+.8,e.z)}
  // 상류 쪽 물 위에 고르게 뿌리고, 차단막에서 가까운 순으로 정렬
  const N=Math.round(DEF[k].lim/U2*DEN),c=[];
  for(let i=0;i<60000&&c.length<N*3;i++){const x=mid.x+(rnd()-.5)*50,z=mid.z+(rnd()-.5)*50;if(x<x0+.5||z<z0+.5)continue;let q=1e9,b=null;for(const p of bp){const r=(p.x-x)**2+(p.z-z)**2;if(r<q){q=r;b=p}}const u=(x-b.x)*up.x+(z-b.z)*up.z;if(u<.45||u<Math.sqrt(q)*.55)continue;if(lake(x,z)>-.3)continue;c.push([Math.sqrt(q)+rnd()*.7,x,z])}
  c.sort((a,b)=>a[0]-b[0]);
  // 밀도를 맞추기: 1칸에 3.2개가 되는 거리까지만 사용
  const cell=new Map,keep=[];for(const q of c){const id=Math.floor(q[1])+','+Math.floor(q[2]),v=cell.get(id)||0;if(v<4){cell.set(id,v+1);keep.push(q);if(keep.length===N)break}}
  while(keep.length<N)keep.push(c[rnd()*c.length|0]);
  const l=logs(N),mk=add(new T.InstancedMesh(mg,mm,N));mk.layers.set(1);mk.frustumCulled=false;
  const o=logs(420);
  // 굴삭기
  const e=add(new T.Group),ep=V(...s.ex);e.position.set(ep.x,.75,ep.z);e.scale.setScalar(1.25);
  for(const z of[-.55,.55])box(2,.45,.4,M.dark,0,.23,z,e);const top=new T.Group;top.position.y=.5;e.add(top);box(1.5,.6,1.1,M.yel,-.15,.4,0,top);box(.6,.75,.5,M.glass,.35,.95,-.25,top);box(.5,.5,1,M.dark,-.75,.5,0,top);
  const arm=new T.Group;arm.position.set(.5,.6,.15);top.add(arm);const a1=box(2.2,.24,.24,M.yel,.95,.45,0,arm);a1.rotation.z=.5;const fo=new T.Group;fo.position.set(1.95,1,0);arm.add(fo);const a2=box(1.7,.2,.2,M.yel,.6,-.4,0,fo);a2.rotation.z=-.7;box(.5,.5,.6,M.dark,1.25,-1.05,0,fo);
  const pp=V(...s.pile),pl=add(new T.InstancedMesh(lg,lm,70));pl.castShadow=true;for(let i=0;i<70;i++){const r=Math.sqrt(rnd())*1.7*(1-i/110),a=rnd()*6.28;dummy.position.set(pp.x+Math.cos(a)*r,Math.max(.7,land(pp.x+Math.cos(a)*r,pp.z+Math.sin(a)*r))+.1+i/70*1.25*(1-r/2.4),pp.z+Math.sin(a)*r);dummy.rotation.set(0,rnd()*3,(rnd()-.5)*.5);dummy.scale.set(.7+rnd(),1.3,1.3);dummy.updateMatrix();pl.setMatrixAt(i,dummy.matrix);pl.setColorAt(i,cols[rnd()*6|0])}pl.count=0;
  B[k]={cv,f,n,mid,up,keep,l,mk,o,e,top,arm,pl,face:Math.atan2(-(mid.z-ep.z+up.z*3),mid.x-ep.x+up.x*3),back:Math.atan2(-(pp.z-ep.z),pp.x-ep.x)}}
 // 먼저 새어 나온 적은 양: 무인선 담당
 const UL=new T.CatmullRomCurve3([[590,392],[540,352],[462,318],[430,290],[490,276],[560,306],[606,340],[626,372],[590,392]].map(q=>V(...q))),lo=logs(34);lo.p.forEach((p,i)=>{p.u=.12+.76*(i+.5)/34;const q=UL.getPoint(p.u);p.x=q.x+(rnd()-.5)*1.3;p.z=q.z+(rnd()-.5)*1.3});

 // 작업선, 무인선, 드론
 const ship=add(new T.Group);{const s=new T.Shape;s.moveTo(-1.9,-.8);s.lineTo(1,-.8);s.quadraticCurveTo(1.9,-.55,2.4,0);s.quadraticCurveTo(1.9,.55,1,.8);s.lineTo(-1.9,.8);const g=new T.ExtrudeGeometry(s,{depth:.75,bevelEnabled:false});g.rotateX(-Math.PI/2);mesh(g,M.navy,ship).position.y=-.15;const d=new T.ExtrudeGeometry(s,{depth:.1,bevelEnabled:false});d.rotateX(-Math.PI/2);d.scale(.96,1,.9);mesh(d,M.white,ship).position.y=.6;box(1.1,1,1,M.white,-.9,1.15,0,ship);box(1.16,.36,1.04,M.glass,-.86,1.3,0,ship);box(1.3,.14,1.2,M.coral,-.9,1.7,0,ship);const c=box(1.9,.14,.14,M.coral,.55,1.5,0,ship);c.rotation.z=.55;box(.14,1,.14,M.coral,-.1,1.05,0,ship)}
 const usv=add(new T.Group);for(const z of[-.5,.5])box(1.9,.35,.3,M.coral,0,.15,z,usv);box(1.2,.25,1.1,M.white,-.2,.45,0,usv);{const b=box(1,.1,.75,M.dark,.75,.3,0,usv);b.rotation.z=-.4}box(.35,.5,.35,M.navy,-.5,.8,0,usv);
 const wakeM=new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:.5,depthWrite:false}),wk=new T.Shape([[0,0],[-4.6,1.5],[-3.6,0],[-4.6,-1.5]].map(p=>new T.Vector2(...p))),wake=add(new T.Mesh(new T.ShapeGeometry(wk),wakeM),ship);wake.rotation.x=-Math.PI/2;wake.position.set(-1.3,.12,0);
 const drone=add(new T.Group),rot=[];{box(1,.35,.7,M.coral,0,0,0,drone);box(.4,.3,.3,M.dark,.3,-.28,0,drone);for(const[x,z]of[[1,1],[1,-1],[-1,1],[-1,-1]]){const a=box(1.5,.1,.12,M.navy,x*.5,.1,z*.5,drone);a.rotation.y=-Math.atan2(z,x);const r=mesh(new T.CylinderGeometry(.62,.62,.04,16),new T.MeshStandardMaterial({color:'#fff',transparent:true,opacity:.7}),drone);r.position.set(x,.24,z);const bl=box(1.2,.05,.1,M.dark,x,.28,z,drone);rot.push(bl)}drone.scale.setScalar(1.25)}
 const beam=add(new T.Mesh(new T.ConeGeometry(5.2,1,28,1,true),new T.MeshBasicMaterial({color:'#e5604f',transparent:true,opacity:.17,side:T.DoubleSide,depthWrite:false})));
 const ring=add(new T.Mesh(new T.RingGeometry(4.9,5.2,40),new T.MeshBasicMaterial({color:'#e5604f',transparent:true,opacity:.8,depthWrite:false})));ring.rotation.x=-Math.PI/2;
 // 경로
 const rg=add(new T.Group),rm={good:new T.MeshBasicMaterial({color:'#2f3c7e'}),bad:new T.MeshBasicMaterial({color:'#c23f2e'})},ag=new T.ConeGeometry(.55,1.3,8);ag.rotateZ(-Math.PI/2);let arrows=[],rkey='';
 const rmesh={};for(const k in LEG){const o=mesh(new T.TubeGeometry(curve[k],50,.17,6),rm.good,rg,false);o.position.y=.42;rmesh[k]=o}for(let i=0;i<18;i++){const o=mesh(ag,rm.good,rg,false);arrows.push(o)}
 // 비
 const RN=700,rp=new Float32Array(RN*6),rq=Array.from({length:RN},()=>[mix(x0,x1,rnd()),rnd()*40,mix(z0,z1,rnd())]),rgm=new T.BufferGeometry;rgm.setAttribute('position',new T.BufferAttribute(rp,3));const rain=add(new T.LineSegments(rgm,new T.LineBasicMaterial({color:'#7f93c4',transparent:true,opacity:.6})));rain.frustumCulled=false;

 // 시점
 const ctl=new OrbitControls(cam,R.domElement);Object.assign(ctl,{enableDamping:true,dampingFactor:.09,zoomToCursor:true,screenSpacePanning:false,minDistance:14,maxDistance:130,minPolarAngle:.15,maxPolarAngle:1.36,mouseButtons:{LEFT:T.MOUSE.PAN,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.ROTATE},touches:{ONE:T.TOUCH.PAN,TWO:T.TOUCH.DOLLY_ROTATE}});
 let auto=true,goal={p:new T.Vector3,t:new T.Vector3},wv=1,w=0,h=0,focus=null,snap=true;
 ctl.addEventListener('start',()=>auto=false);
 const view=()=>{const a=Math.max(1.12,1.36/cam.aspect*(w>700?w/(w-(+(el.dataset.pad||0))):1));if(focus==='dam'){goal.t.set(35,-2.5,12);goal.p.set(35+18*a,-2.5+25*a,12+9*a)}else if(focus&&B[focus]){const b=B[focus];goal.t.copy(b.mid).addScaledVector(b.up,focus==='B'?4:2);goal.p.copy(goal.t).add(new T.Vector3(4,17,21).multiplyScalar(a))}else{goal.t.set(12.5,-2,.5);goal.p.set(12.5+21*a,-2+53*a,.5+46*a)}auto=true};
 const size=()=>{w=el.clientWidth;h=el.clientHeight;if(!w||!h)return;R.setSize(w,h);cam.aspect=w/h;const pad=w>700?+(el.dataset.pad||0):0;if(pad)cam.setViewOffset(w,h,-pad/2,0,w,h);else cam.clearViewOffset();cam.updateProjectionMatrix();if(auto){view();snap=true}};const ro=new ResizeObserver(size);ro.observe(el);size();
 const zoom=k=>{auto=false;const v=cam.position.clone().sub(ctl.target);v.setLength(cl(v.length()*k,14,130));cam.position.copy(ctl.target).add(v)};
 R.domElement.addEventListener('wheel',()=>{auto=false},{passive:true});

 const tmp=new T.Vector3,tan=new T.Vector3;
 const wave=(x,z,t)=>Math.sin(x*.55+t*1.1)*.07+Math.sin(z*.7-t*.9+x*.2)*.06;
 // st: {bs, amt:{A:{in,out,ph}}, inflow(0-1 비로 흘러드는 정도), pl, hours, boat:{leg,f}|{at}, usv(0-1)|null, loose, drone:{p,on}|null, rain, spillway, route}
 let slow=0,cnt=0,lv=0;
 function render(st,now,dt){
  // 느린 기기: 해상도를 낮추고, 그래도 느리면 그림자를 끔
  if(lv<2&&!globalThis.__hq){slow+=dt;if(++cnt===45){if(slow/45>.045){lv++;if(lv===1)R.setPixelRatio(1);else sun.castShadow=false}slow=cnt=0}}
  const t=now/1000;
  for(let i=0;i<wp.count;i++)wp.array[i*3+1]=wave(w0[i*3],w0[i*3+2],t)*(st.rain?1.7:1);wp.needsUpdate=true;
  wv+=((st.rain?0:1)-wv)*Math.min(1,dt*2);hemi.intensity=mix(1.35,2.1,wv);sun.intensity=mix(.9,2.5,wv);wm.color.copy(wc[1]).lerp(wc[0],wv);
  rain.visible=st.rain;if(st.rain){rq.forEach((q,i)=>{q[1]-=dt*46;if(q[1]<0)q[1]+=40;rp.set([q[0],q[1],q[2],q[0]-.25,q[1]+1.5,q[2]],i*6)});rgm.attributes.position.needsUpdate=true}
  falls.forEach((f,i)=>{f.visible=st.spillway;if(st.spillway)f.material.opacity=.8+Math.sin(t*9+i)*.12});
  for(const k in B){const b=B[k],a=st.amt[k],n=Math.min(b.keep.length,Math.round(a.in/U2*DEN));
   for(let i=0;i<b.n;i++){b.cv.getPointAt((i+.5)/b.n,tmp);b.cv.getTangentAt((i+.5)/b.n,tan);dummy.position.set(tmp.x,.12+wave(tmp.x,tmp.z,t),tmp.z);dummy.rotation.set(0,-Math.atan2(tan.z,tan.x),0);dummy.scale.setScalar(1);dummy.updateMatrix();b.f.setMatrixAt(i,dummy.matrix)}b.f.instanceMatrix.needsUpdate=true;
   b.l.p.forEach((p,i)=>{if(i>=n){b.l.m.setMatrixAt(i,HID);b.mk.setMatrixAt(i,HID);return}const q=b.keep[i],c=st.rain?cl((n-i)/Math.max(8,b.keep.length*.12)):1,s=(1-c)*5;
    dummy.position.set(q[1]+b.up.x*s,.1+p.y+wave(q[1],q[2],t)*.8,q[2]+b.up.z*s);dummy.rotation.set(0,p.ry+Math.sin(t*.7+p.ph)*.06,0);dummy.scale.set(p.len,p.w,p.w);dummy.updateMatrix();b.l.m.setMatrixAt(i,dummy.matrix);
    dummy.position.y=.17+p.y*.05;dummy.scale.setScalar(1);dummy.updateMatrix();b.mk.setMatrixAt(i,dummy.matrix)});b.l.m.instanceMatrix.needsUpdate=b.mk.instanceMatrix.needsUpdate=true;
   const so=Math.min(420,Math.round(a.out/U2*DEN)),r=st.bs[k].r,L0=st.bs[k].a>=st.bs[k].lim?0:(st.bs[k].lim-st.bs[k].a)/Math.max(r,1e-6);
   b.o.m.visible=so>0;if(so)b.o.p.forEach((p,i)=>{if(i>=so){b.o.m.setMatrixAt(i,HID);return}const age=Math.max(0,st.hours-L0-i*U2/DEN/r),u=cl((1-Math.exp(-age/3.5))*(.25+.75*p.a));OUT[k].getPointAt(u,tmp);OUT[k].getTangentAt(u,tan);const wd=Math.max(.3,Math.min(4.2,-lake(tmp.x,tmp.z)*.82)),x=tmp.x-tan.z*p.b*wd,z=tmp.z+tan.x*p.b*wd;
    dummy.position.set(x,.1+wave(x,z,t),z);dummy.rotation.set(0,p.ry+t*.05,0);dummy.scale.set(p.len,p.w,p.w);dummy.updateMatrix();b.o.m.setMatrixAt(i,dummy.matrix)});b.o.m.instanceMatrix.needsUpdate=true;
   const wk=a.ph==='work',c=wk?(t*.45)%1:0,sw=wk?ss(.3,.5,c)-ss(.8,1,c):0;let d=b.back-b.face;d=Math.atan2(Math.sin(d),Math.cos(d));b.top.rotation.y=b.face+d*sw;b.arm.rotation.z=wk?-.35*Math.sin(cl(c/.3)*3.14)+.12:.12;
   b.pl.count=Math.round(70*cl((a.ph==='work'||a.ph==='done')?(a.top-a.in)/a.top/.9:0)*cl(.35+a.top/6000))}
  lo.p.forEach((p,i)=>{const on=st.loose>(i+.5)/34&&!(st.usv!=null&&st.usv>=p.u);if(!on){lo.m.setMatrixAt(i,HID);return}dummy.position.set(p.x+Math.sin(t*.3+p.ph)*.2,.1+wave(p.x,p.z,t),p.z);dummy.rotation.set(0,p.ry,0);dummy.scale.set(p.len*.8,p.w,p.w);dummy.updateMatrix();lo.m.setMatrixAt(i,dummy.matrix)});lo.m.instanceMatrix.needsUpdate=true;
  // 배
  let mv=false;const bt=st.boat;if(bt.leg){const c=curve[bt.leg],f=ss(0,1,bt.f);c.getPointAt(f,tmp);c.getTangentAt(Math.min(.999,f),tan);mv=bt.f>.03&&bt.f<.97}else if(bt.at&&bt.at!=='S'){const b=B[bt.at],u=.5+Math.sin(t*.8)*.24;b.cv.getPointAt(u,tmp);b.cv.getTangentAt(u,tan);if(Math.cos(t*.8)<0)tan.negate();tmp.addScaledVector(b.up,-1.7)}else{tmp.copy(V(...DOCK));tan.set(1,0,.05)}
  ship.position.x=tmp.x;ship.position.z=tmp.z;ship.position.y=.05+wave(tmp.x,tmp.z,t);{const y=-Math.atan2(tan.z,tan.x);let d=y-ship.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));ship.rotation.y+=d*Math.min(1,dt*7)}wake.visible=mv;
  {const u=st.usv==null?0:cl(st.usv);UL.getPointAt(u,tmp);UL.getTangentAt(Math.min(.999,u),tan);usv.position.set(tmp.x,.08+wave(tmp.x,tmp.z,t),tmp.z);usv.rotation.y=-Math.atan2(tan.z,tan.x)}
  // 드론: 관리동에서 떠서 차단막마다 촬영
  const home=V(604,506,1.35),dr=st.drone;beam.visible=ring.visible=false;if(dr){const p=[home,...dr.ord.map(k=>B[k].mid.clone().addScaledVector(B[k].up,k==='B'?2.6:2)),home],n=p.length-1,q=Math.min(n-1,Math.floor(dr.f*n)),f=ss(0,.62,dr.f*n-q),a=p[q],b=p[q+1];tmp.lerpVectors(a,b,f);const ya=q===0?1.3:11,yb=q===n-1?1.3:11;tmp.y=mix(ya,yb,q===0?ss(0,.5,f):q===n-1?ss(.5,1,f):0)+Math.sin(t*2)*.15;if(q>0&&q<n-1)tmp.y=11+Math.sin(t*2)*.15;drone.position.copy(tmp);const go=f<.98;tan.subVectors(b,a);drone.rotation.set(0,-Math.atan2(tan.z,tan.x),go&&f>.02?-.13:0);
   if(f>.8&&q<n-1){beam.visible=ring.visible=true;const H=tmp.y-.3;beam.scale.set(1,H,1);beam.position.set(tmp.x,H/2+.2,tmp.z);ring.position.set(tmp.x,.35,tmp.z)}}else{drone.position.copy(home);drone.rotation.set(0,.4,0)}
  rot.forEach((r,i)=>{if(dr&&dr.f<1)r.rotation.y=t*34+i});
  // 경로
  rg.visible=!!st.route;if(st.route){const key=st.route.key+(st.route.late.length?'x':'');if(key!==rkey){rkey=key;const m=st.route.late.length?rm.bad:rm.good;let on=[];st.route.stops.forEach(s=>on.push(s.from+s.k));for(const k in rmesh){rmesh[k].visible=on.includes(k)||on.includes(k[1]+k[0]);rmesh[k].material=m}arrows.forEach((a,i)=>{a.material=m;a.userData.leg=on[i%on.length];a.userData.o=Math.floor(i/on.length)/6})}
   arrows.forEach(a=>{const c=curve[a.userData.leg],u=(a.userData.o+t*.045)%1;c.getPointAt(u,tmp);c.getTangentAt(u,tan);a.position.set(tmp.x,.5,tmp.z);a.rotation.y=-Math.atan2(tan.z,tan.x)})}
  if(auto){const k=snap?1:1-Math.exp(-dt*2.6);cam.position.lerp(goal.p,k);ctl.target.lerp(goal.t,k);snap=false}else{ctl.target.x=cl(ctl.target.x,x0,x1);ctl.target.z=cl(ctl.target.z,z0,z1)}ctl.update();
  R.setScissorTest(false);R.setViewport(0,0,w,h);R.clear();R.render(S,cam);
  if(st.pip){const{x,y,w:pw,h:ph}=st.pip,sh=R.shadowMap.autoUpdate;dcam.aspect=pw/ph;dcam.updateProjectionMatrix();dcam.position.set(drone.position.x,Math.max(13.5,drone.position.y),drone.position.z+.01);dcam.lookAt(drone.position.x,0,drone.position.z);drone.visible=beam.visible=ring.visible=false;R.shadowMap.autoUpdate=false;R.setScissorTest(true);R.setScissor(x,y,pw,ph);R.setViewport(x,y,pw,ph);R.clear();R.render(S,dcam);R.setScissorTest(false);R.shadowMap.autoUpdate=sh;drone.visible=true}
 }
 const LAB={A:[V(372,128),4],B:[V(716,176),4],C:[V(372,436),2.5],dock:[V(556,418),3],intake:[V(668,372),7.4]};
 const project=k=>{const[p,y]=LAB[k];tmp.set(p.x,y,p.z).project(cam);return[(tmp.x+1)/2*w,(1-tmp.y)/2*h]};
 return{render,project,zoom,view:k=>{focus=k||null;view()},get focus(){return focus},get size(){return[w,h]},canvas:R.domElement,
  /** React에서 화면이 사라질 때 반드시 호출 (StrictMode에서 캔버스가 두 개 생기는 것을 막음) */
  dispose(){ro.disconnect();ctl.dispose();S.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(m=>m.dispose())});R.dispose();R.domElement.remove()}}
}
