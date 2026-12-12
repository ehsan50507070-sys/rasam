export type CatalogSearchEngineKind = 'local_inverted_index' | 'remote_search';

export type CatalogCursorSortOption = 'latest' | 'most_viewed' | 'most_liked';

export interface SearchIndexDocument {
  contentId: number;
  searchText: string;
  title?: string;
  summary?: string;
}

export interface CatalogSearchEngineStats {
  documentCount: number;
  tokenCount: number;
  lastBuiltAt: string | null;
}

/**
 * Backend-ready search engine abstraction.
 * Swapping the local in-memory inverted index for a server-side SQL / Meilisearch /
 * Elasticsearch adapter requires zero UI or caller changes.
 */
export interface ICatalogSearchEngine {
  readonly engineKind: CatalogSearchEngineKind;
  rebuildIndex(documents: readonly SearchIndexDocument[]): void;
  upsertDocument(doc: SearchIndexDocument): void;
  removeDocument(contentId: number): void;
  /**
   * Returns `null` when the query is empty or non-indexable (meaning "match all / no pre-filter"),
   * otherwise returns the set of matching `contentId`s using prefix & multi-token AND semantics.
   */
  searchIds(normalizedQuery: string): Set<number> | null;
  /**
   * Stage 43b: Query-time synonym expansion search.
   * Each outer element is a group (AND across groups); each inner string is an alternative
   * normalized term or multi-word phrase (OR within group).
   */
  searchIdsWithExpandedGroups?(
    expandedGroups: readonly (readonly string[])[],
  ): Set<number> | null;
  getStats(): CatalogSearchEngineStats;
}

export interface CatalogCursorPayload {
  sort: CatalogCursorSortOption;
  lastPriorityGroup: number;
  lastSortValue: number;
  lastId: number;
}
