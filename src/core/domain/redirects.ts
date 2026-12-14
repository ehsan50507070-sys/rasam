export interface ContentRedirect {
  id: string;
  sourceContentId: string;
  sourceSlug?: string;
  targetContentId: string;
  reason?: string;
  createdAt: string;
  createdBy: string;
  hitCount: number;
  lastHitAt?: string;
}

export interface CreateContentRedirectInput {
  sourceContentId: string;
  sourceSlug?: string;
  targetContentId: string;
  reason?: string;
  createdBy: string;
}
