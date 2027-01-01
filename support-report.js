window.SupportReport = (() => {
 const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    function render(d, css){
      d = {...d, statusTime:d.statusTime || d.dispatch, subtitle:d.subtitle || "지원출동", target:d.target_vehicle, casualties:d.injury, damage:d.cause, unit:d.support_unit, crew:d.support_members, activity:d.activity};
      const address = d.address || '';
      const map = address ? `<div class="map-frame">
        <iframe title="화재 발생 현장 지도" src="https://maps.google.com/maps?q=${encodeURIComponent(address)}&output=embed" loading="lazy"></iframe>
        <div class="map-links">
          <span class="map-links-label">지도 바로가기 :</span>
          <a href="https://map.kakao.com/link/search/${encodeURIComponent(address)}" target="_blank" rel="noopener">카카오맵</a>
          <span class="sep">·</span>
          <a href="https://map.naver.com/v5/search/${encodeURIComponent(address)}" target="_blank" rel="noopener">네이버 지도</a>
        </div>
      </div>` : '';

      d.photos = (d.photos || []).filter(p=>p && FieldReport.safePhoto(p.src));
      const count = d.photos.length;
      let gallery = '';

      if (count > 0) {
        gallery = `<section class="gallery">
          <img id="scene" src="${esc(d.photos[0].src)}" alt="${esc(d.photos[0].caption)}">
          <div class="photo-shade"></div>
          <figure class="print-photo"><img src="${esc(d.photos[0].src)}" alt="${esc(d.photos[0].caption)}"><figcaption>${esc(d.photos[0].caption)}</figcaption></figure>
          <div class="photo-caption">
            <span>현장기록사진 <b id="photoCount">01 / ${String(count).padStart(2,'0')}</b></span>
            <p id="caption">${esc(d.photos[0].caption)}</p>
          </div>
          <div class="photo-controls">
            <button id="prev" aria-label="이전 사진">‹</button>
            <button id="pause" aria-label="사진 자동전환 정지">Ⅱ</button>
            <button id="next" aria-label="다음 사진">›</button>
          </div>
        </section>`;
      }

      const dispatchStr = d.dispatch || d.statusTime || '-';
      const knockdownStr = d.knockdown || '-';
      const outStr = d.out || '-';

      const timeCard = (label, value) => `<div class="time-card"><small>${label}</small>${FieldReport.formatDateTime(value)}</div>`;
      const summaryCard = (label, value, detail='') => `<div><small>${label}</small><strong class="summary-value">${esc(value || '확인 중')}</strong>${detail ? `<span>${esc(detail)}</span>` : ''}</div>`;
      return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)} | 계룡소방서 현장대응단</title><style>${css}${FieldReport.chromeCss}</style></head><body>${FieldReport.reportHeader('printReady()')}<main class="wrap">
      <div class="intro"><p class="eyebrow">FIRE INCIDENT BRIEFING</p><div class="title-row"><h1>${esc(d.title)}<br><span>${esc(d.subtitle)}</span></h1><div class="complete"><strong>${esc(d.status)}</strong></div></div><p class="subtitle">${esc(d.target)} · ${esc(address)}</p></div>
      ${gallery}
      <section class="response-times" aria-label="주요 대응 시각">${timeCard('출동 지령',dispatchStr)}${timeCard('초진일시',knockdownStr)}${timeCard('완진일시',outStr)}</section>
      <section class="stats summary-stats" aria-label="핵심 상황정보">${summaryCard('대응상황',d.status,'현장 상태')}${summaryCard('지원 출동',d.unit,d.crew)}${summaryCard('인명피해',d.casualties,'상황보고 기준')}${summaryCard('관할소방서',d.jurisdiction)}</section>
      <div class="report-grid"><section class="panel"><p class="eyebrow">01 · INCIDENT OVERVIEW</p><h2>발생장소 및 현황</h2><dl><dt>주소</dt><dd>${esc(address)}</dd>${map}<dt>대상물</dt><dd>${esc(d.target)}</dd><dt>재난상황</dt><dd>${esc(d.situation)}</dd><dt>인명피해</dt><dd>${esc(d.casualties || '확인 중')}</dd><dt>원인</dt><dd>${esc(d.damage || '조사 중')}</dd></dl></section>
      <section class="panel"><p class="eyebrow">02 · RESPONSE</p><h2>출동대 현황</h2><div class="crew"><span>계룡소방서</span><strong>${esc(d.unit)}</strong><p>${esc(d.crew)}</p></div><dl><dt>활동사항</dt><dd>${esc(d.activity || '현장 활동 중')}</dd></dl></section></div>
      ${FieldReport.reportFooter(d)}${FieldReport.printPhotoPages(d.photos)}</main><script>async function printReady(){await Promise.all(Array.from(document.images).map(im=>im.decode().catch(()=>{})));window.print()}(function(){const items=document.querySelectorAll('.print-sheet-photo img');if(!items.length)return;const pics=[],caps=[];items.forEach(el=>{pics.push(el.getAttribute('src'));caps.push(el.getAttribute('alt'));});let i=0,t=null;const im=document.getElementById('scene'),cap=document.getElementById('caption'),count=document.getElementById('photoCount'),pause=document.getElementById('pause');function show(n){i=(n+pics.length)%pics.length;im.src=pics[i];im.alt=caps[i]||'현장기록사진';cap.textContent=caps[i]||'현장기록사진';count.textContent=String(i+1).padStart(2,'0')+' / '+String(pics.length).padStart(2,'0')}function stop(){clearInterval(t);t=null;pause.textContent='▶'}function play(){stop();if(pics.length<2)return;t=setInterval(()=>show(i+1),5000);pause.textContent='Ⅱ'}document.getElementById('prev').onclick=()=>{stop();show(i-1)};document.getElementById('next').onclick=()=>{stop();show(i+1)};pause.onclick=()=>t?stop():play();window.addEventListener('beforeprint',stop);if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play()})();<\/script></body></html>`;
    }


 return {render};
})();
