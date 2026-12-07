import { getOccupiedMap } from '../domain/scheduler.js';

export function renderFloorTab(ctx) {
  const { state, reservations, config, onSelectEmptyTable, onOpenDetail } = ctx;

  document.getElementById('floorDatePicker').value = state.floorDate;
  const sel = document.getElementById('floorTimeSelect');
  const allTimes = [...config.lunch_times, ...config.dinner_times];
  if (sel.options.length !== allTimes.length) {
    sel.innerHTML = '';
    allTimes.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      sel.appendChild(opt);
    });
  }
  sel.value = state.floorTime;

  const occupiedMap = getOccupiedMap(reservations, state.floorDate, state.floorTime, config.slot_duration_min);
  const occCount = Object.keys(occupiedMap).length;
  const freeTables = config.tables.filter((t) => !occupiedMap[t.id]);
  const freeSeats = freeTables.reduce((s, t) => s + t.capacity, 0);

  document.getElementById('floorSummaryBadge').textContent =
    `빈 ${config.tables.length - occCount} / 사용 ${occCount} · 잔여 ${freeSeats}석`;

  const grid = document.getElementById('floorMapGrid');
  grid.innerHTML = '';

  config.tables.forEach((t) => {
    const res = occupiedMap[t.id];
    const card = document.createElement('div');
    card.className =
      'floor-card' +
      (t.is_special ? ' special' : '') +
      (res ? ' occupied ' + res.status : '');

    if (res) {
      const total = res.adults + res.kids;
      const isNoshowWarn = (res.memo_tags || []).includes('노쇼 주의');
      card.innerHTML = `
        <div class="fc-top">
          <span class="fc-num">${t.id}번</span>
          <span class="fc-cap">${t.capacity}인석</span>
        </div>
        <div>
          <div class="fc-body">${res.guest_name} (${total}명) ${isNoshowWarn ? '🚨' : ''}</div>
          <div class="fc-sub">${res.time} · ${(res.menu_types || []).join('/')}</div>
          <div class="fc-sub">${res.status === 'visited' ? '방문완료' : '예약중'}${
            res.table_ids.length > 1 ? ' · 합석' : ''
          }</div>
        </div>
      `;
      card.onclick = () => onOpenDetail(res.id);
    } else {
      card.innerHTML = `
        <div class="fc-top">
          <span class="fc-num">${t.id}번</span>
          <span class="fc-cap">${t.capacity}인석</span>
        </div>
        <div class="fc-empty">+ 빈 테이블 예약</div>
      `;
      card.onclick = () => onSelectEmptyTable(t.id);
    }
    grid.appendChild(card);
  });
}
