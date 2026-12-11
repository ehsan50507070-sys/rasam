import type { DataStoreKey, IDataStore } from '../../core/abstractions/IDataStore';
import type { ISurvivalExportRepository } from '../../core/abstractions/survivalExportRepository';
import type {
  SurvivalExportBlobRecord,
  SurvivalExportRecord,
} from '../../core/domain/survivalExport';
import { STORE_NAMES } from './migrations';

export interface SurvivalExportDataStorePort extends IDataStore {
  getByKey<T>(storeName: string, key: DataStoreKey): Promise<T | null>;
  addRecordWithAutoId<T extends object>(storeName: string, record: T): Promise<number>;
}

function toCleanArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function normalizeBlobBytes(raw: unknown): Uint8Array | null {
  if (raw instanceof Uint8Array) {
    return new Uint8Array(raw);
  }
  if (raw instanceof ArrayBuffer) {
    return new Uint8Array(raw.slice(0));
  }
  if (ArrayBuffer.isView(raw)) {
    const view = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    const copy = new Uint8Array(view.byteLength);
    copy.set(view);
    return copy;
  }
  return null;
}

function cloneRecord(record: SurvivalExportRecord): SurvivalExportRecord {
  return {
    ...record,
    counts: { ...record.counts },
  };
}

export class IndexedDbSurvivalExportRepository implements ISurvivalExportRepository {
  private readonly dataStore: SurvivalExportDataStorePort;

  constructor(dataStore: SurvivalExportDataStorePort) {
    this.dataStore = dataStore;
  }

  public async listRecordsAsync(): Promise<SurvivalExportRecord[]> {
    const rows = await this.dataStore.getAll<SurvivalExportRecord>(
      STORE_NAMES.SURVIVAL_EXPORTS,
    );
    return rows.map(cloneRecord).sort((a, b) => {
      const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return b.id - a.id;
    });
  }

  public async getRecordByIdAsync(exportId: number): Promise<SurvivalExportRecord | null> {
    const row = await this.dataStore.getByKey<SurvivalExportRecord>(
      STORE_NAMES.SURVIVAL_EXPORTS,
      exportId,
    );
    return row ? cloneRecord(row) : null;
  }

  public async createRecordWithBytesAsync(
    record: Omit<SurvivalExportRecord, 'id'>,
    bytes: Uint8Array,
  ): Promise<SurvivalExportRecord> {
    const cleanPayload: Omit<SurvivalExportRecord, 'id'> = {
      ...record,
      counts: { ...record.counts },
    };
    const id = await this.dataStore.addRecordWithAutoId(
      STORE_NAMES.SURVIVAL_EXPORTS,
      cleanPayload,
    );
    const blobRecord: SurvivalExportBlobRecord = {
      exportId: id,
      bytes: toCleanArrayBuffer(bytes),
    };
    try {
      await this.dataStore.putRecord(STORE_NAMES.SURVIVAL_EXPORT_BLOBS, blobRecord);
    } catch (error) {
      await this.dataStore.deleteByKey(STORE_NAMES.SURVIVAL_EXPORTS, id);
      throw error;
    }
    return cloneRecord({ ...cleanPayload, id });
  }

  public async updateRecordAsync(
    record: SurvivalExportRecord,
  ): Promise<SurvivalExportRecord> {
    const clean = cloneRecord(record);
    await this.dataStore.putRecord(STORE_NAMES.SURVIVAL_EXPORTS, clean);
    return cloneRecord(clean);
  }

  public async getBytesByExportIdAsync(exportId: number): Promise<Uint8Array | null> {
    const blob = await this.dataStore.getByKey<SurvivalExportBlobRecord>(
      STORE_NAMES.SURVIVAL_EXPORT_BLOBS,
      exportId,
    );
    if (!blob) {
      return null;
    }
    return normalizeBlobBytes(blob.bytes);
  }

  public async deleteRecordAndBytesAsync(exportId: number): Promise<void> {
    await this.dataStore.deleteByKey(STORE_NAMES.SURVIVAL_EXPORT_BLOBS, exportId);
    await this.dataStore.deleteByKey(STORE_NAMES.SURVIVAL_EXPORTS, exportId);
  }
}
