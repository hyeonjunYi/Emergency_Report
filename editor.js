(async()=>{
'use strict';
const $=id=>document.getElementById(id),key='gyeryong-field-v9:'+location.pathname.replace(/[^/]*$/,'');
const ghKey='gyeryong-gh-config-v1';
const DB='emergency-report-v2';
const typeNames={fire:'화재',false_alarm:'오인신고',support:'타 관내 지원출동'};
let db, drafts={}, activeType='fire', saveQueue=Promise.resolve(), saveVersion=0, storageOK=true, initialized=false;
const validType=t=>Object.hasOwn(typeNames,t)?t:'fire';

function openGhModal(){
  let saved={};
  try { saved=JSON.parse(localStorage.getItem(ghKey)||'{}')||{}; } catch {}
  $('ghRepo').value=saved.repo||'hyeonjunyi/Emergency_Report';
  $('ghBranch').value=saved.branch||'main';
  $('ghToken').value=saved.token||'';
  const m=$('ghModal');
  if(m)m.style.display='flex';
}
function closeGhModal(){
  const m=$('ghModal');
  if(m)m.style.display='none';
}

if($('ghConfigBtn'))$('ghConfigBtn').onclick=openGhModal;
if($('ghCloseBtn'))$('ghCloseBtn').onclick=closeGhModal;
if($('ghSaveBtn'))$('ghSaveBtn').onclick=()=>{
  const conf={
    repo:$('ghRepo').value.trim(),
    branch:$('ghBranch').value.trim()||'main',
    token:$('ghToken').value.trim()
  };
  localStorage.setItem(ghKey,JSON.stringify(conf));
  closeGhModal();
  msg('GitHub 연동 정보가 저장되었습니다.');
};

function formatKST(dateObj = new Date()) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(dateObj);
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return `${p.year}.${p.month}.${p.day}. ${p.hour}:${p.minute}`;
}

const fireGroups = [
  ['01 · 기본정보', [
    ['title', '보고서 제목'],
    ['dispatch', '출동 지령시각'],
    ['arrival', '선착대 도착시각'],
    ['knockdown', '초진 시각'],
    ['out', '완진 시각'],
    ['injury', '인명피해 현황'],
    ['status', '현재 대응상태 (예: 진압 중, 완진 등)'],
    ['updated', '보고 기준시각'],
    ['unit', '소속 기관'],
    ['author', '작성자 성명/직급'],
    ['phone', '작성자 연락처']
  ]],
  ['02 · 출동대 현황', [
    ['first_crew', '선착대 현황', 'textarea'],
    ['extra_crew', '추가출동대 현황', 'textarea', true],
    ['support_crew', '타서 지원출동 현황', 'textarea', true],
    ['agency', '유관기관 공동대응', 'textarea']
  ]],
  ['03 · 대상 상세 및 초기 현장상황', [
    ['address', '화재장소'],
    ['target_vehicle', '화재대상 및 상세정보 (차종·연료·건물구조 등)', 'textarea'],
    ['situation', '초기 현장 확인사항 및 진압 활동', 'textarea']
  ]],
  ['04 · 피해 및 조사', [
    ['damage', '대상 피해내역'],
    ['loss', '재산피해 추정액'],
    ['origin', '발화지점'],
    ['cause', '화재원인']
  ]]
];

const falseAlarmGroups = [
  ['01 · 기본정보', [
    ['title', '보고서 제목'],
    ['dispatch', '출동 지령시각'],
    ['status', '현재 대응상태 (예: 상황종료 등)'],
    ['updated', '보고 기준시각'],
    ['unit', '소속 기관'],
    ['author', '작성자'],
    ['phone', '작성자 연락처']
  ]],
  ['02 · 출동대 현황', [
    ['crew_single', '출동대 편성 및 인력 현황', 'textarea']
  ]],
  ['03 · 대상 상세 및 초기 현장상황', [
    ['address', '화재장소'],
    ['target_vehicle', '화재대상 및 상세정보', 'textarea'],
    ['situation', '현장상황 (오인 원인 및 조치내용)', 'textarea']
  ]]
];

const supportGroups = [
 ['01 · 보고서 기본정보', [['title','보고서 제목'],['subtitle','제목 설명'],['dispatch','출동 지령'],['status','대응상황','select'],['author','작성자'],['phone','작성자 연락처']]],
 ['02 · 발생장소 및 현황', [['address','주소 (발생장소)'],['jurisdiction','관할소방서'],['target_vehicle','대상물'],['injury','인명피해','textarea'],['situation','재난상황','textarea'],['cause','원인','textarea']]],
 ['03 · 출동 및 대응', [['knockdown','초진 시각'],['out','완진 시각'],['support_unit','지원 출동대'],['support_members','출동대원'],['activity','세부 활동사항','textarea']]]
];
const groupsFor=t=>t==='support'?supportGroups:t==='false_alarm'?falseAlarmGroups:fireGroups;
const fieldsFor=t=>groupsFor(t).flatMap(g=>g[1].map(f=>f[0]));
let photos = [], sample, css, reportCode, supportCss, busy = false;
const msg = t => { $('message').textContent = t; $('message').scrollIntoView({block:'nearest'}); };
const notice = t => {$('draftNotice').textContent=t;};
function openDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>q.result.createObjectStore('drafts');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('다른 탭에서 저장소를 사용 중입니다.'));});}
function readDB(){return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readonly');const q=tx.objectStore('drafts').get(key);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
function writeDB(value){return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('저장 중단'));});}
function persist(){
  const version=++saveVersion;
  const snapshot={activeType,drafts:{...drafts}};
  // Queue writes in order; each draft contains an independent snapshot including photos.
  notice(`${typeNames[activeType]} · 임시저장 중…`);
  saveQueue=saveQueue.catch(()=>{}).then(async()=>{
    if(!db)throw Error('IndexedDB 사용 불가');
    await writeDB(snapshot);
    storageOK=true;
    if(version===saveVersion)notice(`${typeNames[activeType]} · 사진 포함 임시저장 완료`);
  }).catch(()=>{storageOK=false;if(version===saveVersion)notice('⚠ 임시저장 실패: 백업(.json)을 저장해 주세요.');});
  return saveQueue;
}
function invalidatePreview(){ $('previewArea').hidden=true; $('previewFrame').removeAttribute('srcdoc'); }
function normalize(d){
  if(!d||typeof d!=='object'||Array.isArray(d))throw Error('올바른 보고서 백업이 아닙니다.');
  if(d.fields && typeof d.fields==='object'){
    const f=d.fields;
    d={...f,reportType:'support',target_vehicle:f.target,injury:f.casualties,cause:f.damage,support_unit:f.unit,support_members:f.crew,photos:d.photos};
  }
  const t=validType(d.reportType||((d.kind||'').includes('오인')?'false_alarm':'fire'));
  const clean={reportType:t,photos:[]};
  for(const k of fieldsFor(t))clean[k]=typeof d[k]==='string'?d[k]:'';
  clean.author=FieldReport.authorName(clean.author);
  clean.phone=FieldReport.phoneDisplay(clean.phone);
  if(t==='support'){
    const st=String(d.status||'').replace(/\s/g,'');
    clean.status=['진압중','초진','완진'].includes(st)?st:st==='진행중'?'진압중':'';
    if(!clean.dispatch && typeof d.statusTime==='string') clean.dispatch=d.statusTime;
    // 기존에 입력한 시각은 보존하고 비어 있는 시각만 현재 KST로 채운다.
    const now=formatKST();
    if(!clean.knockdown.trim()) clean.knockdown=now;
    if(!clean.out.trim()) clean.out=now;
  }
  clean.photos=Array.isArray(d.photos)?d.photos.filter(p=>p&&typeof p.caption==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(p.src)&&FieldReport.safePhoto(p.src)).slice(0,8).map(p=>({src:p.src,caption:p.caption})):[];
  return clean;
}
function buildForm(type) {
  const root = $('fields');
  root.replaceChildren();
  const currentGroups = groupsFor(type);
  
  currentGroups.forEach(([title, fields]) => {
    const sec = document.createElement('section');
    sec.style.cssText = 'margin: 16px 0; padding: 16px;';
    const h = document.createElement('h3');
    h.textContent = title;
    h.style.cssText = 'font-size: 16px; margin: 0 0 10px; color: var(--navy);';
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.style.cssText = 'display: grid; grid-template-columns: 1fr; gap: 10px;';
    
    fields.forEach(([name, label, type]) => {
      const l = document.createElement('label');
      l.id = 'field-wrap-' + name;
      l.style.cssText = 'display: block; font-size: 13px; font-weight: 500;';
      l.textContent = label;
      const input = document.createElement(type === 'textarea' ? 'textarea' : type === 'select' ? 'select' : 'input');
      input.id = 'f-' + name;
      input.style.cssText = 'width: 100%; min-height: ' + (type === 'textarea' ? '64px' : '36px') + '; margin-top: 4px; padding: 6px 10px; font-size: 14px;';
      if(type==='select'){for(const v of ['', '진압중','초진','완진']){const opt=document.createElement('option');opt.value=v;opt.textContent=v||'대응상황 선택';input.append(opt);}}
      if(name==='phone')input.inputMode='tel';
      input.oninput = changed;
      if(type==='select')input.onchange=changed;
      l.append(input);
      grid.append(l);
    });
    sec.append(h, grid);
    root.append(sec);
  });
}

function changed() {
  if(!initialized)return;
  if ($('f-updated')) $('f-updated').value = formatKST();
  drafts[activeType]=collect();
  invalidatePreview();
  return persist();
}
function collect() {
  const data={reportType:activeType,photos:photos.map(p=>({...p}))};
  for(const k of fieldsFor(activeType))data[k]=$('f-'+k)?.value||'';
  return data;
}
function fill(raw) {
  const d=normalize(raw);
  activeType=d.reportType;
  setReportType(activeType);
  for(const k of fieldsFor(activeType))$('f-'+k).value=d[k]||'';
  photos=d.photos;
  draw();
  if(initialized)changed();
}
function setReportType(type) {
  $('reportTypeVal').value=type;
  for(const [t,id] of Object.entries({fire:'btnTypeFire',false_alarm:'btnTypeFalse',support:'btnTypeSupport'})){
    const b=$(id),selected=t===type;
    b.style.background=selected?'var(--primary)':'var(--muted)';
    b.style.color=selected?'#fff':'var(--fg)';
    b.style.borderColor=selected?'var(--primary)':'var(--border)';
    b.setAttribute('aria-pressed',String(selected));
  }
  buildForm(type);
}
function blank(type, previous={}){
 const now=formatKST(),isFalse=type==='false_alarm';
 const d={reportType:type,title:'',dispatch:now,arrival:now,knockdown:now,out:now,updated:now,statusTime:now,unit:sample.unit,author:previous.author||sample.author,phone:previous.phone||sample.phone,status:isFalse?'상황종료':type==='support'?'진압중':'진압 중',subtitle:'지원출동',injury:isFalse?'없음':'확인 중',loss:'산정 중',origin:'조사 중',cause:'조사 중',photos:[]};
 if(type!=='support'&&previous.unit)d.unit=previous.unit;
 return d;
}
function fresh(){fill(blank(activeType,collect()));}
function switchType(t){
 if(busy||t===activeType)return;
 const from=collect();
 const hasDraft=Object.hasOwn(drafts,t);
 const next=hasDraft?drafts[t]:blank(t,{author:from.author,phone:from.phone});
 if(!confirm(`${typeNames[t]} 유형으로 전환할까요?\n현재 ${typeNames[activeType]} 초안은 별도로 보관됩니다.\n${hasDraft?'선택한 유형의 기존 초안을 불러옵니다.':'선택한 유형의 새 서식을 엽니다.'}`))return;
 drafts[activeType]=from;
 fill(next);
 msg(`${typeNames[t]} · ${hasDraft?'기존 초안을 불러왔습니다. 새 사건이면 [새 사건 시작]을 눌러 주세요.':'새 서식을 열었습니다.'}`);
}
$('btnTypeFire').onclick=()=>switchType('fire');
$('btnTypeFalse').onclick=()=>switchType('false_alarm');
$('btnTypeSupport').onclick=()=>switchType('support');

function draw() {
  const root = $('photos');
  root.replaceChildren();
  photos.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = 'photo';
    const img = document.createElement('img');
    img.src = p.src;
    img.alt = '현장사진 ' + (i + 1);
    const area = document.createElement('div');
    const label = document.createElement('label');
    label.textContent = `사진 ${i + 1} 설명${i === 0 ? ' (대표)' : ''}`;
    const input = document.createElement('input');
    input.value = p.caption;
    input.oninput = () => { p.caption = input.value; changed(); };
    label.append(input);
    area.append(label);
    for (const [text, fn] of [['앞으로', () => { if (i) { [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]]; draw(); changed(); } }], ['삭제', () => { photos.splice(i, 1); draw(); changed(); }]]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-sm';
      b.textContent = text;
      b.onclick = fn;
      area.append(b);
    }
    row.append(img, area);
    root.append(row);
  });
}

function download(content, type, name) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.textContent = name + ' 다운로드';
  a.className = 'button btn-sm';
  a.style.margin = '4px';
  $('downloads').append(a);
  a.click();
}

const readData = file => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(file);
});

async function compress(file) {
  if (file.size > 30 * 1024 * 1024) throw Error('사진은 30MB 이하로 선택해 주세요.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function embedded(d) {
  return {
    ...d,
    photos: await Promise.all(d.photos.map(async p => ({
      ...p,
      src: p.src.startsWith('data:') ? p.src : await readData(await (await fetch(p.src)).blob())
    })))
  };
}

function html(d) {
  d = {...d, updated: formatKST()};
  if(d.reportType==='support')return SupportReport.render(d,supportCss);
  const json = JSON.stringify(d).replace(/</g, '\\u003c');
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + String(d.title || '현장상황보고').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])) + '</title><style>' + css + FieldReport.chromeCss + '</style></head><body><div id="report"></div><script>' + reportCode + '\nFieldReport.mount(' + json + ');<\/script></body></html>';
}

function requireTitle() {
  if (!$('f-title')?.value.trim() || !$('f-address')?.value.trim()) throw Error('제목과 장소를 입력해 주세요.');
  if(activeType==='support'&&!['진압중','초진','완진'].includes($('f-status').value))throw Error('대응상황(진압중·초진·완진)을 선택해 주세요.');
}

async function run(fn) {
  if (busy) return;
  busy = true;
  ['preview','publishGh','export','backup','new','sample','btnTypeFire','btnTypeFalse','btnTypeSupport','photoInput','restore','ghConfigBtn'].forEach(k => { if ($(k)) $(k).disabled = true; });
  const inputs=[...$('form').querySelectorAll('input,textarea,select,button')].filter(el=>!el.disabled);inputs.forEach(el=>el.disabled=true);
  try { await fn(); } catch (e) { msg(e.message || '오류가 발생했습니다.'); } finally {
    inputs.forEach(el=>el.disabled=false);
    busy = false;
    ['preview','publishGh','export','backup','new','sample','btnTypeFire','btnTypeFalse','btnTypeSupport','photoInput','restore','ghConfigBtn'].forEach(k => { if ($(k)) $(k).disabled = false; });
  }
}

async function githubRequest(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (e) {
    if (e.name === 'AbortError') throw Error('GitHub 응답 대기시간을 초과했습니다. 저장소의 최신 커밋을 확인한 뒤 다시 시도하세요.');
    throw Error('GitHub에 연결하지 못했습니다. 인터넷 연결과 브라우저의 네트워크 차단 여부를 확인하세요.');
  } finally { clearTimeout(timeout); }
}
async function githubError(res, step) {
  const data = await res.json().catch(() => ({}));
  const tips = {
    401: 'Token이 잘못되었거나 만료되었습니다. 연동설정에서 다시 입력하세요.',
    403: '접근이 거부되었습니다. 대상 저장소의 Contents 읽기·쓰기 권한, 조직 승인 또는 API 사용 제한을 확인하세요.',
    404: '저장소·브랜치 이름과 Token의 대상 저장소 접근 권한을 확인하세요.',
    409: '다른 변경과 충돌했습니다. 최신 보고서를 확인하고 다시 시도하세요.',
    422: '파일 갱신 조건을 확인하지 못했습니다. 브랜치 보호 규칙과 오류 상세를 확인하세요.'
  };
  return Error(`${step} 실패 (${res.status}): ${tips[res.status] || '잠시 후 다시 시도하세요.'}${data.message ? ' 상세: '+data.message : ''}`);
}
async function publishToGitHub(docHtml, reportTitle) {
  let conf;
  try { conf = JSON.parse(localStorage.getItem(ghKey) || '{}'); }
  catch { throw Error('저장된 연동 정보를 읽지 못했습니다. 연동설정에서 다시 저장하세요.'); }
  if (!conf.repo || !conf.token) {
    openGhModal();
    throw Error('연동설정에 저장소와 Token을 입력한 뒤 다시 배포하세요.');
  }
  const cleanRepo = conf.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '').replace(/\.git$/, '');
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(cleanRepo)) throw Error('저장소는 소유자/저장소명 형식으로 입력하세요. 파일·브랜치 주소는 사용할 수 없습니다.');
  const branch = (conf.branch || 'main').trim();
  const base = `https://api.github.com/repos/${cleanRepo}`;
  const headers = {
    Authorization: `Bearer ${conf.token.trim()}`,
    Accept: 'application/vnd.github.object+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  msg('1/3 · 저장소와 브랜치 확인 중입니다.');
  // index.html의 404를 새 파일로 해석하기 전에 브랜치 접근부터 확인합니다.
  const branchRes = await githubRequest(`${base}/branches/${encodeURIComponent(branch)}`, { headers });
  if (!branchRes.ok) throw await githubError(branchRes, '브랜치 확인');
  msg('2/3 · 기존 보고서 버전 확인 중입니다.');
  // 1MB를 초과하는 사진 포함 HTML도 sha를 받을 수 있는 object 응답 형식입니다.
  const existing = await githubRequest(`${base}/contents/index.html?ref=${encodeURIComponent(branch)}`, { headers });
  let sha;
  if (existing.ok) {
    const data = await existing.json();
    if (typeof data.sha !== 'string' || !data.sha) throw Error('기존 보고서의 버전 정보를 받지 못해 업로드를 중단했습니다.');
    sha = data.sha;
  } else if (existing.status !== 404) {
    throw await githubError(existing, '기존 보고서 조회');
  }
  const bytes = new TextEncoder().encode(docHtml);
  if (bytes.length > 20 * 1024 * 1024) throw Error('보고서가 20MB를 넘습니다. 사진 수를 줄여 주세요.');
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const payload = { message: `현장보고 갱신 (${reportTitle || '상황보고'})`, content: btoa(bin), branch };
  if (sha) payload.sha = sha;
  msg('3/3 · GitHub에 보고서를 업로드하고 있습니다.');
  const res = await githubRequest(`${base}/contents/index.html`, {
    method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  if (!res.ok) throw await githubError(res, '보고서 업로드');
  const result = await res.json();
  msg(`GitHub 저장 완료 (커밋 ${(result.commit?.sha || '').slice(0,7)}). Pages 게시 반영은 아직 확인되지 않았습니다. 저장소 Actions에서 배포 결과를 확인하세요.`);
}

try {
  [sample,css,reportCode,supportCss]=await Promise.all(['default.json','style.css','report.js','support-style.css'].map(async(u,i)=>{const r=await fetch(u+'?v=2.4');if(!r.ok)throw Error('필수 파일을 불러오지 못했습니다: '+u);return i===0?r.json():r.text();}));
} catch(e){msg(e.message);return;}
let saved;
try{db=await openDB();saved=await readDB();}catch{storageOK=false;}
if(saved&&saved.drafts){
 for(const [t,d] of Object.entries(saved.drafts)){if(Object.hasOwn(typeNames,t)){try{drafts[t]=normalize({...d,reportType:t});}catch{}}}
 activeType=validType(saved.activeType);
}else{
 // Migrate the previous Emergency_Report text draft; old versions did not store photos.
 try{const old=JSON.parse(localStorage.getItem(key));if(old&&typeof old==='object'){const d=normalize(old);if(d.title||d.address){drafts[d.reportType]=d;activeType=d.reportType;}}}catch{}
}
initialized=true;
fill(drafts[activeType]||blank(activeType));

$('new').onclick = () => {
  if (confirm(`${typeNames[activeType]}의 현재 내용과 사진을 비우고 새 사건을 시작할까요? 다른 유형의 초안은 유지됩니다.`)) {
    fresh();
    msg('새 사건 서식으로 초기화되었습니다.');
  }
};

$('sample').onclick = () => {
  if (confirm('현재 유형의 빈 기본 서식을 불러올까요? 현재 내용과 사진은 삭제됩니다.')) {
    fresh();
    msg('기본 서식을 불러왔습니다.');
  }
};

$('photoInput').onchange=()=>run(async()=>{
 try{
 const files=Array.from($('photoInput').files);if(!files.length)return;
 if(photos.length+files.length>8)throw Error('사진은 최대 8장입니다.');
 const additions=[];
 for(const f of files){if(!/^image\/(jpeg|png|webp)$/.test(f.type))throw Error('JPEG/PNG/WebP 이미지만 가능합니다.');additions.push({src:await compress(f),caption:'현장사진 '+(photos.length+additions.length+1)});}
 photos.push(...additions);draw();await changed();
 msg(storageOK?'사진이 추가되고 임시저장되었습니다.':'사진은 추가되었으나 임시저장에 실패했습니다. 백업해 주세요.');
 }finally{$('photoInput').value='';}
});

$('preview').onclick = () => run(async () => {
  requireTitle();
  $('previewFrame').srcdoc = html(collect());
  $('previewArea').hidden = false;
  $('previewArea').scrollIntoView({ behavior: 'smooth' });
  msg('미리보기를 확인하세요.');
});

$('close').onclick = () => { $('previewArea').hidden = true; };

$('export').onclick = () => run(async () => {
  requireTitle();
  const doc = html(await embedded(collect()));
  download(doc, 'text/html;charset=utf-8', 'index.html');
  msg('index.html 파일이 저장되었습니다.');
});

$('publishGh').onclick = () => run(async () => {
  requireTitle();
  const snapshot=collect();
  let repo='설정되지 않음';try{repo=JSON.parse(localStorage.getItem(ghKey)||'{}').repo||repo;}catch{}
  if(!confirm(`배포 전 최종 확인\n\n보고 유형: ${typeNames[snapshot.reportType]}\n제목: ${snapshot.title}\n장소: ${snapshot.address}\n대응상황: ${snapshot.status}\n현장사진: ${snapshot.photos.length}장\n저장소: ${repo}\n\n기존 최신 보고서를 교체합니다. 공개 가능한 내용인지 확인하셨습니까?`)) {msg('배포가 취소되었습니다.');return;}
  msg('보고서와 사진을 준비하고 있습니다.');
  const doc=html(await embedded(snapshot));
  await publishToGitHub(doc,snapshot.title);
});

$('backup').onclick = () => run(async () => {
  download(JSON.stringify(await embedded(collect()), null, 2), 'application/json', `emergency-${activeType}-draft.json`);
  msg('초안 백업이 저장되었습니다.');
});

$('restore').onchange = () => run(async () => {
  const f = $('restore').files[0];
  if (!f) return;
  try{const d=normalize(JSON.parse(await f.text()));
  if(!confirm(`${typeNames[d.reportType]} 백업을 불러올까요? 해당 유형의 기존 초안이 교체됩니다.`))return;
  drafts[activeType]=collect();fill(d);await saveQueue;
  msg('초안을 불러왔습니다.');}finally{$('restore').value='';}
});

$('form').onsubmit = e => e.preventDefault();
})();
