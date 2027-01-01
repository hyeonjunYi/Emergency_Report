/* 보고서 렌더러 */
window.FieldReport = (() => {
  const esc = x => String(x ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

  const safePhoto = s =>
    typeof s === 'string' &&
    (
      /^assets\/scene-[1-4]\.jpg$/.test(s) ||
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)
    );

  /* 2번 요청: 날짜보다 시각(HH:mm)을 크고 굵게 강조하는 포맷터 */
  function formatDateTime(val) {
    if (!val || val === '-') return '-';
    const str = String(val).trim();
    // YYYY.MM.DD. HH:mm 또는 YYYY-MM-DD HH:mm 매칭
    const m = str.match(/^(\d{4}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}\.?)\s*(\d{1,2}:\d{2}(?::\d{2})?)(.*)$/);
    if (m) {
      const datePart = m[1];
      const timePart = m[2] + (m[3] ? ` ${m[3]}` : '');
      return `
        <span class="time-wrap" style="display:flex;flex-direction:column;gap:1px;">
          <span class="time-main" style="font-size:24px;font-weight:800;line-height:1.2;color:var(--link, #0B50D0);font-variant-numeric:tabular-nums;">${esc(timePart)}</span>
          <span class="date-sub" style="font-size:12px;font-weight:500;color:var(--fg2, #464C53);">${esc(datePart)}</span>
        </span>
      `.trim();
    }
    // 이미 시각만 있는 경우 (예: 05:49)
    if (/^\d{1,2}:\d{2}/.test(str)) {
      return `<span class="time-main" style="font-size:24px;font-weight:800;line-height:1.2;color:var(--link, #0B50D0);">${esc(str)}</span>`;
    }
    return esc(str);
  }

  /* 인라인 텍스트용 시각 강조 함수 (소제목 및 푸터용) */
  function formatInlineTime(val) {
    if (!val || val === '-') return '-';
    const str = String(val).trim();
    const m = str.match(/^(\d{4}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}\.?)\s*(\d{1,2}:\d{2}(?::\d{2})?)(.*)$/);
    if (m) {
      return `<strong style="font-size:1.1em;color:var(--fg);">${m[2]}</strong> <span style="font-size:0.88em;color:var(--fg2);">(${m[1]})</span>`;
    }
    return esc(str);
  }

  // 세 가지 보고 유형에서 동일한 기관 헤더와 작성자 푸터를 사용한다.
  const authorName = value => String(value ?? '').trim().replace(/^(?:계룡소방서\s*)?현장대응단\s*/, '');
  function phoneDisplay(value) {
    const text = String(value ?? '').trim();
    const digits = text.replace(/\D/g, '');
    return /^010\d{8}$/.test(digits) ? digits.replace(/^(010)(\d{4})(\d{4})$/, '$1-$2-$3') : text;
  }
  function reportHeader(printAction) {
    return `<header class="report-header"><div class="wrap"><b class="report-brand">계룡소방서 <span>현장대응단</span></b><span class="report-badge">현장상황보고</span><button type="button" onclick="${printAction}">인쇄 / PDF</button></div></header>`;
  }
  function reportFooter(d) {
    const author = authorName(d.author) || '-';
    const phone = phoneDisplay(d.phone);
    const dial = phone.replace(/[^0-9+]/g, '');
    const contact = phone ? `<span class="report-phone">전화 ${dial ? `<a href="tel:${esc(dial)}">${esc(phone)}</a>` : esc(phone)}</span>` : '';
    return `<footer class="report-footer"><p class="author-contact">작성자: ${esc(author)} ${contact}</p><p class="report-update">최종 업데이트: ${esc(d.updated || '-')}</p></footer>`;
  }
  // 본문에는 사진을 넣지 않고, 인쇄할 때만 별첨 안내를 표시한다.
  function printPhotoNotice(photos) {
    const count=(photos || []).filter(p=>p && safePhoto(p.src)).length;
    return count ? `<p class="print-photo-notice">※ 현장사진 ${count}장: 별첨 사진대지 참조</p>` : '';
  }
  // 모든 등록 사진을 인쇄 전용 사진대지에 4장씩 순서대로 배치한다.
  function printPhotoPages(photos) {
    const items=(photos || []).filter(p=>p && safePhoto(p.src));
    if(!items.length) return '';
    const total=Math.ceil(items.length/4);
    return Array.from({length:total},(_,page)=>`<section class="print-photo-page" aria-label="현장사진대지 ${page+1}">
      <div class="print-sheet-heading"><h2>현장사진대지</h2><span>${page+1} / ${total} · 총 ${items.length}장</span></div>
      <div class="print-photo-grid">${items.slice(page*4,page*4+4).map((p,i)=>`<figure class="print-sheet-photo"><img src="${esc(p.src)}" alt="${esc(p.caption || '현장사진 '+(page*4+i+1))}"><figcaption><b>사진 ${String(page*4+i+1).padStart(2,'0')}</b>${p.caption?' · '+esc(p.caption):''}</figcaption></figure>`).join('')}</div>
    </section>`).join('');
  }
  const chromeCss = `
/* 지원출동 원본 헤더/푸터 기반 공통 스타일 */
/* V2.5: 인쇄 본문에는 사진 안내만, 사진은 별첨에 출력한다. */
.print-photo-page,.print-photo-notice{display:none!important}
@media print{
 .gallery,.photo-strip,.photo-empty{display:none!important}
 .print-photo-notice{display:block!important;font-size:11px;line-height:1.4;color:#464c53;border:1px solid #cdd1d5;border-radius:4px;margin:4px 0 6px;padding:5px 8px;break-inside:avoid}
 /* 여백과 글자 크기는 인쇄에만 적용한다. 정보량이 많으면 자연스럽게 다음 장으로 이어진다. */
 html,body{background:#fff!important}
 main.wrap{padding:0!important;max-width:none}
 main.wrap .intro{padding:8px 0!important}
 main.wrap .report-title,main.wrap h1{font-size:24px!important;line-height:1.25}
 main.wrap .title-row{gap:10px}
 main.wrap .eyebrow{font-size:9px;margin:0 0 5px}
 main.wrap .stats{margin:6px 0!important;gap:6px!important}
 main.wrap .stats>div,main.wrap .response-times .time-card{padding:6px 9px;box-shadow:none}
 main.wrap .stats small,main.wrap .time-card small{font-size:10px}
 main.wrap .stats strong{margin:3px 0!important;font-size:15px;line-height:1.3}
 main.wrap .time-main{font-size:19px!important;color:#0b50d0!important}
 main.wrap .date-sub{font-size:10px!important;line-height:1.2}
 main.wrap .response-times{margin:6px 0;gap:6px}
 main.wrap .summary-stats .summary-value{font-size:18px!important}
 main.wrap .panel{padding:9px;box-shadow:none;overflow-wrap:anywhere}
 main.wrap .panel h2,main.wrap .panel h3{font-size:15px;line-height:1.3;margin:0 0 7px}
 main.wrap .report-grid{gap:8px}
 main.wrap .crew-highlight-panel{margin:8px 0!important}
 main.wrap .crew-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px;margin-top:6px}
 main.wrap .crew-card{padding:7px;min-width:0}
 main.wrap .crew-card h4{font-size:11px;margin:0 0 3px}
 main.wrap .crew-card p,main.wrap .agency-note p{font-size:12px;line-height:1.35;white-space:pre-wrap}
 main.wrap .agency-note{padding:6px 8px;margin-top:6px}
 main.wrap .agency-note strong{font-size:10px;margin:0 0 3px}
 main.wrap .crew-highlight-panel>div:not(.crew-grid):not(.agency-note){padding:7px!important;margin-top:4px!important}
 main.wrap .crew-highlight-panel>div:not(.crew-grid):not(.agency-note) p{font-size:12px!important;line-height:1.35!important}
 main.wrap dl{font-size:12px;line-height:1.35;grid-template-columns:65px minmax(0,1fr);gap:4px 7px;margin-bottom:4px!important}
 main.wrap dt,main.wrap dd{padding:4px 0}
 main.wrap .panel iframe{height:27mm!important}
 main.wrap .map-links{display:none!important}
 main.wrap .situation{font-size:12px!important;line-height:1.4;margin:0}
 main.wrap .damage-panel{margin-top:8px}
 main.wrap .investigation-grid{gap:5px 10px;grid-template-columns:repeat(3,minmax(0,1fr))}
 main.wrap .investigation-grid>div{padding-bottom:4px;min-width:0}
 main.wrap .investigation-grid small{font-size:10px}
 main.wrap .investigation-grid strong{font-size:12px;line-height:1.35;margin-top:3px!important;white-space:pre-wrap;overflow-wrap:anywhere}
 main.wrap .source-note{font-size:10px;margin:5px 0 0!important}
 main.wrap .panel[style*="margin-bottom"]{margin-bottom:8px!important}
 main.wrap footer.report-footer{padding:6px 0!important}
 main.wrap footer.report-footer p{margin:3px 0 0}

 .print-photo-page{display:block!important;page-break-before:always;break-before:page;page-break-inside:avoid;break-inside:avoid;box-sizing:border-box;width:100%;height:252mm;padding:0;color:#131416;background:#fff}
 .print-sheet-heading{display:flex;align-items:baseline;justify-content:space-between;gap:4mm;border-bottom:1px solid #cdd1d5;padding-bottom:3mm;margin-bottom:5mm}
 .print-sheet-heading h2{font-size:16pt;line-height:1.3;margin:0;color:#131416}
 .print-sheet-heading span{font-size:10pt;color:#464c53;white-space:nowrap}
 .print-photo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,113mm);gap:5mm}
 .print-sheet-photo{margin:0;min-width:0;min-height:0;border:1px solid #cdd1d5;border-radius:2mm;padding:3mm;display:flex;flex-direction:column;gap:2mm;overflow:hidden;break-inside:avoid;page-break-inside:avoid}
 .print-sheet-photo img{display:block;width:100%;height:0;flex:1 1 0;min-height:0;object-fit:contain;object-position:center}
 .print-sheet-photo figcaption{flex:0 0 auto;max-height:22mm;overflow:hidden;overflow-wrap:anywhere;white-space:pre-wrap;font-size:10pt;line-height:1.35;color:#131416}
 .print-sheet-photo figcaption b{color:#0b50d0}
}

header.report-header{background:#052b57;color:#fff;border-bottom:1px solid #032041;font-family:'Pretendard GOV','Pretendard',-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif}
header.report-header .wrap{height:56px;min-height:56px;padding:0 24px;display:flex;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:16px;max-width:1248px;margin:auto}
header.report-header .report-brand{font-size:17px;font-weight:700;line-height:1.4;margin:0;white-space:nowrap}
header.report-header .report-brand span{display:inline;font-weight:400;color:#d6e0eb;margin-left:8px;font-size:inherit}
header.report-header .report-badge{display:inline-block;white-space:nowrap;font-size:12px;font-weight:600;line-height:1.5;margin:0 auto 0 0;padding:3px 10px;border-radius:12px;background:rgba(255,255,255,.18);color:#fff}
header.report-header button{flex-shrink:0;white-space:nowrap;font-size:15px;min-height:44px;height:auto;padding:0 18px;border:1px solid #cdd1d5;border-radius:6px;background:#fff;color:#131416;line-height:1.55}
footer.report-footer{background:none;color:#6d7882;border-radius:0;border:none;margin:0;padding:24px 0 32px;font-size:13px;line-height:1.55;font-family:'Pretendard GOV','Pretendard',-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;break-inside:avoid}
footer.report-footer p{margin:6px 0 0}
footer.report-footer .author-contact{font-size:15px;color:#464c53;display:flex;align-items:baseline;gap:4px 12px;flex-wrap:wrap}
footer.report-footer .report-phone{display:inline-block;margin:0;color:#6d7882;white-space:nowrap}
footer.report-footer a{color:#0b50d0;text-decoration:underline;font-variant-numeric:tabular-nums}
footer.report-footer .report-update{font-size:13px;color:#6d7882;font-variant-numeric:tabular-nums}
@media(max-width:900px){header.report-header .wrap{padding:0 20px}}
@media(max-width:520px){header.report-header .wrap{height:auto;min-height:56px;padding:6px 16px;gap:8px}header.report-header .report-brand{font-size:15px}header.report-header .report-brand span{display:block;margin:0;font-size:13px}header.report-header .report-badge{font-size:11px;padding:3px 7px}header.report-header button{font-size:12px;padding:0 9px;min-height:36px}footer.report-footer .author-contact{font-size:14px}}
@media print{header.report-header{background:#fff;color:#111;border-bottom:1px solid #cdd1d5}header.report-header .wrap{height:auto!important;min-height:22px!important;padding:0;gap:0}header.report-header .report-brand{font-size:14px;color:#111}header.report-header .report-brand span{display:inline;color:#6d7882;font-size:inherit;margin-left:8px}header.report-header .report-badge,header.report-header button{display:none!important}footer.report-footer{padding:10px 0;margin:0;background:none;color:#6d7882;font-size:9px}footer.report-footer .author-contact{font-size:10px}footer.report-footer .report-update{font-size:9px}}
`;

  function render(d) {
    const isFalse = d.reportType === 'false_alarm';
    const e = key => esc(d[key] || '-');
    const photos = (d.photos || []).filter(p => safePhoto(p.src));

    const pair = (label, key) => `<dt>${label}</dt><dd>${e(key)}</dd>`;
    
    /* 상황판 카드: 시간 형식이면 시각 강조 포맷 적용 */
    const cell = (label, key) => {
      const val = d[key];
      const isTimeVal = typeof val === 'string' && /\d{1,2}:\d{2}/.test(val);
      const content = isTimeVal ? formatDateTime(val) : `<span>${e(key)}</span>`;
      return `<div><small>${label}</small><strong style="display:block;margin-top:6px;">${content}</strong></div>`;
    };

    const headerHtml = reportHeader('FieldReport.printReady()');

    /* 현장 위치 지도 */
    const locationMap = d.address && d.address !== '-' ? `
      <dt>현장 위치</dt>
      <dd style="min-width:0;">
        <iframe title="발생 현장 위치 지도" src="https://maps.google.com/maps?q=${encodeURIComponent(d.address)}&output=embed" width="100%" height="260" style="display:block;border:1px solid var(--border);border-radius:8px;" loading="lazy" allowfullscreen></iframe>
        <div class="map-links" style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:13px;">
          <span style="color:var(--fg2);font-weight:500;">지도 바로가기 :</span>
          <a href="https://map.kakao.com/link/search/${encodeURIComponent(d.address)}" target="_blank" rel="noopener" style="color:var(--link);font-weight:700;text-decoration:none;">카카오맵</a>
          <span style="color:var(--border);">·</span>
          <a href="https://map.naver.com/v5/search/${encodeURIComponent(d.address)}" target="_blank" rel="noopener" style="color:var(--link);font-weight:700;text-decoration:none;">네이버 지도</a>
        </div>
      </dd>
    ` : '';

    /* 사진 슬라이더 */
    const galleryHtml = photos.length ? `
      <section class="gallery" id="galleryContainer" aria-label="현장기록사진" style="${isFalse ? 'height:320px;' : ''}">
        <img id="scene" src="${esc(photos[0].src)}" alt="${esc(photos[0].caption)}">
        <div class="photo-shade"></div>
        <div class="photo-caption" style="${isFalse ? 'bottom:14px;left:14px;' : ''}">
          <span style="${isFalse ? 'font-size:12px;' : ''}">현장기록사진 <b id="photoCount">01 / ${String(photos.length).padStart(2, '0')}</b></span>
          <p id="caption" style="${isFalse ? 'font-size:14px;margin:4px 0 0;' : ''}">${esc(photos[0].caption)}</p>
        </div>
        <div class="photo-controls" style="${isFalse ? 'bottom:10px;right:10px;' : ''}">
          <button id="prev" title="이전" style="${isFalse ? 'min-width:38px;height:38px;' : ''}">◀</button>
          <button id="pause" title="정지/재생" style="${isFalse ? 'min-width:38px;height:38px;' : ''}">⏸</button>
          <button id="next" title="다음" style="${isFalse ? 'min-width:38px;height:38px;' : ''}">▶</button>
        </div>
      </section>
    ` : (isFalse ? '' : '<section class="panel photo-empty">현장사진 등록 전</section>');

    const footerHtml = reportFooter(d);

    /* 1. 오인출동 보고서 */
    if (isFalse) {
      return `
        <a class="skip-link" href="#main">본문 바로가기</a>
        ${headerHtml}
        <main class="wrap" id="main" style="padding-top:12px;">
          <div class="intro" style="padding:16px 0;">
            <p class="eyebrow">오인출동 상황기록 · ${formatInlineTime(d.dispatch)}</p>
            <div class="title-row" style="margin-top:6px;">
              <h2 class="report-title" style="font-size:28px;">${e('title')}</h2>
              <div class="complete" style="padding:6px 14px;min-width:60px;background:#2E7D32;color:#fff;display:inline-flex;align-items:center;justify-content:center;">
                <strong style="font-size:15px;line-height:1.2;">${e('status')}</strong>
              </div>
            </div>
          </div>

          <section class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0 24px;">
            ${cell('출동 지령', 'dispatch')}
            ${cell('현재 상태', 'status')}
          </section>

          ${galleryHtml}${printPhotoNotice(photos)}

          <section class="panel crew-highlight-panel" style="margin:20px 0 24px;">
            <p class="eyebrow">01 · 출동대 현황</p>
            <h3>현장 출동대 및 인력</h3>
            <div style="background:var(--muted);border:1px solid var(--border);border-radius:8px;padding:14px 18px;margin-top:10px;">
              <p style="margin:0;font-size:15px;line-height:1.6;white-space:pre-wrap;">${e('crew_single')}</p>
            </div>
          </section>

          <section class="panel" style="margin-bottom:24px;">
            <p class="eyebrow">02 · 대상 및 현장상황</p>
            <h3>출동 개요 및 상황</h3>
            <dl style="margin-bottom:16px;">
              ${pair('발생장소', 'address')}
              ${locationMap}
              ${pair('대상 및 상세정보', 'target_vehicle')}
            </dl>
            <div style="border-top:1px solid var(--rule);padding-top:12px;">
              <small style="display:block;font-size:13px;color:var(--fg2);margin-bottom:4px;font-weight:600;">현장상황 및 조치결과</small>
              <p class="situation" style="white-space:pre-wrap;font-size:15px;margin:0;">${e('situation')}</p>
            </div>
          </section>
          ${footerHtml}
          ${printPhotoPages(photos)}
        </main>
      `;
    }

    /* 2. 일반 화재 보고서 */
    return `
      <a class="skip-link" href="#main">본문 바로가기</a>
      ${headerHtml}
      <main class="wrap" id="main">
        <div class="intro">
          <p class="eyebrow">화재조사 현장기록</p>
          <div class="title-row">
            <h2 class="report-title">${e('title')}<br><span>초기 현장상황보고.</span></h2>
            <div class="complete ongoing" style="padding:8px 16px;min-width:80px;display:inline-flex;align-items:center;justify-content:center;">
              <strong style="font-size:20px;line-height:1.2;">${e('status')}</strong>
            </div>
          </div>
        </div>

        <section class="stats" aria-label="출동 시각 현황" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;width:100%;min-width:0;margin:24px 0;">
          ${cell('출동 지령', 'dispatch')}
          ${cell('선착대 도착', 'arrival')}
        </section>

        ${galleryHtml}${printPhotoNotice(photos)}

        <section class="stats" aria-label="화재 진압 시각 현황" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;width:100%;min-width:0;margin:16px 0 24px;">
          ${cell('초진 시각', 'knockdown')}
          ${cell('완진 시각', 'out')}
        </section>

        <section class="panel crew-highlight-panel" aria-label="출동대 현황">
          <p class="eyebrow">01 · 출동대 현황</p>
          <h3>현장 출동대 및 인력</h3>
          <div class="crew-grid">
            <div class="crew-card"><h4>선착대</h4><p>${e('first_crew')}</p></div>
            <div class="crew-card"><h4>추가출동대</h4><p>${e('extra_crew')}</p></div>
            <div class="crew-card"><h4>타서 지원출동</h4><p>${e('support_crew')}</p></div>
          </div>
          ${d.agency && d.agency !== '확인 중' ? `
            <div class="agency-note">
              <strong>유관기관 공동대응</strong>
              <p>${e('agency')}</p>
            </div>
          ` : ''}
        </section>

        <div class="report-grid">
          <section class="panel">
            <p class="eyebrow">02 · 대상 상세정보</p>
            <h3>화재 대상</h3>
            <dl>
              ${pair('발생장소', 'address')}
              ${locationMap}
              ${pair('대상 및 상세정보', 'target_vehicle')}
            </dl>
          </section>
          <section class="panel">
            <p class="eyebrow">03 · 현장 확인</p>
            <h3>초기 현장상황</h3>
            <p class="situation" style="white-space:pre-wrap">${e('situation')}</p>
          </section>
        </div>

        <section class="panel damage-panel">
          <p class="eyebrow">피해 및 조사</p>
          <h3>피해 및 조사현황</h3>
          <div class="investigation-grid">
            ${cell('인명피해', 'injury')}
            ${cell('대상 피해', 'damage')}
            ${cell('재산피해액', 'loss')}
            ${cell('발화지점', 'origin')}
            ${cell('화재원인', 'cause')}
          </div>
          <p class="source-note" style="margin-top:12px;">현장 확인 및 조사 진행에 따라 보완 예정.</p>
        </section>

        ${photos.length > 1 ? `
          <section class="photo-strip">
            ${photos.slice(1).map(p => `
              <figure>
                <img src="${esc(p.src)}" alt="${esc(p.caption)}">
                <figcaption>${esc(p.caption)}</figcaption>
              </figure>
            `).join('')}
          </section>
        ` : ''}
        ${footerHtml}
          ${printPhotoPages(photos)}
      </main>
    `;
  }

  let activeTimer = null;

  function mount(d) {
    if (activeTimer) {
      clearInterval(activeTimer);
      activeTimer = null;
    }

    document.title = (d.title || '현장상황보고') + ' | 계룡소방서';
    document.getElementById('report').innerHTML = render(d);

    const photos = (d.photos || []).filter(p => safePhoto(p.src));
    if (!photos.length) return;

    let i = 0;
    let isPlaying = true;

    function show(n) {
      i = (n + photos.length) % photos.length;
      const scene = document.getElementById('scene');
      const caption = document.getElementById('caption');
      const photoCount = document.getElementById('photoCount');

      if (scene) { scene.src = photos[i].src; scene.alt = photos[i].caption; }
      if (caption) caption.textContent = photos[i].caption;
      if (photoCount) photoCount.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(photos.length).padStart(2, '0');
    }

    function stopAuto() {
      if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
    }

    function startAuto() {
      stopAuto();
      if (photos.length > 1) activeTimer = setInterval(() => show(i + 1), 4000);
    }

    const prevBtn = document.getElementById('prev');
    const nextBtn = document.getElementById('next');
    const pauseBtn = document.getElementById('pause');
    const galleryContainer = document.getElementById('galleryContainer');

    if (prevBtn) prevBtn.onclick = () => { show(i - 1); if (isPlaying) startAuto(); };
    if (nextBtn) nextBtn.onclick = () => { show(i + 1); if (isPlaying) startAuto(); };
    if (pauseBtn) {
      pauseBtn.onclick = () => {
        isPlaying = !isPlaying;
        pauseBtn.textContent = isPlaying ? '⏸' : '▶';
        pauseBtn.title = isPlaying ? '자동 재생 일시정지' : '자동 재생 시작';
        if (isPlaying) startAuto(); else stopAuto();
      };
    }
    if (galleryContainer) {
      galleryContainer.onmouseenter = () => { if (isPlaying) stopAuto(); };
      galleryContainer.onmouseleave = () => { if (isPlaying) startAuto(); };
    }

    window.addEventListener("beforeprint", stopAuto, {once:true});
    startAuto();
  }

  async function printReady(){await Promise.all(Array.from(document.images).map(im=>im.decode().catch(()=>{})));window.print();}
  return { render, mount, safePhoto, printReady, reportHeader, reportFooter, chromeCss, authorName, phoneDisplay, formatDateTime, formatInlineTime, printPhotoPages, printPhotoNotice };
})();
