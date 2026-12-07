import { repository } from './data/repository.js';
import {
  formatDate,
  isActiveStatus,
  getOccupiedMap,
  computeAutoAssign,
} from './domain/scheduler.js';
import { downloadIcsFile } from './domain/calendar-export.js';
import { renderInputTab, reconcileSelectedTables } from './ui/input-tab.js';
import { renderFloorTab } from './ui/floor-tab.js';
import { renderCalendarTab } from './ui/calendar-tab.js';
import {
  openSheet,
  closeSheet,
  renderGuestHistoryModal,
  openDetailModal,
  openEditModal,
  openSettingsModal,
} from './ui/modals.js';

const TODAY_STR = formatDate(new Date());

let config = repository.getStoreConfig();
let reservations = repository.getReservations();

const state = {
  activeTab: 'input',
  date: TODAY_STR,
  time: '18:30',
  adults: 4,
  kids: 0,
  menus: ['생고기'],
  selectedTables: [],
  memoTags: [],
  floorDate: TODAY_STR,
  floorTime: '18:30',
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  calSelectedDate: TODAY_STR,
};

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function updateStatus(id, newStatus) {
  const target = reservations.find((r) => r.id === id);
  if (!target) return;

  if (!isActiveStatus(target.status) && isActiveStatus(newStatus)) {
    const occ = getOccupiedMap(reservations, target.date, target.time, config.slot_duration_min, target.id);
    const conflict = target.table_ids.find((tid) => occ[tid]);
    if (conflict) {
      showToast(`${conflict}번 테이블에 이미 다른 예약이 있어 복구할 수 없습니다.`);
      return;
    }
  }

  repository.updateReservation(id, { status: newStatus });
  reservations = repository.getReservations();
  renderAll();
  closeSheet('detailSheet');
  showToast('예약 상태가 변경되었습니다.');
}

function deleteReservation(id) {
  if (!confirm('이 예약을 삭제할까요?')) return;
  repository.deleteReservation(id);
  reservations = repository.getReservations();
  renderAll();
  closeSheet('detailSheet');
  showToast('예약이 삭제되었습니다.');
}

function handleEditReservation(id) {
  const target = reservations.find((r) => r.id === id);
  if (!target) return;
  openEditModal(target, reservations, config, {
    showToast,
    onSave: (resId, patch) => {
      repository.updateReservation(resId, patch);
      reservations = repository.getReservations();
      renderAll();
      showToast('✅ 예약이 수정되었습니다.');
    },
  });
}

function handleDownloadIcs(id) {
  const r = reservations.find((item) => item.id === id);
  if (!r) return;
  downloadIcsFile(r, config.slot_duration_min);
  showToast('.ics 캘린더 파일이 다운로드되었습니다.');
}

function handleOpenDetail(id) {
  const r = reservations.find((item) => item.id === id);
  openDetailModal(r, config, {
    onUpdateStatus: updateStatus,
    onEdit: handleEditReservation,
    onDownloadIcs: handleDownloadIcs,
    onDelete: deleteReservation,
  });
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
  document.getElementById('tab-' + tab).classList.add('active');
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === tab));
  renderAll();
}

function renderAll() {
  renderInputTab({
    state,
    reservations,
    config,
    onChange: renderAll,
  });

  renderFloorTab({
    state,
    reservations,
    config,
    onSelectEmptyTable: (tid) => {
      state.date = state.floorDate;
      state.time = state.floorTime;
      state.selectedTables = [tid];
      switchTab('input');
      showToast(`${tid}번 테이블(${state.floorTime})이 선택되었습니다.`);
    },
    onOpenDetail: handleOpenDetail,
  });

  renderCalendarTab({
    state,
    reservations,
    config,
    onSelectDate: (dStr) => {
      state.calSelectedDate = dStr;
      renderAll();
    },
    onUpdateStatus: updateStatus,
    onEditReservation: handleEditReservation,
    onDownloadIcs: handleDownloadIcs,
    onDeleteReservation: deleteReservation,
  });
}

// =========================================
// 이벤트 바인딩
// =========================================
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.onclick = () => switchTab(btn.dataset.tab);
});

document.querySelectorAll('[data-step]').forEach((btn) => {
  btn.onclick = () => {
    const [field, deltaStr] = btn.dataset.step.split(':');
    const delta = Number(deltaStr);
    if (field === 'adults') state.adults = Math.max(0, Math.min(30, state.adults + delta));
    else state.kids = Math.max(0, Math.min(20, state.kids + delta));
    renderAll();
  };
});

document.querySelectorAll('#tab-input .menu-btn').forEach((btn) => {
  btn.onclick = () => {
    const menu = btn.dataset.menu;
    if (state.menus.includes(menu)) {
      if (state.menus.length === 1) {
        showToast('최소 1개 메뉴를 선택해 주세요.');
        return;
      }
      state.menus = state.menus.filter((m) => m !== menu);
    } else {
      state.menus.push(menu);
    }
    renderAll();
  };
});

document.getElementById('inputDatePicker').onchange = (e) => {
  if (!e.target.value) return;
  state.date = e.target.value;
  reconcileSelectedTables(state, reservations, config);
  renderAll();
};

document.getElementById('floorDatePicker').onchange = (e) => {
  if (!e.target.value) return;
  state.floorDate = e.target.value;
  renderAll();
};

document.getElementById('floorTimeSelect').onchange = (e) => {
  state.floorTime = e.target.value;
  renderAll();
};

document.querySelectorAll('[data-floor-preset]').forEach((btn) => {
  btn.onclick = () => {
    state.floorTime = btn.dataset.floorPreset;
    renderAll();
  };
});

document.getElementById('autoAssignBtn').onclick = () => {
  const total = state.adults + state.kids;
  const picked = computeAutoAssign(reservations, config, state.date, state.time, total);
  if (picked.length === 0) {
    showToast('선택하신 인원을 수용할 빈 테이블이 부족합니다.');
    return;
  }
  state.selectedTables = picked;
  renderAll();
  showToast(`${picked.map((id) => id + '번').join(', ')} 테이블이 자동 배정되었습니다.`);
};

document.getElementById('clearTableBtn').onclick = () => {
  state.selectedTables = [];
  renderAll();
};

document.getElementById('openGuestSheetBtn').onclick = () => {
  document.getElementById('guestSearchInput').value = '';
  const customers = repository.getCustomers();
  renderGuestHistoryModal(customers, '', (g) => {
    document.getElementById('guestNameInput').value = g.name;
    document.getElementById('guestPhoneInput').value = g.phone;
    if (g.preferred_menus?.length) state.menus = [...g.preferred_menus];
    if ((g.noshow_count > 0 || g.default_memo_tags.includes('노쇼 주의')) && !state.memoTags.includes('노쇼 주의')) {
      state.memoTags.push('노쇼 주의');
    }
    closeSheet('guestSheet');
    renderAll();
    showToast(`${g.name}님 정보를 불러왔습니다.`);
  });
  openSheet('guestSheet');
};

document.getElementById('guestSearchInput').oninput = (e) => {
  const customers = repository.getCustomers();
  renderGuestHistoryModal(customers, e.target.value, (g) => {
    document.getElementById('guestNameInput').value = g.name;
    document.getElementById('guestPhoneInput').value = g.phone;
    if (g.preferred_menus?.length) state.menus = [...g.preferred_menus];
    if ((g.noshow_count > 0 || g.default_memo_tags.includes('노쇼 주의')) && !state.memoTags.includes('노쇼 주의')) {
      state.memoTags.push('노쇼 주의');
    }
    closeSheet('guestSheet');
    renderAll();
    showToast(`${g.name}님 정보를 불러왔습니다.`);
  });
};

document.getElementById('prevMonthBtn').onclick = () => {
  state.calMonth -= 1;
  if (state.calMonth < 0) {
    state.calMonth = 11;
    state.calYear -= 1;
  }
  renderAll();
};

document.getElementById('nextMonthBtn').onclick = () => {
  state.calMonth += 1;
  if (state.calMonth > 11) {
    state.calMonth = 0;
    state.calYear += 1;
  }
  renderAll();
};

document.getElementById('openSettingsBtn').onclick = () => {
  openSettingsModal(config, {
    showToast,
    onSave: (nextConfig) => {
      config = repository.saveStoreConfig(nextConfig);
      renderAll();
      showToast('매장 운영 설정이 저장되었습니다.');
    },
  });
};

document.getElementById('resetSampleBtn').onclick = () => {
  if (!confirm('샘플 예약 5건으로 초기화할까요?')) return;
  reservations = repository.resetSamples();
  state.selectedTables = [];
  renderAll();
  showToast('샘플 데이터가 초기화되었습니다.');
};

document.getElementById('submitReservationBtn').onclick = () => {
  const total = state.adults + state.kids;
  if (total <= 0) {
    showToast('인원수를 1명 이상 선택해 주세요.');
    return;
  }
  const name = document.getElementById('guestNameInput').value.trim();
  if (!name) {
    showToast('예약자명을 입력해 주세요.');
    document.getElementById('guestNameInput').focus();
    return;
  }

  let assigned = [...state.selectedTables];
  if (assigned.length === 0) {
    assigned = computeAutoAssign(reservations, config, state.date, state.time, total);
    if (assigned.length === 0) {
      showToast('배정 가능한 테이블이 부족합니다.');
      return;
    }
  }

  const occ = getOccupiedMap(reservations, state.date, state.time, config.slot_duration_min);
  const conflict = assigned.find((id) => occ[id]);
  if (conflict) {
    showToast(`${conflict}번 테이블이 이미 예약되어 있습니다.`);
    return;
  }

  const cap = assigned.reduce((s, id) => {
    const tbl = config.tables.find((t) => t.id === id);
    return s + (tbl ? tbl.capacity : 0);
  }, 0);
  if (cap < total) {
    if (!confirm(`선택한 테이블 정원(${cap}석)보다 인원(${total}명)이 많습니다. 그대로 등록할까요?`)) return;
  }

  repository.createReservation({
    date: state.date,
    time: state.time,
    adults: state.adults,
    kids: state.kids,
    menu_types: [...state.menus],
    table_ids: assigned,
    guest_name: name,
    guest_phone: document.getElementById('guestPhoneInput').value.trim(),
    memo_tags: [...state.memoTags],
    memo_text: document.getElementById('memoTextInput').value.trim(),
    status: 'reserved',
  });

  reservations = repository.getReservations();
  state.selectedTables = [];
  state.memoTags = [];
  state.calSelectedDate = state.date;
  state.floorDate = state.date;
  state.floorTime = state.time;

  document.getElementById('guestNameInput').value = '';
  document.getElementById('guestPhoneInput').value = '';
  document.getElementById('memoTextInput').value = '';

  renderAll();
  showToast(`✅ ${name}님 (${assigned.map((id) => id + '번').join(', ')}) 예약 완료!`);
};

// 모달 닫기 처리
document.querySelectorAll('[data-close-sheet]').forEach((btn) => {
  btn.onclick = () => closeSheet(btn.dataset.closeSheet);
});

['guestSheet', 'detailSheet', 'editSheet', 'settingsSheet'].forEach((id) => {
  document.getElementById(id).addEventListener('click', (e) => {
    if (e.target.id === id) closeSheet(id);
  });
});

// PWA Service Worker 등록
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/reservation/sw.js').catch(() => {});
  });
}

renderAll();
