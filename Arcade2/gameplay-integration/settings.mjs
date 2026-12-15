import {V3} from '../gameplay-systems/v3-config.mjs';
const KEY='blaze.controls.v3',C=V3.controls;
export function validateControls(s){if(!s||typeof s.leftHanded!=='boolean'||!Number.isFinite(s.sensitivity)||s.sensitivity<C.minSensitivity||s.sensitivity>C.maxSensitivity)throw Error('Invalid control settings');return {leftHanded:s.leftHanded,sensitivity:s.sensitivity}}
export function loadControls(storage){const raw=storage.getItem(KEY);return raw===null?{leftHanded:C.leftHanded,sensitivity:C.sensitivity}:validateControls(JSON.parse(raw))}
export function saveControls(storage,s,emit=()=>{}){const v=validateControls(s);storage.setItem(KEY,JSON.stringify(v));emit({type:'settingsChanged',settings:{...v}});return v}
export function stickVector(x,z,s){const {sensitivity}=validateControls(s);if(!Number.isFinite(x)||!Number.isFinite(z))throw Error('Invalid stick');const l=Math.hypot(x,z);if(l<C.deadZone)return {x:0,z:0};const k=Math.min(1,l*sensitivity)/l;return {x:x*k,z:z*k}}
