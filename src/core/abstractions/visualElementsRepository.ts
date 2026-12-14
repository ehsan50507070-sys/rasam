import type { VisualElementRecord } from '../domain/visualElements';

export interface IVisualElementsRepository {
  getAllAsync(): Promise<VisualElementRecord[]>;
  getByIdAsync(id: string): Promise<VisualElementRecord | null>;
  saveAsync(record: VisualElementRecord): Promise<VisualElementRecord>;
  deleteAsync(id: string): Promise<void>;
}
