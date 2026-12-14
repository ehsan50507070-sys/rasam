import type {
  IOtpChallengeStore,
  OtpChallengeRecord,
} from '../../core/ports/smsOtpAdapter';
import { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbOtpChallengeStore implements IOtpChallengeStore {
  private readonly store: IndexedDbDataStore;

  constructor(store: IndexedDbDataStore) {
    this.store = store;
  }

  public async getAsync(phoneNormalized: string): Promise<OtpChallengeRecord | null> {
    const clean = phoneNormalized.trim();
    if (!clean) return null;
    return this.store.getByKey<OtpChallengeRecord>(STORE_NAMES.OTP_CHALLENGES, clean);
  }

  public async saveAsync(record: OtpChallengeRecord): Promise<void> {
    await this.store.putRecord(STORE_NAMES.OTP_CHALLENGES, {
      ...record,
      phoneNormalized: record.phoneNormalized.trim(),
      requestTimestamps: [...record.requestTimestamps],
    });
  }

  public async deleteAsync(phoneNormalized: string): Promise<void> {
    const clean = phoneNormalized.trim();
    if (!clean) return;
    await this.store.deleteByKey(STORE_NAMES.OTP_CHALLENGES, clean);
  }
}

export class InMemoryOtpChallengeStore implements IOtpChallengeStore {
  public readonly records = new Map<string, OtpChallengeRecord>();

  public async getAsync(phoneNormalized: string): Promise<OtpChallengeRecord | null> {
    const found = this.records.get(phoneNormalized.trim());
    return found ? { ...found, requestTimestamps: [...found.requestTimestamps] } : null;
  }

  public async saveAsync(record: OtpChallengeRecord): Promise<void> {
    this.records.set(record.phoneNormalized.trim(), {
      ...record,
      phoneNormalized: record.phoneNormalized.trim(),
      requestTimestamps: [...record.requestTimestamps],
    });
  }

  public async deleteAsync(phoneNormalized: string): Promise<void> {
    this.records.delete(phoneNormalized.trim());
  }
}
