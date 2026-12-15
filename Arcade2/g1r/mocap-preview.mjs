import * as THREE from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const scene=new THREE.Scene();scene.background=new THREE.Color(0x1e3046);const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;document.body.append(renderer.domElement);
const camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,80);scene.add(new THREE.HemisphereLight(0xffebcc,0x4d637d,2.4));const light=new THREE.DirectionalLight(0xffd2a3,3);light.position.set(-5,9,7);light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-8,right:8,top:8,bottom:-8});scene.add(light);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(35,25),new THREE.MeshStandardMaterial({color:0x22585c,roughness:.88}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const grid=new THREE.GridHelper(25,25,0x607a80,0x35575c);grid.position.y=.003;scene.add(grid);
const model=await new GLTFLoader().loadAsync('./private/P01_mocap.glb'),avatar=model.scene;scene.add(avatar);avatar.rotation.y=Math.PI/2;let pelvis;
avatar.traverse(o=>{if(o.isMesh){o.castShadow=true;}if(o.isBone&&o.name==='pelvis')pelvis=o});if(!pelvis)throw Error('Missing pelvis');
const mixer=new THREE.AnimationMixer(avatar);const clips=model.animations;const names=clips.map(c=>c.name);let current=null;
function frame(name,t,view='rear'){
 const clip=clips.find(c=>c.name===name);if(!clip)throw Error('Missing clip '+name);if(current!==clip){mixer.stopAllAction();const a=mixer.clipAction(clip);a.reset().setLoop(THREE.LoopOnce).play();a.clampWhenFinished=true;current=clip;}mixer.setTime(Math.min(t,clip.duration-.001));avatar.updateMatrixWorld(true);
 const p=pelvis.getWorldPosition(new THREE.Vector3()),target=p.clone().add(new THREE.Vector3(.65,.22,0));if(view==='rear')camera.position.copy(p).add(new THREE.Vector3(-3.65,1.8,.72));else camera.position.copy(p).add(new THREE.Vector3(-.25,1.15,3.8));camera.lookAt(target);renderer.render(scene,camera);document.querySelector('#label').textContent=name+' • '+t.toFixed(2)+'s • '+view.toUpperCase();return p.toArray();
}
window.preview={names,clips:clips.map(c=>({name:c.name,duration:c.duration})),frame};frame(names[0],0);
