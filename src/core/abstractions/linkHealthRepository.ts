import type { LinkCheckEntry, LinkHealthStatus } from '../domain/linkHealth';

export interface LinkProbeOptions {
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface LinkProbeResult {
  status: LinkHealthStatus;
  httpStatus: number | null;
  latencyMs: number | null;
  errorMessage: string | null;
}

export interface ILinkProbe {
  probeUrlAsync(url: string, options: LinkProbeOptions): Promise<LinkProbeResult>;
}

export interface ILinkHealthRepository {
  getAllReports(): Promise<LinkCheckEntry[]>;
  getReportById(id: number): Promise<LinkCheckEntry | null>;
  replaceAllReports(entries: Array<Omit<LinkCheckEntry, 'id'>>): Promise<LinkCheckEntry[]>;
  upsertReport(entry: LinkCheckEntry): Promise<LinkCheckEntry>;
  deleteReportsByContentId(contentId: number): Promise<void>;
  clearReports(): Promise<void>;
}
