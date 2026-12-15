import * as THREE from 'three';
import {basket,frame,boardBox,COURT,DT,RIM_RADIUS,RIM_TUBE,RIM_Y,BALL_RADIUS} from './world.mjs';
import {PhysicalBall,releaseVelocity} from './physics.mjs';
import {ClothNet} from './net.mjs';
const $=id=>document.getElementById(id);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x182b48);scene.fog=new THREE.Fog(0x243751,22,55);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;document.querySelector('main').append(renderer.domElement);
const camera=new THREE.PerspectiveCamera(51,1,.1,80);camera.position.set(-1.6,3.1,.75);camera.lookAt(6.7,2.25,0);
scene.add(new THREE.HemisphereLight(0xffe6d3,0x405e71,2.3));const sun=new THREE.DirectionalLight(0xffd0a1,3.1);sun.position.set(-6,10,6);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-10,right:10,top:9,bottom:-9});sun.shadow.normalBias=.025;scene.add(sun);
const material=(color,roughness=.65,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
function mesh(g,m,p,shadow=true){const x=new THREE.Mesh(g,m);x.position.fromArray(p);x.castShadow=shadow;x.receiveShadow=true;scene.add(x);return x}
const steel=material(0x33404c,.36,.75),orange=material(0xf47725,.30,.68),pad=material(0x163843,.91),white=material(0xeee7d2,.6),floor=material(0x164b50,.85);
const court=mesh(new THREE.BoxGeometry(19,.14,10),floor,[0,-.071,0],false);
const c=document.createElement('canvas');c.width=1536;c.height=808;const g=c.getContext('2d');g.fillStyle='#194b52';g.fillRect(0,0,c.width,c.height);let seed=523;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
for(let i=0;i<22000;i++){g.fillStyle=rnd()>.5?'#ffffff0c':'#00000012';g.fillRect(rnd()*c.width,rnd()*c.height,1+rnd()*3,1+rnd()*2)}
const X=x=>(x+9.5)/19*c.width,Z=z=>(z+5)/10*c.height;g.lineWidth=5;g.strokeStyle='#e6dcc0';g.strokeRect(X(-9.45),Z(-4.95),X(9.45)-X(-9.45),Z(4.95)-Z(-4.95));g.beginPath();g.moveTo(X(0),Z(-5));g.lineTo(X(0),Z(5));g.stroke();g.beginPath();g.arc(X(0),Z(0),1.6*c.width/19,0,Math.PI*2);g.stroke();
for(const side of [-1,1]){g.fillStyle='#2d6871';const a=side*5,b=side*9.45;g.fillRect(X(Math.min(a,b)),Z(-1.9),Math.abs(X(a)-X(b)),Z(1.9)-Z(-1.9));g.strokeRect(X(Math.min(a,b)),Z(-1.9),Math.abs(X(a)-X(b)),Z(1.9)-Z(-1.9));const ang=Math.asin(COURT.corner/COURT.arc);g.beginPath();g.arc(X(side*8),Z(0),COURT.arc*c.width/19,side===1?Math.PI-ang:-ang,side===1?Math.PI+ang:ang);g.stroke();for(const z of [-COURT.corner,COURT.corner]){g.beginPath();g.moveTo(X(side*(8-Math.sqrt(COURT.arc**2-COURT.corner**2))),Z(z));g.lineTo(X(side*9.45),Z(z));g.stroke()}}
g.save();g.translate(X(0),Z(0));g.rotate(-Math.PI/2);g.fillStyle='#f9ebce55';g.font='italic 900 96px sans-serif';g.textAlign='center';g.fillText('BLAZE',0,-30);g.font='700 28px sans-serif';g.fillText('S K Y L I N E   C O U R T',0,12);g.restore();const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;floor.color.setHex(0xffffff);floor.map=texture;
const hoop=basket(8,1,'R');const f=frame(hoop),box=boardBox(hoop);
function beam(a,b,w,m){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),v=B.clone().sub(A),o=mesh(new THREE.BoxGeometry(w,v.length(),w),m,A.clone().add(B).multiplyScalar(.5).toArray());o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return o}
mesh(new THREE.BoxGeometry(.24,4.2,.24),steel,[9.85,2.1,0]);mesh(new THREE.BoxGeometry(.58,1.65,.58),pad,[9.85,.825,0]);
beam([9.85,4.1,0],[8.46,3.58,0],.17,steel);beam([9.85,2.4,0],[8.48,3.5,0],.10,steel);
const glass=new THREE.MeshPhysicalMaterial({color:0xbadce7,transparent:true,opacity:.37,roughness:.18,metalness:.1,side:THREE.DoubleSide,depthWrite:false});
mesh(new THREE.BoxGeometry(box.hi[0]-box.lo[0],COURT.boardHeight,COURT.boardWidth),glass,box.lo.map((v,i)=>(v+box.hi[i])/2),false);
const front=box.lo[0]-.009;
for(const z of [-.9,.9])mesh(new THREE.BoxGeometry(.055,1.05,.035),steel,[front,3.425,z]);
for(const y of [2.90,3.95])mesh(new THREE.BoxGeometry(.055,.035,1.80),steel,[front,y,0]);
for(const z of [-.295,.295])mesh(new THREE.BoxGeometry(.012,.45,.022),white,[front-.035,3.29,z],false);
for(const y of [3.065,3.515])mesh(new THREE.BoxGeometry(.012,.022,.59),white,[front-.035,y,0],false);
mesh(new THREE.BoxGeometry(.12,.19,.28),steel,[8.30,RIM_Y+.025,0]);mesh(new THREE.BoxGeometry(.12,.10,.10),orange,[8.29,RIM_Y,0]);
const rim=mesh(new THREE.TorusGeometry(RIM_RADIUS,RIM_TUBE,12,64),orange,f.center);rim.rotation.x=Math.PI/2;
for(let i=0;i<12;i++){const a=i*Math.PI/6,o=mesh(new THREE.TorusGeometry(.012,.003,6,12),steel,[8+RIM_RADIUS*Math.cos(a),RIM_Y-.007,RIM_RADIUS*Math.sin(a)]);o.rotation.y=-a;}
const ball=mesh(new THREE.SphereGeometry(BALL_RADIUS,32,24),material(0xe17b32,.77),[3,2.3,0]);
for(let i=0;i<3;i++){const m=new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS,.002,5,64),material(0x402c24,.95));m.rotation.set(i===0?Math.PI/2:0,i===2?Math.PI/2:0,i===1?Math.PI/2:0);ball.add(m)}
// One dynamic instanced mesh makes the actual solver's rope segments visible at a phone-sized scale.
const netMesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(.0025,.0025,1,5),material(0xffecd4,.94),120);netMesh.frustumCulled=false;scene.add(netMesh);
const tmp=new THREE.Object3D(),up=new THREE.Vector3(0,1,0),delta=new THREE.Vector3(),aVec=new THREE.Vector3(),bVec=new THREE.Vector3();
// Skyline beyond the baseline, a simple original dusk panorama.
const sky=document.createElement('canvas');sky.width=1024;sky.height=512;const sk=sky.getContext('2d'),grad=sk.createLinearGradient(0,0,0,512);grad.addColorStop(0,'#14223e');grad.addColorStop(.55,'#566382');grad.addColorStop(1,'#e0a374');sk.fillStyle=grad;sk.fillRect(0,0,1024,512);
for(let layer=0;layer<3;layer++){let x=0;while(x<1024){const bw=20+rnd()*53,bh=55+rnd()*(95+layer*54);sk.fillStyle=['#687489','#354960','#203244'][layer];sk.fillRect(x,512-bh,bw,bh);for(let y=520-bh;y<500;y+=14)for(let k=x+5;k<x+bw-5;k+=11)if(rnd()>.58){sk.fillStyle=layer===2?'#e7c68b':'#9aaab0';sk.fillRect(k,y,4,6)}x+=bw+3;}}
const panorama=new THREE.CanvasTexture(sky);panorama.colorSpace=THREE.SRGBColorSpace;const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(34,17),new THREE.MeshBasicMaterial({map:panorama}));backdrop.position.set(17,5,0);backdrop.rotation.y=-Math.PI/2;scene.add(backdrop);
for(let i=0;i<=30;i++)mesh(new THREE.BoxGeometry(.024,2.2,.024),steel,[-9.5+i*19/30,1.1,-5.15],false);
for(let i=0;i<=7;i++)mesh(new THREE.BoxGeometry(19,.018,.018),steel,[0,i*.3,-5.15],false);
let sim,net,score=0,mode='Clean shot',eventCursor=0,scoredAt=null,swish=false,netAt=null,paused=false,acc=0,last=0;
class Audio{
 unlock(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;this.ctx??=new C();this.ctx.resume();if(!this.output){this.output=this.ctx.createGain();this.output.gain.value=.8;this.output.connect(this.ctx.destination);this.stream=this.ctx.createMediaStreamDestination();this.output.connect(this.stream);this.noise=this.ctx.createBuffer(1,this.ctx.sampleRate,this.ctx.sampleRate);const a=this.noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=rnd()*2-1}}catch{}}
 tone(f,end,duration,vol,type='sine'){const c=this.ctx;if(!c||c.state!=='running')return;const t=c.currentTime,o=c.createOscillator(),a=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+duration);a.gain.setValueAtTime(Math.max(.0001,vol),t);a.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(a);a.connect(this.output);o.start();o.stop(t+duration)}
 noiseHit(f,q,d,v){const c=this.ctx;if(!c||c.state!=='running')return;const s=c.createBufferSource(),b=c.createBiquadFilter(),a=c.createGain(),t=c.currentTime;s.buffer=this.noise;b.type='bandpass';b.frequency.value=f;b.Q.value=q;a.gain.setValueAtTime(v,t);a.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(b);b.connect(a);a.connect(this.output);s.start();s.stop(t+d)}
 play(kind,k=1){k=Math.max(.15,Math.min(1.2,k));if(kind==='Floor'){this.tone(118,48,.09,.16*k);this.noiseHit(580,.7,.045,.12*k)}if(kind==='Rim'){this.tone(1030,970,.19,.09*k,'triangle');this.tone(1810,1740,.11,.06*k)}if(kind==='Board'){this.noiseHit(490,1.2,.11,.14*k);this.tone(184,103,.12,.08*k,'triangle')}if(kind==='NetContact')this.noiseHit(2200,.65,.13,.04);if(kind==='Swish'){this.noiseHit(3100,.7,.28,.16);this.noiseHit(1400,.8,.21,.08)}}
}
const audio=new Audio();
function launch(kind){
 audio.unlock();mode=kind;eventCursor=0;swish=false;scoredAt=null;netAt=null;paused=false;acc=0;
 const err=Number($('error').value),side=Number($('side').value),spin=Number($('spin').value);
 let p=[3.35,2.30,0],v=releaseVelocity(p,hoop,56,err,side);
 if(kind==='From below'){p=[8,RIM_Y-.65,0];v=[0,5,0]}else if(kind==='Side contact'){p=[7.45,RIM_Y-.28,0];v=[5,0,0]}else if(kind==='Rim test'){p=[8+.234,3.55,0];v=[0,-5,0]}else if(kind==='Power finish'){p=[8,RIM_Y+.32,0];v=[0,-4,0]}
 sim=new PhysicalBall(p,v,[hoop],Date.now(),[0,0,spin]);net=new ClothNet(hoop);$('event').textContent='LIVE • '+kind;
}
function draw(){ball.position.fromArray(sim.p);ball.quaternion.fromArray(sim.q);let i=0;for(const l of net.links){aVec.fromArray(net.nodes[l.a].p);bVec.fromArray(net.nodes[l.b].p);delta.subVectors(bVec,aVec);tmp.position.copy(aVec).add(bVec).multiplyScalar(.5);tmp.quaternion.setFromUnitVectors(up,delta.clone().normalize());tmp.scale.set(1,delta.length(),1);tmp.updateMatrix();netMesh.setMatrixAt(i++,tmp.matrix)}netMesh.count=i;netMesh.instanceMatrix.needsUpdate=true;renderer.render(scene,camera)}
function tick(t){const dt=last?Math.min(.045,(t-last)/1000):0;last=t;if(!paused){acc+=dt;while(acc>=DT){sim.step(DT);net.step(sim,DT);acc-=DT;for(;eventCursor<sim.events.length;eventCursor++){const e=sim.events[eventCursor];$('event').textContent=e.type+' • '+e.time.toFixed(2)+' s';if(e.type==='Score'){score++;scoredAt=e.time;$('score').textContent=score}else if(e.type==='UnderRim'){$('event').textContent='UNDER-RIM VIOLATION';}else if(e.type==='NetContact'){audio.play(e.type);if(e.downward)netAt=e.time}else if(['Floor','Rim','Board'].includes(e.type)){audio.play(e.type,Math.min(1,(e.normalImpulse||1)/4))}}
 if(!swish&&scoredAt!==null&&netAt!==null&&Math.abs(netAt-scoredAt)<.35){audio.play('Swish');swish=true;$('event').textContent='SWISH • legal downward passage'}
 }if(sim.time>4.5)paused=true;}draw();$('detail').textContent='t '+sim.time.toFixed(2)+' s  |  '+Math.hypot(...sim.v).toFixed(2)+' m/s  |  rope displacement '+(net.peakDisplacement*100).toFixed(1)+' cm';requestAnimationFrame(tick)}
document.querySelectorAll('[data-test]').forEach(x=>x.onclick=()=>launch(x.dataset.test));$('camera').onclick=()=>{if(camera.position.z>3){camera.position.set(-1.6,3.2,1.15);camera.lookAt(6.6,2.25,0)}else{camera.position.set(6.5,2.85,5.6);camera.lookAt(7.5,2.5,0)}};
function resize(){const box=document.querySelector('main').getBoundingClientRect();renderer.setSize(box.width,box.height);camera.aspect=box.width/box.height;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
sim=new PhysicalBall([3.35,2.30,0],[0,0,0],[hoop]);net=new ClothNet(hoop);paused=true;draw();window.g1rLab={launch,state:()=>({score,mode,time:sim.time,events:sim.events,swish,netContacts:net.events.length}),audioStream:()=>audio.stream?.stream,canvas:renderer.domElement};requestAnimationFrame(tick);
