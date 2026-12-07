/**
 * 갓골 (GATGOL KOREAN BBQ) 공통 매장 설정 (store_config)
 * 메뉴판(/)과 직원용 예약 관리(/reservation)가 함께 참조하는 단일 진실 공급원(SSOT)
 */
export const STORE_INFO = {
  name: '갓골 (GATGOL KOREAN BBQ)',
  shortName: '갓골 예약 관리',
  address: '서울 중구 다산로 128-14 1층',
  phone: '0507-1389-5684',
};

export const DEFAULT_TABLES = Array.from({ length: 13 }, (_, idx) => {
  const id = idx + 1;
  return {
    id,
    name: `${id}번`,
    capacity: id === 8 ? 6 : 4,
    is_special: id === 8,
  };
});

export const DEFAULT_LUNCH_TIMES = ['11:30', '12:00', '12:30', '13:00', '13:30', '14:00'];
export const DEFAULT_DINNER_TIMES = [
  '17:00', '17:30', '18:00', '18:30',
  '19:00', '19:30', '20:00', '20:30', '21:00', '21:30',
];

export const DEFAULT_MEMO_TAGS = [
  { label: '노쇼 주의', danger: true, system: true },
  { label: '유아 의자', danger: false, system: false },
  { label: '단골 손님', danger: false, system: false },
  { label: '구석/조용한 자리', danger: false, system: false },
  { label: '생일/회식', danger: false, system: false },
  { label: '약간 늦을 수 있음', danger: false, system: false },
  { label: '단체 합석', danger: false, system: false },
];

export const DEFAULT_STORE_CONFIG = {
  id: 'default',
  store_info: STORE_INFO,
  tables: DEFAULT_TABLES,
  slot_duration_min: 120,
  lunch_times: DEFAULT_LUNCH_TIMES,
  dinner_times: DEFAULT_DINNER_TIMES,
  break_time: {
    enabled: true,
    start: '15:00',
    end: '17:00',
  },
  closed_weekdays: [], // 0(일) ~ 6(토)
  custom_memo_tags: DEFAULT_MEMO_TAGS,
  google_calendar_id: '',
  updated_at: null,
};
