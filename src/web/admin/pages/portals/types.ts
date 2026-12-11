import { ContentStatus } from '../../../../core/domain/content';
import type { FilmKind } from '../../../../core/domain/portals';
import type { ResourceKey } from '../../../resources/fa';

export const PORTALS_TAB_KEYS = ['films', 'books', 'games'] as const;

export type PortalsTabKey = (typeof PORTALS_TAB_KEYS)[number];

export interface PortalsFeedback {
  variant: 'success' | 'error' | 'warning';
  message: string;
}

export interface PortalsTabSharedProps {
  currentRoute: string;
  onFeedback: (feedback: PortalsFeedback | null) => void;
}

export interface PortalsGamesTabProps extends PortalsTabSharedProps {
  createRequestToken: number;
}

export function getContentStatusVariant(
  status: ContentStatus,
): 'success' | 'warning' | 'neutral' {
  switch (status) {
    case ContentStatus.Published:
      return 'success';
    case ContentStatus.Archived:
      return 'warning';
    case ContentStatus.Draft:
    default:
      return 'neutral';
  }
}

export function getFilmKindLabelKey(kind: FilmKind): ResourceKey {
  switch (kind) {
    case 'Documentary':
      return 'films.kind.Documentary';
    case 'Animation':
      return 'films.kind.Animation';
    case 'Film':
    default:
      return 'films.kind.Film';
  }
}
