import { formatDate, isActiveStatus, isClosedDate, minToTime } from '../domain/scheduler.js';
import { computeDailyStats } from '../domain/stats.js';
import { buildGoogleCalendarUrl } from '../domain/calendar-export.js';

export function renderCalendarTab(ctx) {
  const {
    state,
    reservations,
    config,
    onSelectDate,
    onUpdateStatus,
    onEditReservation,
    onDownloadIcs,
    onDeleteReservation,
  } = ctx;

  const todayStr = formatDate(new Date());

  // 1) 월간 미니 캘린더
  const y = state.calYear;
  const m = state.calMonth;
  document.getElementById('calMonthLabel').textContent = `${y}년 ${m + 1}월`;

  const firstDay = new Date(y, m, 1).getDay();
  const lastDate = new Date(y, m + 1, 0).getDate();
  const calGrid = document.getElementById('calDaysGrid');
  calGrid.innerHTML = '';

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-day empty';
    calGrid.appendChild(empty);
  }

  for (let d = 1; d <= lastDate; d++) {
    const dStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cnt = reservations.filter((r) => r.date === dStr && isActiveStatus(r.status)).length;
    const closed = isClosedDate(dStr, config);

    const cell = document.createElement('div');
    cell.className =
      'cal-day' +
      (dStr === todayStr ? ' today' : '') +
      (closed ? ' closed' : '') +
      (dStr === state.calSelectedDate ? ' selected' : '');
    cell.innerHTML = `<span>${d}</span>${
      cnt > 0 ? `<span class="cal-badge">${cnt}</span>` : closed ? '<span style="font-size:9px;">휴</span>' : ''
    }`;
    cell.onclick = () => onSelectDate(dStr);
    calGrid.appendChild(cell);
  }

  // 2) 일일 요약 대시보드
  const dateStr = state.calSelectedDate;
  const closedBanner = isClosedDate(dateStr, config) ? ' (정기 휴무)' : '';
  document.getElementById('dashDateTitle').textContent = `📊 ${dateStr} 일일 현황${closedBanner}`;
  const st = computeDailyStats(reservations, config, dateStr);

  document.getElementById('dailyDashboard').innerHTML = `
    <div class="dash-item">
      <span class="dash-label">총 예약 팀 / 인원</span>
      <span class="dash-val">${st.totalTeams}팀 · ${st.totalAdults + st.totalKids}명</span>
      <span class="dash-sub">성인 ${st.totalAdults} · 유아 ${st.totalKids}</span>
    </div>
    <div class="dash-item">
      <span class="dash-label">메뉴별 팀 수</span>
      <span class="dash-val">생고기 ${st.rawTeams} · 양념 ${st.marTeams}</span>
      <span class="dash-sub">중복 선택 포함</span>
    </div>
    <div class="dash-item">
      <span class="dash-label">피크 최대 테이블 점유</span>
      <span class="dash-val">${st.peakCount}/${st.totalTables} (${st.peakPct}%)</span>
      <span class="dash-sub">${st.peakCount > 0 ? st.peakTime + ' 기준' : '점유 없음'}</span>
    </div>
    <div class="dash-item">
      <span class="dash-label">예상 영업 마감</span>
      <span class="dash-val" style="font-size:14px;">${st.closingTime}</span>
      <span class="dash-sub">${st.closingText}</span>
    </div>
  `;

  // 3) 시간순 예약 카드
  const list = reservations
    .filter((r) => r.date === dateStr)
    .sort((a, b) => a.start_min - b.start_min);

  document.getElementById('resListCount').textContent = `총 ${list.length}건`;
  const container = document.getElementById('reservationList');

  if (list.length === 0) {
    container.innerHTML =
      '<div class="card" style="text-align:center; color:var(--text-sub); padding:26px 14px;">해당 날짜에 등록된 예약이 없습니다.</div>';
    return;
  }

  container.innerHTML = list
    .map((r) => {
      const total = r.adults + r.kids;
      const tblPills = r.table_ids
        .map((id) => `<span class="pill ${id === 8 ? 'purple' : 'green'}">${id}번${id === 8 ? '(6석)' : ''}</span>`)
        .join('');
      const tagPills = (r.memo_tags || [])
        .map((t) => `<span class="pill ${t === '노쇼 주의' ? 'red' : ''}">${t}</span>`)
        .join('');
      const gcalUrl = buildGoogleCalendarUrl(r, config.slot_duration_min);

      return `
        <div class="res-card ${r.status}" data-res-id="${r.id}">
          <div class="res-top">
            <span class="res-time">${r.time} ~ ${minToTime(r.start_min + config.slot_duration_min)}</span>
            <div class="res-tables">${tblPills}</div>
          </div>
          <div class="res-main">
            <span>${r.guest_name}</span>
            <span class="pill">${total}명 (성${r.adults}${r.kids ? '/유' + r.kids : ''})</span>
            <span class="pill blue">${(r.menu_types || []).join(' + ')}</span>
            ${r.guest_phone ? `<span style="font-size:12px; color:var(--text-sub); font-weight:500;">${r.guest_phone}</span>` : ''}
          </div>
          ${tagPills || r.memo_text ? `<div class="res-memo">${tagPills}<span>${r.memo_text || ''}</span></div>` : ''}
          <div class="res-actions">
            <button class="act-btn ${r.status === 'reserved' ? 'active-reserved' : ''}" data-action="status" data-status="reserved" data-id="${r.id}">예약</button>
            <button class="act-btn ${r.status === 'visited' ? 'active-visited' : ''}" data-action="status" data-status="visited" data-id="${r.id}">방문완료</button>
            <button class="act-btn ${r.status === 'noshow' ? 'active-noshow' : ''}" data-action="status" data-status="noshow" data-id="${r.id}">노쇼</button>
            <button class="act-btn" data-action="edit" data-id="${r.id}">✏️ 수정</button>
            <a class="act-btn" style="text-decoration:none;" href="${gcalUrl}" target="_blank" rel="noopener">📅 구글캘린더</a>
            <button class="act-btn" data-action="ics" data-id="${r.id}">.ics</button>
            <button class="act-btn danger" data-action="delete" data-id="${r.id}">삭제</button>
          </div>
        </div>
      `;
    })
    .join('');

  container.onclick = (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id, status } = btn.dataset;
    if (action === 'status') onUpdateStatus(id, status);
    else if (action === 'edit') onEditReservation(id);
    else if (action === 'ics') onDownloadIcs(id);
    else if (action === 'delete') onDeleteReservation(id);
  };
}
