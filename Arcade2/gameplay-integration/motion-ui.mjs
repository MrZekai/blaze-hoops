// Parked: not shipped in V5.3 (excluded from build.py).
const ACTIONS = [
 ['01_Dripling_Kosu_AI','Dribble run'],['02_Crossover_AI','Crossover'],['03_Sicrayarak_Sut_AI','Jump shot'],['04_Gogus_Pasi_AI','Chest pass'],['05_Savunma_Kayma_AI','Defensive slide'],['06_Ribaund_AI','Rebound'],['07_Turnike_AI','Layup'],['08_Smac_Cift_El_AI','Two-hand dunk'],['09_Smac_Tek_El_AI','One-hand dunk'],['10_Smac_360_AI','360 dunk'],['11_Smac_Alley_Oop_AI','Alley-oop'],['12_Step_Back_Sut_AI','Step-back shot'],['13_Spin_Move_AI','Spin move'],['14_Sert_Blok_AI','Power block'],['15_Fadeaway_Sut_AI','Fadeaway'],['16_Windmill_Smac_AI','Windmill dunk'],['17_Cengel_Sut_AI','Hook shot'],['18_Ankle_Breaker_Dusus_AI','Ankle breaker'],['19_Sevinme_Celebration_AI','Celebration']
];
const controls = [
 ['blend','Blend','0.05','0.30','0.01',0.15,'s'],
 ['movement','Movement sensitivity','0.5','1.5','0.05',1,'×'],
 ['dribble','Dribble sensitivity','0.5','1.5','0.05',1,'×'],
 ['shot','Shot timing sensitivity','0.5','1.5','0.05',1,'×'],
 ['dunk','Dunk timing sensitivity','0.5','1.5','0.05',1,'×'],
 ['camera','Camera','0.5','1.5','0.05',1,'×']
];
const KEY = 'blaze-hoops-motion52';
export function initMotionUI(callbacks = {}) {
 const defaults = Object.fromEntries(controls.map(([key,,,,,value]) => [key,value]));
 let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
 const settings = {...defaults};
 for (const [key,,min,max] of controls) { const n = Number(saved.settings?.[key]); if (Number.isFinite(n)) settings[key] = Math.max(+min,Math.min(+max,n)); }
 let source = saved.source === 'ai' ? 'ai' : 'original';
 let athlete = 'both';
 const hud = document.getElementById('hud');
 const root = document.createElement('aside'); root.id = 'motion52'; root.setAttribute('aria-label','Motion controls');
 root.innerHTML = `<button type="button" id="motion52-toggle" aria-expanded="false" aria-controls="motion52-panel">MOTION <span>+</span></button><div id="motion52-panel" hidden><div class="motion52-head"><div><strong>MOTION LAB</strong><small>Choose a move and tune the feel</small></div><button type="button" id="motion52-close" aria-label="Close motion controls">×</button></div><div class="motion52-row"><button type="button" id="motion52-source"></button><label>Athlete <select id="motion52-athlete"><option value="both">Both</option><option value="player">You</option><option value="cpu">CPU</option></select></label></div><div id="motion52-status" role="status" aria-live="polite">Select a move to preview</div><div class="motion52-actions">${ACTIONS.map(([id,label])=>`<button type="button" data-motion-action="${id}" title="${id}">${label}</button>`).join('')}</div><details><summary>Fine tune</summary><div class="motion52-sliders">${controls.map(([key,label,min,max,step])=>`<label for="motion52-${key}"><span>${label}</span><output id="motion52-${key}-value"></output><input id="motion52-${key}" data-motion-setting="${key}" type="range" min="${min}" max="${max}" step="${step}"></label>`).join('')}</div></details></div>`;
 hud.append(root);
 const panel=root.querySelector('#motion52-panel'), toggle=root.querySelector('#motion52-toggle'), sourceButton=root.querySelector('#motion52-source');
 const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify({settings,source}));}catch{}};
 const renderSource=()=>{sourceButton.textContent=`Source: ${source === 'ai' ? 'AI' : 'Original'} ⇄`; sourceButton.setAttribute('aria-label',`Animation source: ${source === 'ai' ? 'AI' : 'Original'}. Switch source`); sourceButton.dataset.source=source;};
 const setOpen=(open)=>{panel.hidden=!open; toggle.setAttribute('aria-expanded',String(open)); toggle.querySelector('span').textContent=open?'−':'+';};
 toggle.addEventListener('click',()=>setOpen(panel.hidden)); root.querySelector('#motion52-close').addEventListener('click',()=>setOpen(false));
 sourceButton.addEventListener('click',()=>{source=source==='ai'?'original':'ai';renderSource();persist();callbacks.onSource?.(source);});
 root.querySelector('#motion52-athlete').addEventListener('change',e=>{athlete=e.target.value;});
 root.querySelectorAll('[data-motion-action]').forEach(button=>button.addEventListener('click',()=>{root.querySelectorAll('[data-motion-action]').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false');});button.classList.add('active');button.setAttribute('aria-pressed','true');callbacks.onAction?.(athlete,button.dataset.motionAction);}));
 controls.forEach(([key,,,,,,unit])=>{const input=root.querySelector(`#motion52-${key}`),out=root.querySelector(`#motion52-${key}-value`);const render=()=>{input.value=settings[key];out.textContent=`${settings[key].toFixed(2)}${unit}`;};render();input.addEventListener('input',()=>{settings[key]=Number(input.value);render();persist();callbacks.onSettings?.({...settings});});});
 renderSource();
 return {getSettings:()=>({...settings}),getSource:()=>source,setStatus:text=>{root.querySelector('#motion52-status').textContent=text;}};
}
