/**
 * 데이터 접근 레이어 (Repository Pattern)
 * Phase 1: LocalAdapter (localStorage)
 * Phase 2: FirestoreAdapter 로 교체 (Supabase 전환도 동일 인터페이스로 가능)
 */
import { createLocalAdapter } from './local-adapter.js';

let activeAdapter = createLocalAdapter();

export function setRepositoryAdapter(adapter) {
  activeAdapter = adapter;
}

export const repository = {
  getStoreConfig: () => activeAdapter.getStoreConfig(),
  saveStoreConfig: (config) => activeAdapter.saveStoreConfig(config),
  getReservations: () => activeAdapter.getReservations(),
  createReservation: (data) => activeAdapter.createReservation(data),
  updateReservation: (id, patch) => activeAdapter.updateReservation(id, patch),
  deleteReservation: (id) => activeAdapter.deleteReservation(id),
  resetSamples: () => activeAdapter.resetSamples(),
  getCustomers: () => activeAdapter.getCustomers(),
};
