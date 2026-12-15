import * as T from 'three'
import {GLTFLoader} from 'loader'
import {mergeGeometries} from 'geometry'
export const V=(...a)=>new T.Vector3(...a), PI=Math.PI, TAU=2*PI
export const group=(parent,x=0,y=0,z=0,a=0)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=a;parent.add(g);return g}
export const std=(color,attrs={})=>new T.MeshStandardMaterial({color,...attrs})
export const flat=(color,attrs={})=>new T.MeshBasicMaterial({color,toneMapped:false,...attrs})
export function random(seed=1234){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export function canvas(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d');draw(g,w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
export function mesh(parent,g,m,x=0,y=0,z=0,a=0){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.y=a;parent.add(o);return o
}
export function kit(){
 const cube=new T.BoxGeometry(),cyl=new T.CylinderGeometry(1,1,1,10),panel=new T.PlaneGeometry()
 const beam=(p,a,b,r,m,rect=false)=>{
  const v=V(...a),w=V(...b),dir=w.clone().sub(v),c=v.add(w).multiplyScalar(.5)
  const o=mesh(p,rect?cube:cyl,m,c.x,c.y,c.z)
  o.scale.set(r,dir.length(),r);o.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());return o
 }
 const box=(p,x,y,z,w,h,d,m,a=0)=>{let o=mesh(p,cube,m,x,y,z,a);o.scale.set(w,h,d);return o}
 const face=(p,x,y,z,w,h,m,a=0)=>{let o=mesh(p,panel,m,x,y,z,a);o.scale.set(w,h,1);return o}
 return {box,face,beam}
}
export const glb=async key=>new GLTFLoader().parseAsync(Uint8Array.from(atob(window.ASSETS[key]),s=>s.charCodeAt(0)).buffer,'')
export async function pictures(names){
 const loader=new T.TextureLoader(), out={}
 await Promise.all(names.map(async key=>{const t=await loader.loadAsync(window.ASSETS[key]);t.colorSpace=key==='nor_gl'?T.NoColorSpace:T.SRGBColorSpace;t.anisotropy=4;out[key]=t}))
 return out
}
// Batch only rigid subtrees. Keep skirts, nets, glass, actors and hinges independent.
export function batch(parent,shadow=false){
 parent.updateWorldMatrix(true,true)
 const inverse=parent.matrixWorld.clone().invert(),bins=new Map(),parts=[]
 parent.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||o.material.transparent||Array.isArray(o.material))return
  const k=o.material.uuid+'-'+Number(o.geometry.attributes.uv!==undefined)+'-'+Number(o.geometry.index!==null)+'-'+Number(o.geometry.attributes.color!==undefined)
  if(!bins.has(k))bins.set(k,new Map())
  const b=bins.get(k);if(!b.has(o.geometry))b.set(o.geometry,[])
  b.get(o.geometry).push(o);parts.push(o)
 })
 for(const b of bins.values()){
  const singles=[]
  for(const [geo,list] of b){
   let m=list[0].material
   if(list.length<3 && geo.attributes.position.count<1600){singles.push(...list);continue}
   const o=new T.InstancedMesh(geo,m,list.length)
   list.forEach((s,i)=>o.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inverse,s.matrixWorld)))
   o.castShadow=shadow;o.receiveShadow=true;parent.add(o)
  }
  if(singles.length){
   const geos=singles.map(o=>o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld)))
   const merged=mergeGeometries(geos)
   const o=mesh(parent,merged,singles[0].material)
   o.castShadow=shadow;o.receiveShadow=true;geos.forEach(g=>g.dispose())
  }
 }
 for(const o of parts)o.removeFromParent()
}
export function free(root){
 const trash=new Set()
 root.traverse(o=>{if(o.geometry)trash.add(o.geometry);if(o.skeleton)trash.add(o.skeleton);if(o.isInstancedMesh)trash.add(o);if(o.shadow)trash.add(o.shadow)
 for(const m of o.material?[o.material].flat():[]){trash.add(m);for(const v of Object.values(m))if(v?.isTexture)trash.add(v)}})
 for(const x of trash)x.dispose()
 root.clear()
}
export function radial(tint='255,170,75',power=.78){
 return canvas(128,128,g=>{let l=g.createRadialGradient(64,64,0,64,64,64)
 for(const [f,v] of [[0,1],[.06,.9],[.16,.5],[.32,.19],[.62,.055],[1,0]])l.addColorStop(f,'rgba('+tint+','+(power*v)+')')
 g.fillStyle=l;g.fillRect(0,0,128,128)})
}
export function glow(parent,t,x,y,z,w,h=w,color=0xffffff,opacity=.8){
 const o=new T.Sprite(new T.SpriteMaterial({map:t,color,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
 o.position.set(x,y,z);o.scale.set(w,h,1);parent.add(o);return o
}
export function decal(label,ink,bg,w=512,h=128){
 return canvas(w,h,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle'
 g.font='italic 1000 '+(h*.7)+'px Arial';g.fillText(label,w/2,h*.54,w*.92)})
}

