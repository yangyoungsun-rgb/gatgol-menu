import { DEFAULT_STORE_CONFIG } from '../../../shared/store-config.js';
import { formatDate, addDays, timeToMin } from '../domain/scheduler.js';

const RESERVATIONS_KEY = 'gatgol_reservations_v1';
const CONFIG_KEY = 'gatgol_store_config_v1';

function createSampleReservations(slotDurationMin = 120) {
  const todayStr = formatDate(new Date());
  const tomorrowStr = formatDate(addDays(new Date(), 1));
  const nowIso = new Date().toISOString();

  const samples = [
    {
      id: 'res-sample-1',
      date: todayStr,
      time: '12:00',
      adults: 4,
      kids: 0,
      menu_types: ['생고기'],
      table_ids: [2],
      guest_name: '박지훈',
      guest_phone: '010-3321-4589',
      memo_tags: ['단골 손님'],
      memo_text: '점심 모임',
      status: 'visited',
    },
    {
      id: 'res-sample-2',
      date: todayStr,
      time: '18:00',
      adults: 6,
      kids: 0,
      menu_types: ['생고기', '양념'],
      table_ids: [8],
      guest_name: '김철수',
      guest_phone: '010-8812-1029',
      memo_tags: ['생일/회식'],
      memo_text: '6인석 요청',
      status: 'reserved',
    },
    {
      id: 'res-sample-3',
      date: todayStr,
      time: '18:30',
      adults: 3,
      kids: 1,
      menu_types: ['양념'],
      table_ids: [4],
      guest_name: '이영희',
      guest_phone: '010-5590-7712',
      memo_tags: ['유아 의자', '노쇼 주의'],
      memo_text: '지난번 시간 변경 이력',
      status: 'reserved',
    },
    {
      id: 'res-sample-4',
      date: todayStr,
      time: '19:30',
      adults: 7,
      kids: 0,
      menu_types: ['생고기'],
      table_ids: [5, 6],
      guest_name: '정민수',
      guest_phone: '010-4102-9931',
      memo_tags: ['단체 합석'],
      memo_text: '붙여서 세팅 요청',
      status: 'reserved',
    },
    {
      id: 'res-sample-5',
      date: tomorrowStr,
      time: '18:30',
      adults: 5,
      kids: 0,
      menu_types: ['생고기', '양념'],
      table_ids: [8],
      guest_name: '최수진',
      guest_phone: '010-2094-6620',
      memo_tags: ['단골 손님'],
      memo_text: '8번 테이블 희망',
      status: 'reserved',
    },
  ];

  return samples.map((s) => {
    const startMin = timeToMin(s.time);
    return {
      ...s,
      start_min: startMin,
      end_min: startMin + slotDurationMin,
      google_event_id: null,
      calendar_sync_status: 'local',
      updated_at: nowIso,
    };
  });
}

export function createLocalAdapter() {
  function readConfig() {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) {
      const initial = structuredClone(DEFAULT_STORE_CONFIG);
      localStorage.setItem(CONFIG_KEY, JSON.stringify(initial));
      return initial;
    }
    try {
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STORE_CONFIG),
        ...parsed,
        break_time: {
          ...DEFAULT_STORE_CONFIG.break_time,
          ...(parsed.break_time || {}),
        },
      };
    } catch {
      const fallback = structuredClone(DEFAULT_STORE_CONFIG);
      localStorage.setItem(CONFIG_KEY, JSON.stringify(fallback));
      return fallback;
    }
  }

  function readReservations() {
    const raw = localStorage.getItem(RESERVATIONS_KEY);
    if (!raw) {
      const seeded = createSampleReservations(readConfig().slot_duration_min);
      localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    try {
      return JSON.parse(raw);
    } catch {
      const seeded = createSampleReservations(readConfig().slot_duration_min);
      localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(seeded));
      return seeded;
    }
  }

  function writeReservations(list) {
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(list));
  }

  return {
    getStoreConfig() {
      return readConfig();
    },

    saveStoreConfig(config) {
      const updated = { ...config, updated_at: new Date().toISOString() };
      localStorage.setItem(CONFIG_KEY, JSON.stringify(updated));
      return updated;
    },

    getReservations() {
      return readReservations();
    },

    createReservation(data) {
      const list = readReservations();
      const cfg = readConfig();
      const startMin = timeToMin(data.time);
      const item = {
        id: 'res-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        date: data.date,
        time: data.time,
        start_min: startMin,
        end_min: startMin + cfg.slot_duration_min,
        adults: data.adults,
        kids: data.kids,
        menu_types: [...data.menu_types],
        table_ids: [...data.table_ids].sort((a, b) => a - b),
        guest_name: data.guest_name,
        guest_phone: data.guest_phone || '',
        memo_tags: [...(data.memo_tags || [])],
        memo_text: data.memo_text || '',
        status: data.status || 'reserved',
        google_event_id: null,
        calendar_sync_status: 'local',
        updated_at: new Date().toISOString(),
      };
      list.push(item);
      writeReservations(list);
      return item;
    },

    updateReservation(id, patch) {
      const list = readReservations();
      const idx = list.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      const cfg = readConfig();
      const nextTime = patch.time ?? list[idx].time;
      const startMin = timeToMin(nextTime);
      const updated = {
        ...list[idx],
        ...patch,
        time: nextTime,
        start_min: startMin,
        end_min: startMin + cfg.slot_duration_min,
        updated_at: new Date().toISOString(),
      };
      list[idx] = updated;
      writeReservations(list);
      return updated;
    },

    deleteReservation(id) {
      const list = readReservations().filter((r) => r.id !== id);
      writeReservations(list);
    },

    resetSamples() {
      const seeded = createSampleReservations(readConfig().slot_duration_min);
      writeReservations(seeded);
      return seeded;
    },

    getCustomers() {
      const list = readReservations();
      const map = new Map();
      list.forEach((r) => {
        const key = `${r.guest_name}|${r.guest_phone || ''}`;
        if (!map.has(key)) {
          map.set(key, {
            id: key,
            name: r.guest_name,
            phone: r.guest_phone || '',
            visit_count: 0,
            noshow_count: 0,
            preferred_menus: r.menu_types || [],
            default_memo_tags: [],
            last_visit_at: r.date,
          });
        }
        const c = map.get(key);
        c.visit_count += 1;
        if (r.status === 'noshow') c.noshow_count += 1;
        if (r.memo_tags?.includes('노쇼 주의') && !c.default_memo_tags.includes('노쇼 주의')) {
          c.default_memo_tags.push('노쇼 주의');
        }
        if (r.date > c.last_visit_at) {
          c.last_visit_at = r.date;
          c.preferred_menus = r.menu_types || c.preferred_menus;
        }
      });
      return Array.from(map.values());
    },
  };
}
