import type { SurvivalExportRecord } from '../domain/survivalExport';

export interface ISurvivalExportRepository {
  listRecordsAsync(): Promise<SurvivalExportRecord[]>;
  getRecordByIdAsync(exportId: number): Promise<SurvivalExportRecord | null>;
  createRecordWithBytesAsync(
    record: Omit<SurvivalExportRecord, 'id'>,
    bytes: Uint8Array,
  ): Promise<SurvivalExportRecord>;
  updateRecordAsync(record: SurvivalExportRecord): Promise<SurvivalExportRecord>;
  getBytesByExportIdAsync(exportId: number): Promise<Uint8Array | null>;
  deleteRecordAndBytesAsync(exportId: number): Promise<void>;
}

export interface ISurvivalHostMirror {
  isMirrorActiveAsync(): Promise<boolean>;
  saveMirroredBytesAsync(input: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: string;
    fileName: string;
  }): Promise<boolean>;
  deleteMirroredKeyAsync(storageKey: string): Promise<void>;
}
