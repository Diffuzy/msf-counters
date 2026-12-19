'use strict';
(() => {
const $ = id => document.getElementById(id);
const KEY = 'msf-tower-planner-v1';
const clone = value => JSON.parse(JSON.stringify(value));
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = value => String(value).normalize('NFKC').toLowerCase().replace(/ґ/g,'г').replace(/[^\p{L}\p{N}]/gu,'');
const uid = () => crypto.randomUUID();
const formatPower = power => power == null ? 'Сила не вказана' : Number(power).toLocaleString('uk-UA');
const blank = () => ({version:1,customTowers:[],floorOverrides:{},extraFloors:{},variants:[]});
let catalogue, seeds, heroes, byId, local = blank(), activeTower, activeFloor, draft, pickerSlot, deleteId;
let persistent = true;
const statusLabels = {untested:'Не перевірено',win:'Перемога',loss:'Не вдалося'};
function notify(message, error = false) { $('notice').textContent = message; $('notice').classList.toggle('error', error); $('notice').hidden = false; }
function storageWarning() { $('storage-message').textContent = 'Браузер не дозволяє збереження. Поточні зміни залишаються в пам’яті сторінки до її закриття. Зроби експорт, щоб їх не втратити.'; $('storage-message').classList.add('error'); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(local)); persistent = true; } catch { persistent = false; storageWarning(); } }
function allTowers() { return [...seeds.towers,...local.customTowers]; }
function currentTower() { return allTowers().find(t => t.id === activeTower); }
function floorsFor(tower) { return [...tower.floors,...(local.extraFloors[tower.id] || [])].map(f => ({...f,...(local.floorOverrides[tower.id+':'+f.id] || {})})).sort((a,b) => a.number-b.number); }
function currentFloor() { return floorsFor(currentTower()).find(f => f.id === activeFloor); }
function variantsFor(towerId, floorId) { const tower = allTowers().find(t => t.id === towerId); const shared = tower.floors.find(f => f.id === floorId)?.variants || []; return [...shared.map(v => ({...v,shared:true})),...local.variants.filter(v => v.towerId === towerId && v.floorId === floorId)]; }
function heroMarkup(id) { const h = byId[id]; if (!h) return '<div class="hero"><span class="empty-portrait">+</span><span class="hero-name">На вибір</span></div>'; const image = h.image ? `<img class="portrait" src="${esc(h.image)}" alt="${esc(h.name)}" title="${esc(h.name+' ['+h.uk+']')}" loading="lazy" width="64" height="95">` : `<span class="empty-portrait initials" title="${esc(h.name)}">${esc(h.name)}</span>`; return `<div class="hero">${image}<span class="hero-name">${esc(h.name)}</span></div>`; }
function squadMarkup(ids) { return ids.map(heroMarkup).join(''); }
function render() {
 const tower = currentTower(); const floors = floorsFor(tower); if (!floors.some(f => f.id === activeFloor)) activeFloor = floors[0].id;
 $('tower-select').innerHTML = allTowers().map(t => `<option value="${esc(t.id)}" ${t.id===activeTower?'selected':''}>${esc(t.name)}${t.difficulty?' · '+esc(t.difficulty):''}</option>`).join('');
 $('tower-meta').textContent = `${floors.length} поверхів`;
 $('floor-list').innerHTML = floors.map(f => { const count = variantsFor(activeTower,f.id).length; return `<button class="floor-button" data-floor="${esc(f.id)}" ${f.id===activeFloor?'aria-current="true"':''}><strong>Поверх ${f.number}</strong><small>${count ? count+' варіантів' : 'Ще немає паків'}</small></button>`; }).join('');
 const floor = currentFloor(); const variants = variantsFor(activeTower,activeFloor); const allKnown = floor.baseHeroes.every(Boolean);
 $('floor-content').innerHTML = `<div class="floor-heading"><div><h2>Поверх ${floor.number}</h2><p>${esc(tower.name)}${tower.difficulty?' · '+esc(tower.difficulty):''}</p></div><button class="small" data-action="edit-base">Базовий склад</button></div><div class="enemy"><div class="enemy-title"><h3>Твій пак для поверху</h3><span class="power">${formatPower(floor.power)}</span></div>${floor.packName?`<p class="base-name">${esc(floor.packName)}</p>`:''}<div class="squad">${squadMarkup(floor.baseHeroes)}</div>${floor.note?`<p class="hint">${esc(floor.note)}</p>`:''}${!allKnown?'<p class="hint">Незаповнені місця ще потрібно уточнити.</p>':''}</div><div class="variants-heading"><h2>Варіанти паків <span class="muted">${variants.length || ''}</span></h2><button class="primary" data-action="new-variant">Додати варіант</button></div>${variants.length?`<div class="variant-grid">${variants.map(variantMarkup).join('')}</div>`:'<div class="empty"><h3>Базовий пак готовий</h3><p>Натисни «Додати варіант», щоб скопіювати склад цього поверху, замінити героїв і додати нотатки. Кожен варіант зберігається окремо.</p></div>'}`;
 try { history.replaceState(null,'', '#'+encodeURIComponent(activeTower)+'/'+encodeURIComponent(activeFloor)); } catch {}
}
function variantMarkup(v) { return `<article class="variant"><div class="variant-header"><div><h3>${esc(v.name)}</h3>${v.power!=null?`<span class="power">${formatPower(v.power)}</span>`:''}</div><span class="badge ${v.result==='win'?'win':v.result==='loss'?'loss':''}">${statusLabels[v.result]||statusLabels.untested}</span></div><div class="squad">${squadMarkup(v.heroes)}</div>${v.notes?`<p class="variant-note">${esc(v.notes)}</p>`:''}<div class="source-label">${v.shared?'Опублікований варіант':'Мій варіант · цей браузер'}</div><div class="variant-foot">${v.shared?'':`<button data-action="edit-variant" data-id="${esc(v.id)}">Редагувати</button>`}<button data-action="clone-variant" data-id="${esc(v.id)}">${v.shared?'Взяти за основу':'Дублювати'}</button>${v.shared?'':`<button data-action="delete-variant" data-id="${esc(v.id)}">Прибрати</button>`}</div></article>`; }
function openEditor(mode, variant, duplicate = false) {
 const floor = currentFloor(); draft = mode==='base' ? {mode,heroes:[...floor.baseHeroes],name:'Поверх '+floor.number,power:floor.power,notes:floor.note||''} : {mode:'variant',id:duplicate||!variant?uid():variant.id,heroes:variant?[...variant.heroes]:[...floor.baseHeroes],name:variant?variant.name+(duplicate?' · копія':''):(floor.packName||'Поверх '+floor.number)+' · варіант',power:variant?.power??null,result:variant?.result||'untested',notes:variant?.notes||''};
 $('editor-title').textContent = mode==='base'?'Базовий пак · поверх '+floor.number:variant&&!duplicate?'Редагувати варіант':'Новий варіант · поверх '+floor.number;
 $('pack-title').value = draft.name; $('pack-title').closest('label').hidden = mode==='base'; $('pack-title').required = mode!=='base'; $('preset-row').hidden = mode==='base'; $('result-row').hidden = mode==='base';
 $('pack-power').value = draft.power??''; $('pack-result').value = draft.result||'untested'; $('pack-notes').value = draft.notes; $('preset').value = ''; $('editor-error').textContent = ''; renderEditorSlots(); $('editor').showModal();
}
function renderEditorSlots() { $('editor-slots').innerHTML = draft.heroes.map((id,i) => `<button type="button" class="slot-button" data-slot="${i}" aria-label="Місце ${i+1}: ${esc(byId[id]?.name||'обрати героя')}">${heroMarkup(id)}</button>`).join(''); }
function showPicker(slot) { pickerSlot = slot; $('hero-search').value=''; renderPicker(); $('hero-picker').showModal(); $('hero-search').focus(); }
function renderPicker() { const q = norm($('hero-search').value); const list = heroes.filter(h => h.search.includes(q)); $('picker-count').textContent = `${list.length} героїв`; $('hero-grid').innerHTML = list.map(h => { const used=draft.heroes.includes(h.id)&&draft.heroes[pickerSlot]!==h.id; return `<button type="button" class="pick ${draft.heroes[pickerSlot]===h.id?'selected':''}" data-hero="${esc(h.id)}" ${used?'disabled title="Уже є в цьому складі"':''}>${heroMarkup(h.id)}</button>`; }).join('') || '<p class="muted">Героя не знайдено.</p>'; }
function readPower(value) { if(value==='') return null; const n=Number(value); if(!Number.isSafeInteger(n)||n<0||n>999999999999) throw Error('Сила має бути цілим невід’ємним числом.'); return n; }
function submitEditor(e) { e.preventDefault(); try {
 const name=$('pack-title').value.trim(); const power=readPower($('pack-power').value); const notes=$('pack-notes').value.trim();
 if(draft.mode==='base') { local.floorOverrides[activeTower+':'+activeFloor]={baseHeroes:[...draft.heroes],power,note:notes}; }
 else { if(!name) throw Error('Вкажи назву варіанта.'); if(!draft.heroes.some(Boolean)) throw Error('Обери хоча б одного героя.'); const v={id:draft.id,towerId:activeTower,floorId:activeFloor,name,heroes:[...draft.heroes],power,result:$('pack-result').value,notes,updatedAt:new Date().toISOString()}; const i=local.variants.findIndex(x=>x.id===v.id); if(i<0) local.variants.push(v); else local.variants[i]=v; }
 save(); $('editor').close(); render(); notify(persistent?'Збережено в цьому браузері.':'Зміни застосовано. Зроби експорт для збереження.',!persistent);
 } catch(error) { $('editor-error').textContent=error.message; } }
function exportData() { const payload={format:'msf-tower-planner',version:1,exportedAt:new Date().toISOString(),data:local}; const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='msf-towers-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Експорт містить твої паки, вежі й локальні зміни складів.'); }
const validId = id => typeof id==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id) && !['__proto__','constructor','prototype'].includes(id);
function text(value,max=3000) { if(typeof value!=='string'||value.length>max) throw Error('Некоректний текст у файлі.');return value; }
function validSquad(value) { if(!Array.isArray(value)||value.length!==5||value.some(id=>id!==null&&!byId[id])||new Set(value.filter(Boolean)).size!==value.filter(Boolean).length) throw Error('Некоректний склад: потрібні п’ять місць без повторів і лише відомі герої.'); return [...value]; }
function normalizeFloor(f) { if(!f||!validId(f.id)||!Number.isInteger(f.number)||f.number<1||f.number>999) throw Error('Некоректний поверх.');return {id:f.id,number:f.number,baseHeroes:validSquad(f.baseHeroes),power:readPower(f.power==null?'':String(f.power)),note:text(f.note||''),packName:text(f.packName||'',150)}; }
function normalizeLocal(raw) {
 if(!raw||raw.version!==1||!Array.isArray(raw.customTowers)||!Array.isArray(raw.variants)||raw.customTowers.length>100||raw.variants.length>2000) throw Error('Непідтримуваний формат даних.');
 const out=blank(); const towerIds=new Set(seeds.towers.map(t=>t.id));
 out.customTowers=raw.customTowers.map(t=>{if(!t||!validId(t.id)||towerIds.has(t.id)||!Array.isArray(t.floors)||!t.floors.length||t.floors.length>100)throw Error('Некоректна вежа.');towerIds.add(t.id);const floors=t.floors.map(normalizeFloor);if(new Set(floors.map(f=>f.id)).size!==floors.length||new Set(floors.map(f=>f.number)).size!==floors.length)throw Error('Повтор поверху.');return{id:t.id,name:text(t.name,100),difficulty:text(t.difficulty||'',60),floors};});
 const towers=[...seeds.towers,...out.customTowers];
 for(const [id,fs] of Object.entries(raw.extraFloors||{})){if(!validId(id)||!towerIds.has(id)||!Array.isArray(fs)||fs.length>100)throw Error('Некоректні додаткові поверхи.');const floors=fs.map(normalizeFloor);const total=[...towers.find(t=>t.id===id).floors,...floors];if(new Set(total.map(f=>f.id)).size!==total.length||new Set(total.map(f=>f.number)).size!==total.length)throw Error('Повтор поверху.');out.extraFloors[id]=floors;}
 const hasFloor=(towerId,floorId)=>towers.some(t=>t.id===towerId&&[...t.floors,...(out.extraFloors[t.id]||[])].some(f=>f.id===floorId));
 for(const [key,value] of Object.entries(raw.floorOverrides||{})){const parts=key.split(':');if(parts.length!==2||!parts.every(validId)||!hasFloor(parts[0],parts[1]))throw Error('Некоректна зміна поверху.');out.floorOverrides[key]={baseHeroes:validSquad(value.baseHeroes),power:readPower(value.power==null?'':String(value.power)),note:text(value.note||'')};}
 const ids=new Set();out.variants=raw.variants.map(v=>{if(!v||!validId(v.id)||ids.has(v.id)||!hasFloor(v.towerId,v.floorId)||!Object.hasOwn(statusLabels,v.result))throw Error('Некоректний варіант паку.');ids.add(v.id);return{id:v.id,towerId:v.towerId,floorId:v.floorId,name:text(v.name,100),heroes:validSquad(v.heroes),power:readPower(v.power==null?'':String(v.power)),result:v.result,notes:text(v.notes||''),updatedAt:text(v.updatedAt||'',60)};});return out;
}
async function importData(e) { const file=e.target.files[0];if(!file)return; try { if(file.size>2_000_000)throw Error('Файл завеликий. Максимум — 2 МБ.');const payload=JSON.parse(await file.text());if(payload.format!=='msf-tower-planner'||payload.version!==1)throw Error('Потрібен JSON, експортований із цієї сторінки.');const incoming=normalizeLocal(payload.data);const result=clone(local);
 // Existing local entries win when the same backup is imported again.
 for(const t of incoming.customTowers)if(!result.customTowers.some(x=>x.id===t.id))result.customTowers.push(t);
 for(const [id,floors]of Object.entries(incoming.extraFloors)){const target=result.extraFloors[id]||(result.extraFloors[id]=[]);for(const f of floors){if(!target.some(x=>x.id===f.id)){const tower=[...seeds.towers,...result.customTowers].find(t=>t.id===id);if([...tower.floors,...target].some(x=>x.number===f.number))f.number=Math.max(...tower.floors.map(x=>x.number),...target.map(x=>x.number))+1;target.push(f);}}}
 for(const [key,value] of Object.entries(incoming.floorOverrides))if(!Object.hasOwn(result.floorOverrides,key))result.floorOverrides[key]=value;
 let added=0;for(const v of incoming.variants)if(!result.variants.some(x=>x.id===v.id)){result.variants.push(v);added++;}
 local=normalizeLocal(result);save();render();notify(`Імпортовано. Додано варіантів: ${added}. Наявні записи не перезаписані.`);
 }catch(error){notify('Не вдалося імпортувати: '+error.message,true);}finally{e.target.value='';} }
function bind() {
 document.addEventListener('click',e=>{const close=e.target.closest('[data-close]');if(close)$(close.dataset.close).close();});
 $('tower-select').addEventListener('change',e=>{activeTower=e.target.value;activeFloor=floorsFor(currentTower())[0].id;render();});
 $('floor-list').addEventListener('click',e=>{const b=e.target.closest('[data-floor]');if(b){activeFloor=b.dataset.floor;render();}});
 $('floor-content').addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;const v=variantsFor(activeTower,activeFloor).find(x=>x.id===b.dataset.id);if(action==='new-variant')openEditor('variant');else if(action==='edit-base')openEditor('base');else if(action==='edit-variant'&&v&&!v.shared)openEditor('variant',v);else if(action==='clone-variant'&&v)openEditor('variant',v,true);else if(action==='delete-variant'&&v&&!v.shared){deleteId=v.id;$('delete-dialog').showModal();}});
 $('editor-slots').addEventListener('click',e=>{const b=e.target.closest('[data-slot]');if(b)showPicker(Number(b.dataset.slot));});
 $('hero-search').addEventListener('input',renderPicker);
 $('hero-grid').addEventListener('click',e=>{const b=e.target.closest('[data-hero]');if(b&&!b.disabled){draft.heroes[pickerSlot]=b.dataset.hero;$('hero-picker').close();renderEditorSlots();}});
 $('empty-slot').addEventListener('click',()=>{draft.heroes[pickerSlot]=null;$('hero-picker').close();renderEditorSlots();});
 $('preset').addEventListener('change',e=>{const p=catalogue.presets.find(p=>p.id===e.target.value);if(!p)return;draft.heroes=[...p.heroes];if(!$('pack-title').value.trim()||$('pack-title').value===draft.name)$('pack-title').value=p.name+' · варіант';renderEditorSlots();});
 $('editor-form').addEventListener('submit',submitEditor);
 $('confirm-delete').addEventListener('click',()=>{local.variants=local.variants.filter(v=>v.id!==deleteId);save();$('delete-dialog').close();render();notify('Локальний варіант прибрано.');});
 $('new-tower').addEventListener('click',()=>{$('new-tower-form').reset();$('new-tower-dialog').showModal();});
 $('new-tower-form').addEventListener('submit',e=>{e.preventDefault();const name=$('new-name').value.trim();const count=Number($('new-floors').value);if(!name||!Number.isInteger(count)||count<1||count>100)return;const t={id:uid(),name,difficulty:$('new-difficulty').value.trim(),floors:Array.from({length:count},(_,i)=>({id:uid(),number:i+1,baseHeroes:[null,null,null,null,null],power:null,note:''}))};local.customTowers.push(t);activeTower=t.id;activeFloor=t.floors[0].id;save();$('new-tower-dialog').close();render();});
 $('add-floor').addEventListener('click',()=>{const floors=floorsFor(currentTower());const number=Math.max(...floors.map(f=>f.number))+1;if(number>999){notify('Досягнуто межу нумерації поверхів.',true);return;}const f={id:uid(),number,baseHeroes:[null,null,null,null,null],power:null,note:''};(local.extraFloors[activeTower]||(local.extraFloors[activeTower]=[])).push(f);activeFloor=f.id;save();render();openEditor('base');});
 $('export').addEventListener('click',exportData);$('import').addEventListener('change',importData);
 document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement){const img=e.target;const span=document.createElement('span');span.className='empty-portrait initials';span.textContent=img.alt;span.title='Портрет не завантажився';img.replaceWith(span);}},true);
}
async function init() {try{
 const responses=await Promise.all([fetch('catalog.json'),fetch('towers.json')]);if(responses.some(r=>!r.ok))throw Error('Не вдалося отримати дані сайту.');[catalogue,seeds]=await Promise.all(responses.map(r=>r.json()));
 heroes=catalogue.heroes.map(h=>({...h,search:norm([h.name,h.uk,...(h.aliases||[])].join(' '))})).sort((a,b)=>a.name.localeCompare(b.name));byId=Object.fromEntries(heroes.map(h=>[h.id,h]));
 try{const saved=localStorage.getItem(KEY);if(saved)local=normalizeLocal(JSON.parse(saved));}catch(error){persistent=false;storageWarning();notify('Локальні дані не завантажені: '+error.message+' Початковий запис у браузері не змінено; імпорт і експорт доступні.',true);}
 const hash=location.hash.slice(1).split('/').map(x=>{try{return decodeURIComponent(x);}catch{return '';}});activeTower=allTowers().some(t=>t.id===hash[0])?hash[0]:seeds.towers[0].id;activeFloor=hash[1];
 $('preset').innerHTML='<option value="">Обрати команду…</option>'+catalogue.presets.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
 $('tower-select').disabled=false;$('new-tower').disabled=false;$('add-floor').disabled=false;bind();render();
 }catch(error){$('floor-content').textContent='Не вдалося завантажити сторінку: '+error.message;$('export').disabled=true;$('import').disabled=true;}}
init();
})();
