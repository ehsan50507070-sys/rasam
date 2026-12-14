export const STORE_NAMES = {
  META: '_meta',
  AGE_GROUPS: 'ageGroups',
  TOPICS: 'topics',
  TAGS: 'tags',
  PERSONS: 'persons',
  IMPACT_LEVELS: 'impactLevels',
  CONTENT_ITEMS: 'contentItems',
  CONTENT_SOURCES: 'contentSources',
  CONTENT_FILES: 'contentFiles',
  CONTENT_TOPICS: 'contentTopics',
  CONTENT_TAGS: 'contentTags',
  CONTENT_PERSONS: 'contentPersons',
  CONTENT_AGE_GROUPS: 'contentAgeGroups',
  SITE_SETTINGS: 'siteSettings',
  FEATURE_FLAGS: 'featureFlags',
  USERS: 'users',
  AUTH_TOKENS: 'authTokens',
  SESSIONS: 'sessions',
  OTP_CODES: 'otpCodes',
  STAFF_PERMISSIONS: 'staffPermissions',
  STORED_FILES: 'storedFiles',
  VIEW_EVENTS: 'viewEvents',
  DOWNLOAD_EVENTS: 'downloadEvents',
  LIKES: 'likes',
  BOOKMARKS: 'bookmarks',
  COMMENTS: 'comments',
  COMMENT_REPORTS: 'commentReports',
  BLOCKED_WORDS: 'blockedWords',
  CONTENT_REQUESTS: 'contentRequests',
  HERO_SLIDES: 'heroSlides',
  HOME_SHELVES: 'homeShelves',
  STATIC_PAGES: 'staticPages',
  USER_TOPIC_AFFINITIES: 'userTopicAffinities',
  BACKUP_LOGS: 'backupLogs',
  BACKUP_ARCHIVES: 'backupArchives',
  FILM_INFOS: 'filmInfos',
  BOOK_INFOS: 'bookInfos',
  ANNOUNCEMENTS: 'announcements',
  DAILY_STATS: 'dailyStats',
  S3_BUCKET_OBJECTS: 's3BucketObjects',
  GAMES: 'games',
  GAME_AGE_GROUPS: 'gameAgeGroups',
  GAME_SCORES: 'gameScores',
  GAME_PACKAGES: 'gamePackages',
  COLLECTIONS: 'collections',
  COLLECTION_ITEMS: 'collectionItems',
  COLLECTION_PROGRESS: 'collectionProgress',
  CONTENT_TRANSLATIONS: 'contentTranslations',
  STUDY_NOTES: 'studyNotes',
  OFFLINE_PACKS: 'offlinePacks',
  CONTENT_REVISIONS: 'contentRevisions',
  LINK_CHECK_REPORTS: 'linkCheckReports',
  SURVIVAL_EXPORTS: 'survivalExports',
  SURVIVAL_EXPORT_BLOBS: 'survivalExportBlobs',
  SEARCH_SYNONYMS: 'searchSynonyms',
  ZERO_RESULT_SEARCHES: 'zeroResultSearches',
  CONTENT_SUBTITLES: 'contentSubtitles',
  CONTENT_REDIRECTS: 'contentRedirects',
  POLLS: 'polls',
  POLL_RESPONSES: 'pollResponses',
  PLAYBACK_PROGRESS: 'playbackProgress',
  OTP_CHALLENGES: 'otpChallenges',
  VISUAL_ELEMENTS: 'visualElements',
} as const;

export const STAGE3_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.AGE_GROUPS,
  STORE_NAMES.TOPICS,
  STORE_NAMES.TAGS,
  STORE_NAMES.PERSONS,
  STORE_NAMES.IMPACT_LEVELS,
  STORE_NAMES.CONTENT_ITEMS,
  STORE_NAMES.CONTENT_SOURCES,
  STORE_NAMES.CONTENT_FILES,
  STORE_NAMES.CONTENT_TOPICS,
  STORE_NAMES.CONTENT_TAGS,
  STORE_NAMES.CONTENT_PERSONS,
  STORE_NAMES.CONTENT_AGE_GROUPS,
  STORE_NAMES.SITE_SETTINGS,
  STORE_NAMES.FEATURE_FLAGS,
] as const;

export const STAGE4_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.USERS,
  STORE_NAMES.AUTH_TOKENS,
  STORE_NAMES.SESSIONS,
] as const;

export const STAGE5_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.OTP_CODES,
] as const;

export const STAGE6_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.STAFF_PERMISSIONS,
] as const;

export const STAGE7_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.STORED_FILES,
] as const;

export const STAGE13_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.VIEW_EVENTS,
] as const;

export const STAGE14_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.DOWNLOAD_EVENTS,
] as const;

export const STAGE15_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.LIKES,
  STORE_NAMES.BOOKMARKS,
] as const;

export const STAGE16_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.COMMENTS,
  STORE_NAMES.COMMENT_REPORTS,
  STORE_NAMES.BLOCKED_WORDS,
] as const;

export const STAGE17_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.CONTENT_REQUESTS,
] as const;

export const STAGE18_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.HERO_SLIDES,
  STORE_NAMES.HOME_SHELVES,
  STORE_NAMES.STATIC_PAGES,
] as const;

export const STAGE20_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.USER_TOPIC_AFFINITIES,
] as const;

export const STAGE21_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.BACKUP_LOGS,
  STORE_NAMES.BACKUP_ARCHIVES,
] as const;

export const STAGE23_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.FILM_INFOS,
] as const;

export const STAGE24_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.BOOK_INFOS,
] as const;

export const STAGE26_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.ANNOUNCEMENTS,
] as const;

export const STAGE27_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.DAILY_STATS,
] as const;

export const STAGE28_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.S3_BUCKET_OBJECTS,
] as const;

export const STAGE29_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.GAMES,
  STORE_NAMES.GAME_AGE_GROUPS,
  STORE_NAMES.GAME_SCORES,
  STORE_NAMES.GAME_PACKAGES,
] as const;

export const STAGE32_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.COLLECTIONS,
  STORE_NAMES.COLLECTION_ITEMS,
  STORE_NAMES.COLLECTION_PROGRESS,
] as const;

export const STAGE33_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.CONTENT_TRANSLATIONS,
] as const;

export const STAGE35_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.STUDY_NOTES,
  STORE_NAMES.OFFLINE_PACKS,
] as const;

export const STAGE36_OBJECT_STORES = [
  STORE_NAMES.CONTENT_REVISIONS,
] as const;

export const STAGE37_OBJECT_STORES = [
  STORE_NAMES.LINK_CHECK_REPORTS,
] as const;

export const STAGE40_OBJECT_STORES = [
  STORE_NAMES.SURVIVAL_EXPORTS,
  STORE_NAMES.SURVIVAL_EXPORT_BLOBS,
] as const;

export const STAGE42_CONTENT_INDEXES = [
  'by_targetGender',
  'by_audienceLevel',
  'by_isInternational',
  'by_impactTier',
  'by_productionYear',
] as const;

interface IndexSpec {
  name: string;
  keyPath: string | string[];
  unique?: boolean;
}

interface StoreSpec {
  name: string;
  keyPath: string | string[];
  autoIncrement?: boolean;
  indexes?: readonly IndexSpec[];
}

interface MigrationStep {
  version: number;
  up: (db: IDBDatabase, transaction: IDBTransaction | null, oldVersion: number) => void;
}

function ensureStore(
  db: IDBDatabase,
  transaction: IDBTransaction | null,
  spec: StoreSpec,
): void {
  const store = db.objectStoreNames.contains(spec.name)
    ? transaction?.objectStore(spec.name)
    : db.createObjectStore(spec.name, {
        keyPath: spec.keyPath,
        autoIncrement: Boolean(spec.autoIncrement),
      });

  if (!store || !spec.indexes) {
    return;
  }

  for (const idx of spec.indexes) {
    if (!store.indexNames.contains(idx.name)) {
      store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
    }
  }
}

const STAGE3_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.AGE_GROUPS,
    keyPath: 'id',
    indexes: [
      { name: 'by_key', keyPath: 'key', unique: true },
      { name: 'by_sortOrder', keyPath: 'sortOrder' },
    ],
  },
  {
    name: STORE_NAMES.TOPICS,
    keyPath: 'id',
    indexes: [
      { name: 'by_slug', keyPath: 'slug', unique: true },
      { name: 'by_parentId', keyPath: 'parentId' },
      { name: 'by_sortOrder', keyPath: 'sortOrder' },
    ],
  },
  {
    name: STORE_NAMES.TAGS,
    keyPath: 'id',
    indexes: [{ name: 'by_slug', keyPath: 'slug', unique: true }],
  },
  {
    name: STORE_NAMES.PERSONS,
    keyPath: 'id',
    indexes: [{ name: 'by_slug', keyPath: 'slug', unique: true }],
  },
  {
    name: STORE_NAMES.IMPACT_LEVELS,
    keyPath: 'id',
    indexes: [{ name: 'by_sortOrder', keyPath: 'sortOrder' }],
  },
  {
    name: STORE_NAMES.CONTENT_ITEMS,
    keyPath: 'id',
    indexes: [
      { name: 'by_slug', keyPath: 'slug', unique: true },
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_format', keyPath: 'format' },
      { name: 'by_publishedAt', keyPath: 'publishedAt' },
      { name: 'by_impactLevelId', keyPath: 'impactLevelId' },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_SOURCES,
    keyPath: 'id',
    indexes: [{ name: 'by_contentId', keyPath: 'contentId' }],
  },
  {
    name: STORE_NAMES.CONTENT_FILES,
    keyPath: 'id',
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_kind', keyPath: 'kind' },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_TOPICS,
    keyPath: ['contentId', 'topicId'],
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_topicId', keyPath: 'topicId' },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_TAGS,
    keyPath: ['contentId', 'tagId'],
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_tagId', keyPath: 'tagId' },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_PERSONS,
    keyPath: ['contentId', 'personId'],
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_personId', keyPath: 'personId' },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_AGE_GROUPS,
    keyPath: ['contentId', 'ageGroupId'],
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_ageGroupId', keyPath: 'ageGroupId' },
    ],
  },
  {
    name: STORE_NAMES.SITE_SETTINGS,
    keyPath: 'key',
  },
  {
    name: STORE_NAMES.FEATURE_FLAGS,
    keyPath: 'key',
  },
];

const STAGE4_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.USERS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_normalizedEmail', keyPath: 'normalizedEmail', unique: true },
      { name: 'by_role', keyPath: 'role' },
    ],
  },
  {
    name: STORE_NAMES.AUTH_TOKENS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_tokenHash', keyPath: 'tokenHash', unique: true },
    ],
  },
  {
    name: STORE_NAMES.SESSIONS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_tokenHash', keyPath: 'tokenHash', unique: true },
      { name: 'by_userId', keyPath: 'userId' },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_ITEMS,
    keyPath: 'id',
    indexes: [{ name: 'by_createdById', keyPath: 'createdById' }],
  },
];

const STAGE5_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.OTP_CODES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_phoneNumber', keyPath: 'phoneNumber' },
      { name: 'by_createdAt', keyPath: 'createdAt' },
    ],
  },
  {
    name: STORE_NAMES.USERS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_normalizedPhoneNumber', keyPath: 'normalizedPhoneNumber', unique: true },
    ],
  },
];

const STAGE6_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.STAFF_PERMISSIONS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_user_permission', keyPath: ['userId', 'permissionKey'], unique: true },
    ],
  },
];

const STAGE7_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.STORED_FILES,
    keyPath: 'storageKey',
    indexes: [
      { name: 'by_visibility', keyPath: 'visibility' },
      { name: 'by_category', keyPath: 'category' },
      { name: 'by_createdAt', keyPath: 'createdAt' },
    ],
  },
];

const STAGE13_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.VIEW_EVENTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_visitorId', keyPath: 'visitorId' },
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_occurredAt', keyPath: 'occurredAt' },
      { name: 'by_isCounted', keyPath: 'isCounted' },
    ],
  },
];

const STAGE14_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.DOWNLOAD_EVENTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_fileId', keyPath: 'fileId' },
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_kind', keyPath: 'kind' },
      { name: 'by_occurredAt', keyPath: 'occurredAt' },
    ],
  },
];

const STAGE15_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.LIKES,
    keyPath: ['userId', 'contentId'],
    indexes: [
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_createdAt', keyPath: 'createdAt' },
    ],
  },
  {
    name: STORE_NAMES.BOOKMARKS,
    keyPath: ['userId', 'contentId'],
    indexes: [
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_createdAt', keyPath: 'createdAt' },
    ],
  },
];

const STAGE16_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.COMMENTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_createdAt', keyPath: 'createdAt' },
    ],
  },
  {
    name: STORE_NAMES.COMMENT_REPORTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_commentId', keyPath: 'commentId' },
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_comment_user', keyPath: ['commentId', 'userId'], unique: true },
    ],
  },
  {
    name: STORE_NAMES.BLOCKED_WORDS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [{ name: 'by_word', keyPath: 'word', unique: true }],
  },
];

const STAGE17_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.CONTENT_REQUESTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_createdAt', keyPath: 'createdAt' },
      { name: 'by_linkedContentId', keyPath: 'linkedContentId' },
    ],
  },
];

const STAGE18_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.HERO_SLIDES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_sortOrder', keyPath: 'sortOrder' },
      { name: 'by_isActive', keyPath: 'isActive' },
      { name: 'by_ageGroupId', keyPath: 'ageGroupId' },
    ],
  },
  {
    name: STORE_NAMES.HOME_SHELVES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_sortOrder', keyPath: 'sortOrder' },
      { name: 'by_isVisible', keyPath: 'isVisible' },
      { name: 'by_type', keyPath: 'type' },
    ],
  },
  {
    name: STORE_NAMES.STATIC_PAGES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_slug', keyPath: 'slug', unique: true },
      { name: 'by_showInFooter', keyPath: 'showInFooter' },
      { name: 'by_sortOrder', keyPath: 'sortOrder' },
    ],
  },
];

const STAGE20_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.USER_TOPIC_AFFINITIES,
    keyPath: ['userId', 'rootTopicId'],
    indexes: [
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_rootTopicId', keyPath: 'rootTopicId' },
      { name: 'by_viewCount', keyPath: 'viewCount' },
      { name: 'by_lastViewedAt', keyPath: 'lastViewedAt' },
    ],
  },
];

const STAGE21_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.BACKUP_LOGS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_startedAt', keyPath: 'startedAt' },
      { name: 'by_kind', keyPath: 'kind' },
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_filePath', keyPath: 'filePath' },
    ],
  },
  {
    name: STORE_NAMES.BACKUP_ARCHIVES,
    keyPath: 'filePath',
    indexes: [{ name: 'by_createdAt', keyPath: 'createdAt' }],
  },
];

const STAGE23_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.FILM_INFOS,
    keyPath: 'contentId',
    indexes: [
      { name: 'by_kind', keyPath: 'kind' },
      { name: 'by_isWeeklyPick', keyPath: 'isWeeklyPick' },
      { name: 'by_releaseYear', keyPath: 'releaseYear' },
    ],
  },
];

const STAGE24_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.BOOK_INFOS,
    keyPath: 'contentId',
    indexes: [
      { name: 'by_author', keyPath: 'author' },
      { name: 'by_publisher', keyPath: 'publisher' },
      { name: 'by_publishYear', keyPath: 'publishYear' },
    ],
  },
];

const STAGE26_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.ANNOUNCEMENTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_isActive', keyPath: 'isActive' },
      { name: 'by_priority', keyPath: 'priority' },
      { name: 'by_startsAt', keyPath: 'startsAt' },
      { name: 'by_endsAt', keyPath: 'endsAt' },
    ],
  },
];

const STAGE27_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.DAILY_STATS,
    keyPath: ['date', 'ageGroupId', 'rootTopicId'],
    indexes: [
      { name: 'date', keyPath: 'date' },
      { name: 'ageGroupId', keyPath: 'ageGroupId' },
      { name: 'rootTopicId', keyPath: 'rootTopicId' },
    ],
  },
];

const STAGE28_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.S3_BUCKET_OBJECTS,
    keyPath: 'storageKey',
    indexes: [
      { name: 'by_bucketName', keyPath: 'bucketName' },
      { name: 'by_visibility', keyPath: 'visibility' },
      { name: 'by_category', keyPath: 'category' },
      { name: 'by_migratedAt', keyPath: 'migratedAt' },
    ],
  },
];

const STAGE29_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.GAMES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_slug', keyPath: 'slug', unique: true },
      { name: 'by_topicId', keyPath: 'topicId' },
      { name: 'by_isPublished', keyPath: 'isPublished' },
    ],
  },
  {
    name: STORE_NAMES.GAME_AGE_GROUPS,
    keyPath: ['gameId', 'ageGroupId'],
    indexes: [
      { name: 'by_gameId', keyPath: 'gameId' },
      { name: 'by_ageGroupId', keyPath: 'ageGroupId' },
    ],
  },
  {
    name: STORE_NAMES.GAME_SCORES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_gameId', keyPath: 'gameId' },
      { name: 'by_userId', keyPath: 'userId' },
      { name: 'by_score', keyPath: 'score' },
      { name: 'by_createdAt', keyPath: 'createdAt' },
    ],
  },
  {
    name: STORE_NAMES.GAME_PACKAGES,
    keyPath: 'packageFolder',
    indexes: [{ name: 'by_createdAt', keyPath: 'createdAt' }],
  },
];

const STAGE32_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.COLLECTIONS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_slug', keyPath: 'slug', unique: true },
      { name: 'by_kind', keyPath: 'kind' },
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_publishedAt', keyPath: 'publishedAt' },
    ],
  },
  {
    name: STORE_NAMES.COLLECTION_ITEMS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_collectionId', keyPath: 'collectionId' },
      { name: 'by_contentId', keyPath: 'contentId' },
    ],
  },
  {
    name: STORE_NAMES.COLLECTION_PROGRESS,
    keyPath: 'key',
    indexes: [
      { name: 'by_collectionId', keyPath: 'collectionId' },
      { name: 'by_actorKey', keyPath: 'actorKey' },
    ],
  },
];

const STAGE33_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.CONTENT_TRANSLATIONS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_groupKey', keyPath: 'groupKey' },
      { name: 'by_contentId', keyPath: 'contentId', unique: true },
    ],
  },
];

const STAGE35_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.STUDY_NOTES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_actorKey', keyPath: 'actorKey' },
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_actor_content', keyPath: ['actorKey', 'contentId'] },
      { name: 'by_kind', keyPath: 'kind' },
      { name: 'by_updatedAt', keyPath: 'updatedAt' },
    ],
  },
  {
    name: STORE_NAMES.OFFLINE_PACKS,
    keyPath: 'contentId',
    indexes: [
      { name: 'by_slug', keyPath: 'slug', unique: true },
      { name: 'by_savedAt', keyPath: 'savedAt' },
    ],
  },
];

const STAGE36_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.CONTENT_REVISIONS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_content_version', keyPath: ['contentId', 'versionNumber'], unique: true },
      { name: 'by_createdAt', keyPath: 'createdAt' },
    ],
  },
];

const STAGE37_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.LINK_CHECK_REPORTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_origin', keyPath: 'origin' },
      { name: 'by_checkedAt', keyPath: 'checkedAt' },
    ],
  },
];

const STAGE40_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.SURVIVAL_EXPORTS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_createdAt', keyPath: 'createdAt' },
      { name: 'by_expiresAt', keyPath: 'expiresAt' },
      { name: 'by_trigger', keyPath: 'trigger' },
      { name: 'by_format', keyPath: 'format' },
    ],
  },
  {
    name: STORE_NAMES.SURVIVAL_EXPORT_BLOBS,
    keyPath: 'exportId',
  },
];

const STAGE43B_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.SEARCH_SYNONYMS,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [{ name: 'by_enabled', keyPath: 'enabled' }],
  },
  {
    name: STORE_NAMES.ZERO_RESULT_SEARCHES,
    keyPath: 'key',
    indexes: [
      { name: 'by_ageScope', keyPath: 'ageScope' },
      { name: 'by_addressed', keyPath: 'addressed' },
      { name: 'by_count', keyPath: 'count' },
      { name: 'by_lastSearchedAt', keyPath: 'lastSearchedAt' },
    ],
  },
];

const STAGE44_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.CONTENT_SUBTITLES,
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'by_contentId', keyPath: 'contentId' },
      { name: 'by_content_lang', keyPath: ['contentId', 'languageCode'], unique: true },
      { name: 'by_languageCode', keyPath: 'languageCode' },
    ],
  },
];

const STAGE45_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.CONTENT_REDIRECTS,
    keyPath: 'id',
    indexes: [
      { name: 'by_sourceContentId', keyPath: 'sourceContentId' },
      { name: 'by_targetContentId', keyPath: 'targetContentId' },
      { name: 'by_sourceSlug', keyPath: 'sourceSlug' },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_ITEMS,
    keyPath: 'id',
    indexes: [{ name: 'by_deletedAt', keyPath: 'deletedAt' }],
  },
];

const STAGE46_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.POLLS,
    keyPath: 'id',
    indexes: [
      { name: 'isActive', keyPath: 'isActive' },
      { name: 'scope', keyPath: 'scope' },
      { name: 'targetContentId', keyPath: 'targetContentId' },
    ],
  },
  {
    name: STORE_NAMES.POLL_RESPONSES,
    keyPath: 'id',
    indexes: [
      { name: 'pollId', keyPath: 'pollId' },
      { name: 'contentId', keyPath: 'contentId' },
      { name: 'createdAt', keyPath: 'createdAt' },
      {
        name: 'by_poll_content_voter',
        keyPath: ['pollId', 'contentId', 'voterKey'],
        unique: true,
      },
    ],
  },
  {
    name: STORE_NAMES.CONTENT_ITEMS,
    keyPath: 'id',
    indexes: [{ name: 'by_lastReviewedAt', keyPath: 'lastReviewedAt' }],
  },
];

const STAGE47_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.PLAYBACK_PROGRESS,
    keyPath: 'id',
    indexes: [
      { name: 'viewerScope', keyPath: 'viewerScope' },
      { name: 'contentId', keyPath: 'contentId' },
      { name: 'updatedAt', keyPath: 'updatedAt' },
    ],
  },
  {
    name: STORE_NAMES.OTP_CHALLENGES,
    keyPath: 'phoneNormalized',
  },
];

const STAGE48_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.VISUAL_ELEMENTS,
    keyPath: 'id',
    indexes: [
      { name: 'slot', keyPath: 'slot' },
      { name: 'isActive', keyPath: 'isActive' },
      { name: 'sortOrder', keyPath: 'sortOrder' },
    ],
  },
];

const STAGE42_STORE_SPECS: readonly StoreSpec[] = [
  {
    name: STORE_NAMES.CONTENT_ITEMS,
    keyPath: 'id',
    indexes: [
      { name: 'by_targetGender', keyPath: 'targetGender' },
      { name: 'by_audienceLevel', keyPath: 'audienceLevel' },
      { name: 'by_isInternational', keyPath: 'isInternational' },
      { name: 'by_impactTier', keyPath: 'impactTier' },
      { name: 'by_productionYear', keyPath: 'productionYear' },
    ],
  },
];

export const DATABASE_MIGRATIONS: readonly MigrationStep[] = [
  {
    version: 1,
    up: (db, transaction) => {
      ensureStore(db, transaction, {
        name: STORE_NAMES.META,
        keyPath: 'key',
      });
    },
  },
  {
    version: 2,
    up: (db, transaction) => {
      for (const spec of STAGE3_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 3,
    up: (db, transaction) => {
      for (const spec of STAGE4_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 4,
    up: (db, transaction) => {
      for (const spec of STAGE5_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 5,
    up: (db, transaction) => {
      for (const spec of STAGE6_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 6,
    up: (db, transaction) => {
      for (const spec of STAGE7_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 7,
    up: (db, transaction) => {
      for (const spec of STAGE13_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 8,
    up: (db, transaction) => {
      for (const spec of STAGE14_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 9,
    up: (db, transaction) => {
      for (const spec of STAGE15_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 10,
    up: (db, transaction, oldVersion) => {
      for (const spec of STAGE16_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (
        oldVersion > 0 &&
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.FEATURE_FLAGS)
      ) {
        transaction
          .objectStore(STORE_NAMES.FEATURE_FLAGS)
          .put({ key: 'Comments', isEnabled: true });
      }
      if (oldVersion > 0 && transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage16_comments_default_enabled_v1',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 11,
    up: (db, transaction, oldVersion) => {
      for (const spec of STAGE17_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (
        oldVersion > 0 &&
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.FEATURE_FLAGS)
      ) {
        transaction
          .objectStore(STORE_NAMES.FEATURE_FLAGS)
          .put({ key: 'ContentRequests', isEnabled: true });
      }
      if (oldVersion > 0 && transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage17_content_requests_default_enabled_v1',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 12,
    up: (db, transaction) => {
      for (const spec of STAGE18_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 13,
    up: (db, transaction) => {
      for (const spec of STAGE20_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 14,
    up: (db, transaction) => {
      for (const spec of STAGE21_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 15,
    up: (db, transaction, oldVersion) => {
      for (const spec of STAGE23_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (
        oldVersion > 0 &&
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.FEATURE_FLAGS)
      ) {
        transaction
          .objectStore(STORE_NAMES.FEATURE_FLAGS)
          .put({ key: 'Films', isEnabled: true });
      }
      if (oldVersion > 0 && transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage23_films_default_enabled_v1',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 16,
    up: (db, transaction, oldVersion) => {
      for (const spec of STAGE24_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (
        oldVersion > 0 &&
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.FEATURE_FLAGS)
      ) {
        transaction
          .objectStore(STORE_NAMES.FEATURE_FLAGS)
          .put({ key: 'Books', isEnabled: true });
      }
      if (oldVersion > 0 && transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage24_books_default_enabled_v1',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 17,
    up: (db, transaction, oldVersion) => {
      if (
        oldVersion > 0 &&
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.FEATURE_FLAGS)
      ) {
        transaction
          .objectStore(STORE_NAMES.FEATURE_FLAGS)
          .put({ key: 'StoryGenerator', isEnabled: true });
      }
      if (oldVersion > 0 && transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage25_story_generator_default_enabled_v1',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 18,
    up: (db, transaction, oldVersion) => {
      for (const spec of STAGE26_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (
        oldVersion > 0 &&
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.FEATURE_FLAGS)
      ) {
        transaction
          .objectStore(STORE_NAMES.FEATURE_FLAGS)
          .put({ key: 'NewsTicker', isEnabled: true });
      }
      if (oldVersion > 0 && transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage26_news_ticker_default_enabled_v1',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 19,
    up: (db, transaction) => {
      for (const spec of STAGE27_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 20,
    up: (db, transaction) => {
      for (const spec of STAGE28_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 21,
    up: (db, transaction, oldVersion) => {
      for (const spec of STAGE29_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (
        oldVersion > 0 &&
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.FEATURE_FLAGS)
      ) {
        transaction
          .objectStore(STORE_NAMES.FEATURE_FLAGS)
          .put({ key: 'Games', isEnabled: true });
      }
      if (oldVersion > 0 && transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage29_games_default_enabled_v1',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 22,
    up: (db, transaction) => {
      for (const spec of STAGE32_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 23,
    up: (db, transaction) => {
      for (const spec of STAGE33_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 24,
    up: (db, transaction) => {
      for (const spec of STAGE35_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 25,
    up: (db, transaction) => {
      for (const spec of STAGE36_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 26,
    up: (db, transaction) => {
      for (const spec of STAGE37_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 27,
    up: (db, transaction) => {
      for (const spec of STAGE40_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
    },
  },
  {
    version: 28,
    up: (db, transaction) => {
      for (const spec of STAGE42_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (
        transaction &&
        db.objectStoreNames.contains(STORE_NAMES.CONTENT_ITEMS)
      ) {
        const contentStore = transaction.objectStore(STORE_NAMES.CONTENT_ITEMS);
        const cursorReq = contentStore.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            return;
          }
          const row = cursor.value as Record<string, unknown> | null;
          if (row && typeof row === 'object') {
            let needsUpdate = false;
            const patched: Record<string, unknown> = { ...row };
            if (patched.targetGender === undefined) {
              patched.targetGender = 'all';
              needsUpdate = true;
            }
            if (typeof patched.isInternational !== 'boolean') {
              patched.isInternational = false;
              needsUpdate = true;
            }
            if (patched.audienceLevel === undefined) {
              patched.audienceLevel = 'public';
              needsUpdate = true;
            }
            if (patched.impactTier === undefined) {
              patched.impactTier = patched.impactLevelId === 3 ? 'nab' : 'normal';
              needsUpdate = true;
            }
            if (needsUpdate) {
              cursor.update(patched);
            }
          }
          cursor.continue();
        };
      }
    },
  },
  {
    version: 29,
    up: (db, transaction) => {
      if (
        !transaction ||
        !db.objectStoreNames.contains(STORE_NAMES.AGE_GROUPS)
      ) {
        return;
      }

      const ageStore = transaction.objectStore(STORE_NAMES.AGE_GROUPS);
      const getAllReq = ageStore.getAll();
      getAllReq.onsuccess = () => {
        const groups = (getAllReq.result as Array<{ id?: number; key?: string }>) ?? [];
        const adultGroup = groups.find((g) => g && g.key === 'adult');
        const youthGroup = groups.find((g) => g && g.key === 'youth');

        if (
          adultGroup &&
          youthGroup &&
          typeof adultGroup.id === 'number' &&
          typeof youthGroup.id === 'number' &&
          adultGroup.id !== youthGroup.id
        ) {
          const adultId = adultGroup.id;
          const youthId = youthGroup.id;

          // 1. Remap users.ageGroupId: adult -> youth
          if (db.objectStoreNames.contains(STORE_NAMES.USERS)) {
            const usersStore = transaction.objectStore(STORE_NAMES.USERS);
            const req = usersStore.openCursor();
            req.onsuccess = () => {
              const cursor = req.result;
              if (!cursor) return;
              const row = cursor.value as Record<string, unknown> | null;
              if (row && row.ageGroupId === adultId) {
                cursor.update({ ...row, ageGroupId: youthId });
              }
              cursor.continue();
            };
          }

          // 2. Remap heroSlides.targetAgeGroupId: adult -> youth
          if (db.objectStoreNames.contains(STORE_NAMES.HERO_SLIDES)) {
            const slidesStore = transaction.objectStore(STORE_NAMES.HERO_SLIDES);
            const req = slidesStore.openCursor();
            req.onsuccess = () => {
              const cursor = req.result;
              if (!cursor) return;
              const row = cursor.value as Record<string, unknown> | null;
              if (row && row.targetAgeGroupId === adultId) {
                cursor.update({ ...row, targetAgeGroupId: youthId });
              }
              cursor.continue();
            };
          }

          // 3. Remap homeShelves.targetAgeGroupId: adult -> youth
          if (db.objectStoreNames.contains(STORE_NAMES.HOME_SHELVES)) {
            const shelvesStore = transaction.objectStore(STORE_NAMES.HOME_SHELVES);
            const req = shelvesStore.openCursor();
            req.onsuccess = () => {
              const cursor = req.result;
              if (!cursor) return;
              const row = cursor.value as Record<string, unknown> | null;
              if (row && row.targetAgeGroupId === adultId) {
                cursor.update({ ...row, targetAgeGroupId: youthId });
              }
              cursor.continue();
            };
          }

          // 4. Remap collections.ageGroupIds: replace adultId with youthId (deduped)
          if (db.objectStoreNames.contains(STORE_NAMES.COLLECTIONS)) {
            const colStore = transaction.objectStore(STORE_NAMES.COLLECTIONS);
            const req = colStore.openCursor();
            req.onsuccess = () => {
              const cursor = req.result;
              if (!cursor) return;
              const row = cursor.value as Record<string, unknown> | null;
              if (row && Array.isArray(row.ageGroupIds) && row.ageGroupIds.includes(adultId)) {
                const deduped = Array.from(
                  new Set(
                    (row.ageGroupIds as number[]).map((id) => (id === adultId ? youthId : id)),
                  ),
                );
                cursor.update({ ...row, ageGroupIds: deduped });
              }
              cursor.continue();
            };
          }

          // 5. Remap contentAgeGroups compound-key links [contentId, ageGroupId] (deduped)
          if (db.objectStoreNames.contains(STORE_NAMES.CONTENT_AGE_GROUPS)) {
            const linkStore = transaction.objectStore(STORE_NAMES.CONTENT_AGE_GROUPS);
            const req = linkStore.openCursor();
            req.onsuccess = () => {
              const cursor = req.result;
              if (!cursor) return;
              const row = cursor.value as { contentId?: number; ageGroupId?: number } | null;
              if (row && typeof row.contentId === 'number' && row.ageGroupId === adultId) {
                linkStore.put({ contentId: row.contentId, ageGroupId: youthId });
                cursor.delete();
              }
              cursor.continue();
            };
          }

          // 6. Remap gameAgeGroups compound-key links [gameId, ageGroupId] (deduped)
          if (db.objectStoreNames.contains(STORE_NAMES.GAME_AGE_GROUPS)) {
            const gameLinkStore = transaction.objectStore(STORE_NAMES.GAME_AGE_GROUPS);
            const req = gameLinkStore.openCursor();
            req.onsuccess = () => {
              const cursor = req.result;
              if (!cursor) return;
              const row = cursor.value as { gameId?: number; ageGroupId?: number } | null;
              if (row && typeof row.gameId === 'number' && row.ageGroupId === adultId) {
                gameLinkStore.put({ gameId: row.gameId, ageGroupId: youthId });
                cursor.delete();
              }
              cursor.continue();
            };
          }
        }

        if (db.objectStoreNames.contains(STORE_NAMES.META)) {
          transaction.objectStore(STORE_NAMES.META).put({
            key: 'stage43_age_groups_unified_v29',
            value: '1',
            updatedAtUtc: new Date().toISOString(),
          });
        }
      };
    },
  },
  {
    version: 30,
    up: (db, transaction) => {
      for (const spec of STAGE43B_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage43b_search_enhancements_v30',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 31,
    up: (db, transaction) => {
      for (const spec of STAGE44_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage44_content_subtitles_v31',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 32,
    up: (db, transaction) => {
      for (const spec of STAGE45_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage45_trash_and_redirects_v32',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 33,
    up: (db, transaction) => {
      for (const spec of STAGE46_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage46_advisory_polls_and_moderation_v33',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 34,
    up: (db, transaction) => {
      for (const spec of STAGE47_STORE_SPECS) {
        ensureStore(db, transaction, spec);
      }
      if (transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage47_educator_ux_and_sms_otp_v34',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
  {
    version: 35,
    up: (db, transaction) => {
      if (!db.objectStoreNames.contains(STORE_NAMES.VISUAL_ELEMENTS)) {
        for (const spec of STAGE48_STORE_SPECS) {
          ensureStore(db, transaction, spec);
        }
      } else {
        for (const spec of STAGE48_STORE_SPECS) {
          ensureStore(db, transaction, spec);
        }
      }
      if (transaction && db.objectStoreNames.contains(STORE_NAMES.META)) {
        transaction.objectStore(STORE_NAMES.META).put({
          key: 'stage48_visual_elements_v35',
          value: '1',
          updatedAtUtc: new Date().toISOString(),
        });
      }
    },
  },
];

export const STAGE43_MIGRATED_STORES: readonly string[] = [
  STORE_NAMES.USERS,
  STORE_NAMES.CONTENT_AGE_GROUPS,
  STORE_NAMES.GAME_AGE_GROUPS,
  STORE_NAMES.HERO_SLIDES,
  STORE_NAMES.HOME_SHELVES,
  STORE_NAMES.COLLECTIONS,
] as const;

export const STAGE43B_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.SEARCH_SYNONYMS,
  STORE_NAMES.ZERO_RESULT_SEARCHES,
] as const;

export const STAGE44_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.CONTENT_SUBTITLES,
] as const;

export const STAGE45_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.CONTENT_REDIRECTS,
] as const;

export const STAGE46_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.POLLS,
  STORE_NAMES.POLL_RESPONSES,
] as const;

export const STAGE47_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.PLAYBACK_PROGRESS,
  STORE_NAMES.OTP_CHALLENGES,
] as const;

export const STAGE48_OBJECT_STORES: readonly string[] = [
  STORE_NAMES.VISUAL_ELEMENTS,
] as const;

export function applyMigrations(
  db: IDBDatabase,
  oldVersion: number,
  newVersion: number,
  transaction: IDBTransaction | null,
): void {
  for (const migration of DATABASE_MIGRATIONS) {
    if (migration.version > oldVersion && migration.version <= newVersion) {
      migration.up(db, transaction, oldVersion);
    }
  }
}
