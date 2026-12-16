import {Three as T} from 'runtime/binding.mjs'

// A 120-degree forearm roll collapsed the previous matrix blend at the
// wrist. Blend rigid bone transforms with dual quaternions on this rig only.
// The shadow pass shares the very same palette, with no second animation.
export function preserveVolume(skin){
 const {bones,boneInverses}=skin.skeleton
 const count=bones.length,rot=new Float32Array(count*4),dual=new Float32Array(count*4)
 const matrix=new T.Matrix4(),q=new T.Quaternion(),d=new T.Quaternion()
 const patch=shader=>{
  shader.uniforms.uReal={value:rot};shader.uniforms.uDual={value:dual}
  const header=`
   uniform vec4 uReal[${count}];
   uniform vec4 uDual[${count}];
   vec3 rotateJoint(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
  `
  const blend=`
   ivec4 joints=ivec4(skinIndex);
   vec4 axis=uReal[joints.x],spin=vec4(0.),offset=vec4(0.);
   for(int i=0;i<4;i++){
    vec4 r=uReal[joints[i]];
    float w=skinWeight[i]*(dot(r,axis)<0.?-1.:1.);
    spin+=r*w;offset+=uDual[joints[i]]*w;
   }
   float scaleInv=inversesqrt(max(1.e-9,dot(spin,spin)));
   spin*=scaleInv;offset*=scaleInv;
   vec3 shift=2.*(spin.w*offset.xyz-offset.w*spin.xyz+cross(spin.xyz,offset.xyz));
  `
  shader.vertexShader=header+shader.vertexShader
    .replace('#include <skinbase_vertex>',blend)
    .replace('#include <skinnormal_vertex>', 'objectNormal=mat3(bindMatrixInverse)*rotateJoint(spin,mat3(bindMatrix)*objectNormal);')
    .replace('#include <skinning_vertex>', 'transformed=(bindMatrixInverse*vec4(rotateJoint(spin,(bindMatrix*vec4(transformed,1.)).xyz)+shift,1.)).xyz;')
 }
 const shade=skin.material.onBeforeCompile
 skin.material.onBeforeCompile=shader=>{shade(shader);patch(shader)}
 skin.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 skin.customDepthMaterial.onBeforeCompile=patch
 return ()=>{
  for(let i=0;i<count;i++){
   matrix.multiplyMatrices(bones[i].matrixWorld,boneInverses[i])
   const e=matrix.elements
   q.setFromRotationMatrix(matrix).normalize().toArray(rot,4*i)
   d.set(.5*e[12],.5*e[13],.5*e[14],0).multiply(q).toArray(dual,4*i)
  }
 }
}

