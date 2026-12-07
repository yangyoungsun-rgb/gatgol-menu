import {
  DOW_KR,
  formatDate,
  addDays,
  isActiveStatus,
  isClosedDate,
  isBreakTimeSlot,
  getOccupiedMap,
  getAvailabilityInfo,
} from '../domain/scheduler.js';

export function reconcileSelectedTables(state, reservations, config) {
  const occupiedMap = getOccupiedMap(reservations, state.date, state.time, config.slot_duration_min);
  state.selectedTables = state.selectedTables.filter((id) => !occupiedMap[id]);
}

export function renderInputTab(ctx) {
  const { state, reservations, config, onChange } = ctx;
  const totalGuests = state.adults + state.kids;

  document.getElementById('valAdults').textContent = state.adults;
  document.getElementById('valKids').textContent = state.kids;
  document.getElementById('guestSummaryText').textContent =
    `총 ${totalGuests}명 (성인 ${state.adults}${state.kids > 0 ? ' · 유아 ' + state.kids : ''})`;

  document.querySelectorAll('#tab-input .menu-btn').forEach((btn) => {
    btn.classList.toggle('active', state.menus.includes(btn.dataset.menu));
  });

  // 1) 날짜 스트립 (14일)
  const strip = document.getElementById('dateStrip');
  strip.innerHTML = '';
  const today = new Date();
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, i);
    const dStr = formatDate(d);
    const dow = d.getDay();
    const closed = isClosedDate(dStr, config);
    const cnt = reservations.filter((r) => r.date === dStr && isActiveStatus(r.status)).length;

    const btn = document.createElement('button');
    btn.className =
      'date-chip' +
      (dow === 0 ? ' sun' : dow === 6 ? ' sat' : '') +
      (closed ? ' closed' : '') +
      (state.date === dStr ? ' selected' : '');

    const label = i === 0 ? '오늘' : i === 1 ? '내일' : DOW_KR[dow];
    btn.innerHTML = `
      <span class="dc-dow">${label}</span>
      <span class="dc-day">${d.getDate()}</span>
      <span class="dc-cnt">${closed ? '휴무' : cnt > 0 ? cnt + '팀' : ''}</span>
    `;
    btn.onclick = () => {
      state.date = dStr;
      document.getElementById('inputDatePicker').value = dStr;
      reconcileSelectedTables(state, reservations, config);
      onChange();
    };
    strip.appendChild(btn);
  }
  document.getElementById('inputDatePicker').value = state.date;

  // 2) 실시간 가능 여부 배너
  const info = getAvailabilityInfo(reservations, config, state.date, state.time, totalGuests);
  const banner = document.getElementById('availabilityBanner');
  const submitBtn = document.getElementById('submitReservationBtn');
  const closedDay = isClosedDate(state.date, config);
  const breakSlot = isBreakTimeSlot(state.time, config);

  if (totalGuests <= 0) {
    banner.className = 'preview-banner warn';
    banner.innerHTML = '<span>⚠️ 인원수를 1명 이상 선택해 주세요.</span>';
    submitBtn.disabled = true;
  } else if (closedDay) {
    banner.className = 'preview-banner warn';
    banner.innerHTML = `<span>🚫 ${state.date}은(는) 정기 휴무일입니다. (확인 후 등록 가능)</span>`;
    submitBtn.disabled = !info.canSeat;
  } else if (breakSlot) {
    banner.className = 'preview-banner warn';
    banner.innerHTML = `<span>⏸️ ${state.time}은(는) 브레이크타임(${config.break_time.start}~${config.break_time.end})입니다.</span>`;
    submitBtn.disabled = true;
  } else if (!info.canSeat) {
    banner.className = 'preview-banner full';
    banner.innerHTML = `<span>🚫 ${state.time} · ${totalGuests}명 예약 불가 (잔여 ${info.freeCount}테이블 / ${info.freeSeats}석)</span>`;
    submitBtn.disabled = true;
  } else if (!info.singleFit && totalGuests >= 5) {
    banner.className = 'preview-banner warn';
    banner.innerHTML = `<span>🪑 ${state.time} · ${totalGuests}명 합석 가능 (빈 ${info.freeCount}테이블 · ${info.freeSeats}석)</span>`;
    submitBtn.disabled = false;
  } else {
    const rec8 = totalGuests >= 5 && totalGuests <= 6 && !info.occupiedMap[8] ? ' · 8번(6인석) 추천' : '';
    banner.className = 'preview-banner ok';
    banner.innerHTML = `<span>✅ ${state.time} · ${totalGuests}명 예약 가능 (빈 ${info.freeCount}테이블${rec8})</span>`;
    submitBtn.disabled = false;
  }

  // 3) 시간 그리드 (점심 / 저녁)
  const buildTimeGrid = (containerId, times) => {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    times.forEach((t) => {
      const tInfo = getAvailabilityInfo(reservations, config, state.date, t, totalGuests);
      const isBreak = isBreakTimeSlot(t, config);
      const teamCount = reservations.filter(
        (r) => r.date === state.date && r.time === t && isActiveStatus(r.status)
      ).length;

      const btn = document.createElement('button');
      let cls = 'time-btn';
      if (isBreak) cls += ' closed-slot';
      else if (!tInfo.canSeat) cls += ' full';
      else if (tInfo.freeCount <= 3) cls += ' low';
      if (state.time === t) cls += ' selected';
      btn.className = cls;

      btn.innerHTML = `
        <span class="tb-time">${t}</span>
        <span class="tb-meta">${isBreak ? '브레이크' : tInfo.canSeat ? '빈 ' + tInfo.freeCount : '만석'}</span>
        <span class="tb-teams">${isBreak ? '휴게시간' : teamCount > 0 ? '예약 ' + teamCount + '팀' : '여유'}</span>
      `;
      if (!isBreak) {
        btn.onclick = () => {
          state.time = t;
          reconcileSelectedTables(state, reservations, config);
          onChange();
        };
      }
      el.appendChild(btn);
    });
  };
  buildTimeGrid('lunchTimeGrid', config.lunch_times);
  buildTimeGrid('dinnerTimeGrid', config.dinner_times);

  // 4) 테이블 선택 그리드
  const tableGrid = document.getElementById('inputTableGrid');
  tableGrid.innerHTML = '';
  const selectedCap = state.selectedTables.reduce((sum, id) => {
    const tbl = config.tables.find((t) => t.id === id);
    return sum + (tbl ? tbl.capacity : 0);
  }, 0);

  const hintEl = document.getElementById('tableSelectionHint');
  if (state.selectedTables.length === 0) {
    hintEl.innerHTML = `테이블을 직접 선택하거나 <b>자동 배정</b>을 누르세요 (필요 좌석: ${totalGuests}명)`;
  } else {
    const enough = selectedCap >= totalGuests;
    hintEl.innerHTML = `선택: <b>${state.selectedTables.map((id) => id + '번').join(', ')}</b> (총 ${selectedCap}석 / ${totalGuests}명) ${
      enough ? '✅ 수용 가능' : '⚠️ 좌석 부족 (테이블 추가 선택)'
    }`;
  }

  config.tables.forEach((t) => {
    const occ = info.occupiedMap[t.id];
    const isSel = state.selectedTables.includes(t.id);
    const showRecommend = t.id === 8 && !occ && totalGuests >= 5 && totalGuests <= 6;

    const btn = document.createElement('button');
    btn.className =
      'table-btn' +
      (t.is_special ? ' special' : '') +
      (occ ? ' occupied' : '') +
      (isSel ? ' selected' : '');

    btn.innerHTML = `
      ${showRecommend ? '<span class="recommend-badge">추천</span>' : ''}
      <span class="t-num">${t.id}번</span>
      <span class="t-cap">${t.capacity}인석</span>
      <span class="t-status">${occ ? occ.time + ' ' + occ.guest_name : isSel ? '선택됨' : '빈 자리'}</span>
    `;

    if (!occ) {
      btn.onclick = () => {
        if (isSel) {
          state.selectedTables = state.selectedTables.filter((id) => id !== t.id);
        } else {
          state.selectedTables = [...state.selectedTables, t.id].sort((a, b) => a - b);
        }
        onChange();
      };
    }
    tableGrid.appendChild(btn);
  });

  // 5) 간편 메모 태그
  const tagContainer = document.getElementById('memoTagContainer');
  tagContainer.innerHTML = '';
  (config.custom_memo_tags || []).forEach((tag) => {
    const active = state.memoTags.includes(tag.label);
    const btn = document.createElement('button');
    btn.className = 'memo-tag' + (tag.danger ? ' danger-tag' : '') + (active ? ' active' : '');
    btn.textContent = (tag.danger ? '🚨 ' : '') + tag.label;
    btn.onclick = () => {
      if (active) state.memoTags = state.memoTags.filter((m) => m !== tag.label);
      else state.memoTags.push(tag.label);
      onChange();
    };
    tagContainer.appendChild(btn);
  });
}
