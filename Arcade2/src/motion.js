import * as THREE from 'three';
import {Ball,hoop as physicalHoop,shotVelocity,DT} from './core/ball.mjs';
import {CourtAudio} from './court-audio.mjs';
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
// The steel rim hinges at its back mount. Net nodes are physically constrained to the moving rim.
const rimPivot=new THREE.Vector3(5.245,3.05,0);
function rimAngle(t,dunk){if(!dunk||t<.67)return 0;const k=t-.67;return k<.10?.14*smooth(k/.10):k<.47?.14+.012*Math.sin(k*12):.14*Math.exp(-10*(k-.47))*Math.cos(29*(k-.47));}
function rimPoint(p,angle){return p.clone().sub(rimPivot).applyAxisAngle(new THREE.Vector3(0,0,1),angle).add(rimPivot)}
const N=16,L=6,netP=[],netPrev=[],netRest=[],links=[];
const idx=(j,i)=>j*N+(i+N)%N;
for(let j=0;j<L;j++)for(let i=0;i<N;i++){const a=2*Math.PI*(i+(j%2)*.5)/N,r=lerpNet(.245,.093,j/(L-1));netRest.push(new THREE.Vector3(5+r*Math.cos(a),3.05-j*.082,r*Math.sin(a)));}
function lerpNet(a,b,t){return a+(b-a)*t}
for(let j=0;j<L;j++)for(let i=0;i<N;i++){
 const a=idx(j,i),b=idx(j,i+1);links.push([a,b,netRest[a].distanceTo(netRest[b])]);
 if(j<L-1){for(const k of [i,i+(j%2?1:-1)]){const b=idx(j+1,k);links.push([a,b,netRest[a].distanceTo(netRest[b])]);}}
}
const netGeom=new THREE.BufferGeometry(),netArray=new Float32Array(links.length*6);
netGeom.setAttribute('position',new THREE.BufferAttribute(netArray,3).setUsage(THREE.DynamicDrawUsage));
const net=new THREE.LineSegments(netGeom,new THREE.LineBasicMaterial({color:0xfff0d7,transparent:true,opacity:.96}));net.frustumCulled=false;scene.add(net);
function resetNet(){netP.length=netPrev.length=0;for(const p of netRest){netP.push(p.clone());netPrev.push(p.clone())}}
function netStep(t,dunk,bp,dt){
 const ang=rimAngle(t,dunk);let hits=0;
 for(let i=0;i<netP.length;i++){
  const p=netP[i];if(i<N){p.copy(rimPoint(netRest[i],ang));netPrev[i].copy(p);continue}
  const v=p.clone().sub(netPrev[i]).multiplyScalar(.965);netPrev[i].copy(p);p.add(v);p.y-=5.8*dt*dt;
  p.addScaledVector(rimPoint(netRest[i],ang).sub(p),dt*dt*12);
 }
 for(let it=0;it<5;it++){
  for(const [a,b,len] of links){const pa=netP[a],pb=netP[b],v=pb.clone().sub(pa),d=v.length();if(d<1e-8)continue;v.multiplyScalar((d-len)/d);if(a<N)pb.sub(v);else{pa.addScaledVector(v,.5);pb.addScaledVector(v,-.5)}}
  // Sphere-to-net contact, including the constricted bottom of the net.
  for(let i=N;i<netP.length;i++){
   const p=netP[i],delta=p.clone().sub(bp),d=delta.length();if(d<.129&&d>1e-6){p.copy(bp).addScaledVector(delta,.129/d);hits++;}
  }
 }
 return hits;
}
function drawNet(){let k=0;for(const [a,b] of links){for(const p of [netP[a],netP[b]]){netArray[k++]=p.x;netArray[k++]=p.y;netArray[k++]=p.z}}netGeom.attributes.position.needsUpdate=true;}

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
let avatar,mixer,actions={},hand,footL,footR,bodyBounds,bones={},mode='Jumpshot',time=0,playing=false,ready=false,origin=new THREE.Vector3(),handpos=new THREE.Vector3(),releasePos=new THREE.Vector3(),last=0;
const maxTime={Jumpshot:3.0,OneHandDunk:3.0};
const gltf=await new GLTFLoader().loadAsync('./assets/P01.glb');
avatar=gltf.scene;scene.add(avatar);
avatar.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=false;}if(o.isBone){bones[o.name]=o;if(o.name==='hand_r')hand=o;if(o.name==='foot_l')footL=o;if(o.name==='foot_r')footR=o;}});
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
const Y=new THREE.Vector3(0,1,0),AXIS_Z=new THREE.Vector3(0,0,1);
function aimWorld(b,dir){
 if(!b)return;const q=b.getWorldQuaternion(new THREE.Quaternion()),from=Y.clone().applyQuaternion(q);
 const next=new THREE.Quaternion().setFromUnitVectors(from.normalize(),dir.clone().normalize()).multiply(q);
 const pq=b.parent.getWorldQuaternion(new THREE.Quaternion());b.quaternion.copy(pq.invert().multiply(next));b.updateMatrixWorld(true);
}
function poseAt(name,t){
 const a=actionFor(name);if(!a)throw Error('Missing clip '+name);mixer.stopAllAction();a.reset().play();mixer.setTime(Math.min(t,a.getClip().duration));avatar.position.set(0,0,0);avatar.rotation.set(0,Math.PI/2,0);avatar.updateMatrixWorld(true);return ballHand();
}
const dunkRelative=poseAt('OneHandDunk',.67);
const dunkRoot=new THREE.Vector3(hoop.x-dunkRelative.x,3.23-dunkRelative.y,-dunkRelative.z);
function palm(){const q=hand.getWorldQuaternion(new THREE.Quaternion());return hand.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.085,0).applyQuaternion(q))}
function gripPoint(t){return rimPoint(new THREE.Vector3(4.755,3.062,0),rimAngle(t,true))}
function hangPose(t){
 poseAt('OneHandDunk',.64);
 // Swing the suspended body while the palm stays locked to the front of the rim.
 avatar.rotation.z=.10*Math.sin((t-.77)*8);avatar.updateMatrixWorld(true);
 aimWorld(bones.upperarm_r,new THREE.Vector3(.13,1,0));
 aimWorld(bones.lowerarm_r,new THREE.Vector3(.08,1,0));
 aimWorld(hand,new THREE.Vector3(.30,1,0));
 const grip=gripPoint(t);
 avatar.position.add(grip.clone().sub(palm()));avatar.updateMatrixWorld(true);
 // Curl the three articulated phalanges around the front steel tube.
 for(const f of ['index','middle','ring','pinky']){
  aimWorld(bones[f+'_01_r'],new THREE.Vector3(.78,.62,0));
  aimWorld(bones[f+'_02_r'],new THREE.Vector3(.96,-.28,0));
  aimWorld(bones[f+'_03_r'],new THREE.Vector3(.18,-1,0));
 }
 aimWorld(bones.thumb_01_r,new THREE.Vector3(.1,.45,-.5));
 aimWorld(bones.thumb_02_r,new THREE.Vector3(.85,-.35,-.1));
 aimWorld(bones.thumb_03_r,new THREE.Vector3(.2,-1,.1));
 return {root:avatar.position.clone(),gripError:palm().distanceTo(grip)};
}
const HANG_START=.77,HANG_END=1.15;
function actorAt(name,t){
 const dunk=name==='OneHandDunk';
 if(dunk&&t>=HANG_START&&t<=HANG_END){hangPose(t);return ballHand()}
 if(dunk&&t>HANG_END){
  const hangRoot=hangPose(HANG_END).root;
  const u=THREE.MathUtils.clamp((t-HANG_END)/.52,0,1);
  poseAt(name,.75+u*.53);avatar.position.set(lerp(hangRoot.x,4.36,smooth(u)),Math.max(0,hangRoot.y*(1-u*u)),lerp(hangRoot.z,0,smooth(u)));avatar.updateMatrixWorld(true);return ballHand();
 }
 poseAt(name,t);
 const u=THREE.MathUtils.clamp((t-.34)/.33,0,1);
 let x=dunk?lerp(2.1,dunkRoot.x,smooth(Math.min(t,.67)/.67)):1.0;
 let y=dunk?(t<.34?0:dunkRoot.y*(2*u-u*u)):Math.max(0,.50*Math.sin(Math.PI*THREE.MathUtils.clamp((t-.20)/.56,0,1)));
 let z=dunk?dunkRoot.z*smooth(u):0;
 avatar.position.set(x,y,z);avatar.updateMatrixWorld(true);
 if(dunk&&t>.67){
  const old=avatar.position.clone(),target=gripPoint(t),w=smooth((t-.67)/(HANG_START-.67));
  aimWorld(hand,new THREE.Vector3(.3,1,0));
  const delta=target.sub(palm());avatar.position.copy(old).addScaledVector(delta,w);avatar.updateMatrixWorld(true);
 }
 return ballHand();
}
// Single ball solver shared with the match lab. Cache all contact events for seeking.
const physicalBasket=physicalHoop(5,0,1,'R');
function trajectory(start,dunk){
 const p=start.toArray(),v=dunk?[0,-5.7,0]:shotVelocity(p,physicalBasket,{rng:()=>.5});
 const sim=new Ball(p,v,[physicalBasket]);const states=[{p:start.clone(),events:[],v:v.slice()}];
 let seen=0;for(let i=1;i<=360;i++){sim.step(DT);states.push({p:new THREE.Vector3(...sim.p),v:sim.v.slice(),events:sim.events.slice(seen)});seen=sim.events.length;}
 return states;
}
// Cache deterministic net simulations: independently seeking a frame must give the same result.
const netCache={};
function prepareNet(name){
 const dunk=name==='OneHandDunk',release=releaseTimes[name],start=actorAt(name,release).clone(),frames=[];
 resetNet();
 const flight=trajectory(start,dunk);
 let totalHits=0;
 for(let i=0;i<=360;i++){const t=i/120,bp=t<release?new THREE.Vector3(-100,0,0):flight[Math.max(0,Math.round((t-release)*120))].p;
  const hits=netStep(t,dunk,bp,1/120);totalHits+=hits;frames.push({nodes:netP.map(p=>p.clone()),hits,totalHits});}
 return {frames,start,flight};
}
function setFrame(name,t){
 mode=name;const dunk=name==='OneHandDunk',release=releaseTimes[name];
 const cache=netCache[name]||(netCache[name]=prepareNet(name)),hp=actorAt(name,t);
 const fi=Math.max(0,Math.min(360,Math.round((t-release)*120))),flight=cache.flight[fi];
 ball.position.copy(t<=release?hp:flight.p);ball.rotation.set(t>release?(t-release)*(dunk?4:12):0,0,t>release?(t-release)*1.1:0);
 const ang=rimAngle(t,dunk);rim.position.copy(rimPoint(hoop,ang));rim.quaternion.setFromAxisAngle(AXIS_Z,ang).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2));
 const ni=Math.min(360,Math.round(t*120)),nf=cache.frames[ni];for(let i=0;i<netP.length;i++)netP[i].copy(nf.nodes[i]);drawNet();
 const zoom=dunk?Math.exp(-Math.pow((t-.86)/.48,2)):0;
 const target=new THREE.Vector3(dunk?lerp(3.45,4.65,zoom):2.9,dunk?lerp(1.65,2.13,zoom):1.95,0);
 camera.position.set(target.x-1.6,3.0+zoom*.36,lerp(6.9,4.55,zoom));camera.lookAt(target);renderer.render(scene,camera);
 const holding=dunk&&t>=HANG_START&&t<=HANG_END;
 document.getElementById('phase').textContent=dunk?(t<.34?'DRIVE / GATHER':t<.67?'TAKEOFF':t<HANG_START?'SLAM':holding?'RIM GRIP':t<1.67?'RELEASE / LAND':'RECOVER'):(t<.2?'GATHER':t<release?'RISE':nf.hits?'NET CONTACT':'FOLLOW THROUGH');
 const displacement=Math.max(...netP.slice(N).map((p,i)=>p.distanceTo(rimPoint(netRest[i+N],ang))));
 return {time:t,mode,ball:ball.position.toArray(),handSocket:hp.toArray(),wrist:handpos.toArray(),gap:ball.position.distanceTo(hp),root:avatar.position.toArray(),gripActive:holding,gripError:holding?palm().distanceTo(gripPoint(t)):null,rimAngle:ang,netHits:nf.hits,netTotalHits:nf.totalHits,netDisplacement:displacement,ballEvents:t>=release?flight.events.map(e=>e.type):[],fingerBones:Object.keys(bones).filter(n=>/^(index|middle|ring|pinky|thumb)_.*_r$/.test(n)).length,clips:Object.keys(actions),triangles:renderer.info.render.triangles};
}
window.motionReady=true;window.motionFrame=setFrame;window.motionModel={height,bones:0,clips:Object.keys(actions)};avatar.traverse(o=>{if(o.isBone)window.motionModel.bones++});ready=true;
const audio=new CourtAudio();let audioFrame=-1,netHeard=false;function play(n){audio.unlock();mode=n;time=0;playing=true;audioFrame=-1;netHeard=false;last=performance.now()}
document.getElementById('shot').onclick=()=>play('Jumpshot');document.getElementById('dunk').onclick=()=>play('OneHandDunk');setFrame(mode,0);
function tick(now){if(playing){time+=(now-last)/1000;if(time>=maxTime[mode])playing=false;else {const result=setFrame(mode,time);const cache=netCache[mode],release=releaseTimes[mode],frame=Math.max(0,Math.floor((time-release)*120));if(time>=release){for(let i=audioFrame+1;i<=frame;i++){for(const e of cache.flight[i]?.events||[]){if(e.type==='Floor'||e.type==='Rim'||e.type==='Board')audio.play(e.type);} }audioFrame=frame;if(!netHeard&&result.netTotalHits>0){netHeard=true;audio.play(mode==='OneHandDunk'?'Dunk':'Net');if(navigator.vibrate&&mode==='OneHandDunk')navigator.vibrate(32);}}}}last=now;requestAnimationFrame(tick)}requestAnimationFrame(tick);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();setFrame(mode,time)});
