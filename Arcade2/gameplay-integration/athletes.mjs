import {Three as T} from 'runtime/binding.mjs'
import {glb,pictures,mesh,V,canvas,random,std,flat,group,kit,PI,TAU} from 'runtime/kit.mjs'
import {clone} from 'runtime/skin.mjs'
import {preserveVolume} from './skinning.mjs'
import {tailor} from './uniform.mjs'
import {gripPoint} from './duel.mjs'
import {clamp} from '../g1r/world.mjs'
import {CLIPS,pickClip,advanceCursor,loopTime,analyzeClips,makeRig,stripTracks,setMeta,wrap,noteEvent,newTag} from './anim53.mjs'
const {face}=kit()
const pos=b=>V().setFromMatrixPosition(b.matrixWorld),sat=x=>clamp(x,0,1)
function align(b,dir,target){
 const q=worldQ(b)
 q.premultiply(new T.Quaternion().setFromUnitVectors(dir.normalize(),target.normalize()))
 b.quaternion.copy(worldQ(b.parent).invert().multiply(q))
 b.updateWorldMatrix(false,true)
}
function aim(b,child,v){align(b,pos(child).sub(pos(b)),v)}
function ik(a,b,c,end,pole){
 const start=pos(a),l=pos(b).distanceTo(start),r=pos(c).distanceTo(pos(b))
 const u=end.clone().sub(start),d=clamp(u.length(),Math.abs(l-r)+.001,(l+r)*.999)
 u.normalize()
 const k=(l*l-r*r+d*d)/(2*d),v=pole.sub(start)
 v.addScaledVector(u,-u.dot(v)).normalize()
 aim(a,b,u.multiplyScalar(k).addScaledVector(v,Math.sqrt(Math.max(0,l*l-k*k))))
 aim(b,c,end.clone().sub(pos(b)))
}
// ---- V5.4 full-skeleton path: allocation-free helpers (the Classic helpers above allocate on every call).
const _w=Array.from({length:8},()=>new T.Vector3()),_r=Array.from({length:3},()=>new T.Quaternion())
const wpos=(b,o)=>o.setFromMatrixPosition(b.matrixWorld),wquat=(b,o)=>o.setFromRotationMatrix(b.matrixWorld)
// Rotate bone b so the direction to its child equals the unit vector dir (same as align/aim).
function aimTo(b,child,dir){
 const v=_w[0],q=_r[0],p=_r[1]
 wpos(child,v).sub(wpos(b,_w[1])).normalize()
 q.setFromUnitVectors(v,dir)
 wquat(b,p).premultiply(q)
 wquat(b.parent,q).invert().multiply(p)
 b.quaternion.copy(q)
 b.updateWorldMatrix(false,true)
}
// Same two-bone solve as ik(); never stretches (the distance is clamped to the limb length).
function ikTwo(a,b,c,end,pole){
 const s=wpos(a,_w[2]),m=wpos(b,_w[3]),e=wpos(c,_w[4]),u=_w[5],v=_w[6],d3=_w[7]
 const l=s.distanceTo(m),r=m.distanceTo(e)
 u.subVectors(end,s)
 const d=clamp(u.length(),Math.abs(l-r)+.001,(l+r)*.999);u.normalize()
 const k=(l*l-r*r+d*d)/(2*d)
 v.subVectors(pole,s);v.addScaledVector(u,-u.dot(v)).normalize()
 d3.copy(u).multiplyScalar(k).addScaledVector(v,Math.sqrt(Math.max(0,l*l-k*k))).normalize()
 aimTo(a,b,d3)
 d3.subVectors(end,wpos(b,m)).normalize()
 aimTo(b,c,d3)
}
const ZERO2=[0,0],PIN_SPEED=.9,PIN_RELEASE=.12,PIN_FADE=.08,IK_FADE=.1,REACH_ASSIST=.2,REACH_SLACK=.12
const smooth=x=>sat(x)**2*(3-2*sat(x))
const UP=V(0,1,0),quat=()=>new T.Quaternion(),signs=[-1,1]
const worldQ=b=>quat().setFromRotationMatrix(b.matrixWorld)
function orient(b,q){
 b.quaternion.copy(worldQ(b.parent).invert().multiply(q))
 b.updateWorldMatrix(false,true)
}
function axes(forward,normal){
 const z=forward.clone().normalize(),x=V().crossVectors(normal,z).normalize()
 return quat().setFromRotationMatrix(new T.Matrix4().makeBasis(x,V().crossVectors(z,x),z))
}
// Resolve both the wrist direction and the roll of the palm. Finger axes
// come from the bind pose, not a hard-coded Blender Euler order.
function handPose(b,k,s,dir,normal,grip,spread){
 const hand=b['hand'+k],middle=b['middle_01'+k]
 const across=pos(b['index_01'+k]).sub(pos(b['pinky_01'+k]))
 const forward=pos(middle).sub(pos(hand))
 const surface=V().crossVectors(forward,across).multiplyScalar(s)
 const align=axes(dir,normal).multiply(axes(forward,surface).invert())
 orient(hand,align.multiply(worldQ(hand)))
 if(grip<.005&&spread<.005)return
 const side=V().crossVectors(normal,dir).normalize()
 for(const [j,id] of ['index','middle','ring','pinky','thumb'].entries()){
  const thumb=j===4
  for(let n=1;n<=3;n++){
   const bone=b[id+'_0'+n+k]
   const bend=grip*(thumb?.46:[0,.48,1.19,.88][n])
   let q=worldQ(bone)
   if(n===1)q.premultiply(quat().setFromAxisAngle(normal,(thumb?-.35:(j-1.42)*.115)*spread*s))
   q.premultiply(quat().setFromAxisAngle(side,-bend))
   orient(bone,q)
  }
 }
}
// Extract the measured positions in a pelvis-relative, forward facing frame.
// CMU's travel and heading never move the player's physics capsule.
function performancePose(model,rig,b){
 const mixer=new T.AnimationMixer(rig),actions={}
 for(const clip of model.animations){
  const c=mixer.clipAction(clip).setLoop(T.LoopOnce,1).play()
  c.clampWhenFinished=true;c.paused=true;actions[clip.name]=c
 }
 const keys=['upperarm','lowerarm','hand','thigh','calf','foot']
 const names=['pelvis','neck_01','head',...['_r','_l'].flatMap(s=>keys.map(k=>k+s))]
 return (id,phase)=>{
  const chosen=actions[id]||actions['CMU_'+id]
  for(const a of Object.values(actions))a.enabled=a===chosen
  chosen.time=clamp(phase,0,.998)*chosen.getClip().duration
  mixer.update(0);rig.updateMatrixWorld(true)
  const origin=pos(b.pelvis),lateral=pos(b.thigh_l).sub(pos(b.thigh_r))
  const heading=Math.atan2(lateral.z,lateral.x),pose={}
  for(const n of names)pose[n]=pos(b[n]).sub(origin).applyAxisAngle(UP,heading)
  return pose
 }
}
function athlete(model,scene,home,shade,maps,mobile){
 const root=group(scene),rig=clone(model.scene),b={}
 let skin
 root.add(rig);rig.updateMatrixWorld(true)
 rig.traverse(o=>{
  if(o.isBone)b[o.name]=o
  if(!o.isSkinnedMesh)return
  skin=o;o.frustumCulled=false;o.castShadow=o.receiveShadow=true
  o.material=std('white',{vertexColors:true,roughness:.48})
 })
 const {equip,dress}=tailor(root,b,skin,home,maps,mobile)
 const refreshSkin=preserveVolume(skin)
 const rests=Object.values(b).map(k=>[k,k.position.clone(),k.quaternion.clone()])
 const headQ=worldQ(b.head),hipQ=worldQ(b.pelvis),sample=performancePose(model,rig,b)
 const mat=flat('white',{map:shade,transparent:true,depthWrite:false})
 const shadow=face(root,0,.012,0,1.48,.91,mat);shadow.rotation.x=-PI/2
 const feet=signs.map(()=>{let o=face(root,0,.014,0,.46,.58,mat);o.rotation.x=-PI/2;return o})
 const plant=[null,null],turn=[0,0]
 let aiSample, rawMixer, rawActions={}, aiChoice=null, aiRate=1, aiBlend=.15, previewName, previewPhase=-1, previewFeet=[null,null]
 let last,then=0,lastSpeed=0,braked=-2,previousPose,sourceId,transition,cutAt=0
 function animate(a,game,previewMotion){
  const own=a===game.owner&&!game.shot&&!game.dead,act=a.act,t=act?.t||0,kind=act?.kind
  const shot=kind==='shot',fake=kind==='pump',dunk=kind==='dunk',finish=dunk||kind==='lay'
  const reverse=act?.style==='reverse',sideFinish=act?.style==='side',finishingHand=act?.hand??-1
  const contest=kind==='block'||kind==='board',steal=kind==='steal',box=game.shot?.boxed?.includes(a.id)
  const speed=sat(Math.hypot(a.vx,a.vz)/4.85),air=a.jump,up=smooth(air*3.1)
  const fwd=a.fx*a.vx+a.fz*a.vz,across=a.fz*a.vx-a.fx*a.vz
  const now=game.time,dt=clamp(now-then,0,.1),yaw=Math.atan2(a.fx,a.fz)
  const local=p=>V((p[0]-a.x)*a.fz-(p[2]-a.z)*a.fx,p[1],(p[0]-a.x)*a.fx+(p[2]-a.z)*a.fz)
  if(a!==last||now<then){plant.fill(null);braked=-2;lastSpeed=0;previousPose=transition=null}
  if(lastSpeed>.43&&speed<=.43)braked=now
  then=now;lastSpeed=speed;last=a
  const ball=local(game.ball.p),stride=TAU*a.walk,dr=now*(home?1.12:1.04)
  const braking=sat(1-(now-braked)/.28),land=Math.sin(PI*sat((now-a.landed)/.205))
  const fakeUp=fake?Math.sin(PI*sat((t-act.pumpAt)/.25)):0
  const miss=Math.sin(PI*sat(a.slow/.5)),cross=Math.sin(PI*sat(a.cross/.33))
  const recoil=a.impact?sat(1-(now-a.impact.at)/.224):0,blocked=a.impact?.blocked?recoil:0
  const hang=dunk&&act.grip&&!act.blocked?smooth((t-.53)/.06)*(1-smooth((t-.69)/.048)):0
  const swing=hang*Math.sin(PI*sat((t-.54)/.25)),reach=contest?smooth(t/.114)*(1-smooth((t-.395)/.155)):0
  const cock=steal?Math.sin(PI*sat(t/.315)):0,swipe=steal?smooth((t-.213)/.085)*(1-smooth((t-.372)/.128)):0
  const bend=shot||finish?Math.sin(PI*sat(t/(dunk?act.plant:.182))):contest?Math.sin(PI*sat(t/.078)):0
  const set=shot?(act.released?.49+(t-act.apex)*.86:t*.95):0
  const motion=previewMotion || (aiChoice ? [aiChoice, ((shot||finish)?sat(t*aiRate*20/24):((now*(own?1.12:1.04)*aiRate*20/24)%1))] : reverse&&t<act.plant?['16_08',.21+.32*t/act.plant]:
   sideFinish?['124_06',t*1.04]:dunk?['127_21',.16+(t-act.plant)*1.07]:finish?['124_06',t*.964]:shot||fake?['124_05',fake?.12+.14*fakeUp:set]:
   contest?['127_21',.25+t*1.1]:a.cross>0?['06_14',.31+.35*(1-a.cross/.33)]:
   braking>0||miss?['16_08',.23+(1-braking)*.38]:!own?['102_28',.48-.39*Math.cos(stride*.5+now*.84)]:['06_02',.47-.43*Math.cos(dr*2.35)])
  shadow.position.y=.012;for(const f of feet)f.position.y=.014
  root.position.set(0,0,0);root.rotation.y=0;root.updateWorldMatrix(true,false)
  const capture=(aiChoice && !previewMotion && aiSample ? aiSample : sample)(...motion)
  if(previousPose&&motion[0]!==sourceId){cutAt=now;transition=previousPose}
  if(transition){
   const f=smooth((now-cutAt)/(aiChoice?aiBlend:.106))
   for(const joint in capture)capture[joint].lerp(transition[joint],1-f)
   if(f===1)transition=null
  }
  previousPose=capture;sourceId=motion[0]
  for(const [bone,x,q] of rests){bone.position.copy(x);bone.quaternion.copy(q)}
  rig.updateMatrixWorld(true)
  const high=up*(finish?.179:shot||contest?.174:.118)-hang*.074-recoil*.032,loaded=.108*bend+.105*land+.068*braking+.055*cross+.074*cock+.048*miss
  const guard=!own&&!game.dead&&!act&&!game.shot
  const jumpShot=shot?smooth(t/.145)*(1-smooth((t-.849)/.197)):0
  const height=(guard?.765:own?.816:.822)+.067*speed+.013*Math.sin(dr*4)+.034*Math.cos(stride*2)*speed+high+air-loaded+.044*fakeUp+.035*jumpShot*(1-up)
  const sway=.05*Math.cos(stride)*speed+.029*Math.sin(dr*3)+.076*cross*a.side+(guard?.046*Math.sin(dr*4.4):-.034*a.side)
  let lean=clamp((guard?.485:.342)+.12*speed+capture.neck_01.z*.66+.1*miss+.105*cross-.34*up-.16*fakeUp+.14*swipe-.23*blocked,-.22,.65)
  const liftArms=finish?smooth((t-.285)/.148)*(1-smooth((t-.683)/.158)):shot?smooth((t-.216)/.18)*(1-smooth((t-.65)/.25)):kind==='board'?reach*smooth((ball.y-air-1.24)/.76):reach
  if(finish||shot)lean+=((reverse?-.20:.106)-lean)*liftArms+(reverse?.15:-.20)*hang
  const hips=V(sway*(1-liftArms),height,(guard?-.166:-.106)+.055*swing-.059*land+.063*liftArms-.046*hang)
  const hipTurn=clamp(.103*jumpShot+.133*Math.sin(stride)*speed+.27*cross*a.side-across*.041,-.42,.42)
  b.pelvis.position.copy(b.pelvis.parent.worldToLocal(hips))
  b.pelvis.updateWorldMatrix(false,false)
  orient(b.pelvis,quat().setFromAxisAngle(UP,hipTurn).multiply(hipQ))
  const shoulders=capture.upperarm_l.clone().sub(capture.upperarm_r)
  const twist=clamp((sideFinish?.26*finishingHand*liftArms:0)+.156*jumpShot-Math.atan2(shoulders.z,shoulders.x)*(.59-.49*jumpShot)+.17*speed*Math.sin(stride+PI)+.21*swipe-.27*cross*a.side,-.57,.57)
  const roll=clamp((sideFinish?.067*finishingHand*up:0)+across*.028+capture.neck_01.x*.45+.09*miss+.105*swipe,-.28,.28)
  const spinal=V(roll,1,lean).normalize()
  aim(b.spine_01,b.neck_01,spinal.clone())
  orient(b.spine_02,quat().setFromAxisAngle(spinal,twist-hipTurn).multiply(worldQ(b.spine_02)))
  aim(b.neck_01,b.head,V(roll*.45,1,.16+Math.max(0,lean)*.5))
  const look=local(own||finish||shot?[a.dir*8,guard?1.39:3.04,0]:game.ball.p)
  const hq=quat().setFromEuler(new T.Euler(clamp((1.48+air-look.y)*.112,-.35,.17)-fakeUp*.17+(own&&!act?.146:guard?.059:0),reverse?act.side*.52:clamp(Math.atan2(look.x,look.z)*.46,-.58,.58),-roll*.48,'YXZ'))
  orient(b.head,hq.multiply(headQ))
  // Elevate and protract the clavicle. A reach starting only at the
  // humerus runs out of arm before the palm can drive the ball down.
  for(const s of signs){
   const k=s===1?'_l':'_r'
   const single=finish&&!act.twoHands&&s!==finishingHand||kind==='block'&&s!==Math.sign(ball.x||-1)
   const c=b['clavicle'+k],u=b['upperarm'+k]
   const extension=shot&&s===1?liftArms*.46:liftArms
   if(extension>0&&!single)aim(c,u,pos(u).sub(pos(c)).lerp(V(s*.136,(finish?.125:.076)-.064*hang-.05*recoil,.081-.022*hang-.04*recoil),extension))
  }
  const hip=pos(b.pelvis),neck=pos(b.neck_01)
  for(const [i,s] of signs.entries()){
   const k=s===1?'_l':'_r'
   const thigh=b['thigh'+k],calf=b['calf'+k],foot=b['foot'+k]
   const phase=stride+i*PI,travel=Math.sin(phase),lift=Math.max(0,-Math.cos(phase))
   const source=capture['foot'+k],width=(box?.429:own?.328:.352)-.176*speed+.035*miss
   const step=V(s*width-travel*across*.084,.085+lift*(.148*speed+.029*Math.abs(across)),s*(guard?.154:.116)-travel*fwd*.094)
   if(shot)step.lerp(V(s*.215,.085,-s*.057+.027),jumpShot)
   if(air>0){
    plant[i]=null
    const kneeDrive=reverse?-.17:finish&&!act.twoHands?(s===finishingHand?.29:-.18):0
    step.lerp(V(s*.159+source.x*.18,.085+up*clamp((source.y+.9)*.58,.04,.36),clamp(source.z*.58,-.34,.27)+kneeDrive+(reverse?-.16:.36)*swing-.094),up)
    if(shot)step.lerp(V(s*.175+.018*source.x,.086+.071*up,-s*.055-.115+.084*source.z),up)
    step.y+=air
    if(finish)step.y+=up*(reverse?.14:act.twoHands?.052:s===finishingHand?.175:0)
    turn[i]*=.85
   }else{
    // Anchor each planted foot in court space. Release it for the next step
    // or a large pivot. A lunge never stretches the tibia or femur.
    const onGround=lift<.045||speed<.085
    if(!onGround||step.y>.123)plant[i]=null
    else{
     const lock=plant[i],p=lock&&local(lock.p)
     if(!lock||p.distanceTo(step)>(speed<.08?.138:.27)||s*p.x<.065){
      const world=step.clone().applyAxisAngle(UP,yaw).add(V(a.x,0,a.z))
      plant[i]={p:world.toArray(),yaw};turn[i]=0
     }else{
      step.copy(p);step.y=.085
      turn[i]=clamp(Math.atan2(Math.sin(lock.yaw-yaw),Math.cos(lock.yaw-yaw)),-.5,.5)
     }
    }
   }
   const pole=V(s*(.341-speed*.195)+capture['calf'+k].x*.24,.54+air,.9)
   ik(thigh,calf,foot,step,pole)
   aim(foot,b['ball'+k],V(.046*s,-.067-.11*up,.144))
   const ankle=pos(foot);feet[i].position.set(ankle.x,.014,ankle.z+.055)
   const hand=b['hand'+k],elbow=b['lowerarm'+k],upper=b['upperarm'+k]
   const wrist=capture['hand'+k],forearm=capture['lowerarm'+k]
   const relax=own?V(s*.328,.993,.332):V(s*.422,.954+.07*s+.057*Math.sin(now*3),.242)
   const running=V(s*.304,1.17+.16*Math.cos(phase),.19+.394*travel)
   let goal=relax.lerp(running,speed*.87).add(V(wrist.x*.085,wrist.y*.187+air,wrist.z*.188))
   let dir=V(s*.036,-.052,.124).normalize(),normal=V(-s,-.28,.2).normalize(),curl=.128,spread=.44
   let guide=V(s*.72,.87+air,-.51).addScaledVector(forearm,.58)
   if(guard){
    const threat=game.owner.act?.kind,projected=s===Math.sign(ball.x||-1)
    const active=smooth(((game.owner.act?.t||0)-.02)/.18)
    const challenge=(threat==='shot'||threat==='pump'||threat==='dunk')?active:0
    const frontHand=V(s*.324,.71+sat(ball.y*.64)*.244,.534)
    const awayHand=V(s*.526,1.107+.132*Math.sin(now*3+s),.241)
    goal.lerp(projected?frontHand:awayHand,(1-speed*.94)*.85)
    if(projected)goal.lerp(V(s*.283,1.761,.38),challenge)
    dir.set(.145*s,-.2+challenge,.98).normalize()
    guide.lerp(V(s*.658,.634,-.225),.62)
    spread=.864
   }
   if(!act&&!own&&game.shot?.loose){
    const collect=smooth((1.32-Math.hypot(ball.x,ball.z))/.61)
    const idle=goal.clone();holdBall(true);goal.lerp(idle,1-collect)
   }
   if(box&&!contest)goal.set(s*.767,1.12,-.17)
   function holdBall(two=false,contact=ball){
    const high=smooth((contact.y-air-1.08)/.95)
    const power=s===finishingHand&&!two
    const side=V(s*.91,-.095,-.38)
    const support=power?V(-.22,-.81,-.55):V(.91,-.155,-.39)
    if(dunk)support.set(s*(two?.81:.274),-.16,reverse&&contact.z<0?.91:-.91)
    if(a.caught)support.set(s*.96,-.01,-.215)
    const surface=side.lerp(support,high).normalize()
    normal.copy(surface).negate()
    dir.set(-s*.36,.91,.35).lerp(power&&!dunk?V(.06,-.26,1):V(-s*.07,.97,.14),high)
    dir.addScaledVector(surface,-dir.dot(surface)).normalize()
    if(a.caught||kind==='board'||game.shot?.loose&&!act){
     // The hands approach from the sides. The wrist leads to the front of
     // the body, while the finger pads turn around the back of the ball.
     surface.set(s*.965,.015,-.261)
     dir.set(-s*.23,.406,.886).normalize()
     normal.copy(surface).negate()
    }
    goal.copy(contact).addScaledVector(surface,.136).addScaledVector(dir,-.085)
    guide.lerp(V(s*.35,1.02+air,.77),high)
    if(a.caught||kind==='board')guide.set(s*.583,.87+air,-.069)
    curl=.19;spread=1
   }
   if(a.caught&&own){
    if(s===a.side||now-a.securedAt<.186)holdBall(true)
   }else if(act?.gather||fake){
    const guideHand=finish&&!act.twoHands&&s!==finishingHand
    if(!act.released){
     holdBall(fake||act.twoHands||finish&&t<.22)
     if(guideHand){
      const w=smooth((t-.155)/.158)
      goal.lerp(V(s*.58,1.09+air,-.124),w)
      dir.lerp(V(s*.7,-.58,-.25),w).normalize();guide.lerp(V(s*.89,1.41+air,-.41),w)
     }
    }else{
     const after=t-act.apex,keep=1-smooth((after-.143)/.257)
     const follow=V(s*(s<0?.125:.32),2.139+air-(s>0?.127:.015),.395)
     if(guideHand)follow.set(s*.51,1.15+air,-.175)
     goal.lerp(follow,keep*(1-.45*blocked))
     if(!guideHand){
      guide.lerp(V(s*.395,1.255+air,.745),keep)
      dir.set(-s*.18,s===-1?-.81:.84,.76).normalize()
      normal.set(.05,-.76,-.55).normalize()
     }
     if(dunk&&!act.blocked&&!guideHand){
      const pin=local(gripPoint(game.court.h[a.i],a,s))
      const pull=1-smooth((t-.697)/.115)
      // Middle knuckle rests above the rim. Four fingers fold over the
      // inner edge while the thumb stays outside.
      guide.lerp(V(s*.579,1.71+air,reverse?.52:-.643),pull)
      goal.lerp(pin.clone().add(V(s*.006,-.06,reverse?.094:-.094)),pull)
      dir.lerp(V(-s*.061,.624,reverse?-.79:.79),pull).normalize()
      normal.set(0,-.846,reverse?-.534:.534);curl=.92*pull;spread=.32
     }
     // Avoid a one-frame pop to the follow-through or a dropped hand
     // during a block freeze. Finish the gesture from its measured release.
     if(!guideHand&&act.releasePos){
      const blend=smooth(after/(act.blocked?.128:dunk?.042:.103))
      if(blend<1){
       const end=goal.clone(),motion=dir.clone(),n=normal.clone(),c=curl
       holdBall(act.twoHands,local(act.releasePos))
       goal.lerp(end,blend);dir.lerp(motion,blend).normalize()
       normal.lerp(n,blend).normalize();curl+=(c-curl)*blend
      }
     }
    }
   }else if(contest){
    const r=local(game.reach(a)),which=Math.sign(ball.x||-1)
    if(kind==='board'){
     r.lerp(ball,.86);r.x+=s*.128;r.y-=.04;r.z-=.103
    }else if(s!==which){
     r.set(s*.59,1.52+air,.24)
    }else if(recoil&&a.impact.p)r.copy(local(a.impact.p))
    const extend=kind==='board'?Math.max(reach,smooth((2.3+air-ball.y)/.35)):Math.max(reach,recoil)
    if(kind==='board'&&ball.length()<2.63){
     const old=goal.clone()
     holdBall(true)
     goal.lerp(old,1-extend)
    }else goal.lerp(r.add(V(0,-.107,-.122)),extend)
    if(!a.caught)guide.lerp(V(s*.719,.86+air,-.19),reach)
    if(kind==='block'){dir.set(s*.14,1,.25+.28*recoil).normalize();normal.set(-s*.27,.01,1).normalize();spread=1;curl=.028}
   }else if(steal){
    if(s===Math.sign(ball.x||-1)){
     goal.lerp(V(s*.48,1.17,-.149),cock).lerp(local(game.reach(a)).add(V(.018*s,.024,-.104)),swipe)
     dir.set(-s*.32,-.11,1).normalize();spread=1
    }else goal.set(s*.556,1.05+cock*.28,-.238)
   }else if(own){
    const active=a.cross>0?smooth(.5+s*ball.x*2.15):s===a.side?1:0
    const down=sat(-game.ball.v[1]/4.1)
    const chase=smooth((ball.y-.51)/.344)
    const touch=V(ball.x+s*.052,ball.y+.154,ball.z-.068)
    const handoff=V(s*.436+.037*cross,.854+.26*(1-down)+wrist.y*.13,.346+.165*cross)
    if(active===0&&speed<.5)goal.set(s*.333,.971+.065*Math.sin(dr*3),.361)
    goal.lerp(handoff.lerp(touch,chase),active)
    dir.lerp(V(-s*.4,-.14-.21*down,.9),active).normalize()
    normal.lerp(V(-s*.15,-.96,.11),active).normalize();spread=.9;curl=.16
   }
   if(shot){
    // The shooting palm starts under the ball. A relaxed guide hand
    // separates to the outside, without duplicating the wrist snap.
    const time=act.released?act.apex:t,after=act.released?t-time:0
    const ready=smooth((time-.083)/.145),press=smooth((time-.298)/.222)
    const hold=ready*(1-smooth((after-(act.blocked?.025:s<0?.215:.112))/.248))
    if(hold>0){
     const origin=act.released?local(act.releasePos):ball
     const snap=smooth(after/.122),open=smooth((time-.428+after)/.118)
     const wristTarget=origin.clone(),thumb=V(),finger=V()
     if(s<0){
      const theta=-1.145+.949*press
      finger.set(.062,Math.cos(theta),Math.sin(theta)).normalize()
      thumb.set(.07,-Math.sin(theta),Math.cos(theta)).normalize()
      wristTarget.addScaledVector(thumb,-.124).addScaledVector(finger,-.096)
      const reach=V(-.119,2.035+air,.503)
      wristTarget.lerp(reach,snap)
      finger.lerp(V(.043,-.79,.641),snap).normalize()
      thumb.lerp(V(.036,-.74,-.63),snap).normalize()
      guide.lerp(V(-.175,1.153+air,.671),hold)
      curl=.112+.157*snap
     }else{
      finger.set(-.091,.926,.414).normalize()
      thumb.set(-.954,.05,.298).normalize()
      wristTarget.addScaledVector(thumb,-.128).addScaledVector(finger,-.089)
      wristTarget.lerp(V(.232,1.921+air,.403),open)
      guide.lerp(V(.467,1.155+air,.434),hold)
      curl=.076
     }
     if(act.blocked)wristTarget.add(V(s*.095,-.14,-.143).multiplyScalar(snap))
     goal.lerp(wristTarget,hold);normal.lerp(thumb,hold).normalize();dir.lerp(finger,hold).normalize()
     spread=.77
    }
   }
   ik(upper,elbow,hand,goal,guide)
   if(!act&&!a.caught&&(!own||a.side!==s&&a.cross<=0)&&!game.shot?.loose||finish&&s!==finishingHand&&!act.twoHands&&t>.33){
    const axis=pos(hand).sub(pos(elbow)).normalize()
    dir.lerp(axis,.79).normalize()
    normal.set(-s,-.28,.6).normalize()
   }
   handPose(b,k,s,dir,normal,curl,spread)
  }
  dress(hip,neck,up,turn)
  mat.opacity=1-up*.6
  root.position.set(a.x,0,a.z);root.rotation.y=yaw
  root.updateMatrixWorld(true);refreshSkin()
 }
 function setClips(clips){
  aiSample=performancePose({animations:clips},rig,b)
  rawMixer=new T.AnimationMixer(rig)
  rawActions=Object.fromEntries(clips.map(c=>[c.name,rawMixer.clipAction(c).setLoop(T.LoopOnce,1).play()]))
  for(const a of Object.values(rawActions))a.paused=true
 }
 function rawPreview(a,name,phase,jump=0){
  const chosen=rawActions[name];if(!chosen)return
  root.position.set(0,0,0);root.rotation.y=0;root.updateWorldMatrix(true,true)
  for(const [bone,x,q] of rests){bone.position.copy(x);bone.quaternion.copy(q)}
  for(const action of Object.values(rawActions))action.enabled=action===chosen
  chosen.time=Math.min(.999,phase)*chosen.getClip().duration;rawMixer.update(0);root.updateWorldMatrix(true,true)
  if(name!==previewName||phase<previewPhase){previewFeet=[null,null]}
  previewName=name;previewPhase=phase
  const low=Math.min(...signs.map(s=>pos(b['foot'+(s===1?'_l':'_r')]).y))
  const hipWorld=pos(b.pelvis);hipWorld.y+=.085-low
  b.pelvis.position.copy(b.pelvis.parent.worldToLocal(hipWorld));root.updateWorldMatrix(true,true)
  for(const [i,s] of signs.entries()){
   const k=s===1?'_l':'_r',foot=pos(b['foot'+k]),toe=pos(b['ball'+k]||b['foot'+k])
   const contact=Math.min(foot.y,toe.y)<.13
   if(!contact){previewFeet[i]=null;continue}
   if(!previewFeet[i])previewFeet[i]=foot.clone()
   const target=previewFeet[i].clone();target.y=Math.max(.085,foot.y+Math.max(0,.015-toe.y))
   const knee=pos(b['calf'+k]),thigh=pos(b['thigh'+k]);ik(b['thigh'+k],b['calf'+k],b['foot'+k],target,knee.clone().add(knee.clone().sub(thigh)))
  }
  root.updateWorldMatrix(true,true);dress(pos(b.pelvis),pos(b.neck_01),0,[0,0])
  shadow.position.y=.012-jump;for(const f of feet)f.position.y=.014-jump
  root.position.set(a.x,jump,a.z);root.rotation.y=Math.atan2(a.fx,a.fz);root.updateMatrixWorld(true);refreshSkin()
 }
 // ---- V5.4 full-skeleton playback. One AnimationMixer per player; only the current action and the one fading out are
 // ever active. Classic animate() above is untouched and remains the fallback.
 const F={ready:false,have:false,clean:new Float32Array(rests.length*4+3),mixer:null,recs:new Map(),cur:null,old:null,f:1,fadeDur:.15,then:0,last:null,walk:0,pick:{},
  locks:[0,1].map(()=>({on:false,x:0,z:0,ox:0,oz:0,w:0})),ik:[0,0],goal:[V(),V()],look:{yaw:0,pitch:0},report:null}
 const _f=Array.from({length:14},()=>new T.Vector3()),_g=Array.from({length:6},()=>new T.Quaternion())
 const limb=(x,y,z)=>pos(x).distanceTo(pos(y))+pos(y).distanceTo(pos(z))
 const FLEG=signs.map(s=>{const k=s===1?'_l':'_r';return {s,thigh:b['thigh'+k],calf:b['calf'+k],foot:b['foot'+k],toe:b['ball'+k]||b['foot'+k],len:limb(b['thigh'+k],b['calf'+k],b['foot'+k])}})
 const FARM=signs.map(s=>{const k=s===1?'_l':'_r';return {s,upper:b['upperarm'+k],lower:b['lowerarm'+k],hand:b['hand'+k],len:limb(b['upperarm'+k],b['lowerarm'+k],b['hand'+k])}})
 const bonesOf=()=>rests.map(([bone,p,q])=>({name:bone.name,parent:bone.parent?.isBone?bone.parent.name:null,p:p.toArray(),q:q.toArray()}))
 const loc=(a,x,y,z,o)=>o.set((x-a.x)*a.fz-(z-a.z)*a.fx,y,(x-a.x)*a.fx+(z-a.z)*a.fz)
 function resetFull(a,now){
  for(const l of F.locks){l.on=false;l.w=0}
  F.ik[0]=F.ik[1]=0;F.look.yaw=F.look.pitch=0;F.walk=a.walk;F.then=now;F.last=a
 }
 // Strip the 19 clips to rotations (+pelvis position), analyse them, and build one action per clip (inactive until used).
 function setFullClips(list,cached){
  const need=CLIPS.filter(n=>!list.some(c=>c.name===n))
  if(need.length)throw Error('Missing clips: '+need.join(','))
  const before=list.map(c=>c.tracks.length),meta=cached||analyzeClips(makeRig(bonesOf()),list.map(c=>({name:c.name,duration:c.duration,tracks:c.tracks})))
  for(const c of list)c.tracks=stripTracks(c.tracks)
  const counts=list.map(c=>c.tracks.length)
  if(Math.min(...counts)!==Math.max(...counts)||counts[0]>rests.length+1)throw Error('Unexpected track layout '+counts[0])
  setMeta(meta)
  F.mixer=new T.AnimationMixer(rig);F.recs.clear();F.cur=F.old=null;F.f=1
  const add=(key,clip)=>F.recs.set(key,{key,action:F.mixer.clipAction(clip),meta:meta[clip.name],on:false,u:0,time:0,loop:false,seg:'main',drive:'phase',rate:1,yawBase:0,res:0,t0:0,t1:0})
  for(const c of list){
   if(c.name===CLIPS[0]||c.name===CLIPS[4]){add(c.name+'|run',c);add(c.name+'|calm',c.clone())}
   else add(c.name+'|main',c)
  }
  F.ready=true
  F.report={tracksBefore:before[0],tracksAfter:counts[0],meta}
  return F.report
 }
 // Back to Classic: deactivate the clip actions so a later return starts from a clean binding state.
 function leaveFull(){
  if(F.cur?.on)F.cur.action.stop();if(F.old?.on)F.old.action.stop()
  if(F.cur)F.cur.on=false;if(F.old)F.old.on=false
  F.cur=F.old=null;F.f=1;F.have=false;F.last=null
 }
 function enter(rec,p){
  rec.loop=p.loop;rec.seg=p.seg;rec.drive=p.drive;rec.rate=p.rate
  if(p.loop){const win=p.seg==='calm'?rec.meta.calm:rec.meta.run;rec.yawBase=rec.meta.yawAt(win.s);rec.res=0;rec.t0=rec.t1=0}
  else{
   rec.t0=p.t0;rec.t1=p.t1;rec.yawBase=rec.meta.yawAt(p.t0)
   const r=wrap(rec.meta.yawAt(p.t1)-rec.meta.yawAt(p.t0));rec.res=Math.abs(r)>.12?r:0
  }
 }
 const headingOf=(rec)=>{
  // Heading offset to cancel: the clip's own start heading, plus any residual faded in over the second half.
  const span=Math.max(.05,rec.t1-rec.t0),x=rec.res?smooth(((rec.time-rec.t0)/span-.5)/.5):0
  return -(rec.yawBase+rec.res*x)
 }
 function animateFull(a,game,tag){
  if(!F.ready)return animate(a,game)
  const now=game.time
  if(a!==F.last||now<F.then)resetFull(a,now)
  const dt=clamp(now-F.then,0,.1),dWalk=a.walk-F.walk
  F.then=now;F.walk=a.walk
  const p=pickClip(a,game,tag,F.pick),rec=F.recs.get(p.key)
  if(!rec)return animate(a,game)
  if(F.cur!==rec){
   if(F.old===rec){const o=F.cur;F.cur=rec;F.old=o;F.f=1-F.f;enter(rec,p)}
   else{
    if(F.old){F.old.action.stop();F.old.on=false}
    F.old=F.cur;F.cur=rec;F.f=F.old?0:1
    if(!rec.on){rec.action.play();rec.action.paused=true;rec.on=true}
    enter(rec,p)
   }
   F.fadeDur=Math.max(.04,p.fade)
  }
  // Times: loops advance by distance (a.walk) or time; one-shots follow the warped phase from pickClip.
  const cur=F.cur,old=F.old,meta=cur.meta
  if(cur.loop){cur.u=advanceCursor(cur.u,cur,meta,dWalk,dt);cur.time=loopTime(cur.seg==='calm'?meta.calm:meta.run,cur.u)}
  else cur.time=p.phase*meta.dur
  F.f=Math.min(1,F.f+dt/F.fadeDur)
  const w=old?smooth(F.f):1
  if(old){
   if(old.loop){old.u=advanceCursor(old.u,old,old.meta,dWalk,dt);old.time=loopTime(old.seg==='calm'?old.meta.calm:old.meta.run,old.u)}
   else old.time=Math.min(old.meta.dur*.999,old.time+dt)
   old.action.weight=1-w;old.action.time=old.time
  }
  cur.action.weight=w;cur.action.time=cur.time
  // PropertyMixer only writes a channel whose clip value changed, so every bone is first restored to the pose the mixer
  // produced last frame (undoing this path's own IK/heading edits), then the mixer updates, then the pose is snapshotted.
  if(F.have){
   for(let i=0;i<rests.length;i++)rests[i][0].quaternion.set(F.clean[i*4],F.clean[i*4+1],F.clean[i*4+2],F.clean[i*4+3])
   const n=rests.length*4;b.pelvis.position.set(F.clean[n],F.clean[n+1],F.clean[n+2])
  }
  F.mixer.update(0)
  for(let i=0;i<rests.length;i++){const q=rests[i][0].quaternion;F.clean[i*4]=q.x;F.clean[i*4+1]=q.y;F.clean[i*4+2]=q.z;F.clean[i*4+3]=q.w}
  {const n=rests.length*4,p=b.pelvis.position;F.clean[n]=p.x;F.clean[n+1]=p.y;F.clean[n+2]=p.z}
  F.have=true
  if(old&&F.f>=1){old.action.stop();old.on=false;F.old=null;cur.action.weight=1}
  // Heading: the clip's own start heading maps onto the simulation facing; a clip may turn the body and returns by its end.
  let turn=headingOf(cur)
  if(old&&F.f<1){const o=headingOf(old);turn=o+wrap(turn-o)*w}
  const top=b.Root||b.pelvis
  top.quaternion.premultiply(_g[0].setFromAxisAngle(UP,turn))
  root.position.set(0,0,0);root.rotation.y=0;root.updateMatrixWorld(true)
  const fx=a.fx,fz=a.fz,air=a.jump,up=smooth(air*3.1),act=a.act,t=act?.t||0
  // Ground: the lowest ankle rests at the ankle height; the simulation lifts the whole body by the jump height later.
  wpos(b.foot_l,_f[0]);wpos(b.foot_r,_f[1])
  wpos(b.pelvis,_f[2]);_f[2].y+=.085-Math.min(_f[0].y,_f[1].y)
  b.pelvis.position.copy(b.pelvis.parent.worldToLocal(_f[2]));b.pelvis.updateWorldMatrix(false,true)
  // Ball-side hand targets. The ball is physics driven; each hand gets a goal on the ball surface and a weight.
  const ballL=loc(a,game.ball.p[0],game.ball.p[1],game.ball.p[2],_f[8]),mode=p.ball,side=Math.sign(ballL.x||-1)
  let lean=0,leanDx=0,leanDz=0
  for(let i=0;i<2;i++){
   const arm=FARM[i],s=arm.s,goal=F.goal[i];let want=0
   if(mode==='dribble'){
    want=(a.cross>0?smooth(.5+s*ballL.x*2.15):(s===a.side?1:0))*smooth((ballL.y-.45)/.3)
    goal.set(ballL.x+s*.052,ballL.y+.154,ballL.z-.068)
   }else if(mode==='hold'){
    want=s===a.side||now-a.securedAt<.186?1:0
    goal.set(ballL.x+s*.151,ballL.y-.033,ballL.z-.111)
   }else if(mode==='shoot'||mode==='finish'){
    // Hands at the sides of a low ball, under and behind it once it is overhead.
    want=mode==='shoot'||act.twoHands||s===act.hand?1:0
    const high=smooth((ballL.y-air-1.2)/.7)
    goal.set(ballL.x+s*(.151-.081*high),ballL.y-.033-.097*high-(mode==='shoot'&&s<0?.03:0),ballL.z-.111+.011*high)
   }else if(mode==='rim'){
    if(act.twoHands||s===act.hand){
     const g=gripPoint(game.court.h[a.i],a,s),rev=act.style==='reverse'
     loc(a,g[0],g[1],g[2],goal).add(_f[9].set(s*.006,-.06,rev?.094:-.094))
     want=smooth((t-.5)/.06)*(1-smooth((t-.697)/.115))
    }
   }else if(mode==='block'){
    if(s===side){
     const r=game.reach(a);loc(a,r[0],r[1],r[2],goal).add(_f[9].set(0,-.107,-.122))
     want=smooth(t/.114)*(1-smooth((t-.395)/.155))
    }
   }else if(mode==='board'){
    want=Math.max(smooth(t/.114)*(1-smooth((t-.395)/.155)),smooth((2.3+air-ballL.y)/.35))
    goal.set(ballL.x+s*.151,ballL.y-.033,ballL.z-.111)
   }else if(mode==='steal'){
    if(s===side){
     const r=game.reach(a);loc(a,r[0],r[1],r[2],goal).add(_f[9].set(.018*s,.024,-.104))
     want=smooth((t-.213)/.085)*(1-smooth((t-.372)/.128))
    }
   }
   // Reach gate: the body can lean REACH_ASSIST toward the ball, beyond that the weight fades out (never a stretched arm).
   const sh=wpos(arm.upper,_f[10]);sh.y+=air
   const d=sh.distanceTo(goal)
   if(want>0)want*=1-smooth((d-REACH_ASSIST-.88*arm.len)/(.14*arm.len))
   F.ik[i]+=clamp(want-F.ik[i],-dt/IK_FADE,dt/IK_FADE)
   const need=Math.max(0,d-.8*arm.len)*F.ik[i]
   if(need>lean){lean=need;leanDx=goal.x-sh.x;leanDz=goal.z-sh.z}
  }
  // Lean toward the ball so it can be reached: a small pelvis shift (6 cm at most) plus a spine tilt (0.3 rad at most).
  if(lean>.002){
   const hl=Math.hypot(leanDx,leanDz)||1,dx=leanDx/hl,dz=leanDz/hl
   wpos(b.pelvis,_f[2]);_f[2].x+=dx*Math.min(.06,lean*.5);_f[2].z+=dz*Math.min(.06,lean*.5)
   b.pelvis.position.copy(b.pelvis.parent.worldToLocal(_f[2]));b.pelvis.updateWorldMatrix(false,true)
   _f[3].set(0,1,0).cross(_f[4].set(dx,0,dz)).normalize()
   wquat(b.spine_01,_g[1]).premultiply(_g[2].setFromAxisAngle(_f[3],Math.min(.3,lean*1.4)))
   wquat(b.spine_01.parent,_g[2]).invert().multiply(_g[1]);b.spine_01.quaternion.copy(_g[2]);b.spine_01.updateWorldMatrix(false,true)
  }
  // Feet: lock a planted foot in court space only when the capsule is nearly still; release it when the capsule has
  // moved away, the limb would stretch, or the player is airborne. The lock fades in and out, so nothing pops.
  const planted=air<=.001&&Math.hypot(a.vx,a.vz)<PIN_SPEED
  for(let i=0;i<2;i++){
   const leg=FLEG[i],L=F.locks[i],foot=wpos(leg.foot,_f[0]),toe=wpos(leg.toe,_f[1])
   const contact=Math.min(foot.y,toe.y)<.13
   if(planted&&contact){
    if(!L.on){L.on=true;L.x=a.x+foot.x*fz+foot.z*fx;L.z=a.z-foot.x*fx+foot.z*fz;L.ox=a.x;L.oz=a.z}
    else if(Math.hypot(a.x-L.ox,a.z-L.oz)>PIN_RELEASE)L.on=false
   }else L.on=false
   L.w=clamp(L.w+(L.on?dt:-dt)/PIN_FADE,0,1)
   if(L.w<=0)continue
   const tx=_f[3];loc(a,L.x,0,L.z,tx)
   const target=_f[4].set(foot.x+(tx.x-foot.x)*L.w,Math.max(.085,foot.y+Math.max(0,.015-toe.y)),foot.z+(tx.z-foot.z)*L.w)
   if(wpos(leg.thigh,_f[5]).distanceTo(target)>leg.len*.985){L.on=false;L.w=Math.max(0,L.w-dt/PIN_FADE);continue}
   const knee=wpos(leg.calf,_f[6]);_f[7].copy(knee).multiplyScalar(2).sub(_f[5])
   ikTwo(leg.thigh,leg.calf,leg.foot,target,_f[7])
  }
  if(air>0){wpos(b.pelvis,_f[2]);_f[2].y+=air;b.pelvis.position.copy(b.pelvis.parent.worldToLocal(_f[2]));b.pelvis.updateWorldMatrix(false,true)}
  // Arms: solve toward the goal, then blend with the clip pose by the (faded) weight. The weight is re-gated with the
  // body's actual reach after the lean, so an arm is never stretched.
  for(let i=0;i<2;i++){
   const arm=FARM[i],goal=F.goal[i],s=arm.s
   if(F.ik[i]<.003)continue
   const sh=wpos(arm.upper,_f[10])
   // Within REACH_SLACK of the limit the hand goes to the nearest reachable point (arm straight, never stretched);
   // farther away the weight fades to zero and the clip pose takes over.
   const d=sh.distanceTo(goal),over=d-.95*arm.len
   const k=F.ik[i]*(1-smooth((over-REACH_SLACK)/.2))
   if(k<.003)continue
   const reach=over>0?_f[12].copy(goal).sub(sh).multiplyScalar(.95*arm.len/d).add(sh):goal
   _g[1].copy(arm.upper.quaternion);_g[2].copy(arm.lower.quaternion)
   ikTwo(arm.upper,arm.lower,arm.hand,reach,_f[11].copy(sh).add(_f[9].set(s*.5,-.2,-.35)))
   if(k<.999){
    _g[3].copy(arm.upper.quaternion);arm.upper.quaternion.copy(_g[1]).slerp(_g[3],k)
    _g[3].copy(arm.lower.quaternion);arm.lower.quaternion.copy(_g[2]).slerp(_g[3],k)
    arm.upper.updateWorldMatrix(false,true)
   }
  }
  // Head: toward the hoop when attacking, else the ball. Small clamped rotation on top of the clip's head pose.
  const attacking=a===game.owner||act?.kind==='shot'||act?.kind==='pump'||act?.kind==='lay'||act?.kind==='dunk'
  const head=wpos(b.head,_f[0])
  if(attacking)_f[1].set(a.dir*8,3.05,0);else _f[1].set(game.ball.p[0],game.ball.p[1],game.ball.p[2])
  loc(a,_f[1].x,_f[1].y,_f[1].z,_f[2]).sub(head)
  wquat(b.head,_g[1]).multiply(_g[2].copy(headQ).invert())
  _f[3].set(0,0,1).applyQuaternion(_g[1])
  const cy=Math.atan2(_f[3].x,_f[3].z),cp=Math.asin(clamp(_f[3].y,-1,1))
  const ty=wrap(Math.atan2(_f[2].x,_f[2].z)-cy)*.5,tp=(Math.atan2(_f[2].y,Math.hypot(_f[2].x,_f[2].z))-cp)*.5
  const k=1-Math.exp(-dt*9)
  F.look.yaw+=(clamp(ty,-.45,.45)-F.look.yaw)*k;F.look.pitch+=(clamp(tp,-.22,.22)-F.look.pitch)*k
  wquat(b.head,_g[1]).premultiply(_g[2].setFromAxisAngle(_f[4].set(1,0,0),-F.look.pitch)).premultiply(_g[3].setFromAxisAngle(UP,F.look.yaw))
  wquat(b.head.parent,_g[2]).invert().multiply(_g[1]);b.head.quaternion.copy(_g[2]);b.head.updateWorldMatrix(false,true)
  // Cloth, decals, then the root goes to the simulation position/facing and the skin palette is refreshed.
  shadow.position.y=.012;feet[0].position.y=feet[1].position.y=.014
  for(let i=0;i<2;i++){const ankle=wpos(FLEG[i].foot,_f[0]);feet[i].position.set(ankle.x,.014,ankle.z+.055)}
  dress(wpos(b.pelvis,_f[1]),wpos(b.neck_01,_f[2]),up,ZERO2)
  mat.opacity=1-up*.6
  root.position.set(a.x,0,a.z);root.rotation.y=Math.atan2(fx,fz)
  root.updateMatrixWorld(true);refreshSkin()
 }
 return {root,equip,animate,setClips,rawPreview,setFullClips,animateFull,fullReady:()=>F.ready,leaveFull,fullReport:()=>F.report,fullState:()=>F,setAI(name,rate=1,blend=.15){aiChoice=name;aiRate=rate;aiBlend=blend}}
}
export async function athletes(scene,mobile=false){
 const [model,maps]=await Promise.all([glb('athlete'),pictures(['african','caucasian'])])
 for(const t of Object.values(maps)){t.flipY=false;t.needsUpdate=true}
 const shade=canvas(96,96,g=>{const f=g.createRadialGradient(48,48,0,48,48,48);f.addColorStop(0,'rgba(8,5,14,.91)');f.addColorStop(1,'rgba(8,5,14,0)');g.fillStyle=f;g.fillRect(0,0,96,96)})
 const players=[athlete(model,scene,true,shade,maps,mobile),athlete(model,scene,false,shade,maps,mobile)]
 const leather=canvas(768,384,(g,w,h)=>{
  const r=random(55);g.fillStyle='#df5d18';g.fillRect(0,0,w,h)
  for(let j=0;j<16000;j++){g.fillStyle=r()<.5?'#b54614':'#f87128';g.fillRect(r()*w,r()*h,2,2)}
  g.fillStyle='#401f13';g.font='italic 900 29px Arial';g.fillText('BLAZE',294,189)
 })
 const ball=mesh(scene,new T.SphereGeometry(.12,40,28),std('white',{map:leather,roughness:.62}))
 ball.castShadow=true
 for(let i=0;i<4;i++){
  const pts=Array.from({length:80},(_,j)=>{
   const a=j*TAU/80
   const v=i<2?V(Math.cos(a),Math.sin(a),0):V(Math.cos(a),Math.sin(a),(i===2?-1:1)*(.57+.36*Math.cos(2*a)))
   if(i===0)v.applyAxisAngle(V(1,0,0),PI/2)
   return v.normalize().multiplyScalar(.1194)
  })
  mesh(ball,new T.TubeGeometry(new T.CatmullRomCurve3(pts,true),80,.0026,5,true),std('#201718'))
 }
 const under=face(scene,0,.018,0,.43,.43,flat('white',{map:shade,transparent:true,depthWrite:false}))
 under.rotation.x=-PI/2
 // V5.4: 'full' = clip-driven full skeleton (anim53.mjs); 'classic' = the procedural system. Full needs clips from useClips().
 const tags={};let requested='full',shown='classic'
 const effective=()=>requested==='full'&&players.every(p=>p.fullReady())?'full':'classic'
 return {players,tags,mode:effective,setAnim(v){requested=v==='classic'?'classic':'full'},note(e,time){noteEvent(tags,e,time)},resetTags(){for(const k of Object.keys(tags))delete tags[k]},
  useClips(list){const first=players[0].setFullClips(list);players[1].setFullClips(list,first.meta);return {tracksBefore:first.tracksBefore,tracksAfter:first.tracksAfter}},
  update(game){
  const full=effective()==='full'
  if(!full&&shown==='full')for(const p of players)p.leaveFull()
  shown=full?'full':'classic'
  game.players.forEach((a,i)=>full?players[i].animateFull(a,game,tags[a.id]??(tags[a.id]=newTag())):players[i].animate(a,game))
  ball.position.fromArray(game.ball.p);ball.quaternion.fromArray(game.ball.q)
  under.position.set(ball.position.x,.018,ball.position.z)
  under.material.opacity=clamp(1-ball.position.y*.24,.12,.85)
 }}
}
export {athlete as makeAthlete}
