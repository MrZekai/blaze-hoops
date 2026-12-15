import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const scene=new THREE.Scene();scene.background=new THREE.Color(0x162b46);scene.fog=new THREE.FogExp2(0x304966,.025);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;document.body.prepend(renderer.domElement);
const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,80);
const ambient=new THREE.HemisphereLight(0xffe6c6,0x354c65,2.1);scene.add(ambient);
const key=new THREE.DirectionalLight(0xffddaa,3);key.position.set(-5,9,7);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.035;key.shadow.bias=-.0002;key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=8;key.shadow.camera.bottom=-8;scene.add(key);
const fill=new THREE.DirectionalLight(0x76aaff,1.3);fill.position.set(6,4,-5);scene.add(fill);
function mesh(g,c,x,y,z,rough=.8){const o=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:c,roughness:rough}));o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o}
const court=mesh(new THREE.BoxGeometry(15,.13,9),0x193e46,0,-.075,0);court.castShadow=false;
const paint=mesh(new THREE.BoxGeometry(4,.018,3.8),0x245d67,4.0,.005,0);paint.castShadow=false;
function line(points,color=0xe6d6a8){const p=new THREE.BufferGeometry().setFromPoints(points.map(a=>new THREE.Vector3(...a)));scene.add(new THREE.Line(p,new THREE.LineBasicMaterial({color})));}
line([[-7,.01,-4],[7,.01,-4],[7,.01,4],[-7,.01,4],[-7,.01,-4]]);
line([[2,.01,-1.9],[6,.01,-1.9],[6,.01,1.9],[2,.01,1.9],[2,.01,-1.9]]);
for(let j=0;j<2;j++){const pts=[];for(let i=0;i<=64;i++){let a=Math.PI*2*i/64;pts.push([j?2:0,.013,0].map((v,k)=>v+(k===0?Math.cos(a)*(j?1.8:1.2):k===2?Math.sin(a)*(j?1.8:1.2):0)))}line(pts);}
const hoop=new THREE.Vector3(5,3.05,0);
mesh(new THREE.BoxGeometry(.17,3.62,.17),0x233145,5.75,1.81,0,.4);
mesh(new THREE.BoxGeometry(.52,1.55,.50),0x102536,5.75,.78,0);
mesh(new THREE.BoxGeometry(.7,.12,.12),0x233145,5.46,3.52,0);
const board=mesh(new THREE.BoxGeometry(.07,1.05,1.8),0x9ec4d5,5.38,3.52,0,.23);board.material.transparent=true;board.material.opacity=.68;
for(const z of [-.9,.9])mesh(new THREE.BoxGeometry(.09,1.09,.035),0xe5e8df,5.33,3.52,z);
for(const y of [2.995,4.045])mesh(new THREE.BoxGeometry(.09,.035,1.8),0xe5e8df,5.33,y,0);
for(const z of [-.295,.295])mesh(new THREE.BoxGeometry(.012,.43,.025),0xffffff,5.329,3.40,z);
for(const y of [3.19,3.61])mesh(new THREE.BoxGeometry(.012,.025,.59),0xffffff,5.329,y,0);
const rim=mesh(new THREE.TorusGeometry(.245,.023,12,44),0xff732b,hoop.x,hoop.y,hoop.z,.38);rim.rotation.x=Math.PI/2;
for(let i=0;i<16;i++){const a=i*Math.PI/8,b=a+Math.PI/8;line([[5+Math.cos(a)*.245,3.05,Math.sin(a)*.245],[5+Math.cos(b)*.14,2.66,Math.sin(b)*.14]],0xe5e4d8)}
// Original city-at-dusk artwork. One texture, no external assets.
const sky=document.createElement('canvas');sky.width=1024;sky.height=512;const sx=sky.getContext('2d');
const grad=sx.createLinearGradient(0,0,0,512);grad.addColorStop(0,'#101c3f');grad.addColorStop(.48,'#384a70');grad.addColorStop(.78,'#cb7965');grad.addColorStop(1,'#e1a66e');sx.fillStyle=grad;sx.fillRect(0,0,1024,512);
const glow=sx.createRadialGradient(790,300,9,790,300,180);glow.addColorStop(0,'#fff0bd');glow.addColorStop(.35,'#ffc17788');glow.addColorStop(1,'#ffb46e00');sx.fillStyle=glow;sx.fillRect(0,0,1024,512);
let seed=4242;function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
for(let layer=0;layer<3;layer++){let x=0;while(x<1024){const w=18+rnd()*65,h=25+rnd()*(110+layer*55);const base=512-layer*5; sx.fillStyle=['#687084','#38475e','#203146'][layer];sx.fillRect(x,base-h,w,h);if(layer>0){for(let xx=x+5;xx<x+w-4;xx+=10)for(let yy=base-h+9;yy<base-4;yy+=14){if(rnd()>.52){sx.fillStyle=rnd()>.7?'#e7bb78':'#668494';sx.fillRect(xx,yy,4,6)}}}x+=w+2;}}
const skyTex=new THREE.CanvasTexture(sky);skyTex.colorSpace=THREE.SRGBColorSpace;const back=new THREE.Mesh(new THREE.PlaneGeometry(42,21),new THREE.MeshBasicMaterial({map:skyTex,fog:false}));back.position.set(0,6,-14);scene.add(back);
// Court surface: worn asphalt, custom lettering, painted key and three-point arc.
const art=document.createElement('canvas');art.width=1536;art.height=920;const cx=art.getContext('2d');const cw=art.width,ch=art.height;
const cg=cx.createLinearGradient(0,0,cw,ch);cg.addColorStop(0,'#294d57');cg.addColorStop(1,'#123b49');cx.fillStyle=cg;cx.fillRect(0,0,cw,ch);
for(let i=0;i<18000;i++){cx.fillStyle=rnd()>.5?'#ffffff0d':'#00000012';cx.fillRect(rnd()*cw,rnd()*ch,1+rnd()*3,1+rnd()*2)}
const X=x=>(x+7.5)/15*cw,Z=z=>(z+4.5)/9*ch;
cx.fillStyle='#336776';cx.fillRect(X(2.0),Z(-1.9),X(6.7)-X(2),Z(1.9)-Z(-1.9));
cx.strokeStyle='#e4dbbd';cx.lineWidth=5;cx.strokeRect(X(-7),Z(-4),X(7)-X(-7),Z(4)-Z(-4));
cx.strokeRect(X(2),Z(-1.9),X(6.7)-X(2),Z(1.9)-Z(-1.9));
cx.beginPath();cx.arc(X(2),Z(0),1.8*cw/15,0,Math.PI*2);cx.stroke();
cx.beginPath();cx.arc(X(5),Z(0),4.6*cw/15,Math.PI*.67,Math.PI*1.33);cx.stroke();
cx.fillStyle='#e9e0c420';cx.font='italic 900 106px sans-serif';cx.textAlign='center';cx.fillText('BLAZE',X(-3.1),Z(.2));cx.font='700 36px sans-serif';cx.fillText('S T R E E T   C O U R T',X(-3.1),Z(.7));
const courtTex=new THREE.CanvasTexture(art);courtTex.colorSpace=THREE.SRGBColorSpace;courtTex.anisotropy=4;court.material.map=courtTex;court.material.color.setHex(0xffffff);court.material.needsUpdate=true;paint.visible=false;
// Fence, rails and a small lit scoreboard. Keep geometry away from play area.
const fenceMat=new THREE.LineBasicMaterial({color:0x708991,transparent:true,opacity:.37});const fencePts=[];
for(let i=0;i<44;i++){const x=-7.6+i*.35;fencePts.push(x,0,-4.55,x,2.4,-4.55)}
for(let i=0;i<=8;i++){const y=i*.3;fencePts.push(-7.6,y,-4.55,7.6,y,-4.55)}
const fenceGeo=new THREE.BufferGeometry();fenceGeo.setAttribute('position',new THREE.Float32BufferAttribute(fencePts,3));scene.add(new THREE.LineSegments(fenceGeo,fenceMat));
for(let x=-7.5;x<=7.6;x+=3){mesh(new THREE.BoxGeometry(.08,2.5,.08),0x233747,x,1.25,-4.55);}
for(const x of [-6.5,6.6]){mesh(new THREE.CylinderGeometry(.055,.085,5.6,8),0x304454,x,2.8,-4.7);const lamp=mesh(new THREE.BoxGeometry(.7,.13,.36),0xf5dfb0,x,5.55,-4.6);lamp.material.emissive.setHex(0xffcc88);lamp.material.emissiveIntensity=1.3;}
const ball=mesh(new THREE.SphereGeometry(.12,24,16),0xe98136,0,1,0,.7);
for(let j=0;j<3;j++){const seam=new THREE.Mesh(new THREE.TorusGeometry(.120,.0025,5,36),new THREE.MeshBasicMaterial({color:0x59301d}));seam.rotation.set(j===0?Math.PI/2:0,j===2?Math.PI/2:0,0);ball.add(seam)}
let avatar,mixer,actions={},hand,footL,footR,bodyBounds,mode='Jumpshot',time=0,playing=false,ready=false,origin=new THREE.Vector3(),handpos=new THREE.Vector3(),releasePos=new THREE.Vector3(),last=0;
const maxTime={Jumpshot:3.0,OneHandDunk:3.0};
const gltf=await new GLTFLoader().loadAsync('./assets/P01.glb');
avatar=gltf.scene;scene.add(avatar);
avatar.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=false;}if(o.isBone){if(o.name==='hand_r')hand=o;if(o.name==='foot_l')footL=o;if(o.name==='foot_r')footR=o;}});
if(!hand)throw Error('Missing hand_r');
bodyBounds=new THREE.Box3().setFromObject(avatar);const height=bodyBounds.max.y-bodyBounds.min.y;avatar.scale.setScalar(1.87/height);avatar.rotation.y=Math.PI/2;avatar.updateMatrixWorld(true);
mixer=new THREE.AnimationMixer(avatar);for(const clip of gltf.animations){actions[clip.name]=mixer.clipAction(clip);actions[clip.name].setLoop(THREE.LoopOnce);actions[clip.name].clampWhenFinished=true;}
function actionFor(name){return actions[name]||Object.entries(actions).find(([k])=>k.includes(name))?.[1]}
function lerp(a,b,t){return a+(b-a)*t}
function smooth(t){t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t)}
function ballHand(){
 hand.getWorldPosition(handpos);const q=hand.getWorldQuaternion(new THREE.Quaternion());
 return handpos.clone().add(new THREE.Vector3(0,.15,0).applyQuaternion(q));
}
const releaseTimes={Jumpshot:.48,OneHandDunk:.67};
function poseAt(name,t){
 const a=actionFor(name);if(!a)throw Error('Missing clip '+name);mixer.stopAllAction();a.reset().play();mixer.setTime(Math.min(t,a.getClip().duration));avatar.position.set(0,0,0);avatar.updateMatrixWorld(true);
 return ballHand();
}
const dunkRelative=poseAt('OneHandDunk',releaseTimes.OneHandDunk);
const dunkRoot=new THREE.Vector3(hoop.x-dunkRelative.x,3.23-dunkRelative.y,-dunkRelative.z);
function actorAt(name,t){
 const dunk=name==='OneHandDunk';poseAt(name,t);
 const u=THREE.MathUtils.clamp((t-.34)/.33,0,1),v=THREE.MathUtils.clamp((t-.67)/.38,0,1);
 let x=dunk?(t<.67?lerp(2.1,dunkRoot.x,smooth(t/.67)):lerp(dunkRoot.x,4.65,smooth(v))):1.0;
 let y=dunk?(t<.34?0:t<.67?dunkRoot.y*(2*u-u*u):dunkRoot.y*(1-v*v)):Math.max(0,.50*Math.sin(Math.PI*THREE.MathUtils.clamp((t-.20)/.56,0,1)));
 let z=dunk?dunkRoot.z*(t<.67?smooth(u):1-smooth(v)):0;
 avatar.position.set(x,y,z);avatar.updateMatrixWorld(true);return ballHand();
}
function shotFlight(start,t,dunk){
 const duration=.76;
 const vel=dunk?new THREE.Vector3(0,-5.7,0):new THREE.Vector3((hoop.x-start.x)/duration,(hoop.y-start.y+.5*9.81*duration*duration)/duration,(hoop.z-start.z)/duration);
 const p=start.clone();const step=1/120;
 for(let a=0;a<t-1e-8;){const dt=Math.min(step,t-a);p.addScaledVector(vel,dt);p.y-=.5*9.81*dt*dt;vel.y-=9.81*dt;
 if(p.y<.12&&vel.y<0){p.y=.12;vel.y*=-.66;vel.x*=.75;vel.z*=.75;}
 if(p.x>6.8){p.x=6.8;vel.x*=-.65}a+=dt;}return p;
}
function setFrame(name,t){
 mode=name;const dunk=name==='OneHandDunk',release=releaseTimes[name];
 // Derive release origin from the same pose regardless of seek order.
 const start=actorAt(name,release).clone();const hp=actorAt(name,t);ball.position.copy(t<=release?hp:shotFlight(start,t-release,dunk));
 const hit=dunk?Math.max(0,1-Math.abs(t-.76)/.15):0;
 rim.rotation.x=Math.PI/2+Math.sin((t-.67)*45)*hit*.09;
 const zoom=dunk?Math.exp(-Math.pow((t-.69)/.39,2)):0;
 const target=new THREE.Vector3(dunk?lerp(3.45,4.65,zoom):2.9,dunk?lerp(1.65,2.1,zoom):1.95,0);
 camera.position.set(target.x-1.1,3.0+zoom*.26,lerp(6.9,5.05,zoom));camera.lookAt(target);renderer.render(scene,camera);
 document.getElementById('phase').textContent=dunk?(t<.34?'DRIVE / GATHER':t<.64?'TAKEOFF':t<.83?'RIM ATTACK':'LANDING'):(t<.2?'GATHER':t<release?'RISE':t<.75?'RELEASE':'FOLLOW THROUGH');
 return {time:t,mode,ball:ball.position.toArray(),handSocket:hp.toArray(),wrist:handpos.toArray(),gap:ball.position.distanceTo(hp),root:avatar.position.toArray(),clips:Object.keys(actions),triangles:renderer.info.render.triangles};
}
window.motionReady=true;window.motionFrame=setFrame;window.motionModel={height,bones:0,clips:Object.keys(actions)};avatar.traverse(o=>{if(o.isBone)window.motionModel.bones++});ready=true;
function play(n){mode=n;time=0;playing=true;last=performance.now()}
document.getElementById('shot').onclick=()=>play('Jumpshot');document.getElementById('dunk').onclick=()=>play('OneHandDunk');setFrame(mode,0);
function tick(now){if(playing){time+=(now-last)/1000;if(time>=maxTime[mode])playing=false;else setFrame(mode,time);}last=now;requestAnimationFrame(tick)}requestAnimationFrame(tick);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();setFrame(mode,time)});
