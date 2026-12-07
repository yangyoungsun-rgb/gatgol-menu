import { isActiveStatus, getOccupiedMap, minToTime } from './scheduler.js';

export function computeDailyStats(reservations, config, dateStr) {
  const dayRes = reservations.filter((r) => r.date === dateStr && isActiveStatus(r.status));
  const totalTeams = dayRes.length;
  const totalAdults = dayRes.reduce((s, r) => s + r.adults, 0);
  const totalKids = dayRes.reduce((s, r) => s + r.kids, 0);
  const rawTeams = dayRes.filter((r) => r.menu_types.includes('생고기')).length;
  const marTeams = dayRes.filter((r) => r.menu_types.includes('양념')).length;

  let closingTime = '-';
  let closingText = '예약 없음';
  if (dayRes.length > 0) {
    const maxStart = Math.max(...dayRes.map((r) => r.start_min));
    closingTime = minToTime(maxStart + config.slot_duration_min);
    closingText = `${closingTime} 예상 (마지막 ${minToTime(maxStart)})`;
  }

  const allTimes = [...config.lunch_times, ...config.dinner_times];
  let peakCount = 0;
  let peakTime = '-';
  allTimes.forEach((t) => {
    const occ = Object.keys(getOccupiedMap(reservations, dateStr, t, config.slot_duration_min)).length;
    if (occ > peakCount) {
      peakCount = occ;
      peakTime = t;
    }
  });
  const peakPct = Math.round((peakCount / config.tables.length) * 100);

  return {
    totalTeams,
    totalAdults,
    totalKids,
    rawTeams,
    marTeams,
    closingTime,
    closingText,
    peakCount,
    peakTime,
    peakPct,
    totalTables: config.tables.length,
  };
}
