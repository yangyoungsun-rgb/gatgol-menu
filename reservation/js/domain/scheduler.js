/**
 * 예약 스케줄링, ±120분 중복 체크, 테이블 자동 배정, 브레이크타임/휴무일 검증
 */
export const DOW_KR = ['일', '월', '화', '수', '목', '금', '토'];

export function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(baseDate, offset) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + offset);
  return d;
}

export function timeToMin(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function minToTime(min) {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isActiveStatus(status) {
  return status === 'reserved' || status === 'visited';
}

export function isClosedDate(dateStr, config) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return (config.closed_weekdays || []).includes(dow);
}

export function isBreakTimeSlot(timeStr, config) {
  const bt = config.break_time;
  if (!bt || !bt.enabled) return false;
  const tMin = timeToMin(timeStr);
  return tMin >= timeToMin(bt.start) && tMin < timeToMin(bt.end);
}

export function getOccupiedMap(reservations, dateStr, timeStr, slotDurationMin = 120, excludeId = null) {
  const targetMin = timeToMin(timeStr);
  const map = {};
  reservations.forEach((r) => {
    if (excludeId && r.id === excludeId) return;
    if (r.date !== dateStr || !isActiveStatus(r.status)) return;
    if (Math.abs(r.start_min - targetMin) < slotDurationMin) {
      r.table_ids.forEach((tid) => {
        map[tid] = r;
      });
    }
  });
  return map;
}

export function getAvailabilityInfo(reservations, config, dateStr, timeStr, totalGuests, excludeId = null) {
  const occupiedMap = getOccupiedMap(reservations, dateStr, timeStr, config.slot_duration_min, excludeId);
  const freeTables = config.tables.filter((t) => !occupiedMap[t.id]);
  const freeSeats = freeTables.reduce((sum, t) => sum + t.capacity, 0);
  const canSeat = freeSeats >= totalGuests && totalGuests > 0;
  const singleFit = freeTables.some((t) => t.capacity >= totalGuests);
  return {
    occupiedMap,
    freeTables,
    freeCount: freeTables.length,
    freeSeats,
    canSeat,
    singleFit,
  };
}

export function computeAutoAssign(reservations, config, dateStr, timeStr, totalGuests, excludeId = null) {
  const { freeTables, freeSeats } = getAvailabilityInfo(reservations, config, dateStr, timeStr, totalGuests, excludeId);
  if (totalGuests <= 0 || freeSeats < totalGuests) return [];

  // 1~4명: 4인석 우선 (8번 6인석 보존)
  if (totalGuests <= 4) {
    const fourSeat = freeTables.find((t) => !t.is_special);
    if (fourSeat) return [fourSeat.id];
    return [freeTables[0].id];
  }

  // 5~6명: 8번 6인석 최우선, 없으면 4인석 2개 합석
  if (totalGuests <= 6) {
    const table8 = freeTables.find((t) => t.id === 8);
    if (table8) return [8];
    if (freeTables.length >= 2) return [freeTables[0].id, freeTables[1].id];
    return [];
  }

  // 7명 이상: 8번(6석) 우선 활용 후 4인석 추가
  const chosen = [];
  let remaining = totalGuests;
  const sorted = [...freeTables].sort((a, b) => b.capacity - a.capacity || a.id - b.id);
  for (const t of sorted) {
    if (remaining <= 0) break;
    chosen.push(t.id);
    remaining -= t.capacity;
  }
  return remaining <= 0 ? chosen.sort((a, b) => a - b) : [];
}
