import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const scene=new THREE.Scene();scene.background=new THREE.Color(0x263e50);scene.fog=new THREE.Fog(0x263e50,22,55);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;document.body.prepend(renderer.domElement);
const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,80);
const ambient=new THREE.HemisphereLight(0xffe6c6,0x354c65,2.1);scene.add(ambient);
const key=new THREE.DirectionalLight(0xffddaa,3);key.position.set(-5,9,7);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=8;key.shadow.camera.bottom=-8;scene.add(key);
const fill=new THREE.DirectionalLight(0x76aaff,1.3);fill.position.set(6,4,-5);scene.add(fill);
function mesh(g,c,x,y,z,rough=.8){const o=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:c,roughness:rough}));o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o}
const court=mesh(new THREE.BoxGeometry(15,.13,9),0x22666c,0,-.075,0);
const paint=mesh(new THREE.BoxGeometry(4,.005,3.8),0x16494f,4.0,.003,0);
function line(points,color=0xe6d6a8){const p=new THREE.BufferGeometry().setFromPoints(points.map(a=>new THREE.Vector3(...a)));scene.add(new THREE.Line(p,new THREE.LineBasicMaterial({color})));}
line([[-7,.01,-4],[7,.01,-4],[7,.01,4],[-7,.01,4],[-7,.01,-4]]);
line([[2,.01,-1.9],[6,.01,-1.9],[6,.01,1.9],[2,.01,1.9],[2,.01,-1.9]]);
for(let j=0;j<2;j++){const pts=[];for(let i=0;i<=64;i++){let a=Math.PI*2*i/64;pts.push([j?2:0,.013,0].map((v,k)=>v+(k===0?Math.cos(a)*(j?1.8:1.2):k===2?Math.sin(a)*(j?1.8:1.2):0)))}line(pts);}
const hoop=new THREE.Vector3(5,3.05,0);
mesh(new THREE.BoxGeometry(.14,3.55,.14),0x1b2b39,5.75,1.75,0);
mesh(new THREE.BoxGeometry(.10,1.05,1.8),0xd6e9e9,5.38,3.52,0,.4);
const rim=mesh(new THREE.TorusGeometry(.245,.023,12,44),0xff732b,hoop.x,hoop.y,hoop.z,.38);rim.rotation.x=Math.PI/2;
for(let i=0;i<16;i++){const a=i*Math.PI/8,b=a+Math.PI/8;line([[5+Math.cos(a)*.245,3.05,Math.sin(a)*.245],[5+Math.cos(b)*.14,2.66,Math.sin(b)*.14]],0xe5e4d8)}
for(let i=0;i<15;i++){const x=-10+i*1.6,h=3+(i*19%7)*.8;mesh(new THREE.BoxGeometry(1.3,h,1.1),i%2?0x293d49:0x344e59,x,h/2,-7);for(let r=1;r<h-.2;r+=.7)mesh(new THREE.BoxGeometry(.55,.16,.012),0xb1976a,x,r,-6.43)}
const ball=mesh(new THREE.SphereGeometry(.12,24,16),0xe98136,0,1,0,.7);
for(let j=0;j<3;j++){const seam=new THREE.Mesh(new THREE.TorusGeometry(.120,.0025,5,36),new THREE.MeshBasicMaterial({color:0x59301d}));seam.rotation.set(j===0?Math.PI/2:0,j===2?Math.PI/2:0,0);ball.add(seam)}
let avatar,mixer,actions={},hand,footL,footR,bodyBounds,mode='Jumpshot',time=0,playing=false,ready=false,origin=new THREE.Vector3(),handpos=new THREE.Vector3(),releasePos=new THREE.Vector3(),last=0;
const maxTime={Jumpshot:3.0,OneHandDunk:3.0};
const gltf=await new GLTFLoader().loadAsync('./assets/P01.glb');
avatar=gltf.scene;scene.add(avatar);
avatar.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}if(o.isBone){if(o.name==='hand_r')hand=o;if(o.name==='foot_l')footL=o;if(o.name==='foot_r')footR=o;}});
if(!hand)throw Error('Missing hand_r');
bodyBounds=new THREE.Box3().setFromObject(avatar);const height=bodyBounds.max.y-bodyBounds.min.y;avatar.scale.setScalar(1.87/height);avatar.rotation.y=Math.PI/2;avatar.updateMatrixWorld(true);
mixer=new THREE.AnimationMixer(avatar);for(const clip of gltf.animations){actions[clip.name]=mixer.clipAction(clip);actions[clip.name].setLoop(THREE.LoopOnce);actions[clip.name].clampWhenFinished=true;}
function actionFor(name){return actions[name]||Object.entries(actions).find(([k])=>k.includes(name))?.[1]}
function lerp(a,b,t){return a+(b-a)*t}
function smooth(t){t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t)}
function ballHand(){hand.getWorldPosition(handpos);const q=hand.getWorldQuaternion(new THREE.Quaternion());return handpos.clone().add(new THREE.Vector3(0,.15,0).applyQuaternion(q))}
function setFrame(name,t){
 mode=name;const dunk=name==='OneHandDunk';const a=actionFor(name);if(!a)throw Error('Animation missing '+name+' '+Object.keys(actions));mixer.stopAllAction();a.reset().play();mixer.setTime(Math.min(t,a.getClip().duration));
 const u=THREE.MathUtils.clamp((t-.36)/.42,0,1),v=THREE.MathUtils.clamp((t-.78)/.38,0,1);let x=dunk?lerp(2.1,4.42,smooth(t/.73)):1.0;let y=dunk?(t<.36?0:t<.78?1.05*Math.sin(u*Math.PI/2):1.05*Math.cos(v*Math.PI/2)):Math.max(0, .34*Math.sin(Math.PI*THREE.MathUtils.clamp((t-.20)/.58,0,1)));
 avatar.position.set(x,y,0);avatar.updateMatrixWorld(true);
 let hp=ballHand(),release=dunk?.78:.55;
 // Align dunk wrist/ball with the rim at the actual contact frame via continuous root correction.
 if(dunk){const w=Math.exp(-Math.pow((t-.75)/.17,2));avatar.position.x+=(hoop.x-hp.x)*w;avatar.position.y+=(3.24-hp.y)*w;avatar.position.z+=(hoop.z-hp.z)*w;avatar.updateMatrixWorld(true);hp=ballHand();}
 if(t<=release){ball.position.copy(hp);releasePos.copy(hp)}
 else if(dunk){let f=t-release;ball.position.set(hoop.x,3.24-4.8*f,0);if(ball.position.y<.12)ball.position.y=.12+Math.abs(Math.sin((f-.65)*8))*.30;}
 else {let f=THREE.MathUtils.clamp((t-release)/.85,0,1);ball.position.copy(releasePos).lerp(hoop,f);ball.position.y+=1.25*4*f*(1-f);if(t>release+.85)ball.position.y=Math.max(.12,3.05-5*(t-release-.85));}
 const target=new THREE.Vector3(dunk?3.5:3,1.5,0);camera.position.set(target.x-1.6,3.8,7.7);camera.lookAt(target);renderer.render(scene,camera);
 document.getElementById('phase').textContent=dunk?(t<.36?'DRIVE / GATHER':t<.70?'TAKEOFF':t<.85?'RIM ATTACK':'LANDING'):(t<.2?'GATHER':t<.55?'RISE':t<.75?'RELEASE':'FOLLOW THROUGH');
 return {time:t,mode,ball:ball.position.toArray(),hand:hp.toArray(),gap:ball.position.distanceTo(hp),root:avatar.position.toArray(),clips:Object.keys(actions),triangles:renderer.info.render.triangles};
}
window.motionReady=true;window.motionFrame=setFrame;window.motionModel={height,bones:0,clips:Object.keys(actions)};avatar.traverse(o=>{if(o.isBone)window.motionModel.bones++});ready=true;
function play(n){mode=n;time=0;playing=true;last=performance.now()}
document.getElementById('shot').onclick=()=>play('Jumpshot');document.getElementById('dunk').onclick=()=>play('OneHandDunk');setFrame(mode,0);
function tick(now){if(playing){time+=(now-last)/1000;if(time>=maxTime[mode])playing=false;else setFrame(mode,time);}last=now;requestAnimationFrame(tick)}requestAnimationFrame(tick);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();setFrame(mode,time)});
