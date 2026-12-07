import { minToTime } from './scheduler.js';

export function buildGoogleCalendarUrl(r, slotDurationMin = 120) {
  const startDate = r.date.replace(/-/g, '');
  const startHHMM = r.time.replace(':', '') + '00';
  const endHHMM = minToTime(r.start_min + slotDurationMin).replace(':', '') + '00';
  const total = r.adults + r.kids;
  const tblStr = r.table_ids.map((id) => `${id}번`).join(',');
  const prefix = r.status === 'noshow' ? '[노쇼] ' : '';
  const title = `${prefix}[${tblStr}] ${r.guest_name} ${total}명(성${r.adults}${r.kids ? '/유' + r.kids : ''}) · ${r.menu_types.join('/')}`;
  const details = [
    `테이블: ${tblStr}`,
    `인원: 총 ${total}명 (성인 ${r.adults}, 유아 ${r.kids})`,
    `메뉴: ${r.menu_types.join(', ')}`,
    r.guest_phone ? `연락처: ${r.guest_phone}` : '',
    r.memo_tags.length ? `태그: ${r.memo_tags.join(', ')}` : '',
    r.memo_text ? `메모: ${r.memo_text}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${startDate}T${startHHMM}/${startDate}T${endHHMM}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadIcsFile(r, slotDurationMin = 120) {
  const startDate = r.date.replace(/-/g, '');
  const startHHMM = r.time.replace(':', '') + '00';
  const endHHMM = minToTime(r.start_min + slotDurationMin).replace(':', '') + '00';
  const total = r.adults + r.kids;
  const tblStr = r.table_ids.map((t) => `${t}번`).join(',');
  const prefix = r.status === 'noshow' ? '[노쇼] ' : '';
  const summary = `${prefix}[${tblStr}] ${r.guest_name} ${total}명 · ${r.menu_types.join('/')}`;
  const desc = `인원: 성인 ${r.adults}, 유아 ${r.kids}\\n메뉴: ${r.menu_types.join(', ')}\\n메모: ${[...r.memo_tags, r.memo_text].filter(Boolean).join(' / ')}`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GatgolReservation//KR',
    'BEGIN:VEVENT',
    `UID:${r.id}@gatgol-reservation`,
    `DTSTART:${startDate}T${startHHMM}`,
    `DTEND:${startDate}T${endHHMM}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${desc}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `갓골예약_${r.date}_${r.guest_name}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
