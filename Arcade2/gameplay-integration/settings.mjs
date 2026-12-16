import {V3} from '../gameplay-systems/v3-config.mjs';
const KEY='blaze.controls.v3',C=V3.controls;
export function validateControls(s){if(!s||typeof s.leftHanded!=='boolean'||!Number.isFinite(s.sensitivity)||s.sensitivity<C.minSensitivity||s.sensitivity>C.maxSensitivity)throw Error('Invalid control settings');return {leftHanded:s.leftHanded,sensitivity:s.sensitivity}}
export function loadControls(storage){const raw=storage.getItem(KEY);return raw===null?{leftHanded:C.leftHanded,sensitivity:C.sensitivity}:validateControls(JSON.parse(raw))}
export function saveControls(storage,s,emit=()=>{}){const v=validateControls(s);storage.setItem(KEY,JSON.stringify(v));emit({type:'settingsChanged',settings:{...v}});return v}
export function stickVector(x,z,s){const {sensitivity}=validateControls(s);if(!Number.isFinite(x)||!Number.isFinite(z))throw Error('Invalid stick');const l=Math.hypot(x,z);if(l<C.deadZone)return {x:0,z:0};const k=Math.min(1,l*sensitivity)/l;return {x:x*k,z:z*k}}
// V5.3.1: menu settings. Graphics maps onto the mobile pixel budget in main.mjs (size() and the adaptive step-down in frame()).
export const CONTROL_LIMITS={min:C.minSensitivity,max:C.maxSensitivity}
export const defaultControls=()=>({leftHanded:C.leftHanded,sensitivity:C.sensitivity})
const GKEY='blaze.graphics.v1'
export const GRAPHICS=Object.freeze(['auto','performance','quality'])
export function validateGraphics(v){if(!GRAPHICS.includes(v))throw Error('Invalid graphics setting');return v}
export function loadGraphics(storage){try{return validateGraphics(storage.getItem(GKEY))}catch{return 'auto'}}
export function saveGraphics(storage,v){validateGraphics(v);try{storage.setItem(GKEY,v)}catch{}return v}
// start: initial pixel budget. floor: lowest budget the adaptive step-down may reach (equal to start = fixed).
export function pixelPlan(mode){return mode==='performance'?{start:400000,floor:400000}:mode==='quality'?{start:900000,floor:400000}:{start:640000,floor:400000}}
// V5.4 (parked 2026-12-16): 'new' full-skeleton playback was rejected on device. loadAnimation always returns 'classic'; a stored 'new' is ignored.
const AKEY='blaze.anim.v1'
export const ANIMATIONS=Object.freeze(['new','classic'])
export function validateAnimation(v){if(!ANIMATIONS.includes(v))throw Error('Invalid animation setting');return v}
export function loadAnimation(storage){try{validateAnimation(storage.getItem(AKEY))}catch{}return 'classic'}
export function saveAnimation(storage,v){validateAnimation(v);try{storage.setItem(AKEY,v)}catch{}return v}
