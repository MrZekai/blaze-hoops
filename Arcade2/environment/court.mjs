import * as T from 'three'
import {COURT as C, RIM_Y,RIM_RADIUS,RIM_TUBE, BALL_RADIUS, DT,basket,frame,boardBox,netAnchors} from 'world'
import {ClothNet} from 'net'
import {kit,mesh,group,std,flat,canvas,batch,V,PI,TAU,random,decal} from 'kit'
const {face,box,beam}=kit()
function paintCourt(c,tex){
 const w=2560,h=1600
 return canvas(w,h,g=>{
  const rng=random(12)
  g.fillStyle=c.out;g.fillRect(0,0,w,h)
  g.translate(w/2,h/2);g.scale(100,100)
  const L=C.length/2,W=C.width/2
  g.fillStyle=c.ground;g.fillRect(-L,-W,2*L,2*W)
  g.strokeStyle='#ffeed6';g.lineWidth=.055
  g.beginPath();g.moveTo(0,-W);g.lineTo(0,W);g.stroke()
  for(let i=0;i<2;i++){
   g.save();g.rotate(i*PI)
   const start=Math.sqrt(C.arc**2-C.corner**2)
   g.beginPath();g.moveTo(L,C.corner);g.lineTo(C.hoopX-start,C.corner)
   const a=Math.asin(C.corner/C.arc)
   g.arc(C.hoopX,0,C.arc,PI-a,PI+a)
   g.lineTo(L,-C.corner);g.fillStyle=c.inside;g.fill();g.stroke()
   const f=L-4.1
   g.fillStyle=c.key;g.fillRect(f,-1.7,L-f,3.4)
   g.strokeRect(f,-1.7,L-f,3.4)
   for(let j=0;j<2;j++){
    g.beginPath();g.setLineDash(j?[.17,.145]:[]);g.arc(f,0,1.22,PI/2+j*PI,PI*1.5+j*PI);g.stroke()
   }
   g.setLineDash([]);g.beginPath();g.arc(C.hoopX,0,.92,PI*.5,PI*1.5);g.stroke()
   for(let s of [-1,1])for(let x of [6.15,6.85,7.55,8.35]){g.beginPath();g.moveTo(x,1.7*s);g.lineTo(x,1.88*s);g.stroke()}
   g.fillStyle='#ffebcc';g.textAlign='center';g.font='italic 900 0.3px Arial'
   g.save();g.translate(L+.54,0);g.rotate(PI/2);g.scale(.01,.01);g.font='italic 900 32px Arial';g.fillText(c.name.toUpperCase().split('').join(' '),0,0,465);g.restore()
   g.save();g.translate(0,W+.45);g.scale(.01,.01);g.font='italic 900 29px Arial';g.fillText('B L A Z E    /    H O O P S',0,0);g.restore()
   g.fillStyle=c.accent
   for(let x of [6.4,6.72,7.04,7.36]){g.beginPath();g.moveTo(x,W+.12);g.lineTo(x+.18,W+.12);g.lineTo(x+.45,W+.37);g.lineTo(x+.27,W+.37);g.fill()}
   g.restore()
  }
  g.strokeRect(-L,-W,2*L,2*W)
  g.beginPath();g.arc(0,0,1.39,0,TAU);g.fillStyle=c.out;g.fill();g.stroke()
  g.rotate(-PI/2)
  g.beginPath();g.arc(0,0,1.24,0,TAU);g.strokeStyle=c.accent;g.lineWidth=.022;g.stroke()
  g.fillStyle=c.accent;g.beginPath()
  for(const [x,y] of [[-.94,.18],[-.47,-.10],[-.59,-.76],[.01,-.26],[.71,-.79],[.5,-.05],[.91,.12],[.43,.25],[.33,.58],[-.4,.58],[-.54,.29]])g.lineTo(x,y)
  g.fill();g.fillStyle='#fff0d9';g.fillRect(-.38,.68,.7,.07)
  g.resetTransform()
  // CC0 aggregate, two scales of pigment wear and subtle sideline falloff.
  g.globalCompositeOperation='overlay';g.globalAlpha=.58
  const pat=g.createPattern(tex.diff.image,'repeat');pat.setTransform(new DOMMatrix().scale(.63))
  g.fillStyle=pat;g.fillRect(0,0,w,h)
  g.globalCompositeOperation='source-over'
  for(let j=0;j<15500;j++){
   let x=rng()*w,y=rng()*h
   g.globalAlpha=rng()*.19;g.fillStyle=rng()>.58?'#f8cec0':'#291e20'
   g.fillRect(x,y,1+rng()**5*8,rng()*2)
  }
  g.globalAlpha=1
  for(let y of [0,h]){
   let k=g.createLinearGradient(0,y,0,y===0?385:h-385);k.addColorStop(0,'rgba(9,8,20,.85)');k.addColorStop(.58,'rgba(9,8,20,.23)');k.addColorStop(1,'rgba(20,17,14,0)')
   g.fillStyle=k;g.fillRect(0,0,w,h)
  }
 })
}
// A low resolution true planar reflection. Projective sampling keeps posts and
// player feet aligned. No duplicate geometry or per-light shadow pass.
export function surface(scene,c,tex){
 const n=tex.nor_gl;n.wrapS=n.wrapT=T.RepeatWrapping;n.repeat.set(5.4,3.375)
 const m=std('#ffffff',{map:paintCourt(c,tex),roughness:c.id===2?.47:.615,normalMap:n,normalScale:new T.Vector2(.29,.29)})
 const floor=mesh(scene,new T.PlaneGeometry(25.6,16),m);floor.rotation.x=-PI/2;floor.receiveShadow=true
 const rt=new T.WebGLRenderTarget(512,256,{depthBuffer:true})
 const flip=new T.PerspectiveCamera(),mat=new T.Matrix4(),proj=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1)
 const uni={mirror:{value:rt.texture},reflectionMatrix:{value:mat},blendWet:{value:c.wet}}
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uni)
  s.vertexShader='varying vec4 vGlass;uniform mat4 reflectionMatrix;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vGlass=reflectionMatrix*modelMatrix*vec4(position,1.);')
  s.fragmentShader='varying vec4 vGlass; uniform sampler2D mirror; uniform float blendWet;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 rp = vGlass.xy/vGlass.w;
   vec2 ripple = texture2D(normalMap,vNormalMapUv).xy-.5;
   vec2 uv2d = rp + ripple*vec2(.013,.072);
   float pool=smoothstep(.22,.78,texture2D(normalMap,vNormalMapUv*.21).r);
   vec3 refl=texture2D(mirror,uv2d).rgb;
   float f=clamp(1.0-dot(normal,normalize(vViewPosition)),0.,1.);
   float strength=blendWet*(.16+.84*f*f)*(.36+.93*pool);
   outgoingLight=outgoingLight*(1.-strength*.46)+strength*refl;
   #include <opaque_fragment>`)
 }
 let last=-100
 const eye=V(),rotation=new T.Quaternion()
 return {floor,dispose(){rt.dispose()},reflect(renderer,camera,t,force){
   const moving=scene.mobileActors
   if(!force&&t-last<(moving?.26:1/24))return
   if(moving){
    if(!force&&eye.distanceToSquared(camera.position)<3.24&&Math.abs(rotation.dot(camera.quaternion))>.988)return
    eye.copy(camera.position);rotation.copy(camera.quaternion)
    moving.visible=false
   }
   last=t
   flip.copy(camera)
   flip.position.y=-camera.position.y
   const dir=camera.getWorldDirection(V());dir.y*=-1
   flip.up.set(0,-1,0);flip.lookAt(flip.position.clone().add(dir))
   flip.updateMatrixWorld();mat.copy(proj).multiply(flip.projectionMatrix).multiply(flip.matrixWorldInverse)
   floor.visible=false
   const prev=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false
   renderer.setRenderTarget(rt);renderer.render(scene,flip);renderer.setRenderTarget(null)
   renderer.shadowMap.autoUpdate=prev;floor.visible=true
   if(moving)moving.visible=true
 }}
}
export function assembly(parent,h,c,tex,gear){
 const s=h.sign,rot=-s*PI/2,b=boardBox(h)
 const support=group(parent,h.x,0,h.z,rot),iron=std('#252934',{metalness:.48,roughness:.36}),zinc=std('#94a0a9',{metalness:.46,roughness:.39})
 const orange=std('#ff480e',{emissive:'#6d1400',metalness:.23,roughness:.33}),ivory=flat('#fff2d6')
 const back=-C.boardFront-C.boardThickness
 const mid=(b.hi[1]+b.lo[1])/2,w=C.boardWidth,l=C.boardHeight
 const post=-2.44
 box(support,0,.078,post,.59,.156,.66,iron)
 box(support,0,1.44,post,.195,2.77,.205,iron)
 for(let x of [-.22,.22])for(let z of [-.22,.22])beam(support,[x,.14,post+z],[x,.19,post+z],.034,zinc)
 for(let [a,q,r] of [[[0,2.21,post],[0,3.08,-1.84],.164],[[0,3.08,-1.84],[0,3.08,back],.145],[[0,2.83,post],[0,3.15,-1.72],.096],[[0,2.31,post],[0,3.07,-1.21],.087]])beam(support,a,q,r,iron,true)
 const pad=std(c.pad,{roughness:.67,normalMap:tex.nor_gl,normalScale:new T.Vector2(.11,.11)})
 const shell=gear.getObjectByName('SafetyPad').clone();shell.position.z=post;shell.traverse(o=>{if(o.isMesh&&o.material.name==='FoamPad')o.material=std(c.pad,{roughness:.52})});support.add(shell)
 for(let u of [-1,1]){
  const x=u*.185
  beam(support,[x,.14,post+.18],[x,1.82,post+.18],.035,pad)
  beam(support,[0,3.07,-1.44],[u*.69,3.825,back],.043,iron,true)
  beam(support,[0,3.055,-1.3],[u*.7,2.99,back],.035,zinc,true)
  for(let y of [3.04,3.79]){
    box(support,.707*u,y,back-.032,.155,.132,.064,iron)
    for(let d of [-.044,.044])beam(support,[u*.707+d,y,back-.08],[u*.707+d,y,back+.045],.014,zinc)
  }
 }
 for(let y of [.24,.76,1.71])box(support,0,y,post,.414,.027,.419,iron)
 const stripes=std(c.accent)
 for(let y of [.43,.56,1.55])box(support,0,y,post+.215,.399,.061,.009,stripes).rotation.z=.39
 face(support,0,1.2,post+.217,.331,.115,flat('white',{map:decal('BLAZE','#fff2db',c.pad)}))
 // The front face is exactly boardBox(h). Edging is inset inside that same volume.
 const glass=std('#a4cfe4',{transparent:true,opacity:.245,depthWrite:false,roughness:.18,metalness:.18,side:T.DoubleSide})
 glass.onBeforeCompile=shader=>{
   shader.uniforms.distant={value:tex[c.sky]}
   shader.fragmentShader='uniform sampler2D distant;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    vec3 tint=texture2D(distant,vec2(.5+atan(ray.z,ray.x)/3.141593,.34+ray.y*.5)).rgb;
    float fresnel=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
    outgoingLight+=tint*.52;
    diffuseColor.a+=.41*fresnel;
    #include <opaque_fragment>`)
 }
 box(support,0,mid,back+C.boardThickness/2,w,l,C.boardThickness,glass)
 const front=-C.boardFront
 for(let k of [-1,1]){
  box(support,k*(w/2-.022),mid,front-.02,.044,l,.04,iron)
  box(support,0,mid+k*(l/2-.024),front-.02,w,.048,.04,iron)
  box(support,k*.838,mid,front+.001,.016,.95,.002,ivory)
  box(support,0,mid+k*.459,front+.001,1.67,.016,.002,ivory)
  box(support,k*.279,3.264,front+.002,.034,.45,.002,ivory)
  box(support,0,3.264+k*.209,front+.002,.59,.032,.002,ivory)
 }
 const mount=gear.getObjectByName('FlexMount').clone();mount.position.set(0,RIM_Y,front);support.add(mount)
 box(support,0,RIM_Y,front+.08,.14,.037,C.boardFront-RIM_RADIUS,orange)
 for(let a of [-1,1]){
  beam(support,[.067*a,RIM_Y-.053,front+.018],[a*.09,RIM_Y,-.219],.012,orange)
  beam(support,[.095*a,RIM_Y+.016,front+.035],[.095*a,RIM_Y+.016,front+.052],.014,zinc)
 }
 batch(support,true)
 const ring=mesh(parent,new T.TorusGeometry(RIM_RADIUS,RIM_TUBE,9,64),orange)
 ring.castShadow=true
 const clips=new T.InstancedMesh(new T.TorusGeometry(.009,.0023,4,8),orange,C.netHooks);parent.add(clips)
 const net=new ClothNet(h)
 const strings=new T.InstancedMesh(new T.CylinderGeometry(.0025,.0025,1,5),flat('#fff9eb'),net.links.length)
 parent.add(strings);strings.frustumCulled=clips.frustumCulled=false
 const tmp=new T.Object3D(),up=V(0,1,0)
 let prev=NaN
 function sync(){
  const f=frame(h)
  ring.position.fromArray(f.center)
  ring.quaternion.setFromUnitVectors(V(0,0,1),V(...f.n))
  if(h.angle!==prev){
   netAnchors(h).forEach((a,i)=>{tmp.position.fromArray(a);tmp.scale.setScalar(1)
    tmp.quaternion.setFromUnitVectors(V(0,0,1),V(...a).sub(ring.position).normalize().cross(V(...f.n)).normalize())
    tmp.updateMatrix();clips.setMatrixAt(i,tmp.matrix)})
   clips.instanceMatrix.needsUpdate=true;prev=h.angle
  }
  for(let i=0;i<net.links.length;i++){
   const k=net.links[i],a=V(...net.nodes[k.a].p),d=V(...net.nodes[k.b].p).sub(a)
   tmp.position.copy(a).addScaledVector(d,.5);tmp.scale.set(1,d.length(),1)
   tmp.quaternion.setFromUnitVectors(up,d.normalize());tmp.updateMatrix();strings.setMatrixAt(i,tmp.matrix)
  }
  strings.instanceMatrix.needsUpdate=true
 }
 sync()
 return {h,b,ring,support,net,sync,clips,strings,load(torque=0){
  // Ball.step owns the angle integration. Torque in N m, effective inertia in kg m².
  h.omega+=DT*(Math.max(0,torque)/1.15-265*h.angle-19*h.omega)
  if(h.angle<0){h.angle=0;h.omega=Math.max(0,h.omega)}
  if(h.angle>.28){h.angle=.28;h.omega=Math.min(0,h.omega)}
 }}
}
export function pair(root,c,t,gear){
 return [assembly(root,basket(C.hoopX,1,'east'),c,t,gear),assembly(root,basket(-C.hoopX,-1,'west'),c,t,gear)]
}
