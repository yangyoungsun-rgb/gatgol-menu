import {
  DOW_KR,
  minToTime,
  getOccupiedMap,
  computeAutoAssign,
  isBreakTimeSlot,
} from '../domain/scheduler.js';
import { buildGoogleCalendarUrl } from '../domain/calendar-export.js';

export function openSheet(id) {
  document.getElementById(id).classList.add('open');
}

export function closeSheet(id) {
  document.getElementById(id).classList.remove('open');
}

export function renderGuestHistoryModal(customers, filter, onSelectGuest) {
  const q = filter.trim().toLowerCase();
  const items = customers.filter(
    (g) => !q || g.name.toLowerCase().includes(q) || g.phone.includes(q)
  );

  const container = document.getElementById('guestHistoryList');
  if (items.length === 0) {
    container.innerHTML =
      '<div style="text-align:center; color:var(--text-sub); padding:20px;">일치하는 기존 손님이 없습니다.</div>';
    return;
  }

  container.innerHTML = items
    .map(
      (g, idx) => `
    <div class="guest-row" data-guest-idx="${idx}">
      <div>
        <div style="font-size:14px; font-weight:800;">
          ${g.name}
          ${
            g.noshow_count > 0 || g.default_memo_tags.includes('노쇼 주의')
              ? '<span class="pill red" style="margin-left:4px;">노쇼 주의</span>'
              : ''
          }
        </div>
        <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">
          ${g.phone || '연락처 없음'} · 방문/이력 ${g.visit_count}회 (노쇼 ${g.noshow_count}회) · 선호 ${(g.preferred_menus || []).join('/')}
        </div>
      </div>
      <span class="btn-small primary">선택</span>
    </div>
  `
    )
    .join('');

  container.onclick = (e) => {
    const row = e.target.closest('.guest-row');
    if (!row) return;
    const g = items[Number(row.dataset.guestIdx)];
    if (g) onSelectGuest(g);
  };
}

export function openDetailModal(r, config, handlers) {
  if (!r) return;
  const total = r.adults + r.kids;
  const tblStr = r.table_ids.map((t) => `${t}번`).join(', ');
  const gcalUrl = buildGoogleCalendarUrl(r, config.slot_duration_min);

  document.getElementById('detailSheetTitle').textContent = `${tblStr} · ${r.guest_name} (${r.time})`;
  const body = document.getElementById('detailSheetBody');
  body.innerHTML = `
    <div style="font-size:13.5px; line-height:1.7; margin-bottom:14px;">
      <div><b>일시:</b> ${r.date} ${r.time} ~ ${minToTime(r.start_min + config.slot_duration_min)}</div>
      <div><b>인원:</b> 총 ${total}명 (성인 ${r.adults} / 유아 ${r.kids})</div>
      <div><b>메뉴:</b> ${(r.menu_types || []).join(', ')}</div>
      ${r.guest_phone ? `<div><b>연락처:</b> ${r.guest_phone}</div>` : ''}
      ${r.memo_tags?.length ? `<div><b>태그:</b> ${r.memo_tags.join(', ')}</div>` : ''}
      ${r.memo_text ? `<div><b>메모:</b> ${r.memo_text}</div>` : ''}
    </div>
    <div class="res-actions" style="border-top:none; padding-top:0;">
      <button class="act-btn ${r.status === 'reserved' ? 'active-reserved' : ''}" data-action="status" data-status="reserved">예약중</button>
      <button class="act-btn ${r.status === 'visited' ? 'active-visited' : ''}" data-action="status" data-status="visited">방문완료</button>
      <button class="act-btn ${r.status === 'noshow' ? 'active-noshow' : ''}" data-action="status" data-status="noshow">노쇼</button>
      <button class="act-btn" data-action="edit">✏️ 수정</button>
      <a class="act-btn" style="text-decoration:none;" href="${gcalUrl}" target="_blank" rel="noopener">📅 구글캘린더</a>
      <button class="act-btn" data-action="ics">.ics</button>
      <button class="act-btn danger" data-action="delete">삭제</button>
    </div>
  `;

  body.onclick = (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, status } = btn.dataset;
    if (action === 'status') handlers.onUpdateStatus(r.id, status);
    else if (action === 'edit') {
      closeSheet('detailSheet');
      handlers.onEdit(r.id);
    } else if (action === 'ics') handlers.onDownloadIcs(r.id);
    else if (action === 'delete') handlers.onDelete(r.id);
  };

  openSheet('detailSheet');
}

export function openEditModal(r, reservations, config, { onSave, showToast }) {
  if (!r) return;
  const draft = {
    id: r.id,
    date: r.date,
    time: r.time,
    adults: r.adults,
    kids: r.kids,
    menu_types: [...(r.menu_types || ['생고기'])],
    table_ids: [...r.table_ids],
    guest_name: r.guest_name,
    guest_phone: r.guest_phone || '',
    memo_tags: [...(r.memo_tags || [])],
    memo_text: r.memo_text || '',
  };

  const allTimes = [...config.lunch_times, ...config.dinner_times];
  const body = document.getElementById('editSheetBody');

  function renderEditForm() {
    const occMap = getOccupiedMap(reservations, draft.date, draft.time, config.slot_duration_min, draft.id);
    // 점유된 테이블이 선택 목록에 있으면 자동 제거
    draft.table_ids = draft.table_ids.filter((tid) => !occMap[tid]);
    const total = draft.adults + draft.kids;

    body.innerHTML = `
      <div class="form-group">
        <label class="form-label">일시</label>
        <div class="input-row" style="margin-bottom:0;">
          <input type="date" id="editDateInput" class="text-input" value="${draft.date}" />
          <select id="editTimeSelect" class="text-input">
            ${allTimes
              .map(
                (t) =>
                  `<option value="${t}" ${draft.time === t ? 'selected' : ''} ${
                    isBreakTimeSlot(t, config) ? 'disabled' : ''
                  }>${t}${isBreakTimeSlot(t, config) ? ' (브레이크)' : ''}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">인원 (총 ${total}명)</label>
        <div class="stepper-grid">
          <div class="stepper-box">
            <div class="stepper-label"><span>성인</span></div>
            <div class="stepper-controls">
              <button type="button" class="step-btn" data-edit-step="adults:-1">−</button>
              <span class="step-val">${draft.adults}</span>
              <button type="button" class="step-btn" data-edit-step="adults:1">+</button>
            </div>
          </div>
          <div class="stepper-box">
            <div class="stepper-label"><span>유아</span></div>
            <div class="stepper-controls">
              <button type="button" class="step-btn" data-edit-step="kids:-1">−</button>
              <span class="step-val">${draft.kids}</span>
              <button type="button" class="step-btn" data-edit-step="kids:1">+</button>
            </div>
          </div>
        </div>
      </div>

      <div class="form-group">
        <div class="section-head" style="margin-bottom:6px;">
          <label class="form-label" style="margin-bottom:0;">테이블 (${draft.table_ids.map((id) => id + '번').join(', ') || '미선택'})</label>
          <button type="button" class="btn-small primary" id="editAutoAssignBtn">✨ 자동 배정</button>
        </div>
        <div class="table-grid">
          ${config.tables
            .map((t) => {
              const occ = occMap[t.id];
              const isSel = draft.table_ids.includes(t.id);
              return `
                <button type="button" class="table-btn ${t.is_special ? 'special' : ''} ${
                occ ? 'occupied' : ''
              } ${isSel ? 'selected' : ''}" data-edit-table="${t.id}" ${occ ? 'disabled' : ''}>
                  <span class="t-num">${t.id}번</span>
                  <span class="t-cap">${t.capacity}인</span>
                  <span class="t-status">${occ ? occ.time + ' ' + occ.guest_name : isSel ? '선택됨' : '빈 자리'}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">메뉴 구분</label>
        <div class="menu-grid">
          <button type="button" class="menu-btn ${draft.menu_types.includes('생고기') ? 'active' : ''}" data-edit-menu="생고기">🥩 생고기</button>
          <button type="button" class="menu-btn ${draft.menu_types.includes('양념') ? 'active' : ''}" data-edit-menu="양념">🍖 양념</button>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">예약자 / 연락처</label>
        <div class="input-row">
          <input type="text" id="editGuestName" class="text-input" value="${draft.guest_name}" placeholder="예약자명" />
          <input type="tel" id="editGuestPhone" class="text-input" value="${draft.guest_phone}" placeholder="연락처" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">간편 메모</label>
        <div class="memo-tags">
          ${(config.custom_memo_tags || [])
            .map((tag) => {
              const active = draft.memo_tags.includes(tag.label);
              return `<button type="button" class="memo-tag ${tag.danger ? 'danger-tag' : ''} ${
                active ? 'active' : ''
              }" data-edit-tag="${tag.label}">${tag.danger ? '🚨 ' : ''}${tag.label}</button>`;
            })
            .join('')}
        </div>
        <input type="text" id="editMemoText" class="text-input" style="width:100%;" value="${draft.memo_text}" placeholder="추가 메모" />
      </div>

      <button type="button" class="submit-btn" id="saveEditBtn">수정 내용 저장</button>
    `;

    // 이벤트 연결
    document.getElementById('editDateInput').onchange = (e) => {
      if (!e.target.value) return;
      draft.date = e.target.value;
      renderEditForm();
    };
    document.getElementById('editTimeSelect').onchange = (e) => {
      draft.time = e.target.value;
      renderEditForm();
    };
    document.getElementById('editGuestName').oninput = (e) => {
      draft.guest_name = e.target.value;
    };
    document.getElementById('editGuestPhone').oninput = (e) => {
      draft.guest_phone = e.target.value;
    };
    document.getElementById('editMemoText').oninput = (e) => {
      draft.memo_text = e.target.value;
    };

    body.querySelectorAll('[data-edit-step]').forEach((btn) => {
      btn.onclick = () => {
        const [field, deltaStr] = btn.dataset.editStep.split(':');
        const delta = Number(deltaStr);
        if (field === 'adults') draft.adults = Math.max(0, Math.min(30, draft.adults + delta));
        else draft.kids = Math.max(0, Math.min(20, draft.kids + delta));
        renderEditForm();
      };
    });

    body.querySelectorAll('[data-edit-table]').forEach((btn) => {
      btn.onclick = () => {
        const tid = Number(btn.dataset.editTable);
        if (draft.table_ids.includes(tid)) {
          draft.table_ids = draft.table_ids.filter((id) => id !== tid);
        } else {
          draft.table_ids = [...draft.table_ids, tid].sort((a, b) => a - b);
        }
        renderEditForm();
      };
    });

    document.getElementById('editAutoAssignBtn').onclick = () => {
      const picked = computeAutoAssign(reservations, config, draft.date, draft.time, draft.adults + draft.kids, draft.id);
      if (picked.length === 0) {
        showToast('선택하신 인원을 수용할 빈 테이블이 부족합니다.');
        return;
      }
      draft.table_ids = picked;
      renderEditForm();
    };

    body.querySelectorAll('[data-edit-menu]').forEach((btn) => {
      btn.onclick = () => {
        const m = btn.dataset.editMenu;
        if (draft.menu_types.includes(m)) {
          if (draft.menu_types.length === 1) {
            showToast('최소 1개 메뉴를 선택해 주세요.');
            return;
          }
          draft.menu_types = draft.menu_types.filter((x) => x !== m);
        } else {
          draft.menu_types.push(m);
        }
        renderEditForm();
      };
    });

    body.querySelectorAll('[data-edit-tag]').forEach((btn) => {
      btn.onclick = () => {
        const tag = btn.dataset.editTag;
        if (draft.memo_tags.includes(tag)) {
          draft.memo_tags = draft.memo_tags.filter((t) => t !== tag);
        } else {
          draft.memo_tags.push(tag);
        }
        renderEditForm();
      };
    });

    document.getElementById('saveEditBtn').onclick = () => {
      const totalPeople = draft.adults + draft.kids;
      if (totalPeople <= 0) {
        showToast('인원수를 1명 이상 선택해 주세요.');
        return;
      }
      const name = draft.guest_name.trim();
      if (!name) {
        showToast('예약자명을 입력해 주세요.');
        return;
      }
      let assigned = [...draft.table_ids];
      if (assigned.length === 0) {
        assigned = computeAutoAssign(reservations, config, draft.date, draft.time, totalPeople, draft.id);
        if (assigned.length === 0) {
          showToast('배정 가능한 테이블이 부족합니다.');
          return;
        }
      }
      const latestOcc = getOccupiedMap(reservations, draft.date, draft.time, config.slot_duration_min, draft.id);
      const conflict = assigned.find((tid) => latestOcc[tid]);
      if (conflict) {
        showToast(`${conflict}번 테이블에 이미 다른 예약이 있습니다.`);
        return;
      }

      onSave(draft.id, {
        date: draft.date,
        time: draft.time,
        adults: draft.adults,
        kids: draft.kids,
        menu_types: draft.menu_types,
        table_ids: assigned,
        guest_name: name,
        guest_phone: draft.guest_phone.trim(),
        memo_tags: draft.memo_tags,
        memo_text: draft.memo_text.trim(),
      });
      closeSheet('editSheet');
    };
  }

  renderEditForm();
  openSheet('editSheet');
}

export function openSettingsModal(config, { onSave, showToast }) {
  const draft = structuredClone(config);
  const body = document.getElementById('settingsSheetBody');

  function renderSettings() {
    body.innerHTML = `
      <div class="form-group">
        <label class="form-label">매장 정보 (공통 store_config)</label>
        <div style="font-size:12.5px; color:var(--text-sub); background:var(--gray-soft); padding:10px 12px; border-radius:10px; line-height:1.6;">
          <div><b>${draft.store_info.name}</b></div>
          <div>${draft.store_info.address} · ${draft.store_info.phone}</div>
        </div>
      </div>

      <div class="form-group">
        <div class="section-head" style="margin-bottom:6px;">
          <label class="form-label" style="margin-bottom:0;">브레이크타임 설정</label>
          <label style="font-size:12.5px; font-weight:700; display:flex; align-items:center; gap:5px; cursor:pointer;">
            <input type="checkbox" id="cfgBreakEnabled" ${draft.break_time.enabled ? 'checked' : ''} />
            사용함
          </label>
        </div>
        <div class="input-row" style="margin-bottom:0;">
          <input type="time" id="cfgBreakStart" class="text-input" value="${draft.break_time.start}" ${
            draft.break_time.enabled ? '' : 'disabled'
          } />
          <span style="align-self:center; font-weight:700;">~</span>
          <input type="time" id="cfgBreakEnd" class="text-input" value="${draft.break_time.end}" ${
            draft.break_time.enabled ? '' : 'disabled'
          } />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">정기 휴무일 (요일 선택)</label>
        <div class="weekday-grid">
          ${DOW_KR.map(
            (label, dow) => `
            <button type="button" class="weekday-btn ${
              (draft.closed_weekdays || []).includes(dow) ? 'active' : ''
            }" data-cfg-dow="${dow}">${label}</button>
          `
          ).join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">간편 메모 태그 관리</label>
        <div class="tag-manage-list">
          ${(draft.custom_memo_tags || [])
            .map(
              (tag, idx) => `
            <span class="tag-chip-del">
              ${tag.danger ? '🚨 ' : ''}${tag.label}
              ${
                tag.system
                  ? ''
                  : `<button type="button" data-del-tag-idx="${idx}" title="삭제">×</button>`
              }
            </span>
          `
            )
            .join('')}
        </div>
        <div class="input-row" style="margin-bottom:0;">
          <input type="text" id="cfgNewTagInput" class="text-input" placeholder="새 메모 태그 입력 (예: 창가 희망)" />
          <button type="button" class="btn-outline" id="cfgAddTagBtn">추가</button>
        </div>
      </div>

      <button type="button" class="submit-btn" id="saveSettingsBtn">설정 저장하기</button>
    `;

    document.getElementById('cfgBreakEnabled').onchange = (e) => {
      draft.break_time.enabled = e.target.checked;
      renderSettings();
    };
    document.getElementById('cfgBreakStart').onchange = (e) => {
      draft.break_time.start = e.target.value;
    };
    document.getElementById('cfgBreakEnd').onchange = (e) => {
      draft.break_time.end = e.target.value;
    };

    body.querySelectorAll('[data-cfg-dow]').forEach((btn) => {
      btn.onclick = () => {
        const dow = Number(btn.dataset.cfgDow);
        const list = draft.closed_weekdays || [];
        draft.closed_weekdays = list.includes(dow) ? list.filter((d) => d !== dow) : [...list, dow];
        renderSettings();
      };
    });

    body.querySelectorAll('[data-del-tag-idx]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.delTagIdx);
        draft.custom_memo_tags.splice(idx, 1);
        renderSettings();
      };
    });

    document.getElementById('cfgAddTagBtn').onclick = () => {
      const input = document.getElementById('cfgNewTagInput');
      const val = input.value.trim();
      if (!val) return;
      if (draft.custom_memo_tags.some((t) => t.label === val)) {
        showToast('이미 등록된 태그입니다.');
        return;
      }
      draft.custom_memo_tags.push({ label: val, danger: false, system: false });
      renderSettings();
    };

    document.getElementById('saveSettingsBtn').onclick = () => {
      onSave(draft);
      closeSheet('settingsSheet');
    };
  }

  renderSettings();
  openSheet('settingsSheet');
}
