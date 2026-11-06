import type { MoneyStorage } from '../core/missionTypes';

export interface DbConfig {
  readonly dbName: string;
  readonly storeName: string;
  readonly moneyKey: string;
  readonly version: number;
}

/** Saves money in IndexedDB. Failures (private mode etc.) fall back to 0 / no-op. */
export class IndexedDbMoneyStore implements MoneyStorage {
  constructor(private readonly cfg: DbConfig) {}

  async load(): Promise<number> {
    try {
      const db = await this.open();
      const value = await this.request<unknown>(db, 'readonly', (s) => s.get(this.cfg.moneyKey));
      db.close();
      return typeof value === 'number' ? value : 0;
    } catch {
      return 0;
    }
  }

  async save(money: number): Promise<void> {
    const db = await this.open();
    await this.request(db, 'readwrite', (s) => s.put(money, this.cfg.moneyKey));
    db.close();
  }

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.cfg.dbName, this.cfg.version);
      req.onupgradeneeded = () => req.result.createObjectStore(this.cfg.storeName);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private request<T>(
    db: IDBDatabase,
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const req = run(db.transaction(this.cfg.storeName, mode).objectStore(this.cfg.storeName));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
}
