import type { ResourceKey } from './fa';

/**
 * Partial experimental English translation dictionary for Stage 30.
 * Any key omitted here falls back automatically and safely to `faResources`.
 */
export const enResources: Partial<Record<ResourceKey, string>> = {
  // Brand & Global
  'app.name': 'Rassam',
  'app.subtitle': 'Persian Educational Content Bank',
  'app.stageLabel': 'Stage {stage} of {total}',
  'app.footerNote': 'Rassam Platform · Age-Adaptive Educational Content Bank',

  // Meta Titles
  'meta.titleFormat': '{page} | {site}',
  'meta.defaultDescription':
    'Rassam — age-adaptive educational content bank with curated articles, films, books, and interactive learning games.',
  'meta.title.home': 'Home',
  'meta.title.catalog': 'Content Bank',
  'meta.title.films': 'Films & Documentaries',
  'meta.title.books': 'Books',
  'meta.title.search': 'Search',
  'meta.title.requests': 'Content Requests',
  'meta.title.health': 'System Health',

  // Header & Navigation
  'layout.header.searchPlaceholder': 'Search title, topic, or keyword...',
  'layout.header.searchAriaLabel': 'Search in Rassam',
  'layout.header.searchAction': 'Search',
  'layout.header.ageGroupLabel': 'Age Group',
  'layout.header.personalize': 'Personalization',
  'layout.header.personalizeActive': 'Personalization On',
  'layout.header.personalizeInactive': 'Personalization Off',
  'layout.header.personalizeToggleAria': 'Toggle smart personalized recommendations',
  'layout.header.favoritesAriaLabel': 'Bookmarks',
  'layout.header.favoritesLabel': 'Bookmarks',
  'layout.header.favoritesCountAria': 'My Bookmarks ({count})',
  'layout.header.accountAction': 'Login / Account',
  'layout.header.mobileLoginAction': 'Login',
  'layout.drawer.languageLabel': 'Display Language',
  'layout.header.profileAction': 'My Profile',
  'layout.header.adminPanelAction': 'Admin Panel',
  'layout.header.changePasswordAction': 'Change Password',
  'layout.header.logoutAction': 'Logout',
  'admin.topbar.switchToDark': 'Lapis Night',
  'admin.topbar.switchToLight': 'Light Mode',
  'admin.topbar.themeToggleAria': 'Toggle light and dark theme',
  'admin.sidebar.group.overview': 'Overview',
  'admin.sidebar.group.content': 'Content & Portals',
  'admin.sidebar.group.moderation': 'Moderation & Engagement',
  'admin.sidebar.group.users': 'Users & Access',
  'admin.sidebar.group.system': 'System & Maintenance',
  'admin.home.desc.moderationDesk': 'Quickly review pending items, comments, and reports awaiting moderator decisions',
  'admin.home.desc.polls': 'Create advisory questions and review user feedback to support moderator decisions',
  'admin.home.desc.collections': 'Organize learning pathways, thematic dossiers, and multi-part series',
  'admin.home.desc.linkHealth': 'Monitor broken links and external references across contents and sources',
  'layout.header.menuToggleAria': 'Toggle navigation menu',
  'layout.header.languageSwitchAria': 'Switch interface language',
  'layout.header.languageFaLabel': 'فارسی',
  'layout.header.languageEnLabel': 'EN',
  'layout.header.languageExperimentalNotice':
    'Experimental English mode is active; untranslated sections safely fall back to Persian.',
  'layout.header.languageFallbackLabel': 'Automatic Persian fallback is enabled for untranslated strings.',

  'layout.nav.categoriesButton': 'Browse Topics',
  'layout.nav.home': 'Home',
  'layout.nav.contentBank': 'Content Bank',
  'layout.nav.films': 'Films & Docs',
  'layout.nav.books': 'Books',
  'layout.nav.games': 'Educational Games',
  'layout.nav.requests': 'Content Requests',
  'layout.nav.health': 'System Health',
  'layout.nav.devComponents': 'Components Lab',
  'layout.nav.sampleNoticeTitle': 'Notice',
  'layout.nav.closeNotice': 'Dismiss',

  // Footer
  'layout.footer.studioTitle': 'Rassam Studio',
  'layout.footer.studioDesc':
    'An age-adaptive Persian content bank designed for safe, fast, and accessible learning across mobile and desktop.',
  'layout.footer.quickAccessTitle': 'Quick Access',
  'layout.footer.linkHome': 'Home',
  'layout.footer.linkContentBank': 'Content Bank',
  'layout.footer.linkFilms': 'Films & Docs',
  'layout.footer.linkBooks': 'Books',
  'layout.footer.linkGames': 'Educational Games',
  'layout.footer.linkRequests': 'Content Requests',
  'layout.footer.linkAccount': 'Login / Account',
  'layout.footer.linkProfile': 'User Profile',
  'layout.footer.linkHealth': 'System Health',
  'layout.footer.linkComponents': 'Components Lab',
  'layout.footer.supportTitle': 'Guide & Policies',
  'layout.footer.noStaticPages': 'No guide pages have been published yet.',
  'layout.footer.linkAbout': 'About Us',
  'layout.footer.linkContact': 'Contact Us',
  'layout.footer.linkTerms': 'Terms of Use',
  'layout.footer.linkPrivacy': 'Privacy Policy',

  // Age Gate Header Strip
  'ageGate.headerSwitchLabel': 'Age: {name}',
  'ageGate.headerUnselectedLabel': 'Select Age Group',
  'ageGate.headerAriaLabel': 'Switch age group and adaptive theme',

  // Home Page
  'home.page.loading': 'Loading homepage slides and shelves...',
  'home.page.activeAgeStrip': 'Showing content tailored for: {age}',
  'home.page.unsetAgeStrip': 'All active age groups (Select age group)',
  'home.page.changeAgeLink': 'Change age group',
  'home.page.viewAllShelf': 'View all',
  'home.page.generalTopic': 'General',
  'home.page.trendingViewsBadge': '{count} views this week',
  'home.page.exploreCatalogButton': 'Explore Content Bank',
  'home.page.requestContentButton': 'Request Content',

  // Catalog & Filters
  'catalog.resultsCount': '{count} items found',
  'catalog.sort.label': 'Sort by:',
  'catalog.sort.latest': 'Latest',
  'catalog.sort.most_viewed': 'Most Viewed',
  'catalog.sort.most_liked': 'Most Liked',
  'catalog.filters.title': 'Filters',
  'catalog.filters.mobileButton': 'Filters',
  'catalog.filters.mobileButtonCount': 'Filters ({count})',
  'catalog.filters.clearAll': 'Clear all filters',
  'catalog.filters.section.topics': 'Topics',
  'catalog.filters.section.formats': 'Formats',
  'catalog.filters.section.tags': 'Tags',
  'catalog.filters.section.persons': 'Persons',
  'catalog.filters.section.impacts': 'Impact Level',
  'catalog.filters.section.ages': 'Target Age Group',

  // Content Formats
  'content.format.Video': 'Video',
  'content.format.Audio': 'Audio',
  'content.format.Article': 'Article',
  'content.format.Image': 'Image',
  'content.format.Pdf': 'PDF Document',
  'content.format.Presentation': 'Presentation',
  'content.format.Book': 'Book',
  'content.format.Film': 'Film',

  // Content Detail
  'contentDetail.meta.publishedAt': 'Published',
  'contentDetail.meta.viewCount': '{count} views',
  'contentDetail.meta.downloadCount': '{count} downloads',
  'contentDetail.meta.likeCount': '{count} likes',
  'contentDetail.meta.duration': '{minutes} min read / watch',
  'contentDetail.meta.impactLevel': 'Impact Level',
  'contentDetail.meta.targetAges': 'Suitable For',
  'contentDetail.meta.allAges': 'All Age Groups',
  'contentDetail.meta.backToBank': 'Back to Content Bank',
  'contentDetail.sources.title': 'Verified Sources & References',
  'contentDetail.related.title': 'Related Content',

  // Games Portal
  'games.portal.badge': 'HTML5 Educational Games Portal',
  'games.portal.exclusiveBadge': 'Rassam Studio Exclusive',
  'games.portal.title': 'Rassam Educational Games',
  'games.portal.openAction': 'Play Game',

  // Health i18n Card
  'health.card.i18n.title': 'Multilingual & Translation Coverage (fa / en)',
  'health.card.i18n.subtitle':
    'Experimental English dictionary coverage report with safe fallback to Persian',
  'health.card.i18n.activeLanguageLabel': 'Active Language',
  'health.card.i18n.totalKeysLabel': 'Total Source Keys (fa.ts)',
  'health.card.i18n.translatedKeysLabel': 'Translated Keys (en.ts)',
  'health.card.i18n.untranslatedKeysLabel': 'Untranslated Keys (Persian Fallback)',
  'health.card.i18n.coverageLabel': 'English Translation Coverage',
  'health.card.i18n.percentValue': '{percent}%',
  'health.card.i18n.toggleUntranslatedShow': 'Show {count} untranslated keys',
  'health.card.i18n.toggleUntranslatedHide': 'Hide untranslated keys',
  'health.card.i18n.downloadTxtButton': 'Download Report (.txt)',
  'health.card.i18n.downloadJsonButton': 'Download Report (.json)',
  'health.card.i18n.tableKeyHeader': 'Resource Key',
  'health.card.i18n.tableFaHeader': 'Persian Reference',

  // Stage 32: Collections -> Content Pathways
  'meta.title.collections': 'Content Pathways',
  'layout.nav.collections': 'Content Pathways',
  'layout.footer.linkCollections': 'Content Pathways',
  'admin.nav.collections': 'Content Pathways',

  'collections.kind.all': 'All Pathways',
  'collections.kind.Dossier': 'Thematic Dossier',
  'collections.kind.Course': 'Course & Learning Path',
  'collections.kind.Series': 'Multi-Part Series',
  'collections.status.1': 'Draft',
  'collections.status.2': 'Published',
  'collections.status.3': 'Archived',

  'collections.portal.title': 'Content Pathways',
  'collections.portal.subtitle':
    'Structured learning paths, curated editorial dossiers, and multi-part series assembled from Rassam content.',
  'collections.portal.searchLabel': 'Search collections',
  'collections.portal.searchPlaceholder': 'Search dossier, course, or keyword...',
  'collections.portal.searchButton': 'Search',
  'collections.portal.clearSearch': 'Clear search',
  'collections.portal.loading': 'Loading collections and dossiers...',
  'collections.portal.emptyTitle': 'No published collections match the current filter.',
  'collections.portal.emptyBody':
    'Try adjusting your filters or search query, or explore the full Content Bank.',
  'collections.portal.stepsCount': '{count} steps',
  'collections.portal.durationMinutes': '{minutes} min',
  'collections.portal.allAges': 'All Ages',
  'collections.portal.featuredLabel': 'Featured',
  'collections.portal.progressSummary': '{completed} of {total} steps completed',
  'collections.portal.openAction': 'View Collection',
  'collections.portal.resultsCount': '{count} collections',

  'collections.detail.breadcrumbHome': 'Home',
  'collections.detail.breadcrumbCollections': 'Content Pathways',
  'collections.detail.loading': 'Loading curriculum and steps...',
  'collections.detail.backToPortal': 'Back to Collections',
  'collections.detail.progressLabel': '{completed} of {total} steps completed',
  'collections.detail.progressPercent': '{percent}%',
  'collections.detail.startCta': 'Start Path',
  'collections.detail.continueCta': 'Continue Next Step',
  'collections.detail.reviewCta': 'Review From Start',
  'collections.detail.curriculumTitle': 'Curriculum & Steps',
  'collections.detail.ungroupedSection': 'Path Steps',
  'collections.detail.stepNumber': 'Step {number}',
  'collections.detail.lastVisited': 'Last visited',
  'collections.detail.markCompleteAria': 'Mark step as completed',
  'collections.detail.unmarkCompleteAria': 'Mark step as incomplete',
  'collections.detail.completedLabel': 'Completed',
  'collections.detail.openStep': 'Open Content',
  'collections.detail.emptyStepsTitle':
    'No steps are currently available for the active age group.',
  'collections.detail.emptyStepsBody':
    'You can return to the Collections portal or switch your age group.',

  'collections.banner.partOf': 'Part of',
  'collections.banner.stepPosition': 'Part {current} of {total}',
  'collections.banner.markStep': 'Complete Step',
  'collections.banner.stepCompleted': 'Completed',
  'collections.banner.completeAndNext': 'Complete & Next',
  'collections.banner.prevStep': 'Previous Step',
  'collections.banner.nextStep': 'Next Step',
  'collections.banner.viewCollection': 'View All Steps',
  'collections.banner.switchCollection': 'Other collections ({count})',

  'admin.collections.title': 'Manage Content Pathways',
  'admin.collections.subtitle':
    'Organize existing content items into curated dossiers, courses, and multi-part series without duplicating media files.',
  'admin.collections.newButton': 'New Collection',
  'admin.collections.filter.searchLabel': 'Search title or slug',
  'admin.collections.filter.searchPlaceholder': 'Collection title, summary, or slug...',
  'admin.collections.filter.statusAll': 'All Statuses',
  'admin.collections.filter.kindAll': 'All Types',
  'admin.collections.loading': 'Loading collections...',
  'admin.collections.emptyTitle': 'No collections have been created yet.',
  'admin.collections.emptyBody':
    'Click "New Collection" to create your first thematic dossier, course, or series.',
  'admin.collections.col.title': 'Title & Slug',
  'admin.collections.col.kind': 'Kind',
  'admin.collections.col.status': 'Status',
  'admin.collections.col.steps': 'Steps',
  'admin.collections.col.updatedAt': 'Updated',
  'admin.collections.col.actions': 'Actions',
  'admin.collections.stepsSummary': '{published} published / {total} steps',
  'admin.collections.editButton': 'Edit & Steps',
  'admin.collections.deleteButton': 'Delete',
  'admin.collections.viewPublicButton': 'View Public',
  'admin.collections.confirmDeleteTitle': 'Delete Collection',
  'admin.collections.confirmDeleteBody':
    'Are you sure you want to delete "{title}"? Its step list and learner progress will be removed, while original content items stay intact.',
  'admin.collections.confirmDeleteAction': 'Delete Collection',
  'admin.collections.cancelButton': 'Cancel',

  'admin.collections.editor.createTitle': 'Create New Collection',
  'admin.collections.editor.editTitle': 'Edit Collection & Steps',
  'admin.collections.editor.metadataSection': 'Metadata & Publishing Settings',
  'admin.collections.editor.titleLabel': 'Collection Title',
  'admin.collections.editor.titlePlaceholder': 'e.g. Media Literacy Course for Teens',
  'admin.collections.editor.slugLabel': 'URL Slug',
  'admin.collections.editor.slugPlaceholder': 'Auto-generated from title if empty',
  'admin.collections.editor.slugHint': 'Unique; max 220 characters.',
  'admin.collections.editor.kindLabel': 'Collection Kind',
  'admin.collections.editor.statusLabel': 'Publish Status',
  'admin.collections.editor.summaryLabel': 'Summary',
  'admin.collections.editor.summaryPlaceholder':
    'Short overview of this course or dossier (max 600 chars)...',
  'admin.collections.editor.introLabel': 'Editorial Intro (optional, sanitized HTML)',
  'admin.collections.editor.introPlaceholder':
    '<p>Background context, prerequisites, or reading guide...</p>',
  'admin.collections.editor.introHint': 'Unsafe HTML tags and scripts are automatically stripped.',
  'admin.collections.editor.coverLabel': 'Cover Image (optional)',
  'admin.collections.editor.coverUploadButton': 'Upload Cover Image',
  'admin.collections.editor.coverUploading': 'Uploading cover...',
  'admin.collections.editor.coverRemoveButton': 'Remove Cover',
  'admin.collections.editor.ageGroupsLabel': 'Target Age Groups',
  'admin.collections.editor.ageGroupsHint':
    'Leave all unchecked to make this collection universal (all ages).',
  'admin.collections.editor.featuredLabel': 'Mark as featured collection',

  'admin.collections.editor.stepsSection': 'Step Builder & Ordering ({count})',
  'admin.collections.editor.stepsHint':
    'Search existing content items and order them into sections. Publishing requires at least 1 published content item.',
  'admin.collections.editor.searchContentLabel': 'Add Content from Content Bank',
  'admin.collections.editor.searchContentPlaceholder': 'Search by title or slug...',
  'admin.collections.editor.addStepButton': 'Add Step',
  'admin.collections.editor.alreadyAdded': 'Added',
  'admin.collections.editor.noContentMatches': 'No matching content items found.',
  'admin.collections.editor.emptySteps':
    'No steps added yet. Search above to add content items to this collection.',
  'admin.collections.editor.sectionTitlePlaceholder':
    'Section / Chapter heading (optional, e.g. Module 1: Basics)',
  'admin.collections.editor.stepNotePlaceholder':
    'Short editorial note for this step (optional, max 300 chars)',
  'admin.collections.editor.moveUp': 'Move Up',
  'admin.collections.editor.moveDown': 'Move Down',
  'admin.collections.editor.removeStep': 'Remove Step',
  'admin.collections.editor.saveButton': 'Save Collection',
  'admin.collections.editor.savingButton': 'Saving...',

  'admin.collections.feedback.saved': 'Collection and step order saved successfully.',
  'admin.collections.feedback.deleted': 'Collection deleted successfully.',
  'admin.collections.error.TITLE_REQUIRED': 'Collection title is required.',
  'admin.collections.error.TITLE_TOO_LONG': 'Title cannot exceed 200 characters.',
  'admin.collections.error.SUMMARY_REQUIRED': 'Summary is required when publishing.',
  'admin.collections.error.SUMMARY_TOO_LONG': 'Summary cannot exceed 600 characters.',
  'admin.collections.error.INVALID_KIND': 'Selected collection kind is invalid.',
  'admin.collections.error.PUBLISH_REQUIRES_ITEM':
    'Publishing requires at least one Published content item in the collection.',
  'admin.collections.error.COLLECTION_NOT_FOUND': 'Collection was not found.',
  'admin.collections.error.generic': 'Failed to save collection.',
  'admin.collections.error.coverUploadFailed': 'Cover image upload failed.',

  // Stage 32 Unit Tests
  'tests.stage32.idbV22MigrationAndStageConfig.name':
    'IndexedDB v22 migration (collections, collectionItems, collectionProgress) and Stage 32 config',
  'tests.stage32.idbV22MigrationAndStageConfig.desc':
    'Verifies the 3 new Stage 32 object stores, indexes, envConfig.stageNumber >= 32, and databaseVersion >= 22.',
  'tests.stage32.adminRbacAndContentReuse.name':
    'Admin content.manage RBAC, step ordering, and reusing one ContentItem across two collections',
  'tests.stage32.adminRbacAndContentReuse.desc':
    'Ensures Guest/Member get 404, unauthorized Staff gets 403 + WARN log, authorized Staff/SuperAdmin get 200, and one item is shared across two collections cleanly.',
  'tests.stage32.childSafetyCollectionAndInnerItems.name':
    'Child-safety hard filtering on non-child collections and non-child inner items',
  'tests.stage32.childSafetyCollectionAndInnerItems.desc':
    'Hides adult-only collections (and returns not_found on direct slug) and filters adult-only items inside universal collections for child age group while showing them for adult.',
  'tests.stage32.progressTrackingAndContentBannerNav.name':
    'User/guest progress tracking and prev/next navigation in content detail banner',
  'tests.stage32.progressTrackingAndContentBannerNav.desc':
    'Verifies toggleStepCompletedAsync progress percentages and getCollectionsContainingContentAsync prev/next step resolution.',

  // Stage 33: Multi-Subtitle Video Support (.vtt / .srt) & Multilingual Content Translation Linking
  'content.fileKind.Subtitle': 'Video Subtitle',
  'contentDetail.player.subtitleLabel': 'Subtitles',
  'contentDetail.player.subtitleOff': 'Off',
  'contentDetail.translations.label': 'Other Languages',
  'contentDetail.translations.ariaLabel': 'Switch to another language version of this content',

  'admin.subtitles.sectionTitle': 'Video Subtitles (.vtt / .srt)',
  'admin.subtitles.sectionHint':
    'Upload .vtt or .srt subtitle files (stored privately and safely converted to WebVTT on playback) or attach a direct external .vtt URL.',
  'admin.subtitles.uploadButton': 'Upload Subtitle (.vtt / .srt)',
  'admin.subtitles.uploading': 'Uploading subtitle...',
  'admin.subtitles.externalToggle': 'Attach external .vtt subtitle URL',
  'admin.subtitles.externalUrlLabel': 'Direct Subtitle URL (.vtt)',
  'admin.subtitles.externalUrlPlaceholder': 'https://cdn.example.com/subtitles/en.vtt',
  'admin.subtitles.externalAddButton': 'Add Subtitle URL',
  'admin.subtitles.langLabel': 'Subtitle Language',
  'admin.subtitles.trackLabel': 'Player Track Label',
  'admin.subtitles.trackLabelPlaceholder': 'e.g. فارسی, English, العربية',
  'admin.subtitles.defaultTrack': 'Default track',
  'admin.subtitles.setAsDefault': 'Set as default',
  'admin.subtitles.removeButton': 'Remove subtitle',
  'admin.subtitles.empty': 'No subtitle tracks attached to this video yet.',
  'admin.subtitles.sourceLocal': 'Stored file',
  'admin.subtitles.sourceExternal': 'External URL',
  'admin.subtitles.error.invalidUrl':
    'Invalid subtitle URL; only valid http:// or https:// links are allowed.',
  'admin.subtitles.feedback.added':
    'Subtitle added to list. Save the content item to persist changes.',

  'admin.translations.sectionTitle': 'Multilingual Translation Links',
  'admin.translations.sectionHint':
    'Link translated versions of this item across languages so visitors can switch seamlessly between editions.',
  'admin.translations.saveFirstHint':
    'Save this content item as a draft first to link it with other language versions.',
  'admin.translations.linkedListTitle': 'Linked Language Versions ({count})',
  'admin.translations.emptyLinked': 'No other language versions are linked to this item yet.',
  'admin.translations.unlinkButton': 'Unlink',
  'admin.translations.editSiblingLink': 'Edit',
  'admin.translations.searchLabel': 'Search & Link Another Language Version',
  'admin.translations.searchPlaceholder': 'Search translated item by title or slug...',
  'admin.translations.searchButton': 'Search',
  'admin.translations.searching': 'Searching...',
  'admin.translations.linkButton': 'Link Translation',
  'admin.translations.linking': 'Linking...',
  'admin.translations.noMatches': 'No linkable content items matched your search.',
  'admin.translations.sameFormatHint': 'Same format',
  'admin.translations.feedback.linked': 'Translation link saved successfully.',
  'admin.translations.feedback.unlinked': 'Translation link removed successfully.',
  'admin.translations.error.notFound': 'Selected content item was not found.',
  'admin.translations.error.selfLink': 'A content item cannot be linked to itself.',
  'admin.translations.error.duplicateLanguage':
    'Another item with the same language already exists in this translation group.',
  'admin.translations.error.generic': 'Failed to update translation link.',

  // Stage 33 Unit Tests
  'tests.stage33.idbV23MigrationAndConfig.name':
    'IndexedDB v23 migration (contentTranslations) and Stage 33 config',
  'tests.stage33.idbV23MigrationAndConfig.desc':
    'Verifies contentTranslations object store creation with by_groupKey and unique by_contentId indexes plus envConfig.stageNumber >= 33.',
  'tests.stage33.subtitleValidationAndSrtConversion.name':
    'Subtitle .vtt/.srt validation, malicious <script> rejection, and SRT-to-VTT conversion',
  'tests.stage33.subtitleValidationAndSrtConversion.desc':
    'Validates .vtt/.srt files, rejects script payloads with FILE_SIGNATURE_MISMATCH, and verifies comma-to-dot WEBVTT conversion.',
  'tests.stage33.multiSubtitlePersistenceAndPublishRule.name':
    'Multi-subtitle persistence (fa/en/ar), single default track, and publish main-file exclusion',
  'tests.stage33.multiSubtitlePersistenceAndPublishRule.desc':
    'Persists subtitleLang, subtitleLabel, and a single isDefaultTrack without letting validateForPublish treat subtitles as Main files.',
  'tests.stage33.translationLinkingChildSafetyAndRbac.name':
    'Multilingual linking (fa/en/ar), duplicate language 400, child-safety filter, and RBAC 403/404',
  'tests.stage33.translationLinkingChildSafetyAndRbac.desc':
    'Links fa/en/ar items, rejects duplicate languages (400), hides adult-only links for children, and enforces 403+WARN for unauthorized Staff and 404 for Member/Guest.',

  // Stage 34: Adaptive Video Streaming (HLS / DASH) & Multi-Quality Playback
  'content.fileKind.StreamManifest': 'Adaptive Stream Manifest',
  'contentDetail.player.qualityLabel': 'Quality',
  'contentDetail.player.qualityAuto': 'Auto',
  'contentDetail.player.qualityAutoActive': 'Auto ({quality})',
  'contentDetail.player.modeHls': 'Adaptive HLS',
  'contentDetail.player.modeDash': 'Adaptive DASH',
  'contentDetail.player.modeMultiQuality': 'Multi-Quality',
  'contentDetail.player.fallbackToProgressiveNotice':
    'Adaptive stream was unavailable; playback switched automatically to the progressive video file.',
  'contentDetail.player.dashUnsupportedNotice':
    'This browser does not support native DASH (.mpd) playback and no progressive video fallback is attached.',
  'contentDetail.player.streamErrorNotice':
    'Unable to load the adaptive stream. Please check your connection or try again.',

  'admin.content.files.qualityLabel': 'Video Quality',
  'admin.content.files.qualityUnset': 'Unspecified',

  'admin.stream.sectionTitle': 'Adaptive Streaming (HLS .m3u8 / DASH .mpd)',
  'admin.stream.sectionHint':
    'Attach an HTTPS/S3 .m3u8 or .mpd manifest URL or upload a manifest file so the player adapts video quality to viewer bandwidth. A valid stream manifest satisfies the main media requirement for Video and Film publishing.',
  'admin.stream.urlLabel': 'Stream Manifest URL (.m3u8 / .mpd)',
  'admin.stream.urlPlaceholder': 'https://stream.example.com/videos/lesson/master.m3u8',
  'admin.stream.protocolLabel': 'Stream Protocol',
  'admin.stream.protocolAuto': 'Auto-detect from URL',
  'admin.stream.addUrlButton': 'Add Stream URL',
  'admin.stream.uploadButton': 'Upload Manifest File (.m3u8 / .mpd)',
  'admin.stream.uploading': 'Uploading manifest...',
  'admin.stream.empty': 'No adaptive stream manifest attached to this video yet.',
  'admin.stream.sourceExternal': 'External / S3 URL',
  'admin.stream.sourceLocal': 'Stored file',
  'admin.stream.removeButton': 'Remove manifest',
  'admin.stream.error.invalidUrl':
    'Invalid manifest URL; only valid http:// or https:// links are allowed.',
  'admin.stream.feedback.added':
    'Stream manifest added to list. Save the content item to persist changes.',

  // Stage 34 Unit Tests
  'tests.stage34.manifestValidationAndSecurity.name':
    'Manifest .m3u8/.mpd validation and XSS/XXE payload rejection',
  'tests.stage34.manifestValidationAndSecurity.desc':
    'Accepts valid #EXTM3U and <MPD> manifests while rejecting <script> XSS and <!ENTITY XXE payloads with FILE_SIGNATURE_MISMATCH.',
  'tests.stage34.manifestParsingAndQualityPicker.name':
    'HLS/DASH manifest parsing and network-aware quality selection',
  'tests.stage34.manifestParsingAndQualityPicker.desc':
    'Verifies parseHlsMasterPlaylist and parseDashManifest resolution/bandwidth extraction plus pickRecommendedQualityIndex across saveData, 2g, 3g, and fast 4g.',
  'tests.stage34.publishValidatorStreamManifest.name':
    'Publish validation accepts StreamManifest for Video/Film and rejects Subtitle-only items',
  'tests.stage34.publishValidatorStreamManifest.desc':
    'Confirms validateForPublish accepts valid StreamManifest files for Video/Film without a separate Main file while still rejecting Subtitle-only items.',
  'tests.stage34.playbackSourcesCspAndConfig.name':
    'Playback source resolution, Stage 34 CSP validation, and envConfig stage 34',
  'tests.stage34.playbackSourcesCspAndConfig.desc':
    'Verifies resolveVideoPlaybackSources separation/sorting, updated index.html CSP passing validateCspPolicy, and envConfig.stageNumber >= 34.',

  // Stage 35: Deep Study Tools & Lightweight Offline Reading (PWA)
  'study.highlight.toolbarAria': 'Text highlight toolbar',
  'study.highlight.action': 'Highlight',
  'study.highlight.withNote': 'Highlight + Note',
  'study.color.label': 'Highlight color',
  'study.color.yellow': 'Yellow',
  'study.color.green': 'Green',
  'study.color.blue': 'Blue',
  'study.action.close': 'Close',
  'study.action.edit': 'Edit',
  'study.action.delete': 'Delete',
  'study.action.saveChanges': 'Save changes',
  'study.action.cancel': 'Cancel',
  'study.timestamp.bookmarkMoment': 'Bookmark moment',
  'study.timestamp.savedMoments': 'Bookmarked moments',
  'study.timestamp.captureCurrent': 'Use current time',
  'study.panel.heading': 'Personal Study Tools (Notes, Highlights & Bookmarks)',
  'study.panel.privateHint': 'Your notes and highlights are strictly private and visible only to you.',
  'study.panel.empty': 'No highlights, notes, or media timestamps saved for this item yet.',
  'study.export.markdown': 'Export Markdown',
  'study.export.plainText': 'Export Plain Text',
  'study.kind.note': 'Note',
  'study.kind.highlight': 'Highlight',
  'study.kind.timestamp': 'Timestamp',
  'study.form.quoteLabel': 'Selected quote',
  'study.form.quotePlaceholder': 'Select text in the article or type a quote here...',
  'study.form.timestampLabel': 'Time (seconds)',
  'study.form.noteLabel': 'Personal note',
  'study.form.notePlaceholder': 'Write your reflection, summary, or study note...',
  'study.form.saveButton': 'Save study entry',
  'study.filter.all': 'All',
  'study.filter.highlights': 'Highlights',
  'study.filter.notes': 'Notes',
  'study.filter.timestamps': 'Timestamps',

  'offline.action.saveButton': 'Save for Offline Reading',
  'offline.action.savedButton': 'Saved for Offline Reading',
  'offline.action.savedNotice': 'Lightweight offline reading pack saved to this device.',
  'offline.action.removedNotice': 'Removed from your offline reading library.',
  'offline.viewer.fallbackNotice': 'Viewing your saved offline reading copy (available without internet).',
  'offline.banner.message': 'You are offline — your saved reading items remain available.',
  'offline.banner.openLibrary': 'Offline Library',

  'pwa.install.button': 'Install App (PWA)',
  'pwa.install.iosHint': 'On iOS Safari, tap Share and choose "Add to Home Screen" to install this app.',

  'profile.tab.study': 'Notes & Offline',
  'profile.study.notesTitle': 'My Study Notes & Highlights',
  'profile.study.notesSubtitle': 'Browse, search, and export all of your private highlights, notes, and media timestamps',
  'profile.study.exportAllMarkdown': 'Export All (.md)',
  'profile.study.searchPlaceholder': 'Search by title, quote, or note text...',
  'profile.study.notesEmpty': 'No study notes or highlights found yet.',
  'profile.study.offlineTitle': 'Offline Reading Library (PWA)',
  'profile.study.offlineSubtitle': '{count} saved items for offline reading',
  'profile.study.offlineEmpty': 'No items saved for offline reading yet. Use "Save for Offline Reading" on any content page.',
  'profile.study.openOfflineItem': 'Open',
  'profile.study.removeOfflineItem': 'Remove from offline library',

  // Stage 35 Unit Tests
  'tests.stage35.idbV24AndConfig.name':
    'IndexedDB v24 migration (studyNotes / offlinePacks), Stage 35 config, and feature flag invariants',
  'tests.stage35.idbV24AndConfig.desc':
    'Verifies envConfig.stageNumber >= 35, databaseVersion >= 24, studyNotes/offlinePacks in v24 migration, and FEATURE_FLAG_KEYS remains 7 keys.',
  'tests.stage35.studyCrudIsolationAndExport.name':
    'Study entry CRUD, XSS stripping, cross-actor 403 isolation, and Markdown/Text export',
  'tests.stage35.studyCrudIsolationAndExport.desc':
    'Strips <script> tags from quotes/notes, rejects cross-actor updates/deletes with 403 FORBIDDEN, and formats Markdown & plain-text exports.',
  'tests.stage35.offlinePackAndChildSafety.name':
    'Offline reading packs and child-safety filtering across offline library and study notes',
  'tests.stage35.offlinePackAndChildSafety.desc':
    'Confirms getOfflinePackBySlugAsync, listOfflinePacksAsync, and listAllEntriesForActorAsync hide adult-only items for child age groups.',
  'tests.stage35.pwaCspAndBackupExclusion.name':
    'PWA CSP compliance, offlinePacks backup exclusion, and safe Service Worker registration',
  'tests.stage35.pwaCspAndBackupExclusion.desc':
    'Verifies CSP policy passes validateCspPolicy with 0 issues, offlinePacks is excluded from .bak snapshots, and registerPwaServiceWorkerAsync never throws when unsupported.',

  // Stage 36: Content Revision History, Diff Comparison & One-Click Rollback
  'admin.content.form.changeNoteLabel': 'Revision change note (optional):',
  'admin.content.form.changeNotePlaceholder':
    'e.g. Updated citations, refined summary, or fixed typos...',
  'admin.content.form.historyButton': 'Revision History',
  'admin.content.form.historyButtonWithCount': 'Revision History ({count})',
  'admin.content.form.rollbackReloadSuccess':
    'The selected revision has been restored and reloaded into the editor.',
  'admin.content.list.historyAction': 'History',

  'admin.revisions.modalTitle': 'Revision History — {title}',
  'admin.revisions.loading': 'Loading revision history...',
  'admin.revisions.emptyTitle': 'No revisions recorded for this content yet.',
  'admin.revisions.emptyHint':
    'Saving, publishing, archiving, or restoring this content will automatically create immutable snapshots here.',
  'admin.revisions.timelineHeading': 'Version Timeline',
  'admin.revisions.countBadge': '{count} revisions',
  'admin.revisions.versionLabel': 'v{version}',
  'admin.revisions.versionOption': 'v{version} — {date}',
  'admin.revisions.latestBadge': 'Current',
  'admin.revisions.tab.preview': 'Version Preview',
  'admin.revisions.tab.compare': 'Compare Diff',
  'admin.revisions.common.close': 'Close',
  'admin.revisions.common.yes': 'Yes',
  'admin.revisions.common.no': 'No',

  'admin.revisions.event.created': 'Created',
  'admin.revisions.event.updated': 'Updated',
  'admin.revisions.event.published': 'Published',
  'admin.revisions.event.archived': 'Archived',
  'admin.revisions.event.restoredToDraft': 'Restored to Draft',
  'admin.revisions.event.rollback': 'Rollback',
  'admin.revisions.event.rollbackFrom': 'Rolled back to v{version}',

  'admin.revisions.meta.format': 'Format',
  'admin.revisions.meta.languageCode': 'Language',
  'admin.revisions.meta.isFeatured': 'Featured',
  'admin.revisions.meta.readWatchMinutes': 'Duration (minutes)',
  'admin.revisions.meta.thumbnailKey': 'Thumbnail',
  'admin.revisions.meta.statusAtSnapshot': 'Status at snapshot',
  'admin.revisions.meta.sources': 'Sources',
  'admin.revisions.meta.topicIds': 'Topics',
  'admin.revisions.meta.tagIds': 'Tags',
  'admin.revisions.meta.personIds': 'Persons',
  'admin.revisions.meta.ageGroupIds': 'Age groups',

  'admin.revisions.preview.minutes': '{count} min',
  'admin.revisions.preview.bodyHeading': 'Sanitized Body Snapshot',
  'admin.revisions.preview.emptyBody': 'This revision has no body content.',
  'admin.revisions.preview.sourcesHeading': 'Captured Sources ({count})',
  'admin.revisions.preview.noSources': 'No sources were attached in this revision.',

  'admin.revisions.compare.fromLabel': 'From revision (older)',
  'admin.revisions.compare.toLabel': 'To revision (newer)',

  'admin.revisions.diff.added': 'added',
  'admin.revisions.diff.removed': 'removed',
  'admin.revisions.diff.noChanges': 'No changes',
  'admin.revisions.diff.modeWord': 'Word-level diff',
  'admin.revisions.diff.modeLine': 'Line-level diff (long text)',
  'admin.revisions.diff.fieldTitle': 'Title',
  'admin.revisions.diff.fieldSummary': 'Summary',
  'admin.revisions.diff.fieldBody': 'Body',
  'admin.revisions.diff.metadataHeading': 'Metadata, Sources & Taxonomy Changes',
  'admin.revisions.diff.noMetadataChanges': 'No metadata or taxonomy changes detected.',

  'admin.revisions.rollback.button': 'Restore this version',
  'admin.revisions.rollback.confirmTitle': 'Confirm rollback to version {version}',
  'admin.revisions.rollback.safeHint':
    'Revision history is never deleted. Rolling back appends a new rollback revision while preserving the live URL slug, media files, and view/download counters.',
  'admin.revisions.rollback.noteLabel': 'Rollback reason (optional)',
  'admin.revisions.rollback.notePlaceholder':
    'e.g. Reverting unintended edits to the previous verified text...',
  'admin.revisions.rollback.confirmAction': 'Confirm & Restore',
  'admin.revisions.rollback.downgradeToDraftAction': 'Restore & Downgrade to Draft',
  'admin.revisions.rollback.publishValidationBlocked':
    'This older revision does not meet current publishing requirements. You may restore it while downgrading the content status to Draft.',
  'admin.revisions.rollback.success':
    'Content successfully restored to version {version} and recorded as a new revision.',

  'admin.revisions.error.notFound': 'The requested revision was not found.',
  'admin.revisions.error.loadFailed': 'Failed to load revision history.',
  'admin.revisions.error.rollbackFailed': 'Failed to roll back content revision.',

  // Stage 36 Unit Tests
  'tests.stage36.schemaConfigAndBackup.name':
    'IndexedDB v25 (contentRevisions), 3-state ContentStatus invariant, Stage 36 config & .bak inclusion',
  'tests.stage36.schemaConfigAndBackup.desc':
    'Verifies contentRevisions store and indexes in migration v25, ContentStatus stays strictly 3-state (Draft/Published/Archived), FEATURE_FLAG_KEYS stays 7 keys, and contentRevisions is included in .bak snapshots.',
  'tests.stage36.autoRevisionLifecycleAndDedup.name':
    'Automatic revision lifecycle (created, updated with changeNote, no-op dedup, published, archived, restored)',
  'tests.stage36.autoRevisionLifecycleAndDedup.desc':
    'Verifies saveDraft, identical no-op deduplication, publishContent, archiveContent, and restoreToDraft record monotonically increasing versions with accurate event types.',
  'tests.stage36.textDiffAndMetadataComparison.name':
    'Pure-TS Persian/English diff engine (word & line modes), XSS-safe HTML stripping & metadata diff',
  'tests.stage36.textDiffAndMetadataComparison.desc':
    'Verifies computeTextDiff word and long-text line fallback modes, htmlToReadableLines XSS stripping, and compareContentRevisions metadata/taxonomy/sources detection.',
  'tests.stage36.rollbackImmutabilityAndPublishGuard.name':
    'Append-only rollback preserving slug/files/counters, searchText rebuild & Published validation guard',
  'tests.stage36.rollbackImmutabilityAndPublishGuard.desc':
    'Confirms rollback creates a new rollback revision with restoredFromVersion, preserves slug/files/viewCount, rebuilds searchText, and enforces publish validation unless downgradeToDraftIfInvalid is confirmed.',
  'tests.stage36.retentionPruningAndRbac.name':
    'Retention pruning with monotonic versionNumber and content.manage RBAC enforcement',
  'tests.stage36.retentionPruningAndRbac.desc':
    'Verifies oldest revisions beyond maxRevisions are pruned while versionNumber keeps incrementing, and confirms 404 for Member/Guest and 403 + WARN log for unauthorized Staff.',

  // Stage 37: Automated Broken Link Checker & Link Rot Monitor
  'admin.nav.linkHealth': 'Link Health',
  'admin.linkHealth.staleBadgeAria': 'Link health scan is overdue',
  'admin.linkHealth.title': 'Broken Link Checker & External Source Health',
  'admin.linkHealth.subtitle':
    'Scan content citations, external files, and inline body links on demand to identify broken, timed-out, or invalid URLs.',
  'admin.linkHealth.lastScanLabel': 'Last scan: {date}',
  'admin.linkHealth.neverScanned': 'Not scanned yet',
  'admin.linkHealth.scope.ariaLabel': 'Link scan content scope',
  'admin.linkHealth.scope.publishedOnly': 'Published only',
  'admin.linkHealth.scope.allContents': 'All content',

  'admin.linkHealth.action.startScan': 'Start Link Scan',
  'admin.linkHealth.action.stopScan': 'Stop Scan',
  'admin.linkHealth.action.exportCsv': 'Export CSV',
  'admin.linkHealth.action.exportJson': 'Export JSON',
  'admin.linkHealth.action.editContent': 'Edit Content',
  'admin.linkHealth.action.recheck': 'Recheck',

  'admin.linkHealth.progress.preparing': 'Extracting links from content items...',
  'admin.linkHealth.progress.counter': 'Checked {scanned} of {total} links',
  'admin.linkHealth.progress.brokenSoFar': 'Broken so far: {count}',

  'admin.linkHealth.feedback.scanCompleted':
    'Scan completed: checked {total} links and found {broken} broken.',
  'admin.linkHealth.feedback.scanCancelled':
    'Scan stopped after checking {scanned} links. The previous saved report was preserved.',
  'admin.linkHealth.feedback.rechecked': 'Link rechecked; updated status: {status}',
  'admin.linkHealth.staleNoticeNever':
    'No link health scan has been run yet. Click "Start Link Scan" to audit external links across your library.',
  'admin.linkHealth.staleNoticeDated':
    'The last link scan ran on {date} (more than 14 days ago). Running a fresh scan is recommended.',
  'admin.linkHealth.corsNotice':
    'Browser note: Some external servers block cross-origin HTTP status inspection via CORS. When reachable over the network, those links are marked "CORS restricted (reachable)" and can be opened directly in a new tab.',

  'admin.linkHealth.kpi.total': 'Total Checked',
  'admin.linkHealth.kpi.ok': 'Healthy',
  'admin.linkHealth.kpi.broken': 'Broken',
  'admin.linkHealth.kpi.timeout': 'Timed Out',
  'admin.linkHealth.kpi.corsOpaque': 'CORS Restricted',
  'admin.linkHealth.kpi.invalid': 'Invalid',

  'admin.linkHealth.status.ok': 'Healthy',
  'admin.linkHealth.status.broken': 'Broken',
  'admin.linkHealth.status.timeout': 'Timed Out',
  'admin.linkHealth.status.corsOpaque': 'CORS Restricted (Reachable)',
  'admin.linkHealth.status.invalid': 'Invalid',

  'admin.linkHealth.origin.source': 'Citation / Source',
  'admin.linkHealth.origin.externalFile': 'External File',
  'admin.linkHealth.origin.bodyAnchor': 'Inline Body Link',

  'admin.linkHealth.filter.all': 'All',
  'admin.linkHealth.filter.searchPlaceholder': 'Search by content title, label, or URL...',
  'admin.linkHealth.filter.originLabel': 'Filter by link origin',
  'admin.linkHealth.filter.originAll': 'All link origins',

  'admin.linkHealth.loading': 'Loading latest link health report...',
  'admin.linkHealth.emptyTitle': 'No link scan report yet',
  'admin.linkHealth.emptyBody':
    'Click "Start Link Scan" to inspect citations, external files, and inline HTML links across your content.',
  'admin.linkHealth.noFilterMatches': 'No links match the active filters.',

  'admin.linkHealth.table.colStatus': 'Status',
  'admin.linkHealth.table.colContent': 'Content',
  'admin.linkHealth.table.colOrigin': 'Origin',
  'admin.linkHealth.table.colUrl': 'URL',
  'admin.linkHealth.table.colActions': 'Actions',

  'admin.linkHealth.csv.colHttpStatus': 'HTTP Status',
  'admin.linkHealth.csv.colLatencyMs': 'Latency (ms)',
  'admin.linkHealth.csv.colLabel': 'Link Label',
  'admin.linkHealth.csv.colError': 'Error Details',
  'admin.linkHealth.csv.colCheckedAt': 'Checked At',
  'admin.linkHealth.unit.ms': 'ms',

  'admin.linkHealth.error.reportNotFound': 'The requested link report entry was not found.',
  'admin.linkHealth.error.scanFailed': 'Running the link health scan failed.',
  'admin.linkHealth.error.recheckFailed': 'Rechecking the link failed.',

  // Stage 37 Unit Tests
  'tests.stage37.idbV26AndConfig.name':
    'IndexedDB v26 (linkCheckReports), Stage 37 config & .bak snapshot exclusion',
  'tests.stage37.idbV26AndConfig.desc':
    'Verifies migration v26 defines linkCheckReports with 4 indexes, envConfig is updated to Stage 37 / DB v26, FEATURE_FLAG_KEYS stays 7 keys, and linkCheckReports is excluded from .bak snapshots.',
  'tests.stage37.linkExtractionAndFiltering.name':
    'Link extraction from sources, external files & HTML anchors with scope filtering & dedup',
  'tests.stage37.linkExtractionAndFiltering.desc':
    'Verifies extractLinksFromContents collects sources, external files (ignoring local files), and body <a href> links while skipping #, /, mailto:, and tel:, filtering publishedOnly, and deduplicating.',
  'tests.stage37.scanConcurrencyRecheckAndCsv.name':
    'Bounded scan concurrency (<= 4), URL dedup cache, single recheck & formula-safe CSV',
  'tests.stage37.scanConcurrencyRecheckAndCsv.desc':
    'Verifies peak concurrency <= 4, per-scan URL deduplication, all 5 link statuses, recheckSingleLinkAsync persistence update, and UTF8_BOM CSV with formula neutralization.',
  'tests.stage37.rbacEnforcement.name':
    'content.manage RBAC enforcement on LinkHealthService',
  'tests.stage37.rbacEnforcement.desc':
    'Verifies Member/Guest receive 404, unauthorized Staff receive 403 with a WARN log, and authorized Staff and SuperAdmin receive 200 across all LinkHealthService operations.',

  // Stage 38: Bundle Optimization, Route-Level Lazy Loading & Modular i18n Splitting
  'common.loadingRoute': 'Loading page...',
  'health.card.tests.loadingChunks': 'Loading test suite modules...',
  'health.card.tests.stageSelectorLabel': 'Select test stage',
  'health.card.tests.allStagesOption': 'All stages (1–46)',
  'health.card.tests.stage43bOption': 'Stage 43b',
  'health.card.tests.stage44Option': 'Stage 44',
  'health.card.tests.stage45Option': 'Stage 45',
  'health.card.tests.stage46Option': 'Stage 46',
  'health.card.tests.stageOption': 'Stage {stage}',
  'health.card.tests.runSelectedStage': 'Run selected stage',
  'tests.stage38.configAndTestRegistry.name':
    'Stage 38 config & dynamic Stage 1–38 test loader registry',
  'tests.stage38.configAndTestRegistry.desc':
    'Verifies stageNumber/totalStages >= 38, databaseVersion stays intact, and stageTestRegistry registers lazy loaders for all stages 1 through 38.',
  'tests.stage38.modularI18nSplitting.name':
    'Modular Persian i18n splitting integrity (zero overlap, full parity & lazy loading)',
  'tests.stage38.modularI18nSplitting.desc':
    'Verifies public/admin/healthTests namespaces have zero overlapping keys, sum to faResources, keep admin/test keys out of public, and merge dynamically via loadLocaleNamespaceAsync.',

  // Stage 39: High-Scale Performance Engine (Smart Cache, Inverted Index, Cursor Pagination & Analytics Compaction)
  'admin.backup.compaction.title': 'Raw Analytics Event Compaction (> 90 Days)',
  'admin.backup.compaction.subtitle':
    'Raw view and download events older than the selected retention window are aggregated into dailyStats first and then pruned to keep database queries and backup archives fast and compact.',
  'admin.backup.compaction.retentionLabel': 'Raw event retention window',
  'admin.backup.compaction.option30Days': 'Last 30 days',
  'admin.backup.compaction.option90Days': 'Last 90 days (Recommended)',
  'admin.backup.compaction.option180Days': 'Last 180 days',
  'admin.backup.compaction.rawViewsLabel': 'Raw view events',
  'admin.backup.compaction.rawDownloadsLabel': 'Raw download events',
  'admin.backup.compaction.dailyStatsLabel': 'Daily summary rows',
  'admin.backup.compaction.watermarkLabel': 'Protected dailyStats watermark',
  'admin.backup.compaction.watermarkNone': 'Not compacted yet',
  'admin.backup.compaction.safetyNotice':
    'Historical statistics guarantee: Before any raw row is removed, all metrics are aggregated into dailyStats and protected with a date watermark so historical reports are never lost.',
  'admin.backup.compaction.runButton': 'Compact Old Raw Events',
  'admin.backup.compaction.runningButton': 'Aggregating & compacting...',
  'admin.backup.compaction.successFeedback':
    'Compaction complete: pruned {views} view events and {downloads} download events before {cutoff} (historical dailyStats preserved).',
  'admin.backup.compaction.nothingToPruneFeedback':
    'Aggregation complete; no raw analytics events older than {cutoff} needed pruning.',
  'admin.backup.compaction.errorForbidden':
    'You lack the required permission (backup.manage or settings.manage) to compact analytics events.',
  'admin.backup.compaction.errorFailed': 'Analytics raw event compaction failed.',
  'health.card.performance.title': 'Performance & Scalability (Search Engine & Analytics)',
  'health.card.performance.subtitle':
    'Monitors the Persian inverted search index, smart catalog TTL cache, and raw analytics event storage.',
  'health.card.performance.refreshButton': 'Refresh Metrics',
  'health.card.performance.clearCacheButton': 'Clear Catalog Cache',
  'health.card.performance.cacheClearedFeedback':
    'Catalog cache cleared; the search index will rebuild on the next query.',
  'health.card.performance.engineKindLabel': 'Search Engine Kind',
  'health.card.performance.engineLocal': 'Local Inverted Index',
  'health.card.performance.engineRemote': 'Remote Search',
  'health.card.performance.indexedDocsLabel': 'Indexed Documents',
  'health.card.performance.uniqueTokensLabel': 'Unique Indexed Tokens',
  'health.card.performance.cacheStatusLabel': 'Catalog Cache State',
  'health.card.performance.cacheWarm': 'Warm (Active)',
  'health.card.performance.cacheCold': 'Cold (Empty)',
  'health.card.performance.cacheHitsMissesLabel': 'Cache Hits / Misses',
  'health.card.performance.cacheHitsMissesValue': '{hits} hits / {misses} loads ({ratio}%)',
  'health.card.performance.rawViewsLabel': 'Raw View Events (viewEvents)',
  'health.card.performance.rawDownloadsLabel': 'Raw Download Events (downloadEvents)',
  'health.card.performance.dailyStatsLabel': 'Daily Summary Rows (dailyStats)',
  'health.card.performance.prunedBeforeLabel': 'Analytics Pruned Watermark',
  'health.card.performance.prunedBeforeNone': 'Not compacted',
  'tests.stage39.invertedIndexAndCursorPagination.name':
    '5,000-item benchmark, Persian/English inverted index & lossless cursor pagination',
  'tests.stage39.invertedIndexAndCursorPagination.desc':
    'Benchmarks 5,000 synthetic Persian/English items for sub-second multi-token/prefix search (including Persian/Latin digits and Arabic Kaf/Yeh) and verifies cursor pagination traverses every record with zero duplicates or skips.',
  'tests.stage39.smartCacheAndWriteInvalidation.name':
    'Smart catalog TTL cache & automatic/manual write invalidation',
  'tests.stage39.smartCacheAndWriteInvalidation.desc':
    'Verifies consecutive queries hit the warm cache (cacheHits > 0) and that publishing new content or calling invalidateCache immediately surfaces the new item in the catalog and search index.',
  'tests.stage39.analyticsCompactionAndWatermarkSafety.name':
    'Safe raw analytics compaction & permanent dailyStats preservation after re-aggregation',
  'tests.stage39.analyticsCompactionAndWatermarkSafety.desc':
    'Aggregates 120-day-old events before pruning them, keeps 5-day-old events intact, and verifies a subsequent full aggregateDailyStatsAsync run never deletes historical dailyStats before the watermark.',
  'tests.stage39.rbacAndConfig.name':
    'Analytics compaction RBAC (404/403/200) & Stage 39 config without DB migration',
  'tests.stage39.rbacAndConfig.desc':
    'Verifies Guest/Member receive 404, unauthorized Staff receive 403 with a WARN log, authorized Staff and SuperAdmin receive 200, and envConfig has stageNumber >= 39 with databaseVersion unchanged at 26.',
  'admin.survival.title': 'Portable Data Survival System (Multi-Sheet Excel, CSV & Text Archive)',
  'admin.survival.subtitle':
    'Database-independent human-readable exports (multi-sheet RTL Excel, RFC-4180 CSV, and Smart-Import text) with strict secret and PII redaction.',
  'admin.survival.policyBanner':
    'Automated archiving every 3 days · Auto-purge unused files after 14 days',
  'admin.survival.securityNote':
    'Privacy guarantee: passwords, sessions, S3 keys, member emails, and phone numbers are never included in survival exports.',
  'admin.survival.meta.nextRun': 'Next Auto-Archive',
  'admin.survival.meta.lastAutoRun': 'Last Auto-Archive',
  'admin.survival.meta.neverAutoRun': 'Not run yet',
  'admin.survival.meta.totalSize': 'Total Archive Size',
  'admin.survival.meta.countValue': '{count} stored archives',
  'admin.survival.devMode.title': '1-Minute Auto-Archive Test Mode (Development Only)',
  'admin.survival.devMode.desc':
    'Creates a scheduled survival Excel workbook and runs expiry checks every 1 minute instead of every 3 days.',
  'admin.survival.devMode.toggleAria': 'Toggle 1-minute survival auto-archive test mode',
  'admin.survival.action.exportExcel': 'Create & Download Full Excel (.xls)',
  'admin.survival.action.exportCsv': 'Export Contents CSV (.csv)',
  'admin.survival.action.exportTxt': 'Smart-Import Text Archive (.txt)',
  'admin.survival.action.purgeNow': 'Purge Expired Files Now',
  'admin.survival.action.exporting': 'Generating archive...',
  'admin.survival.action.purging': 'Checking & purging...',
  'admin.survival.action.download': 'Download',
  'admin.survival.action.pin': 'Pin (Keep Forever)',
  'admin.survival.action.unpin': 'Unpin',
  'admin.survival.action.delete': 'Delete',
  'admin.survival.format.excel_xls': 'Multi-Sheet Excel (.xls)',
  'admin.survival.format.csv_flat': 'Flat CSV (.csv)',
  'admin.survival.format.smart_template_txt': 'Smart-Import Text (.txt)',
  'admin.survival.trigger.Scheduled': 'Auto (3-Day)',
  'admin.survival.trigger.Manual': 'Manual',
  'admin.survival.storage.local_db': 'Local Vault',
  'admin.survival.storage.host_storage': 'Host / S3 + Local',
  'admin.survival.table.colFile': 'File & Format',
  'admin.survival.table.colTrigger': 'Trigger',
  'admin.survival.table.colCreated': 'Created At',
  'admin.survival.table.colSizeHash': 'Size & SHA-256',
  'admin.survival.table.colLifecycle': 'Usage & Expiry',
  'admin.survival.table.colActions': 'Actions',
  'admin.survival.lifecycle.pinned': 'Pinned (exempt from auto-purge)',
  'admin.survival.lifecycle.daysRemaining': '{days} days until auto-purge',
  'admin.survival.lifecycle.expiringToday': 'Expiring today',
  'admin.survival.lifecycle.accessCount': 'Downloaded {count} times',
  'admin.survival.lifecycle.unused': 'Never downloaded',
  'admin.survival.loading': 'Loading survival archives...',
  'admin.survival.emptyTitle': 'No survival archives stored yet',
  'admin.survival.emptyBody':
    'Use one of the export buttons above (Excel workbook, CSV, or Smart-Import text) to create your first portable archive.',
  'admin.survival.feedback.created':
    'Archive "{fileName}" was created, saved, and downloaded (retained for 14 days from last access).',
  'admin.survival.feedback.downloaded':
    'SHA-256 integrity verified for "{fileName}" and retention extended by 14 days.',
  'admin.survival.feedback.pinned':
    '"{fileName}" is now pinned and exempt from 14-day auto-purge.',
  'admin.survival.feedback.unpinned':
    '"{fileName}" was unpinned and is again subject to 14-day idle auto-purge.',
  'admin.survival.feedback.deleted': 'Archive "{fileName}" was deleted.',
  'admin.survival.feedback.purged':
    'Purged {count} expired unused archive(s) (freed {size}).',
  'admin.survival.feedback.purgeNothing': 'No expired archives needed purging.',
  'admin.survival.error.loadFailed': 'Failed to load survival archives.',
  'admin.survival.error.createFailed': 'Failed to generate survival export.',
  'admin.survival.error.downloadFailed': 'Failed to download survival export.',
  'admin.survival.error.checksumMismatch':
    'Security alert: SHA-256 checksum mismatch detected; download aborted.',
  'admin.survival.error.actionFailed': 'Failed to update survival archive.',
  'admin.survival.panelLoadingFallback': 'Loading portable survival export panel...',
  'tests.stage40.migrationV27AndBackupExclusion.name':
    'Migration v27 (survivalExports & survivalExportBlobs), Stage 40 config & .bak exclusion',
  'tests.stage40.migrationV27AndBackupExclusion.desc':
    'Verifies v27 creates survivalExports and survivalExportBlobs with indexes, envConfig is Stage 40 / DB v27, and both stores are excluded from .bak snapshots.',
  'tests.stage40.excelXmlHardeningAndRedaction.name':
    'RTL Excel XML hardening (control chars, formula neutralization, 35k-char overflow & redaction)',
  'tests.stage40.excelXmlHardeningAndRedaction.desc':
    'Verifies illegal XML control chars are stripped, formulas are neutralized, 35,000-char body splits losslessly into overflow sheet, RTL flag is present, and zero secrets leak.',
  'tests.stage40.smartImportTxtRoundTrip.name':
    'Lossless Smart-Import .txt round-trip through parseSmartImportText (including | in sources)',
  'tests.stage40.smartImportTxtRoundTrip.desc':
    'Exports a content item with pipe characters in source titles to Smart-Import text and parses it back cleanly with parseSmartImportText.',
  'tests.stage40.schedulerAndIdleAutoPurge.name':
    '3-day auto-archiver, 14-day download TTL refresh & idle auto-purge with mock clock',
  'tests.stage40.schedulerAndIdleAutoPurge.desc':
    'Verifies Day 0 & Day 3 scheduled exports, no duplicate at Day 2, SHA-256 verified download TTL extension at Day 10, pinned preservation, and Day 15 purge.',
  'tests.stage40.rbacBackupManage.name':
    'Survival export RBAC enforcement with backup.manage (404/403/200)',
  'tests.stage40.rbacBackupManage.desc':
    'Verifies Guest/Member get 404, unauthorized Staff get 403 + WARN log, and authorized Staff/SuperAdmin get 200.',
  'tests.stage41.configAndGuardrails.name':
    'Stage 41 config, unchanged DB v27, locked flags/permissions & Stage 1–41 test registry',
  'tests.stage41.configAndGuardrails.desc':
    'Verifies stageNumber/totalStages >= 41, databaseVersion === 27, FEATURE_FLAG_KEYS length 7, ALL_PERMISSION_KEYS length 10, and all 41 stages registered in stageTestRegistry.',
  'tests.stage41.refactoredModulesIntegrity.name':
    'Dynamic import & export integrity of all 4 refactored pages and 19 lazy tab modules',
  'tests.stage41.refactoredModulesIntegrity.desc':
    'Dynamically imports AdminContentFormPage, AdminLayoutPage, AdminPortalsPage, ProfilePage, useAdminContentForm, ContentFormModals, and all 19 lazy tab modules with zero circular dependency errors.',
  'tests.stage41.tabContractsAndHelpers.name':
    'Tab key contracts, Profile route tab extraction, validation-to-tab mapping & helper purity',
  'tests.stage41.tabContractsAndHelpers.desc':
    'Verifies all tab key tuples across the 4 pages, extractProfileTabFromRoute across all 7 profile routes, mapValidationFieldToTab, layout topic tree helpers, and portal status/film helpers.',

  // Stage 42: Complete Content Identity, 2-Tier Impact (Nab/Normal), Smart Import & Survival Export Sync
  'ui.contentCard.nabBadge': 'Featured',
  'ui.contentCard.eliteBadge': 'Specialist',
  'ui.contentCard.internationalBadge': 'International',
  'content.gender.all': 'All',
  'content.gender.male': 'Boys / Men',
  'content.gender.female': 'Girls / Women',
  'content.audienceLevel.public': 'General',
  'content.audienceLevel.elite': 'Specialist',
  'content.impactTier.nab': 'Featured (Nab)',
  'content.impactTier.normal': 'Standard',
  'content.identity.title': 'Complete Content Identity',
  'content.identity.subtitle': 'Extended metadata, target audience, and taxonomy classification',
  'content.identity.impactLabel': 'Impact',
  'content.identity.ageGroups': 'Target Age Groups',
  'content.identity.targetGender': 'Target Gender',
  'content.identity.audienceLevel': 'Audience Level',
  'content.identity.international': 'International Audience',
  'content.identity.internationalYes': 'Yes (International)',
  'content.identity.internationalNo': 'No (Local)',
  'content.identity.internationalBadge': 'International',
  'content.identity.publishedDate': 'Publication Date',
  'content.identity.duration': 'Duration',
  'content.identity.minutesUnit': 'min',
  'content.identity.productionYear': 'Production Year',
  'content.identity.speaker': 'Speaker / Presenter',
  'content.identity.speakerName': 'Speaker / Presenter',
  'content.identity.language': 'Content Language',
  'content.identity.reviewDueDate': 'Periodic Review Date',
  'content.identity.categoryTree': 'Category Path',
  'content.identity.sourcesCount': 'Sources Count',
  'content.identity.sourcesCountValue': '{count} documented source(s)',
  'catalog.filters.section.identity': 'Impact & Identity',
  'catalog.filters.onlyNab': 'Featured (Nab) only',
  'catalog.filters.onlyInternational': 'Suitable for international audience',
  'catalog.filters.gender': 'Target Gender',
  'catalog.filters.audienceLevel': 'Audience Level',
  'catalog.filters.allOption': 'All',
  'catalog.chip.onlyNab': 'Impact: Featured (Nab)',
  'catalog.chip.international': 'International',
  'catalog.chip.gender': 'Gender: {value}',
  'catalog.chip.audienceLevel': 'Audience Level: {value}',
  'admin.content.identity.sectionTitle': 'Extended Content Identity',
  'admin.content.identity.sectionSubtitle':
    'Publication date, exact duration (MM:SS), production year, speaker name, and periodic review date displayed in the public identity card.',
  'admin.content.field.publishedDate': 'Publication Date (Optional)',
  'admin.content.field.publishedDatePlaceholder': 'e.g. 1405/04/15',
  'admin.content.field.durationSeconds': 'Exact Duration (MM:SS or HH:MM:SS)',
  'admin.content.field.durationSecondsPlaceholder': 'e.g. 04:30 or 01:15:00',
  'admin.content.field.durationPreview': 'Preview: {formatted}',
  'admin.content.field.productionYear': 'Production Year (Optional)',
  'admin.content.field.productionYearPlaceholder': 'e.g. 1404 or 2025',
  'admin.content.field.speakerName': 'Speaker / Presenter (Optional)',
  'admin.content.field.speakerNamePlaceholder': 'Primary speaker or presenter name...',
  'admin.content.field.reviewDueDate': 'Periodic Review Date (Optional)',
  'admin.content.field.reviewDueDatePlaceholder': 'e.g. 1406/04/15',
  'admin.content.field.targetGender': 'Target Gender',
  'admin.content.field.audienceLevel': 'Audience Level',
  'admin.content.field.isInternational': 'Suitable for international audience',
  'admin.content.field.isInternationalHint':
    'When enabled, this item appears in the international filter and displays the International badge.',
  'admin.content.taxonomy.impactTierHint':
    'Choose the simplified 2-tier impact level between Standard and Featured (Nab).',
  'admin.content.taxonomy.impactTierNormalDesc': 'Standard content item in the content bank',
  'admin.content.taxonomy.impactTierNabDesc': 'High-impact curated item with prominent Featured (Nab) badge',
  'admin.content.error.invalidDuration':
    'Invalid duration format; use MM:SS (e.g. 04:30), HH:MM:SS, or a positive minute count.',
  'admin.content.error.invalidProductionYear':
    'Production year must be a valid 4-digit Jalali (1200–1500) or Gregorian (1800–2150) year.',
  'admin.smartImport.warning.invalidInternational':
    'The [بین‌المللی] value could not be recognized and defaulted to No.',
  'tests.stage42.migrationV28AndPersistence.name':
    'Non-destructive IDB v28 migration, 9-field Content Identity persistence & .bak backup preservation',
  'tests.stage42.migrationV28AndPersistence.desc':
    'Verifies v28 content indexes, saving and reading all 9 Stage 42 identity fields, invalid duration/year rejection, and full preservation in .bak snapshots.',
  'tests.stage42.impactTierAndCatalogFilters.name':
    '2-tier Impact mapping (Nab/Normal), legacy compatibility & new public catalog filters',
  'tests.stage42.impactTierAndCatalogFilters.desc':
    'Verifies normalizeImpactTier with legacy (low/medium/high) and new (nab/normal) labels plus catalog filtering by onlyNab, isInternationalOnly, targetGender, and audienceLevel.',
  'tests.stage42.smartImportAllTagsAndLegacyCompat.name':
    'Smart Import parsing of all 9 Stage 42 tags (MM:SS, speaker auto-link) & legacy template compatibility',
  'tests.stage42.smartImportAllTagsAndLegacyCompat.desc':
    'Verifies extracting all 9 new tags, MM:SS/HH:MM:SS duration parsing, auto-linking existing speaker Person without auto-creation, and 100% compatibility with legacy templates.',
  'tests.stage42.survivalExportAndBackupSync.name':
    'Stage 40 survival export sync (RTL Excel, CSV & Smart-Import .txt) with Stage 42 identity fields',
  'tests.stage42.survivalExportAndBackupSync.desc':
    'Verifies all Stage 42 fields appear in RTL Excel XML, flat CSV, and Smart-Import .txt with zero secret leakage and lossless round-trip via parseSmartImportText.',
  'tests.stage42.guardrailsAndI18nIntegrity.name':
    'CSP compliance, locked flags/permissions, 3-state ContentStatus & Stage 42 i18n integrity',
  'tests.stage42.guardrailsAndI18nIntegrity.desc':
    'Verifies stageNumber/totalStages >= 42, databaseVersion >= 28, FEATURE_FLAG_KEYS length 7, ALL_PERMISSION_KEYS length 10, 3-state ContentStatus, valid CSP, omitted health.card.logs.title in en.ts, and zero Persian namespace overlap.',
  'home.page.filterAgesInBankLink': 'Filter age groups in Content Bank',
  'catalog.filters.ageCheckboxHint':
    'Your age group is checked by default. Uncheck it to browse all public content, or check another age group without changing your account.',
  'catalog.filters.showAllAges': 'Show all age groups',
  'catalog.filters.ownAgeBadge': '(Your age)',
  'catalog.filters.ageRangeBetween': '{min}–{max} yrs',
  'catalog.filters.ageRangePlus': '{min}+ yrs',
  'catalog.internationalPriorityNotice':
    'In non-Persian mode, language-matched, subtitled, and International-tagged content is prioritized first while keeping age filters strict.',
  'catalog.empty.zeroLeakDesc':
    'No published content matches the selected age group and filters yet. To keep age targeting accurate, items from other age groups are not mixed in.',
  'tests.stage43.canonicalAgeGroupsAndV29Migration.name':
    'Unified 3 canonical age groups (4–9, 10–15, 16+) & non-destructive IDB v29 migration',
  'tests.stage43.canonicalAgeGroupsAndV29Migration.desc':
    'Verifies canonical 3-group projection, legacy adult->youth normalization without data loss, and non-destructive IndexedDB v29 migration.',
  'tests.stage43.exclusiveOverSharedPriority.name':
    'Exclusive-over-shared age prioritization & seamless legacy adult->youth unification',
  'tests.stage43.exclusiveOverSharedPriority.desc':
    'Verifies content exclusively targeting 1 canonical age group ranks strictly ahead of newer multi-age shared content, including legacy adult links mapped to youth.',
  'tests.stage43.zeroLeakOnScarceOrEmptyAge.name':
    'Strict zero-leak rule on empty/scarce age groups & full catalog access via ages=all',
  'tests.stage43.zeroLeakOnScarceOrEmptyAge.desc':
    'Verifies empty or scarce age filters never backfill items from other age groups and clearing the age checkbox (ages=all) opens all public content.',
  'tests.stage43.smartInternationalPriorityWithZeroLeak.name':
    'Smart foreign-language international & subtitle prioritization with zero age leakage',
  'tests.stage43.smartInternationalPriorityWithZeroLeak.desc':
    'Verifies non-Persian mode ranks language/subtitle matches (tier 2) and international items (tier 1) ahead of Persian-only items while strictly preserving zero-leak age filtering.',
  'tests.stage43.hashParamsAndGuardrails.name':
    'ages=all hash state, Stage 43 guardrails (v29, CSP, flags, permissions) & i18n integrity',
  'tests.stage43.hashParamsAndGuardrails.desc':
    'Verifies ages=all hash parsing/serialization, stageNumber/totalStages >= 43, databaseVersion >= 29, locked flags/permissions, CSP validity, omitted health.card.logs.title, and stages 1–43 registry.',
  'catalog.tempAgeBanner.allAges':
    'Temporary filter active: viewing content for all age groups (your profile age group has not changed).',
  'catalog.tempAgeBanner.customAges':
    'Temporary age filter active: {ages} (your profile age group has not changed).',
  'catalog.tempAgeBanner.resetToMyAge': 'Back to my age group ({age})',
  'catalog.tempAgeBanner.resetDefault': 'Reset to default',
  'admin.taxonomy.tab.synonyms': 'Search Synonyms',
  'admin.taxonomy.tab.synonymsCount': 'Search Synonyms ({count})',
  'admin.taxonomy.synonyms.title': 'Search Synonyms Dictionary',
  'admin.taxonomy.synonyms.subtitle':
    'Define equivalent term groups (including multi-word phrases like "AI" and "Artificial Intelligence") for query-time search expansion.',
  'admin.taxonomy.synonyms.termsLabel': 'Equivalent terms & phrases',
  'admin.taxonomy.synonyms.termsPlaceholder': 'e.g. cartoon, animation, animated',
  'admin.taxonomy.synonyms.termsHint':
    'Separate terms with commas (,) or slashes (/) — minimum 2 distinct terms.',
  'admin.taxonomy.synonyms.addButton': 'Add Synonym Group',
  'admin.taxonomy.synonyms.listHeading': 'Registered Synonym Groups ({count})',
  'admin.taxonomy.synonyms.loading': 'Loading search synonyms dictionary...',
  'admin.taxonomy.synonyms.empty': 'No synonym groups registered yet.',
  'admin.taxonomy.synonyms.termsCountBadge': '{count} synonyms',
  'admin.taxonomy.synonyms.editTitle': 'Edit Synonym Group',
  'admin.taxonomy.synonyms.enabledLabel': 'Enable this synonym group in search',
  'admin.taxonomy.synonyms.deleteTitle': 'Delete Synonym Group',
  'admin.taxonomy.synonyms.deleteConfirm':
    'Are you sure you want to delete the synonym group "{terms}"?',
  'admin.taxonomy.synonyms.feedback.created':
    'New synonym group saved and search cache updated.',
  'admin.taxonomy.synonyms.feedback.updated':
    'Synonym group updated and search cache refreshed.',
  'admin.taxonomy.synonyms.feedback.toggled':
    'Synonym group status toggled successfully.',
  'admin.taxonomy.synonyms.feedback.deleted': 'Synonym group deleted successfully.',
  'admin.taxonomy.synonyms.error.minTwoTerms':
    'Each synonym group must contain at least 2 distinct terms (minimum 2 characters each).',
  'admin.taxonomy.synonyms.error.notFound': 'Requested synonym group was not found.',
  'admin.dashboard.tabs.ariaLabel': 'Analytics dashboard sections',
  'admin.dashboard.tabs.analytics': 'Analytics & Stats',
  'admin.dashboard.tabs.zeroResultRadar': 'Zero-Result Search Radar',
  'admin.radar.title': 'Zero-Result Search Radar (Content Gap Discovery)',
  'admin.radar.subtitle':
    'Aggregates user searches that returned zero results grouped by age scope (strict {cap}-record cap to prevent storage bloat).',
  'admin.radar.exportCsvButton': 'Export Excel (CSV)',
  'admin.radar.clearAddressedButton': 'Clear Addressed',
  'admin.radar.clearAllButton': 'Clear All Radar',
  'admin.radar.kpi.uniqueQueries': 'Unique Queries',
  'admin.radar.kpi.totalMisses': 'Total Zero-Result Hits',
  'admin.radar.kpi.unaddressed': 'Needs Content',
  'admin.radar.kpi.addressed': 'Addressed / Reviewed',
  'admin.radar.filter.searchLabel': 'Filter queries',
  'admin.radar.filter.searchPlaceholder': 'Part of search query...',
  'admin.radar.filter.ageScopeLabel': 'Age Scope',
  'admin.radar.filter.statusLabel': 'Status',
  'admin.radar.scope.any': 'All recorded scopes',
  'admin.radar.scope.child': 'Child (4–9)',
  'admin.radar.scope.teen': 'Teen (10–15)',
  'admin.radar.scope.youth': 'Youth & Adult (16+)',
  'admin.radar.scope.all': 'All Ages / General',
  'admin.radar.status.all': 'All statuses',
  'admin.radar.status.unaddressed': 'Needs content',
  'admin.radar.status.addressed': 'Addressed / Reviewed',
  'admin.radar.loading': 'Loading Zero-Result Search Radar...',
  'admin.radar.emptyTitle': 'No zero-result searches recorded for this filter',
  'admin.radar.emptyBody':
    'Whenever users search for a term (min 2 chars) that yields zero results, it will be aggregated here.',
  'admin.radar.table.colQuery': 'Search Query',
  'admin.radar.table.colAgeScope': 'Age Scope',
  'admin.radar.table.colCount': 'Miss Count',
  'admin.radar.table.colLastSearched': 'Last Searched',
  'admin.radar.table.colStatus': 'Status',
  'admin.radar.table.colAction': 'Action',
  'admin.radar.action.markAddressed': 'Mark Addressed',
  'admin.radar.action.markUnaddressed': 'Reopen',
  'admin.radar.clearConfirmTitle': 'Clear Radar Records',
  'admin.radar.clearConfirmButton': 'Confirm Clear',
  'admin.radar.clearAddressedConfirmBody':
    'Remove all zero-result search records marked as addressed/reviewed?',
  'admin.radar.clearAllConfirmBody':
    'Clear all recorded zero-result searches? This action cannot be undone.',
  'admin.radar.feedback.markedAddressed': 'Marked "{query}" as addressed/reviewed.',
  'admin.radar.feedback.markedUnaddressed': 'Reopened "{query}" as needing content.',
  'admin.radar.feedback.cleared': 'Cleared {count} records from Zero-Result Search Radar.',
  'admin.radar.feedback.csvExported':
    'Exported Zero-Result Search Radar CSV (UTF-8 BOM, Excel-safe).',
  'admin.radar.error.notFound': 'Zero-result radar record was not found.',
  'tests.stage43b.portalAgeHardeningAndZeroLeak.name':
    'Unified Stage 43 age rules across all portals, hard EN age boundary & ageContextService exports',
  'tests.stage43b.portalAgeHardeningAndZeroLeak.desc':
    'Verifies exclusive-over-shared priority and zero-leak rules via ageRuleService across Home, Films, Books, and Games portals, strict non-Persian age boundaries, and preserved ageContextService exports.',
  'tests.stage43b.smartImportAndSurvivalExportCanonicalAges.name':
    'Zero-warning adult->youth mapping in Smart Import & canonical 3-group labels in Stage 40 exports',
  'tests.stage43b.smartImportAndSurvivalExportCanonicalAges.desc':
    'Verifies parseSmartImportText maps adult/بزرگسال cleanly to canonical youth with zero warnings and Stage 40 Excel/CSV/Smart-Template exports emit clean 3-group labels with lossless round-trip.',
  'tests.stage43b.searchSynonymsAndCacheInvalidation.name':
    'Search Synonyms (single & multi-word), IDB v30 migration, .bak support & automatic cache invalidation',
  'tests.stage43b.searchSynonymsAndCacheInvalidation.desc':
    'Verifies query-time synonym expansion ("کارتون"<->"انیمیشن", "هوش مصنوعی"<->"AI"), disabled group exclusion, automatic Stage 39 catalog cache invalidation on synonym/settings updates, and non-destructive v30 migration.',
  'tests.stage43b.zeroResultRadarAggregationAndCap.name':
    'Zero-Result Search Radar: age-scope aggregation, dedup window, strict 500-cap & formula-safe CSV',
  'tests.stage43b.zeroResultRadarAggregationAndCap.desc':
    'Verifies <2-char rejection, normalizedQuery+ageScope aggregation, short-window deduplication, strict 500-record cap pruning (addressed/lowest-count first), addressed toggle, and UTF-8 BOM formula-safe CSV.',
  'tests.stage43b.guardrailsAndRegistry.name':
    'CSP, locked flags/permissions, 3-state ContentStatus, i18n integrity & Stage 43b registry',
  'tests.stage43b.guardrailsAndRegistry.desc':
    'Verifies databaseVersion >= 30, FEATURE_FLAG_KEYS (7), ALL_PERMISSION_KEYS (10), 3-state ContentStatus, valid CSP, omitted health.card.logs.title in en.ts, zero Persian namespace overlap, and Stage 43b in STAGE_TEST_LOADERS.',
  'contentDetail.player.subtitleSettingsToggle': 'Caption style',
  'contentDetail.player.subtitleSettingsTitle': 'Subtitle font size and background settings',
  'contentDetail.player.subtitleFontSizeLabel': 'Font size',
  'contentDetail.player.subtitleSizeSm': 'Small',
  'contentDetail.player.subtitleSizeMd': 'Medium',
  'contentDetail.player.subtitleSizeLg': 'Large',
  'contentDetail.player.subtitleBgLabel': 'Caption background',
  'contentDetail.player.subtitleBgTransparent': 'Standard translucent',
  'contentDetail.player.subtitleBgHardsub': 'Hardsub cover (opaque dark)',
  'admin.content.form.tab.subtitles': 'Subtitles',
  'admin.subtitles44.title': 'Multilingual Subtitles Manager',
  'admin.subtitles44.subtitle':
    'Upload or paste .srt/.vtt subtitles with automatic UTF-8 / Windows-1256 detection, validation, timing shift, and full backup & survival export persistence.',
  'admin.subtitles44.trackCountSummary': '{count} languages',
  'admin.subtitles44.composerTitle': 'Add or Replace Subtitle',
  'admin.subtitles44.langLabel': 'Subtitle language',
  'admin.subtitles44.langCustomOption': 'Custom language (2-3 letter code)',
  'admin.subtitles44.customLangLabel': 'Custom language code',
  'admin.subtitles44.customLangPlaceholder': 'e.g. it or id',
  'admin.subtitles44.displayLabel': 'Player display label',
  'admin.subtitles44.displayLabelPlaceholder': 'e.g. Persian or English',
  'admin.subtitles44.defaultCheckbox': 'Default subtitle for this clip',
  'admin.subtitles44.inputModeAria': 'Subtitle input mode',
  'admin.subtitles44.modeUpload': 'Upload file (.srt / .vtt)',
  'admin.subtitles44.modePaste': 'Paste text directly',
  'admin.subtitles44.uploadFileButton': 'Select subtitle file (.srt / .vtt)',
  'admin.subtitles44.uploadHint':
    'Max 5 MB — .srt files (UTF-8 and Windows-1256) are automatically converted to sanitized WebVTT.',
  'admin.subtitles44.pasteLabel': 'Subtitle text (SRT or WebVTT)',
  'admin.subtitles44.pastePlaceholder': 'Paste WEBVTT or SRT cue lines here...',
  'admin.subtitles44.convertAndValidateButton': 'Convert, Sanitize & Validate',
  'admin.subtitles44.statusValid': 'Valid and ready',
  'admin.subtitles44.statusInvalid': 'Contains structural errors',
  'admin.subtitles44.cueCountMeta': '{count} cues',
  'admin.subtitles44.warningCountMeta': '{count} warnings',
  'admin.subtitles44.shiftLabel': 'Timing sync shift',
  'admin.subtitles44.customShiftPlaceholder': 'e.g. +1.5 or -0.25',
  'admin.subtitles44.applyShiftButton': 'Apply shift',
  'admin.subtitles44.resetTimingButton': 'Reset original timing',
  'admin.subtitles44.previewHeading': 'First 5 cues preview (WebVTT)',
  'admin.subtitles44.warning.duplicateLanguage':
    'A subtitle for "{lang}" already exists. You can confirm replacement when adding.',
  'admin.subtitles44.warning.duplicateLanguageConfirm':
    'A subtitle for "{lang}" already exists. Replace the existing track with this new version?',
  'admin.subtitles44.action.replaceExisting': 'Replace existing subtitle',
  'admin.subtitles44.addTrackButton': 'Add to subtitles list',
  'admin.subtitles44.saveReminder':
    'Changes are persisted when you save draft or publish the content.',
  'admin.subtitles44.listTitle': 'Registered Subtitles for This Clip',
  'admin.subtitles44.emptyList':
    'No subtitles registered yet. Upload or paste an .srt/.vtt subtitle above.',
  'admin.subtitles44.defaultBadge': 'Default',
  'admin.subtitles44.setDefaultButton': 'Set as default',
  'admin.subtitles44.editTextButton': 'Edit VTT text',
  'admin.subtitles44.downloadVttButton': 'Download .vtt',
  'admin.subtitles44.deleteButton': 'Delete',
  'admin.subtitles44.saveEditedTextButton': 'Apply text edits',
  'admin.subtitles44.filesTabBridgeTitle': 'Professional Multilingual Subtitles',
  'admin.subtitles44.filesTabBridgeDesc':
    'Use the dedicated Subtitles tab for automatic .srt to .vtt conversion, validation, timing shift, and multi-language management.',
  'admin.subtitles44.filesTabBridgeCta': 'Open Subtitles tab ({count})',
  'admin.subtitles44.feedback.fileReady':
    'Loaded "{fileName}" and converted to clean WebVTT ({cues} cues).',
  'admin.subtitles44.feedback.pasteReady':
    'Subtitle converted and validated ({cues} cues).',
  'admin.subtitles44.feedback.convertedWithErrors':
    'Converted, but structural timing errors were found; please fix before adding.',
  'admin.subtitles44.feedback.added': 'Added "{label}" subtitle to the list.',
  'admin.subtitles44.feedback.replaced': 'Replaced "{label}" subtitle with the new version.',
  'admin.subtitles44.feedback.editedSaved': 'Subtitle text edits applied.',
  'admin.subtitles44.error.fileTooLarge': 'Subtitle file exceeds the 5 MB size limit.',
  'admin.subtitles44.error.readFailed': 'Failed to read the selected subtitle file.',
  'admin.subtitles44.error.emptyPaste': 'Please paste subtitle text first.',
  'admin.subtitles44.error.customLangRequired':
    'Please enter a valid 2-3 letter language code (e.g. it or id).',
  'admin.subtitles44.error.noSubtitleLoaded':
    'Please upload a .srt/.vtt file or convert pasted text first.',
  'admin.subtitles44.error.invalidVttCannotAdd':
    'Subtitle has structural errors and cannot be added until fixed.',
  'admin.subtitles44.validation.missingHeader': 'Missing standard WEBVTT header.',
  'admin.subtitles44.validation.invalidTimestamp': 'Invalid timestamp format on one or more cues.',
  'admin.subtitles44.validation.startAfterEnd': 'Cue start time is greater than or equal to end time.',
  'admin.subtitles44.validation.noValidCues': 'No valid timing cues were found.',
  'admin.subtitles44.validation.overlappingCues': 'Overlapping timestamps detected between adjacent cues.',
  'admin.subtitles44.validation.emptyCueText': 'One or more cue time ranges have empty text.',
  'tests.stage44.srtConversionEncodingAndBidi.name':
    'SRT->WebVTT conversion, UTF-8/Windows-1256 detection, 5MB cap, XSS sanitization & BiDi',
  'tests.stage44.srtConversionEncodingAndBidi.desc':
    'Verifies BOM/comma/hourless timestamps, ASS/XSS stripping keeping only <b>/<i>/<u>, automatic Windows-1256 Persian decoding, 5MB limit, and RTL/LTR BiDi isolation.',
  'tests.stage44.validationAndTimingShift.name':
    'Subtitle validation (errors & overlap warnings) and timing shift (zero floor & 100ms gap)',
  'tests.stage44.validationAndTimingShift.desc':
    'Verifies missing header, invalid timestamp, start>=end, zero-cue errors, overlap/empty warnings, and positive/negative timing shift clamping to 00:00:00.000 with >= 100ms cue duration.',
  'tests.stage44.serviceUniquenessPlayerPriorityAndV31.name':
    'Subtitle service (409 duplicate, exclusive default, cache & intl boost), player priority & IDB v31',
  'tests.stage44.serviceUniquenessPlayerPriorityAndV31.desc':
    'Verifies (contentId, languageCode) uniqueness (409 + replaceExisting), single default track, Stage 39 cache invalidation & Stage 43 international boost, player priority (saved -> UI lang -> default), exclusive textTracks switching, and non-destructive IDB v31 upgrade.',
  'tests.stage44.backupExcelChunkingTxtAndCleanupExemption.name':
    '100% .bak inclusion, 30,000-char chunked Excel Subtitles sheet, TXT [زیرنویس] & 14-day cleanup exemption',
  'tests.stage44.backupExcelChunkingTxtAndCleanupExemption.desc':
    'Verifies contentSubtitles is backed up in .bak, >45,000-char VTT splits into <=30,000-char Excel chunks with lossless reconstruction, [زیرنویس] TXT blocks preserve Smart-Import round-trip, and active subtitles are exempt from 14-day cleanup.',
  'tests.stage44.guardrailsAndRegistry.name':
    'Stage 44 guardrails (IDB v31, CSP, flags, permissions, 3-state status, i18n & #/health registry)',
  'tests.stage44.guardrailsAndRegistry.desc':
    'Verifies stageNumber/totalStages >= 44, databaseVersion >= 31, FEATURE_FLAG_KEYS (7), ALL_PERMISSION_KEYS (10), 3-state ContentStatus, valid CSP, omitted health.card.logs.title in en.ts, zero Persian namespace overlap, and Stage 44 in STAGE_TEST_LOADERS.',

  // Stage 45: Smart Duplicate Detection, 30-Day Non-Destructive Trash & Safe Redirects
  'contentDetail.redirectedNotice':
    'This link was automatically redirected to the canonical active version of this content.',
  'admin.duplicates45.cardTitle': 'Duplicate or highly similar content detected',
  'admin.duplicates45.cardSubtitleSuperAdmin':
    'Saving is blocked by default. If you confirm this item is distinct, enable the SuperAdmin audited override below.',
  'admin.duplicates45.cardSubtitleBlocked':
    'Saving and publishing are blocked to prevent duplicate records in the content bank. Please review the existing matches.',
  'admin.duplicates45.highestScore': 'Highest match: {score}%',
  'admin.duplicates45.scorePercent': '{score}% match',
  'admin.duplicates45.inTrashMarker': 'In 30-day trash',
  'admin.duplicates45.batchBlockMarker': 'Conflicts with block #{index}',
  'admin.duplicates45.batchSummaryTitle':
    'Found {blocked} duplicate or similar block(s) out of {total} imported blocks.',
  'admin.duplicates45.batchDuplicateShort': 'Duplicate',
  'admin.duplicates45.restoreFromTrashAction': 'Restore from trash',
  'admin.duplicates45.restoredFromTrashSuccess': 'Restored "{title}" from trash.',
  'admin.duplicates45.openExistingAction': 'View & edit existing item',
  'admin.duplicates45.overrideCheckboxLabel':
    'As SuperAdmin, I confirm this is not an unwanted duplicate and approve saving with an audit log entry.',
  'admin.duplicates45.overrideNoteLabel': 'Optional override reason',
  'admin.duplicates45.overrideNotePlaceholder': 'e.g., Persian dubbed version or distinct edit',
  'admin.duplicates45.onlySuperAdminOverrideNote':
    'Only SuperAdmin can override duplicate content blocks.',
  'admin.duplicates45.reason.canonicalUrl': 'Identical canonical source or external file URL',
  'admin.duplicates45.reason.fileFingerprint': 'Identical file fingerprint (name, size & content)',
  'admin.duplicates45.reason.titleSimilarity': 'High normalized title similarity',
  'admin.duplicates45.reason.summaryBody': 'High summary/body text similarity',
  'admin.duplicates45.error.blocked':
    'This content was blocked because it duplicates or closely matches existing content.',
  'admin.trash45.tabsAriaLabel': 'Content management, trash, and redirects tabs',
  'admin.trash45.tab.active': 'Active Contents',
  'admin.trash45.tab.trash': '30-Day Trash',
  'admin.trash45.tab.redirects': 'Redirect Manager',
  'admin.trash45.moveToTrashAction': 'Move to trash',
  'admin.trash45.sectionTitle': '30-Day Content Trash',
  'admin.trash45.sectionDesc':
    'Deleted items, their media files, and subtitles are safely retained for 30 days before automatic permanent purge.',
  'admin.trash45.countLabel': '{count} item(s) in trash',
  'admin.trash45.loading': 'Loading trash...',
  'admin.trash45.emptyText': 'Trash is empty.',
  'admin.trash45.col.title': 'Content Title',
  'admin.trash45.col.reason': 'Delete Reason',
  'admin.trash45.col.remainingDays': 'Days Remaining',
  'admin.trash45.col.actions': 'Actions',
  'admin.trash45.remainingDaysValue': '{days} day(s)',
  'admin.trash45.redirectedToTarget': 'Active redirect to: {target}',
  'admin.trash45.restoreAction': 'Restore',
  'admin.trash45.restoring': 'Restoring...',
  'admin.trash45.permanentDeleteAction': 'Delete permanently',
  'admin.trash45.purgeModalTitle': 'Permanently delete content',
  'admin.trash45.purgeModalBody':
    'Are you sure you want to permanently delete "{title}"? This action cannot be undone and removes exclusive files and subtitles.',
  'admin.trash45.purgeModalSubmit': 'Delete permanently',
  'admin.trash45.purgeConfirmCheckbox':
    'I understand this deletion is permanent and cannot be undone.',
  'admin.trash45.incomingRedirectsWarning':
    'Warning: {count} active redirect(s) currently point to this content.',
  'admin.trash45.softDeleteModalTitle': 'Move content to 30-day trash',
  'admin.trash45.softDeleteModalBody':
    '"{title}" will be hidden from public views and search and retained in trash for 30 days.',
  'admin.trash45.softDeleteModalSubmit': 'Move to trash',
  'admin.trash45.deleteReasonLabel': 'Reason for moving to trash (optional)',
  'admin.trash45.deleteReasonPlaceholder': 'e.g., Duplicate item replaced by canonical record',
  'admin.trash45.enableRedirectCheckbox':
    'Create an automatic 301 redirect from this link to a replacement content',
  'admin.trash45.redirectSearchPlaceholder': 'Search target content title or slug...',
  'admin.trash45.redirectSelectLabel': 'Select redirect target content',
  'admin.trash45.redirectSelectPlaceholder': 'Choose an active content as target...',
  'admin.trash45.feedback.movedToTrash': 'Moved "{title}" to 30-day trash.',
  'admin.trash45.feedback.movedToTrashWithRedirect':
    'Moved "{title}" to trash and created a redirect to the target.',
  'admin.trash45.feedback.restored': 'Restored "{title}" to active contents.',
  'admin.trash45.feedback.restoredWithRedirectRemoved':
    'Restored "{title}" and automatically removed its outgoing redirect.',
  'admin.trash45.feedback.purged': 'Permanently deleted "{title}".',
  'admin.trash45.error.alreadyInTrash': 'This content is already in trash.',
  'admin.trash45.error.notInTrash': 'This content is not in trash.',
  'admin.trash45.error.restoreFailed': 'Failed to restore content from trash.',
  'admin.trash45.error.deleteUnsupported': 'Permanent deletion is not supported by this repository.',
  'admin.redirects45.sectionTitle': 'Content Redirect Manager (301)',
  'admin.redirects45.sectionDesc':
    'Links to deleted or duplicate items automatically resolve to their canonical destination without loops.',
  'admin.redirects45.exportJsonAction': 'Export JSON (301)',
  'admin.redirects45.exportCsvAction': 'Export CSV',
  'admin.redirects45.loading': 'Loading redirects...',
  'admin.redirects45.emptyText': 'No redirects have been registered yet.',
  'admin.redirects45.col.source': 'Source Slug',
  'admin.redirects45.col.target': 'Target Content',
  'admin.redirects45.col.reason': 'Reason',
  'admin.redirects45.col.hits': 'Hits',
  'admin.redirects45.col.actions': 'Actions',
  'admin.redirects45.targetInactiveWarning': 'Target is in trash or missing',
  'admin.redirects45.openTargetAction': 'Open target',
  'admin.redirects45.deleteAction': 'Delete redirect',
  'admin.redirects45.feedback.deleted': 'Redirect rule deleted.',
  'admin.redirects45.error.invalidInput': 'Invalid source slug or target content ID.',
  'admin.redirects45.error.selfRedirect': 'A content item cannot redirect to itself.',
  'admin.redirects45.error.cycleDetected':
    'This redirect would create a loop or exceed maximum hop depth.',
  'admin.redirects45.error.targetNotFound': 'Redirect target content was not found.',
  'admin.redirects45.error.targetInTrash':
    'Redirect target is in trash and cannot be used as a destination.',
  'admin.redirects45.error.notFound': 'Redirect rule was not found.',
  'admin.redirects45.error.selectTargetRequired':
    'Please select a target content for the redirect before continuing.',
  'tests.stage45.duplicateEngineAndBatch.name':
    'Duplicate detection engine (canonical URL, file fingerprint, Persian title/body, episode guard & batch)',
  'tests.stage45.duplicateEngineAndBatch.desc':
    'Verifies canonical URL normalization (YouTube/Aparat/UTM), fast file fingerprinting (small & >256 KiB), Persian title & summary/body similarity, series episode protection, trashed match detection, and intra-batch Smart Import duplicate checks.',
  'tests.stage45.serviceBlockingAndSuperAdminOverride.name':
    'Duplicate 409 blocking & SuperAdmin-only audited override',
  'tests.stage45.serviceBlockingAndSuperAdminOverride.desc':
    'Verifies Staff and SuperAdmin without override receive 409 DUPLICATE_CONTENT_BLOCKED, while SuperAdmin with override checkbox & note saves duplicateOverride metadata and logs ADMIN_DUPLICATE_OVERRIDE_APPROVED.',
  'tests.stage45.trashLifecycleIsolationAndExemption.name':
    '30-day non-destructive trash, public/search isolation, 14-day cleanup exemption & expiry purge',
  'tests.stage45.trashLifecycleIsolationAndExemption.desc':
    'Verifies softDelete keeps 3-state ContentStatus, isolates items from public catalog/search/admin active lists, exempts trashed media & subtitles from Stage 40 14-day cleanup, removes outgoing redirect on restore, and purges expired items after 30 days.',
  'tests.stage45.safeRedirectsFlatteningAndExport.name':
    'Safe redirect manager (anti-cycle, chain flattening, hit counter, query preservation & 301 exports)',
  'tests.stage45.safeRedirectsFlatteningAndExport.desc':
    'Verifies self-redirect, loop, and trashed-target rejection, A->B->C flattening to A->C, resolveRedirectAsync hit increments, ?t=125 + redirected=1 hash preservation, and valid JSON/CSV 301 exports.',
  'tests.stage45.backupSurvivalExportV32AndGuardrails.name':
    'Backup .bak, Excel Redirects sheet, IDB v32, Stage 45 guardrails & Stages 1–45 test registry',
  'tests.stage45.backupSurvivalExportV32AndGuardrails.desc':
    'Verifies contentRedirects in .bak and Excel Redirects worksheet, trashed exclusion from default survival export, IDB v32 migration, FEATURE_FLAG_KEYS/ALL_PERMISSION_KEYS/ContentStatus/CSP guardrails, omitted health.card.logs.title in en.ts, and Stage 45 in STAGE_TEST_LOADERS.',
  'common.cancel': 'Cancel',

  // Stage 46: Admin-Configurable Advisory Polls & Moderator Quick-Edit Desk
  'polls46.boxTitle': 'Advisory Poll for This Content',
  'polls46.advisoryNotice':
    'This poll is strictly advisory and helps editors review content quality.',
  'polls46.defaultYesLabel': 'Yes',
  'polls46.defaultNoLabel': 'No',
  'polls46.defaultPlaceholder':
    'Share concise advisory feedback (3 to 1,000 characters)...',
  'polls46.charCount': '{count} / {max} characters',
  'polls46.submitButton': 'Submit Advisory Feedback',
  'polls46.saving': 'Submitting...',
  'polls46.submitSuccess': 'Thank you! Your advisory feedback has been recorded.',
  'polls46.alreadySubmitted': 'You have already submitted feedback for this item.',
  'polls46.yourRecordedAnswer': 'Your recorded response:',
  'polls46.error.invalidInput': 'Invalid poll submission input.',
  'polls46.error.pollNotFound': 'The requested poll was not found.',
  'polls46.error.pollInactive': 'This poll is currently inactive.',
  'polls46.error.contentNotEligible': 'This content item is not eligible for polling.',
  'polls46.error.scopeMismatch': 'This poll does not apply to the selected content.',
  'polls46.error.duplicateVote': 'You have already voted in this poll for this content.',
  'polls46.error.rateLimited': 'Please wait a few seconds before submitting another response.',
  'polls46.error.choiceRequired': 'Please select Yes or No.',
  'polls46.error.textTooShort': 'Descriptive feedback must be at least 3 characters.',
  'polls46.error.textTooLong': 'Descriptive feedback cannot exceed 1,000 characters.',
  'polls46.error.responseNotFound': 'Poll response was not found.',

  'admin.nav.moderationDesk': 'Moderator Quick-Edit Desk',
  'admin.nav.polls': 'Advisory Polls',
  'admin.polls46.title': 'Advisory Polls Management',
  'admin.polls46.subtitle':
    'Configure yes/no and descriptive advisory polls across all content, a specific format, or a single item.',
  'admin.polls46.advisoryBanner':
    'Advisory-Only Guardrail: User responses never auto-delete, archive, or change content impact tier—they inform human moderators on the Moderation Desk.',
  'admin.polls46.createButton': 'Create New Poll',
  'admin.polls46.exportAllCsv': 'Export CSV (All)',
  'admin.polls46.refresh': 'Refresh',
  'admin.polls46.loading': 'Loading...',
  'admin.polls46.kpi.activePolls': 'Active Polls',
  'admin.polls46.kpi.totalResponses': 'Total Responses',
  'admin.polls46.kpi.unreviewed': 'Unreviewed Responses',
  'admin.polls46.pollsListTitle': 'Configured Polls',
  'admin.polls46.emptyPolls': 'No advisory polls have been created yet.',
  'admin.polls46.statusActive': 'Active',
  'admin.polls46.statusInactive': 'Inactive',
  'admin.polls46.type.yesNo': 'Yes / No',
  'admin.polls46.type.descriptive': 'Descriptive (Free Text)',
  'admin.polls46.scope.all': 'All published content',
  'admin.polls46.scope.format': 'Specific format',
  'admin.polls46.scope.content': 'Specific content item',
  'admin.polls46.sortOrderShort': 'Order',
  'admin.polls46.stats.descriptiveCount': 'Descriptive',
  'admin.polls46.stats.total': 'Total',
  'admin.polls46.stats.unreviewed': 'Unreviewed',
  'admin.polls46.viewResponses': 'View Responses',
  'admin.polls46.activate': 'Activate',
  'admin.polls46.deactivate': 'Deactivate',
  'admin.polls46.responsesTitle': 'Submitted User Responses',
  'admin.polls46.filterByPoll': 'Filter by poll',
  'admin.polls46.allPollsFilter': 'All polls',
  'admin.polls46.onlyUnreviewed': 'Unreviewed only',
  'admin.polls46.emptyResponses': 'No responses match the selected filter.',
  'admin.polls46.recordedChoice': 'Recorded choice',
  'admin.polls46.openInDesk': 'Open in Desk',
  'admin.polls46.markReviewed': 'Mark Reviewed',
  'admin.polls46.reviewedLabel': 'Reviewed',
  'admin.polls46.createdNotice': 'Advisory poll created successfully.',
  'admin.polls46.updatedNotice': 'Advisory poll updated successfully.',
  'admin.polls46.activatedNotice': 'Poll activated and visible on matching items.',
  'admin.polls46.deactivatedNotice': 'Poll deactivated (existing responses preserved).',
  'admin.polls46.csvExportedNotice': 'Formula-safe CSV exported successfully.',
  'admin.polls46.modal.createTitle': 'Create Advisory Poll',
  'admin.polls46.modal.editTitle': 'Edit Advisory Poll',
  'admin.polls46.form.title': 'Internal Poll Title',
  'admin.polls46.form.titlePlaceholder': 'e.g., Content Quality Review',
  'admin.polls46.form.type': 'Poll Type',
  'admin.polls46.form.question': 'Question shown to users (max 250 chars)',
  'admin.polls46.form.questionPlaceholder': 'e.g., Was this item accurate and helpful for its audience?',
  'admin.polls46.form.scope': 'Display Scope',
  'admin.polls46.form.sortOrder': 'Display Order',
  'admin.polls46.form.targetFormat': 'Target Format',
  'admin.polls46.form.targetContent': 'Target Content Item',
  'admin.polls46.form.searchContentPlaceholder': 'Search by title, slug, or ID...',
  'admin.polls46.form.selectContentOption': 'Select a content item...',
  'admin.polls46.form.yesLabel': 'Custom Yes Label (optional)',
  'admin.polls46.form.noLabel': 'Custom No Label (optional)',
  'admin.polls46.form.placeholder': 'Custom Textarea Placeholder (optional)',
  'admin.polls46.form.isActive': 'Poll is active',
  'admin.polls46.error.invalidTitle': 'Poll title is required and must be valid.',
  'admin.polls46.error.invalidQuestion': 'Poll question is required (max 250 characters).',
  'admin.polls46.error.invalidType': 'Invalid poll type.',
  'admin.polls46.error.invalidScope': 'Invalid poll scope.',
  'admin.polls46.error.targetFormatRequired': 'Please select a target format for format-scoped polls.',
  'admin.polls46.error.targetContentRequired': 'Please select an active target content item.',

  'admin.moderation46.title': 'Moderator Quick-Edit Desk',
  'admin.moderation46.subtitle':
    'Rapidly adjust international flags, target gender, impact tier, audience level, and age groups with automatic revision history and 1-click undo.',
  'admin.moderation46.trashedLink': '30-Day Trash ({count})',
  'admin.moderation46.presetsAriaLabel': 'Moderation queue preset tabs',
  'admin.moderation46.preset.all': 'All Active',
  'admin.moderation46.preset.reviewDue': 'Review Due / Overdue',
  'admin.moderation46.preset.duplicateFlagged': 'Duplicate Flag / Override',
  'admin.moderation46.preset.pollFeedback': 'Has Poll Feedback',
  'admin.moderation46.preset.unreviewed': 'Unreviewed',
  'admin.moderation46.filter.searchPlaceholder': 'Search title, summary, slug, or ID...',
  'admin.moderation46.filter.format': 'Filter format',
  'admin.moderation46.filter.allFormats': 'All formats',
  'admin.moderation46.filter.status': 'Filter status',
  'admin.moderation46.filter.allStatuses': 'All statuses',
  'admin.moderation46.filter.ageGroup': 'Filter age group',
  'admin.moderation46.filter.allAges': 'All age groups',
  'admin.moderation46.filter.international': 'Filter international',
  'admin.moderation46.filter.allInternational': 'All origins',
  'admin.moderation46.filter.onlyInternational': 'International only',
  'admin.moderation46.filter.onlyDomestic': 'Non-international only',
  'admin.moderation46.filter.gender': 'Filter gender',
  'admin.moderation46.filter.allGenders': 'All genders',
  'admin.moderation46.filter.impact': 'Filter impact tier',
  'admin.moderation46.filter.allImpact': 'All impact tiers',
  'admin.moderation46.filter.reset': 'Reset filters',
  'admin.moderation46.resultCount': '{count} items',
  'admin.moderation46.emptyQueue': 'No active content items match the current filters.',
  'admin.moderation46.status.published': 'Published',
  'admin.moderation46.status.draft': 'Draft',
  'admin.moderation46.status.archived': 'Archived',
  'admin.moderation46.duplicateBadge': 'Duplicate Override',
  'admin.moderation46.reviewDueLabel': 'Review due',
  'admin.moderation46.lastReviewed': 'Last reviewed',
  'admin.moderation46.neverReviewed': 'Not yet reviewed',
  'admin.moderation46.pollCompact': 'Yes: {yes} · No: {no} · Text: {desc}',
  'admin.moderation46.historyButton': 'History',
  'admin.moderation46.fullEditButton': 'Full Edit',
  'admin.moderation46.trashButton': 'Move to Trash',
  'admin.moderation46.control.international': 'International',
  'admin.moderation46.control.gender': 'Target gender',
  'admin.moderation46.control.ageGroups': 'Age groups',
  'admin.moderation46.impact.nab': 'Featured (Nab)',
  'admin.moderation46.impact.normal': 'Standard',
  'admin.moderation46.audience.elite': 'Elite',
  'admin.moderation46.audience.public': 'General',
  'admin.moderation46.gender.all': 'All genders',
  'admin.moderation46.gender.male': 'Boys',
  'admin.moderation46.gender.female': 'Girls',
  'admin.moderation46.age.child': 'Child',
  'admin.moderation46.age.teen': 'Teen',
  'admin.moderation46.age.youth': 'Youth & Adult',
  'admin.moderation46.markReviewedButton': 'Reviewed',
  'admin.moderation46.extendSixMonthsButton': 'Review + 6m',
  'admin.moderation46.undoButton': 'Undo',
  'admin.moderation46.pollModal.title': 'Advisory Poll Feedback — {title}',
  'admin.moderation46.historyModal.title': 'Revision History & Rollback — {title}',
  'admin.moderation46.historyModal.empty': 'No revisions have been recorded for this item yet.',
  'admin.moderation46.historyModal.restoreButton': 'Restore This Version',
  'admin.moderation46.historyModal.latestLabel': 'Current',
  'admin.moderation46.trashModal.title': 'Move to 30-Day Trash',
  'admin.moderation46.trashModal.description':
    '"{title}" will be moved to the 30-day trash and can be restored before permanent purge.',
  'admin.moderation46.trashModal.reasonLabel': 'Reason (optional)',
  'admin.moderation46.trashModal.reasonPlaceholder': 'e.g., Superseded by updated edition',
  'admin.moderation46.trashModal.confirm': 'Confirm Move to Trash',
  'admin.moderation46.error.invalidInput': 'Invalid quick-edit request.',
  'admin.moderation46.error.itemInTrash':
    'This item is in trash and must be restored before quick editing.',
  'admin.moderation46.error.ageGroupRequired':
    'At least one canonical age group must remain selected.',
  'admin.moderation46.error.invalidAgeGroup': 'Invalid age group specified.',

  'tests.stage46.pollCrudAndScopeVisibility.name':
    'Advisory poll CRUD, scope matching (all/format/content) & Draft/Trash hiding',
  'tests.stage46.pollCrudAndScopeVisibility.desc':
    'Verifies yes/no and descriptive polls match all, format, and content scopes, preserve responses on deactivation, and stay hidden on Draft or soft-deleted items.',
  'tests.stage46.advisoryOnlyInvariant.name':
    'Strict Advisory-Only invariant (zero auto-deletion, status or impact mutation)',
  'tests.stage46.advisoryOnlyInvariant.desc':
    'Verifies multiple No votes and negative descriptive responses never alter ContentStatus, impactTier/impactLevelId, or deletedAt.',
  'tests.stage46.pollDuplicateSanitizationAndRateLimit.name':
    'Duplicate vote blocking (409), 3–1000 char bounds, XSS stripping & 3s rate limit',
  'tests.stage46.pollDuplicateSanitizationAndRateLimit.desc':
    'Verifies duplicate submission returns 409 DUPLICATE_VOTE, rejects empty/>1000-char text, strips <script> tags into plain text, and enforces the 3-second cooldown.',
  'tests.stage46.concurrentQuickEditQueueAndNonDestructive.name':
    'Concurrent quick-edit Promise.all queue (zero Lost Updates) & intact files/subtitles',
  'tests.stage46.concurrentQuickEditQueueAndNonDestructive.desc':
    'Runs 4 concurrent quick edits (international, nab, gender, markContentReviewed) via Promise.all and confirms all persist without altering body, files, or Stage 44 VTT subtitles.',
  'tests.stage46.moderationGuardsAndRbac.name':
    'Moderation Desk guards (empty ageGroups, trashed item lock & RBAC enforcement)',
  'tests.stage46.moderationGuardsAndRbac.desc':
    'Verifies clearing all 3 canonical age groups returns AGE_GROUP_REQUIRED, trashed items return ITEM_IN_TRASH, and unauthorized actors receive 403/404.',
  'tests.stage46.revisionHistoryAndOneClickRollback.name':
    'Stage 36 revision history recording & 1-click rollbackQuickEdit with cache invalidation',
  'tests.stage46.revisionHistoryAndOneClickRollback.desc':
    'Verifies quick edits record Persian revision snapshots in contentRevisions and rollbackQuickEdit restores prior impactTier/isInternational with a compensating rollback revision.',
  'tests.stage46.moderationPresetsAndTrashExclusion.name':
    'Moderation queue preset filters (review_due, duplicate_flagged, poll_feedback, unreviewed) & trash exclusion',
  'tests.stage46.moderationPresetsAndTrashExclusion.desc':
    'Verifies all 5 preset tabs and counts, batch poll summary aggregation, and automatic exclusion of soft-deleted items from queue rows while reporting trashedCount.',
  'tests.stage46.backupRoundTripBackwardRestoreAndExports.name':
    'Backup .bak round-trip, pre-Stage-46 backward restore, Excel poll sheets & formula-safe CSV',
  'tests.stage46.backupRoundTripBackwardRestoreAndExports.desc':
    'Verifies polls & pollResponses round-trip in .bak, older backups without those stores restore cleanly empty, Excel exports نظرسنجی‌ها/پاسخ‌های_نظرسنجی + lastReviewedAt/By, and CSV neutralizes =CMD formulas.',
  'tests.stage46.guardrailsV33AndRegistry.name':
    'Stage 46 guardrails (IDB v33, CSP, flags, permissions, 3-state status, i18n & Stages 1–46 registry)',
  'tests.stage46.guardrailsV33AndRegistry.desc':
    'Verifies stageNumber/totalStages >= 46, databaseVersion >= 33, fixed FEATURE_FLAG_KEYS (7) & ALL_PERMISSION_KEYS (10), 3-state ContentStatus, valid CSP, omitted health.card.logs.title in en.ts, zero FA overlap, and Stage 46 in STAGE_TEST_LOADERS.',
  'common.close': 'Close',
  'common.loading': 'Loading...',
  'educator47.timestamp.copyAtMoment': 'Copy link at {time}',
  'educator47.timestamp.copied': 'Timestamp link copied',
  'educator47.resume.bannerAria': 'Resume playback options',
  'educator47.resume.availableLabel': 'You previously paused at {time}.',
  'educator47.resume.continueFrom': 'Continue from {time}',
  'educator47.resume.playFromStart': 'Play from start',
  'educator47.continueWatching.sectionTitle': 'Continue Watching & Listening',
  'educator47.continueWatching.itemsCount': '{count} in progress',
  'educator47.continueWatching.removeAction': 'Remove from continue watching',
  'educator47.bundle.openButton': 'Download Educator Offline Bundle',
  'educator47.bundle.modalTitle': 'Educator Offline Playback Bundle (ZIP)',
  'educator47.bundle.modalSubtitle':
    'A classroom-ready offline ZIP package for laptops, projectors, and TVs (includes local media if hosted locally, matching .srt/.vtt subtitles, printable spec-card.html, and metadata.json).',
  'educator47.bundle.inspecting': 'Inspecting bundle contents...',
  'educator47.bundle.includedItemsTitle': 'Included Bundle Files',
  'educator47.bundle.estimatedSize': 'Estimated size: {size}',
  'educator47.bundle.itemMediaLocal': 'Primary media file ({fileName})',
  'educator47.bundle.itemMediaExternalNotice':
    'Media is hosted externally / streamed (online link included in spec card)',
  'educator47.bundle.itemSubtitlesCount':
    '{count} subtitle track(s) (both .vtt and UTF-8 BOM .srt)',
  'educator47.bundle.itemSubtitlesNone': 'No subtitles attached',
  'educator47.bundle.itemSpecCard': 'Printable offline educator spec card (spec-card.html)',
  'educator47.bundle.itemMetadataJson': 'Structured metadata archive (metadata.json)',
  'educator47.bundle.externalFallbackWarning':
    'This item is hosted via an external link or adaptive stream (HLS/DASH), so the ZIP includes the printable spec card, subtitles (if any), and online link without binary media.',
  'educator47.bundle.outputFileNameLabel': 'Output file name',
  'educator47.bundle.progress.collecting': 'Collecting content metadata...',
  'educator47.bundle.progress.media': 'Reading primary media file...',
  'educator47.bundle.progress.subtitles': 'Generating VTT & SRT subtitle files...',
  'educator47.bundle.progress.specCard': 'Generating printable spec card...',
  'educator47.bundle.progress.packaging': 'Packaging offline ZIP archive...',
  'educator47.bundle.progress.done': 'Offline bundle ready',
  'educator47.bundle.confirmDownloadCta': 'Build & Download ZIP',
  'educator47.bundle.buildingCta': 'Building bundle...',
  'educator47.bundle.downloadSuccess': 'Offline bundle "{fileName}" built and downloaded.',
  'educator47.bundle.error.notAllowed':
    'This content is unpublished or in Trash and cannot be exported as an offline bundle.',
  'educator47.bundle.error.generic': 'Failed to prepare the educator offline bundle.',
  'auth47.loginTabs.ariaLabel': 'Sign-in method',
  'auth47.loginTabs.standard': 'Standard Login',
  'auth47.loginTabs.mobileOtp': 'Mobile OTP (SMS)',
  'auth47.otp.mobileLabel': 'Iranian Mobile Number',
  'auth47.otp.mobileHint': 'Enter with 09 or +98 (Persian digits are automatically converted).',
  'auth47.otp.sendButton': 'Send SMS Verification Code',
  'auth47.otp.sendingButton': 'Sending code...',
  'auth47.otp.sentSuccess': 'A 6-digit verification code was issued for {phone}.',
  'auth47.otp.devPreviewTitle': 'Local Mock Mode (Development / Testing)',
  'auth47.otp.devPreviewDesc':
    'Until connected to the Chabokan SMS backend, use this 6-digit preview code',
  'auth47.otp.editPhone': 'Edit phone',
  'auth47.otp.codeLabel': '6-Digit Verification Code',
  'auth47.otp.codeHint': 'Enter or paste the 6-digit code.',
  'auth47.otp.verifyButton': 'Verify & Sign In',
  'auth47.otp.verifyingButton': 'Verifying code...',
  'auth47.otp.resendCountdown': 'Resend code in {seconds}s',
  'auth47.otp.resendButton': 'Resend code',
  'auth47.otp.error.invalidMobile': 'Invalid Iranian mobile number (e.g. 09123456789).',
  'auth47.otp.error.invalidPhone': 'Invalid Iranian mobile number format.',
  'auth47.otp.error.codeLength': 'Please enter the complete 6-digit code.',
  'auth47.otp.error.cooldown': 'Please wait {seconds} seconds before requesting a new code.',
  'auth47.otp.error.cooldownActive': 'Resend cooldown is still active.',
  'auth47.otp.error.rateLimited':
    'Too many SMS requests for this number; please try again in 15 minutes.',
  'auth47.otp.error.expired': 'Verification code expired or not found; please request a new one.',
  'auth47.otp.error.invalidCode': 'The verification code is incorrect.',
  'auth47.otp.error.invalidCodeAttempts': 'Incorrect code ({remaining} attempts remaining).',
  'auth47.otp.error.maxAttempts': 'Maximum failed attempts exceeded; number temporarily locked.',
  'auth47.otp.error.lockedOut': 'This number is temporarily locked for {minutes} minute(s).',
  'auth47.otp.error.providerUnavailable':
    'SMS provider is currently unavailable or backend endpoint is not configured.',
  'auth47.otp.error.networkError': 'Network error reaching SMS backend; check your connection.',
  'auth47.otp.error.generic': 'SMS OTP authentication failed.',
  'admin.settings.smsOtp.title': 'SMS OTP Gateway Adapter',
  'admin.settings.smsOtp.subtitle':
    'Switch between secure local Mock mode and Chabokan Backend HTTP SMS endpoints.',
  'admin.settings.smsOtp.badgeMock': 'Mock Local',
  'admin.settings.smsOtp.badgeBackend': 'Backend HTTP',
  'admin.settings.smsOtp.securityNotice':
    'Security policy: SMS provider API keys and secrets are NEVER stored in the frontend, browser storage, or .bak backups. Keep all credentials strictly in backend server .env variables.',
  'admin.settings.smsOtp.modeLabel': 'SMS Adapter Mode',
  'admin.settings.smsOtp.modeMockOption': 'Secure Local Mock (no external SMS panel needed)',
  'admin.settings.smsOtp.modeBackendOption': 'Chabokan Backend HTTP API',
  'admin.settings.smsOtp.modeHint':
    'In Mock Local mode, codes are stored strictly as salted SHA-256 hashes and previewed only in the UI dev box.',
  'admin.settings.smsOtp.endpointLabel': 'Backend OTP API Base URL',
  'admin.settings.smsOtp.endpointHint':
    'Only valid https:// URLs or relative /api/... paths are allowed.',
  'admin.settings.smsOtp.cooldownLabel': 'Resend Cooldown (seconds)',
  'admin.settings.smsOtp.cooldownHint': 'Allowed range: 30 to 300 seconds (current: {value}s).',
  'admin.settings.smsOtp.ttlLabel': 'OTP Code TTL (seconds)',
  'admin.settings.smsOtp.ttlHint': 'Allowed range: 60 to 600 seconds (current: {value}s).',
  'admin.settings.smsOtp.healthCheckButton': 'Test Adapter Health',
  'admin.settings.smsOtp.healthChecking': 'Checking adapter health...',
  'admin.settings.smsOtp.healthHealthy': 'SMS OTP adapter is healthy and ready',
  'admin.settings.smsOtp.healthUnhealthy': 'SMS OTP adapter health check failed',
  'admin.settings.smsOtp.saveButton': 'Save SMS OTP Settings',
  'admin.settings.smsOtp.saveSuccess': 'Non-sensitive SMS OTP adapter settings saved successfully.',
  'admin.settings.smsOtp.saveError': 'Failed to save SMS OTP adapter settings.',
  'admin.settings.smsOtp.error.invalidEndpoint':
    'Backend HTTP mode requires a valid https:// URL or relative /api/... base path.',
  'admin.settings.smsOtp.error.invalidTiming':
    'Cooldown (30–300s) or TTL (60–600s) is outside the valid range.',
  'health.card.tests.stage47Option':
    'Stage 47: Educator UX (Offline Bundle, Deep Timestamps, Resume) + SMS OTP Adapter',
  'tests.stage47.timestampDeepLinkAndRedirect.name':
    'Deep-link ?t= parsing & Stage 45 redirect query preservation',
  'tests.stage47.timestampDeepLinkAndRedirect.desc':
    'Verifies 125, 2m5s, and 01:02:05 (hash & query) parse accurately, rejects invalid inputs (-5, abc, NaN), and preserves ?t= across Stage 45 redirects.',
  'tests.stage47.resumePlaybackLifecycle.name':
    'Throttled Resume Playback (<5s ignored, >=95% completion, ?t= priority & trash filtering)',
  'tests.stage47.resumePlaybackLifecycle.desc':
    'Verifies <5s is ignored, mid-position persists and appears in Continue Watching, >=95% marks completed & resets, ?t= overrides resume, and deletedAt items are filtered out.',
  'tests.stage47.offlineEducatorBundleZip.name':
    'Educator Offline Bundle ZIP (PK\\x03\\x04, matching .vtt/.srt BOM, XSS-safe spec-card.html & external fallback)',
  'tests.stage47.offlineEducatorBundleZip.desc':
    'Verifies valid ZIP with local media, matching .vtt & UTF-8 BOM .srt subtitles, script-free XSS-escaped spec-card.html, metadata.json, graceful external/stream fallback, and Draft/Trash blocking.',
  'tests.stage47.iranianMobileNormalizer.name':
    'Iranian mobile normalization (Persian digits, +98, 0098 & invalid rejection)',
  'tests.stage47.iranianMobileNormalizer.desc':
    'Verifies Persian digits, +98, 0098, 98, and 9xxxxxxxxx normalize to 09xxxxxxxxx and invalid inputs are rejected.',
  'tests.stage47.mockSmsAdapterSecurityAndAntiBombing.name':
    'MockLocalSmsOtpAdapter security (salted SHA-256 hash, 5-attempt lockout, cooldown, 3/15m rate limit & single-use)',
  'tests.stage47.mockSmsAdapterSecurityAndAntiBombing.desc':
    'Verifies plain-text OTP is never stored in otpChallenges, 5 failed attempts lock out, cooldown & 3-per-15m rate limits hold, and verified codes cannot be replayed.',
  'tests.stage47.otpAuthFlowAndLeastPrivilege.name':
    'OtpAuthService login flow, Least Privilege (Member only) & existing-user matching',
  'tests.stage47.otpAuthFlowAndLeastPrivilege.desc':
    'Verifies valid OTP logs in, auto-registered accounts receive strictly Member role (never Admin/Staff), and existing users with matching mobile log into their existing account.',
  'tests.stage47.backupIsolationAndBackwardRestore.name':
    'Backup .bak security isolation (playbackProgress round-trip, otpChallenges excluded & backward restore)',
  'tests.stage47.backupIsolationAndBackwardRestore.desc':
    'Verifies playbackProgress round-trips in .bak & sandbox restore, otpChallenges is strictly absent from .bak, and pre-Stage-47 backups restore cleanly.',
  'tests.stage47.guardrailsV34AndRegistry.name':
    'Stage 47 guardrails (IDB v34, CSP, flags, permissions, 3-state status, i18n & Stages 1–47 registry)',
  'tests.stage47.guardrailsV34AndRegistry.desc':
    'Verifies stageNumber/totalStages >= 47, databaseVersion >= 34, fixed FEATURE_FLAG_KEYS (7) & ALL_PERMISSION_KEYS (10), 3-state ContentStatus, valid CSP, omitted health.card.logs.title in en.ts, zero FA overlap, and Stage 47 in STAGE_TEST_LOADERS.',
  'theme48.banner.child.label': 'Child Space (Ages 4–9)',
  'theme48.banner.child.title': 'Stories, Play & Colorful Discoveries',
  'theme48.banner.child.subtitle':
    'A warm, uncluttered, high-readability space designed for young learners and early-childhood educators.',
  'theme48.banner.teen.label': 'Teen Space (Ages 10–15)',
  'theme48.banner.teen.title': 'Skills, Dialogue & Creative Exploration',
  'theme48.banner.teen.subtitle':
    'A dynamic, structured layout with crisp format distinction for purposeful teenage learning.',
  'theme48.banner.youth.label': 'Youth & Adult Space (Ages 16+)',
  'theme48.banner.youth.title': 'Editorial Library & Deep Inquiry',
  'theme48.banner.youth.subtitle':
    'A serene paper-like reading environment with full metadata and elevated typographic contrast.',
  'theme48.banner.showAllAges': 'Show all ages',
  'theme48.filter.activeThemeTag': 'Active theme',
  'theme48.toggle.label': 'Automatic age visual theme',
  'theme48.toggle.hint':
    'When exactly one age group is selected, public pages adapt visually to match it.',
  'theme48.deepReading.toolbarAria': 'Deep reading display mode',
  'theme48.deepReading.label': 'Deep Reading Mode',
  'theme48.deepReading.modeAuto': 'Follow page theme',
  'theme48.deepReading.modeLight': 'Light',
  'theme48.deepReading.modeSepia': 'Sepia',
  'theme48.deepReading.modeDark': 'Dark',
  'display48.trigger.ariaLabel': 'Display settings (color theme, font, and text size)',
  'display48.trigger.label': 'Display',
  'display48.popover.title': 'Display & Readability',
  'display48.resetButton': 'Reset',
  'display48.section.colorTheme': 'Color Theme',
  'display48.theme.lightWarm': 'Light (Tile & Paper)',
  'display48.theme.darkNavy': 'Dark (Lapis Night)',
  'display48.theme.darkEmerald': 'Dark (Lapis Night)',
  'display48.section.fontFamily': 'Font Family',
  'display48.font.vazirmatn': 'Rassam Official (Default)',
  'display48.font.editorial': 'Editorial Reading',
  'display48.font.system': 'System Sans',
  'display48.section.fontScale': 'Text Size',
  'display48.scale.decreaseAria': 'Decrease text size',
  'display48.scale.increaseAria': 'Increase text size',
  'admin.visualElements.title': 'Visual Elements & Characters Manager (11 Site Slots)',
  'admin.visualElements.subtitle':
    'Securely upload transparent PNG, WebP, or JPEG graphics and place them across 11 public slots including mobile drawer, banners, cards, and floating corners with a 3-theme live preview.',
  'admin.visualElements.quotaTitle': 'Visual Storage Quota',
  'admin.visualElements.loading': 'Loading visual elements...',
  'admin.visualElements.uploadDropHint': 'Drag & drop a PNG, WebP, or JPEG image here or browse',
  'admin.visualElements.uploadReplaceHint': 'Current image kept; pick a new file to replace it',
  'admin.visualElements.uploadSecurityNote':
    'Max 3 MB · PNG / WebP / JPEG only (SVG uploads are strictly blocked for XSS safety)',
  'admin.visualElements.chooseFileButton': 'Choose Image',
  'admin.visualElements.field.title': 'Element Title',
  'admin.visualElements.field.titlePlaceholder': 'e.g., Mobile Drawer Bottom Character',
  'admin.visualElements.field.altText': 'Alt Text (Optional)',
  'admin.visualElements.field.altPlaceholder': 'Leave empty if purely decorative',
  'admin.visualElements.field.slot': 'Placement Slot (11 Site Locations)',
  'admin.visualElements.field.displayMode': 'Display Mode',
  'admin.visualElements.field.anchor': 'Horizontal Alignment / Corner',
  'admin.visualElements.field.sizePx': 'Sticker Size (px)',
  'admin.visualElements.field.maxHeightPx': 'Banner Max Height (px)',
  'admin.visualElements.field.offsetX': 'Horizontal Offset (X)',
  'admin.visualElements.field.offsetY': 'Vertical Offset (Y)',
  'admin.visualElements.field.rotation': 'Rotation (deg)',
  'admin.visualElements.field.opacity': 'Opacity',
  'admin.visualElements.field.objectFit': 'Object Fit',
  'admin.visualElements.field.animation': 'Gentle Animation',
  'admin.visualElements.field.deviceScope': 'Target Device',
  'admin.visualElements.field.pageFilter': 'Target Page',
  'admin.visualElements.field.ageScope': 'Target Age Theme',
  'admin.visualElements.field.colorThemeScope': 'Target Color Theme',
  'admin.visualElements.field.isActive': 'Active and visible on public pages',
  'admin.visualElements.field.replaceDefault': 'Replace default built-in illustration for this slot',
  'admin.visualElements.mode.sticker': 'Sticker / Character',
  'admin.visualElements.mode.banner': 'Full-Width Banner',
  'admin.visualElements.anchor.start': 'Start (Right in RTL)',
  'admin.visualElements.anchor.center': 'Center',
  'admin.visualElements.anchor.end': 'End (Left in RTL)',
  'admin.visualElements.anim.none': 'None',
  'admin.visualElements.anim.float': 'Gentle Float',
  'admin.visualElements.anim.wave': 'Gentle Wave',
  'admin.visualElements.device.all': 'All Devices',
  'admin.visualElements.device.mobile': 'Mobile Only',
  'admin.visualElements.device.desktop': 'Desktop Only',
  'admin.visualElements.page.all': 'All Public Pages',
  'admin.visualElements.page.home': 'Home Only',
  'admin.visualElements.page.contentBank': 'Content Bank Only',
  'admin.visualElements.page.contentDetail': 'Detail Pages Only',
  'admin.visualElements.page.portals': 'Portals Only',
  'admin.visualElements.age.all': 'All Ages',
  'admin.visualElements.age.child': 'Child Only',
  'admin.visualElements.age.teen': 'Teen Only',
  'admin.visualElements.age.youth': 'Youth & Adult Only',
  'admin.visualElements.age.defaultOnly': 'Default Theme Only',
  'admin.visualElements.themeScope.all': 'All Themes',
  'admin.visualElements.themeScope.light': 'Light Theme Only',
  'admin.visualElements.themeScope.dark': 'Dark Themes Only',
  'admin.visualElements.slot.mobile_drawer_top': 'Mobile Drawer Top',
  'admin.visualElements.slot.mobile_drawer_bottom': 'Mobile Drawer Bottom (Floor)',
  'admin.visualElements.slot.viewport_floating_corner': 'Floating Viewport Corner',
  'admin.visualElements.slot.home_hero': 'Home Hero Banner',
  'admin.visualElements.slot.home_mid': 'Home Mid Section',
  'admin.visualElements.slot.content_bank_header': 'Content Bank Header',
  'admin.visualElements.slot.content_bank_filters': 'Content Bank Filter Sidebar',
  'admin.visualElements.slot.content_bank_card_corner': 'Content Bank Card Corner',
  'admin.visualElements.slot.content_detail_header': 'Content Detail Header',
  'admin.visualElements.slot.portals_header': 'Portals Header (Films, Books, Games)',
  'admin.visualElements.slot.site_footer': 'Site Footer',
  'admin.visualElements.preview.title': 'Live Preview Simulator (3 Themes)',
  'admin.visualElements.preview.mobileDrawer': 'Mobile Drawer',
  'admin.visualElements.preview.desktopFrame': 'Desktop Page',
  'admin.visualElements.preview.themeLight': 'Light',
  'admin.visualElements.preview.themeDarkNavy': 'Lapis Night',
  'admin.visualElements.preview.themeDark': 'Dark',
  'admin.content.list.searchLabel': 'Live Search',
  'admin.content.list.searchPlaceholder': 'Search title, slug, body, or sources...',
  'admin.visualElements.createButton': 'Add Visual Element',
  'admin.visualElements.updateButton': 'Save Changes',
  'admin.visualElements.cancelEditButton': 'Cancel',
  'admin.visualElements.listTitle': 'Registered Visual Elements',
  'admin.visualElements.emptyList':
    'No visual elements have been added yet. Upload an image above and choose its placement slot.',
  'admin.visualElements.status.active': 'Active',
  'admin.visualElements.status.inactive': 'Inactive',
  'admin.visualElements.action.moveUp': 'Move up',
  'admin.visualElements.action.moveDown': 'Move down',
  'admin.visualElements.action.activate': 'Activate',
  'admin.visualElements.action.deactivate': 'Deactivate',
  'admin.visualElements.action.edit': 'Edit',
  'admin.visualElements.action.delete': 'Delete',
  'admin.visualElements.action.confirmDelete': 'Confirm',
  'admin.visualElements.feedback.created': 'Visual element created and activated.',
  'admin.visualElements.feedback.updated': 'Visual element changes saved.',
  'admin.visualElements.feedback.deleted': 'Visual element deleted.',
  'admin.visualElements.error.svgForbidden':
    'SVG uploads are strictly blocked for XSS security (even if renamed). Please upload PNG, WebP, or JPEG.',
  'admin.visualElements.error.fileTooLarge': 'Image file exceeds the 3 MB maximum size limit.',
  'admin.visualElements.error.invalidImage':
    'File binary signature (Magic Bytes) is not a valid PNG, WebP, or JPEG image.',
  'admin.visualElements.error.fileRequired': 'Please select an image file before saving.',
  'admin.visualElements.error.quotaCount': 'Maximum quota of 40 visual elements reached.',
  'admin.visualElements.error.quotaBytes': 'Maximum total visual storage quota (15 MB) reached.',
  'admin.visualElements.error.invalidTitle': 'Title must be between 2 and 120 characters.',
  'admin.visualElements.error.forbidden': 'You do not have permission to manage visual elements.',
  'admin.visualElements.error.generic': 'Failed to save visual element.',
  'health.card.tests.stage48Option':
    'Stage 48 (Final Unified): 3 Color Themes + Display Settings + 3 Age Environments + 11 Visual Slots (IDB v35)',
  'tests.stage48.displayPreferencesLifecycle.name':
    'User Display Preferences lifecycle (3 color themes, 3 fonts, 4 scales, legacy mapping & reset)',
  'tests.stage48.displayPreferencesLifecycle.desc':
    'Verifies default light_warm, persistence of all 3 color themes, 3 font families, and 4 scales, legacy light/dark mapping, corrupted JSON tolerance, and full reset.',
  'tests.stage48.wcagContrastAllThemesAndAges.name':
    'WCAG 2.1 AA contrast (>= 4.5:1) across all 3 color themes and all age palettes',
  'tests.stage48.wcagContrastAllThemesAndAges.desc':
    'Verifies exact preservation of dark_navy palette and confirms >= 4.5:1 primary text contrast on page and card surfaces across all 3 color themes and all 4 age palettes.',
  'tests.stage48.ageThemeResolverAndDomSync.name':
    'Age-theme resolver matrix & synchronous 4-attribute data-* DOM root sync',
  'tests.stage48.ageThemeResolverAndDomSync.desc':
    'Verifies resolveAgeVisualTheme (adult->youth, non-public isolation, opt-out) and syncDisplayAndAgeDom writing data-color-theme, data-font-family, data-font-scale, and data-age-theme.',
  'tests.stage48.lazySvgModulesAndStorybookSafety.name':
    'Lazy-loaded 3 Inline SVG modules (Paper-cut Storybook Child, Teen, Youth) & CSP safety',
  'tests.stage48.lazySvgModulesAndStorybookSafety.desc':
    'Verifies all 3 SVG modules + ChildCardCornerBadge load dynamically, emit aria-hidden="true" and focusable="false", and contain zero <script>, foreignObject, or external http/https URLs.',
  'tests.stage48.magicBytesAndQuotaSecurity.name':
    'Binary Magic Bytes security (strict SVG ban), geometry bounds & 40-item quota guard',
  'tests.stage48.magicBytesAndQuotaSecurity.desc':
    'Verifies valid PNG/WebP/JPEG bytes pass, spoofed SVG (.png + image/png) is rejected, >3MB files fail, and geometry bounds (sizePx/rotationDeg/opacity) & 40-item quota hold.',
  'tests.stage48.visualSlotsTargetingMatrix.name':
    '11 Visual Placement Slots targeting matrix (mobile drawer, floating corner, device/page/age/theme & admin isolation)',
  'tests.stage48.visualSlotsTargetingMatrix.desc':
    'Verifies mobile_drawer_bottom + mobile_only + child matches only mobile child, viewport_floating_corner + content_bank hides on home/admin, and light_only/dark_only scope filters accurately.',
  'tests.stage48.backupBlobRoundTripAndBackwardRestore.name':
    'Visual Elements Blob round-trip in .bak (Base64 + SHA-256) & backward-compatible restore',
  'tests.stage48.backupBlobRoundTripAndBackwardRestore.desc':
    'Verifies real visualElements Blob serializes to Base64 in .bak, restores with exact size/type/bytes in sandbox & primary DB, and pre-Stage-48 backups restore cleanly.',
  'tests.stage48.guardrailsCspDeepReadingAndRegistry.name':
    'Stage 48 guardrails (IDB v35, CSP, Stage 35 Deep Reading, Stage 40 cleanup exemption & Stages 1–48 registry)',
  'tests.stage48.guardrailsCspDeepReadingAndRegistry.desc':
    'Verifies DB_VERSION=35, validateCspPolicy, Deep Reading & print isolation, zero header age-switcher, visualElements exemption from Stage 40 cleanup, fixed flags (7) & permissions (10), 3-state status, omitted health.card.logs.title in en.ts, i18n parity, and lazy Stage 48 registration.',
  // Post-Stage 48 QA Polish Pack: Missing public English translations & new UI keys
  'catalog.filters.ageGroup': 'Age Group',
  'catalog.filters.expandBranchAria': 'Expand or collapse subtopics of {name}',
  'catalog.generalTopic': 'General',
  'catalog.loading': 'Loading...',
  'catalog.breadcrumb.ariaLabel': 'Breadcrumb',
  'catalog.breadcrumb.home': 'Home',
  'catalog.breadcrumb.bank': 'Content Bank',
  'home.accountDeletedBannerTitle': 'Account deleted',
  'home.accountDeletedBannerBody': 'Your account has been permanently removed.',
  'home.page.emptyFallbackTitle': 'No published content yet',
  'home.page.emptyFallbackBody': 'Published items will appear here once added.',
  'home.page.personalizedTopicsHint': 'Personalized for your interests: {topics}',
  'home.page.topicSeparator': ', ',
  'home.slider.ariaLabel': 'Featured Highlights Slider',
  'home.slider.ageTargetBadge': 'Recommended for {age}',
  'home.slider.ctaLabel': 'Explore Now',
  'home.slider.dotAria': 'Go to slide {index}',
  'home.slider.prevAria': 'Previous slide',
  'home.slider.nextAria': 'Next slide',
  'home.shelf.scrollPrevAria': 'Scroll shelf backward',
  'home.shelf.scrollNextAria': 'Scroll shelf forward',
  'homePreview.targetListSeparator': ', ',
  'ageGate.switchedNotice': 'Viewing content for: {age}',
  'layout.header.personalizeDisabledByAdmin': 'Personalization is disabled by administrator',
  'layout.header.personalizeToggledOn': 'Home recommendations are now sorted based on your interests.',
  'layout.header.personalizeToggledOff': 'The home page is now displayed with the standard layout.',
  'layout.header.personalizeToastOnTitle': 'Smart personalization enabled',
  'layout.header.personalizeToastOnDesc': 'Home recommendations are now sorted based on your interests.',
  'layout.header.personalizeToastOffTitle': 'Smart personalization disabled',
  'layout.header.personalizeToastOffDesc': 'The home page is now displayed with the standard layout.',
  'layout.header.personalizeToastAdminOffTitle': 'Personalization is disabled',
  'layout.header.ageSwitchToastTitle': 'Age group updated',
  'megaMenu.title': 'Browse Topics',
  'megaMenu.allCatalogLink': 'View All Content',
  'megaMenu.loading': 'Loading topics...',
  'megaMenu.empty': 'No active topics available.',
  'liveSearch.button': 'Search',
  'portals.ageFilter.hiddenNotice':
    '{count} more published items are available for other age groups (active filter: {age}).',
  'portals.ageFilter.showingAllNotice': 'Showing items across all age groups',
  'portals.ageFilter.backToAgeButton': 'Back to {age}',
  'films.portal.badge': 'Cinema & Documentaries',
  'films.portal.title': 'Films & Documentaries Portal',
  'films.portal.subtitle': 'Watch curated films, documentaries, and animations for every age group.',
  'films.portal.loading': 'Loading films portal...',
  'films.portal.filterAriaLabel': 'Filter films by category',
  'films.portal.filterAll': 'All ({count})',
  'films.portal.filterDocumentary': 'Documentaries ({count})',
  'films.portal.filterFilm': 'Films ({count})',
  'films.portal.filterAnimation': 'Animations ({count})',
  'films.portal.weeklyPickLabel': 'Weekly Pick',
  'films.portal.searchLabel': 'Search films',
  'films.portal.searchPlaceholder': 'Search films, documentaries, topics...',
  'films.portal.searchClear': 'Clear filters',
  'films.portal.resultsCount': '{count} items available',
  'films.portal.emptyTitle': 'No films match your filters',
  'films.portal.emptyBody': 'Try clearing filters or browsing the full content bank.',
  'films.portal.emptyCatalogButton': 'Browse Content Bank',
  'films.portal.shelf.topicPrefix': 'Topic: {topic}',
  'films.portal.shelf.countLabel': '{count} items',
  'films.portal.card.yearValue': '{year}',
  'films.portal.card.durationValue': '{minutes} min',
  'films.portal.watchNowAction': 'Watch Now',
  'filmDetail.meta.ageNoteHeading': 'Age Advisory',
  'books.portal.badge': 'Reading & Library',
  'books.portal.title': 'Books Portal',
  'books.portal.subtitle': 'Discover curated books, excerpts, and editorial reading notes.',
  'books.portal.loading': 'Loading books portal...',
  'books.portal.topicFilterLabel': 'Topic',
  'books.portal.topicFilterAll': 'All topics ({count})',
  'books.portal.searchLabel': 'Search books',
  'books.portal.searchPlaceholder': 'Search titles, authors, publishers...',
  'books.portal.searchClear': 'Clear filters',
  'books.portal.resultsCount': '{count} books available',
  'books.portal.emptyTitle': 'No books match your filters',
  'books.portal.emptyBody': 'Try clearing filters or browsing the full content bank.',
  'books.portal.emptyCatalogButton': 'Browse Content Bank',
  'books.portal.featuredSectionTitle': 'Featured Books',
  'books.portal.uncategorizedTitle': 'Other Published Books',
  'books.portal.shelf.countLabel': '{count} books',
  'books.portal.shelf.topicPrefix': 'Topic: {topic}',
  'books.portal.card.authorBy': 'By {author}',
  'books.portal.card.authorUnset': 'Author not specified',
  'books.portal.featuredBadge': 'Featured',
  'books.portal.card.yearValue': '{year}',
  'books.portal.card.pagesValue': '{pages} pages',
  'books.portal.viewBookAction': 'Read & Details',
  'games.portal.subtitle': 'Interactive educational HTML5 games and challenges.',
  'games.portal.loading': 'Loading games portal...',
  'games.portal.allAgesBadge': 'All ages',
  'games.portal.maxScoreBadge': 'Max score: {score}',
  'games.portal.playersCountLabel': '{count} players',
  'games.portal.topScoreLabel': 'Top score: {score}',
  'games.portal.noRecordYet': 'No scores yet',
  'games.portal.topicFilterLabel': 'Topic',
  'games.portal.allTopicsFilter': 'All topics',
  'games.portal.ageFilterLabel': 'Age Group',
  'games.portal.allAgeGroupsFilter': 'All age groups',
  'games.portal.searchLabel': 'Search games',
  'games.portal.searchPlaceholder': 'Search interactive games...',
  'games.portal.searchClear': 'Clear filters',
  'games.portal.resultsCount': '{count} games available',
  'games.portal.emptyTitle': 'No games match your filters',
  'games.portal.emptyBody': 'Try clearing filters or exploring the full content bank.',
  'games.portal.emptyCatalogButton': 'Browse Content Bank',
  'staticPage.breadcrumbHome': 'Home',
  'staticPage.loading': 'Loading page...',
  'staticPage.badge': 'Information Page',
  'staticPage.backHomeButton': 'Back to Home',
  'staticPage.browseCatalogButton': 'Explore Content Bank',
  'contentDetail.share.copiedMessage': 'Link copied to clipboard.',
  'contentDetail.share.copyError': 'Could not copy link.',
  'contentDetail.share.sharedMessage': 'Shared successfully.',
  'contentDetail.share.button': 'Share',
  'contentDetail.share.copyButton': 'Copy link',
  'contentDetail.interaction.likeAuthRequired': 'Please sign in to like content.',
  'contentDetail.interaction.bookmarkAuthRequired': 'Please sign in to save bookmarks.',
  'contentDetail.interaction.loginLinkAction': 'Sign in',
  'contentDetail.interaction.likedButton': 'Liked',
  'contentDetail.interaction.likeButton': 'Like',
  'contentDetail.interaction.bookmarkedButton': 'Saved',
  'contentDetail.interaction.bookmarkButton': 'Bookmark',
  'contentDetail.download.copiedTempLink': 'Temporary download link copied.',
  'contentDetail.download.preparing': 'Preparing download...',
  'contentDetail.download.mainButton': 'Download Main File',
  'contentDetail.download.copyTempLink': 'Copy Temporary Link',
  'contentDetail.download.membersOnlyHint': 'Sign in to download files.',
  'contentDetail.download.validityHint': 'Temporary links expire automatically.',
  'contentDetail.download.previewButton': 'Download Preview',
  'contentDetail.presentation.previewHeading': 'Presentation Preview',
  'contentDetail.player.noMedia': 'No playable media attached.',
  'contentDetail.film.portalLinkBannerTitle': 'View full cinema card & related films',
  'contentDetail.film.portalLinkButton': 'Open in Films Portal',
  'contentDetail.book.portalLinkBannerTitle': 'View full book sheet & excerpts',
  'contentDetail.book.authorSummary': 'Author: {author}',
  'contentDetail.book.publisherSummary': 'Publisher: {publisher}',
  'contentDetail.book.publishYearSummary': 'Year: {year}',
  'contentDetail.book.pagesSummary': '{pages} pages',
  'contentDetail.book.portalLinkButton': 'Open in Books Portal',
  'contentDetail.article.title': 'Article Text',
  'contentDetail.attachments.title': 'Attachments',
  'contentDetail.sources.subtitle': 'References and verified sources',
  'contentDetail.sources.empty': 'No sources listed.',
  'contentDetail.sources.notePrefix': 'Note:',
  'contentDetail.sources.openLink': 'Open source',
  'contentDetail.taxonomy.topicsTitle': 'Topics',
  'contentDetail.taxonomy.tagsTitle': 'Tags',
  'contentDetail.taxonomy.personsTitle': 'Persons',
  'contentDetail.related.subtitle': 'Similar items you may find useful',
  'story.action.createButton': 'Share Story Card',
  'publish.error.mainFileFormatMismatch':
    'The primary file type does not match the selected content format. Please upload a compatible file.',
  'admin.content.error.formatFileMismatch':
    'Primary file type does not match the selected content format.',
  'admin.content.error.formatFileMismatchDetailed':
    'The selected file is not compatible with "{format}" format. Allowed extensions: {allowed}',
  'admin.content.files.allowedExtensionsHint': 'Allowed extensions for "{format}": {allowed}',
  'admin.content.files.allowedAnySafe': 'Any safe supported file (attachment)',
  'admin.collections.editor.statusPublishHint':
    'Only Published collections (with at least 1 published content step) appear publicly on the Collections page.',
  'admin.collections.quickPublishButton': 'Publish',
  'admin.collections.feedback.published':
    'Collection published and is now visible on the public Collections page.',
  'tests.stage48.qaPolishPackRegressions.name':
    'Post-Stage 48 QA Polish Pack regressions (font scaling, Film/Video portal, format-file validation, English i18n & deterministic backup schedule)',
  'tests.stage48.qaPolishPackRegressions.desc':
    'Verifies Video+Film portal eligibility, blocking mismatched Main files (e.g. PDF for Film) while allowing Attachments, English i18n completeness incl. catalog.filters.ageGroup, and deterministic BackupScheduler nextRunAtIso across reloads.',
  // UX Pack 1 (Post-Stage 48): Age formatting, Official Channels & Smart Recommendations
  'ageGroup.rangeBounded': '{min}–{max}',
  'ageGroup.rangeOpenEnded': '{min}+',
  'ageGroup.withRange': '{name} ({range})',
  'layout.footer.officialChannelsTitle': 'Official Channels',
  'layout.footer.officialChannelsAria': 'Official Rassam channels on messengers and social platforms',
  'channels.platform.eitaa': 'Eitaa',
  'channels.platform.bale': 'Bale',
  'channels.platform.rubika': 'Rubika',
  'channels.platform.soroush': 'Soroush+',
  'channels.platform.aparat': 'Aparat',
  'channels.platform.telegram': 'Telegram',
  'channels.platform.instagram': 'Instagram',
  'channels.platform.youtube': 'YouTube',
  'channels.platform.website': 'Website',
  'admin.officialChannels.title': 'Official Rassam Channels (Site Footer)',
  'admin.officialChannels.subtitle':
    'Manage official messenger and social channel links. Only active channels appear in the footer; when none are active, the footer section stays hidden.',
  'admin.officialChannels.addButton': 'Add Official Channel',
  'admin.officialChannels.saveChannelButton': 'Save Channel Changes',
  'admin.officialChannels.cancelEditButton': 'Cancel',
  'admin.officialChannels.field.platform': 'Platform / Messenger',
  'admin.officialChannels.field.title': 'Display Title',
  'admin.officialChannels.field.titlePlaceholder': 'e.g. Official Rassam on Eitaa',
  'admin.officialChannels.field.url': 'URL (https:// only)',
  'admin.officialChannels.field.urlPlaceholder': 'https://eitaa.com/rassam_official',
  'admin.officialChannels.field.isActive': 'Show actively in site footer',
  'admin.officialChannels.statusActive': 'Active',
  'admin.officialChannels.statusInactive': 'Inactive',
  'admin.officialChannels.action.edit': 'Edit',
  'admin.officialChannels.action.delete': 'Delete',
  'admin.officialChannels.action.activate': 'Activate',
  'admin.officialChannels.action.deactivate': 'Deactivate',
  'admin.officialChannels.empty':
    'No official channels configured yet. Add and activate a channel to display the Official Channels section in the footer.',
  'admin.officialChannels.feedback.saved': 'Official channels saved and applied to the site footer.',
  'admin.officialChannels.feedback.deleted': 'Official channel removed.',
  'admin.officialChannels.error.invalidTitle': 'Channel title must be between 2 and 80 characters.',
  'admin.officialChannels.error.invalidUrl':
    'Invalid URL; only secure links starting with https:// are permitted.',
  'admin.officialChannels.error.invalidPlatform': 'Selected platform is not valid.',
  'admin.officialChannels.error.forbidden': 'You do not have permission to manage official channels.',
  'admin.officialChannels.error.generic': 'Failed to save official channels.',
  'catalog.relatedTopics.title': 'Related Topics',
  'catalog.relatedTopics.ariaLabel': 'Related and similar topics to continue exploring',
  'catalog.relatedTopics.countLabel': '{count} items',
  'recommendations.seeAlso.title': 'See Also',
  'recommendations.seeAlso.subtitle': 'Recommended alongside this item',
  'recommendations.seeAlso.ariaLabel': 'Recommended content items related to this entry',
  'recommendations.seeAlso.scrollPrevAria': 'Previous recommendation',
  'recommendations.seeAlso.scrollNextAria': 'Next recommendation',
  'tests.stage48.uxPack1Regressions.name':
    'UX Pack 1 regressions (unified labels, HTTPS official channels, related topics & child-safe See Also)',
  'tests.stage48.uxPack1Regressions.desc':
    'Verifies DB_VERSION=35 lock, unified Youth & Adult / Content Pathways labels, strict https:// validation for official channels, anti-dead-end related topics, and zero-leak child safety in See Also.',
  // UX Pack 2 (Post-Stage 48): Audience Participation, Trusted Channels, Cultural Vow & Extension Modules
  'layout.nav.culturalVow': 'Cultural Vow',
  'layout.footer.linkCulturalVow': 'Cultural Vow',
  'participation.hub.title': 'Audience Participation & Content Requests',
  'participation.hub.subtitle':
    'Request new content, submit useful media to editors, suggest quality channels, or browse verified trusted channels.',
  'participation.tabs.ariaLabel': 'Audience participation sections',
  'participation.tabs.request': 'Request Content',
  'participation.tabs.submitContent': 'Submit Content',
  'participation.tabs.suggestChannel': 'Suggest Channel',
  'participation.tabs.trustedChannels': 'Trusted Channels',
  'participation.age.all': 'All Age Groups',
  'participation.age.child': 'Child',
  'participation.age.teen': 'Teen',
  'participation.age.youth': 'Youth & Adult',
  'participation.submit.title': 'Submit Content to Admin',
  'participation.submit.subtitle':
    'Share a valuable video, audio, PDF, or link for editorial review and publication in Rassam.',
  'participation.submit.field.title': 'Content Title',
  'participation.submit.field.titlePlaceholder': 'e.g. Short documentary on family ethics',
  'participation.submit.field.description': 'Short Description',
  'participation.submit.field.descriptionPlaceholder': 'Summarize the topic and key message...',
  'participation.submit.field.source': 'Source / Producer (optional)',
  'participation.submit.field.sourcePlaceholder': 'Institution, speaker, or creator name',
  'participation.submit.field.topic': 'Suggested Topic / Category (optional)',
  'participation.submit.field.topicPlaceholder': 'e.g. Parenting, Contemporary History, Life Skills',
  'participation.submit.field.ageGroup': 'Suggested Age Group',
  'participation.submit.field.link': 'Content Link (optional — https:// only)',
  'participation.submit.field.linkPlaceholder': 'https://www.aparat.com/v/...',
  'participation.submit.field.file': 'Upload Video, Audio, or PDF File (optional)',
  'participation.submit.field.fileHint':
    'Allowed formats: mp4, webm, mp3, pdf. At least one of Content Link or File Upload is required.',
  'participation.submit.field.chooseFile': 'Choose file from device',
  'participation.submit.field.removeFile': 'Remove file',
  'participation.submit.field.submitterName': 'Your Name or Alias (optional)',
  'participation.submit.field.contactInfo': 'Contact Info for Reply (optional)',
  'participation.submit.field.contactPlaceholder': 'Phone number or messenger handle',
  'participation.submit.submitButton': 'Submit Content for Review',
  'participation.submit.submittingButton': 'Submitting...',
  'participation.submit.success':
    'Thank you! Your content submission has been received for editorial review.',
  'participation.submit.error.titleInvalid': 'Content title must be between 2 and 180 characters.',
  'participation.submit.error.linkOrFileRequired':
    'Please provide at least a valid https:// content link or an attached file.',
  'participation.submit.error.invalidHttpsLink':
    'Invalid link; only secure URLs starting with https:// are accepted.',
  'participation.submit.error.unsupportedFileType':
    'Unsupported file type. Only mp4, webm, mp3, and pdf files are allowed.',
  'participation.eitaaBox.title': 'Quick Send via Eitaa',
  'participation.eitaaBox.desc':
    'If your file is large or you prefer messaging, send it directly to the Rassam admin on Eitaa.',
  'participation.eitaaBox.button': 'Send Directly to Admin on Eitaa',
  'participation.suggestChannel.title': 'Suggest a Channel to Admin',
  'participation.suggestChannel.subtitle':
    'Recommend quality content-creating channels for editorial review and inclusion in Trusted Channels.',
  'participation.suggestChannel.field.name': 'Channel or Media Name',
  'participation.suggestChannel.field.namePlaceholder': 'e.g. Educational Kids Stories Channel',
  'participation.suggestChannel.field.platform': 'Platform / Messenger',
  'participation.suggestChannel.field.linkOrHandle': 'Channel URL (https://) or Handle',
  'participation.suggestChannel.field.linkPlaceholder': 'https://eitaa.com/channel or @channel_id',
  'participation.suggestChannel.field.topic': 'Main Topic',
  'participation.suggestChannel.field.topicPlaceholder': 'e.g. Family, Teens, Reading',
  'participation.suggestChannel.field.ageGroup': 'Suitable Age Group',
  'participation.suggestChannel.field.description': 'Short Note on Channel Quality & Content',
  'participation.suggestChannel.field.descriptionPlaceholder':
    'Why do you recommend this channel to Rassam audiences?',
  'participation.suggestChannel.field.submitterName': 'Your Name (optional)',
  'participation.suggestChannel.submitButton': 'Submit Channel Suggestion',
  'participation.suggestChannel.submittingButton': 'Submitting...',
  'participation.suggestChannel.success':
    'Thank you! Your channel recommendation has been submitted for admin review.',
  'participation.suggestChannel.error.nameInvalid': 'Channel name must be between 2 and 100 characters.',
  'participation.suggestChannel.error.linkInvalid':
    'Invalid channel link or handle. Use an https:// URL or a valid handle like @channel.',
  'participation.suggestChannel.error.websiteHttpsRequired':
    'Website entries must include a full https:// URL.',
  'participation.trustedChannels.title': 'Admin-Verified Trusted Channels',
  'participation.trustedChannels.subtitle':
    'Curated and verified educational and cultural channels recommended by the Rassam editorial team.',
  'participation.trustedChannels.searchPlaceholder': 'Search by channel name, topic, or description...',
  'participation.trustedChannels.allPlatforms': 'All Platforms',
  'participation.trustedChannels.openButton': 'Open Channel',
  'participation.trustedChannels.empty': 'No trusted channels have been published yet.',
  'participation.trustedChannels.noMatches': 'No trusted channels match your filter or search.',
  'culturalVow.page.title': 'Cultural Vow',
  'culturalVow.page.subtitle':
    'Partner in producing, translating, and supporting free educational content through your skills or financial support.',
  'culturalVow.tabs.ariaLabel': 'Cultural Vow pathways',
  'culturalVow.tabs.participation': 'Volunteer Participation',
  'culturalVow.tabs.finance': 'Financial Support',
  'culturalVow.participation.introTitle': 'Share Your Skills & Time for Meaningful Content',
  'culturalVow.participation.introBody':
    'If you can help with translation, subtitling, video/graphic editing, resource curation, or social outreach, register below.',
  'culturalVow.participation.field.fullName': 'Full Name or Alias',
  'culturalVow.participation.field.contact': 'Contact Info (Phone or Messenger Handle)',
  'culturalVow.participation.field.contactPlaceholder': 'e.g. +98912... or @username on Eitaa',
  'culturalVow.participation.field.skills': 'Participation Areas (select one or more)',
  'culturalVow.participation.field.availability': 'Available Time / Capacity (optional)',
  'culturalVow.participation.field.availabilityPlaceholder': 'e.g. 4 hours/week or 2 articles/month',
  'culturalVow.participation.field.notes': 'Additional Notes or Portfolio (optional)',
  'culturalVow.participation.submitButton': 'Register Volunteer Vow',
  'culturalVow.participation.submittingButton': 'Submitting...',
  'culturalVow.participation.success':
    'Your volunteer participation vow has been registered. Our team will contact you soon.',
  'culturalVow.participation.error.nameInvalid': 'Please enter a name between 2 and 100 characters.',
  'culturalVow.participation.error.contactInvalid':
    'Please provide valid contact info (phone number or messenger handle).',
  'culturalVow.participation.error.skillsRequired': 'Please select at least one participation area.',
  'culturalVow.skill.translation': 'Translation',
  'culturalVow.skill.subtitling': 'Subtitling',
  'culturalVow.skill.editing_graphics': 'Editing & Graphics',
  'culturalVow.skill.curation': 'Resource Curation',
  'culturalVow.skill.social_sharing': 'Social Media Outreach',
  'culturalVow.skill.other': 'Other Skills',
  'culturalVow.finance.title': 'Financial Support for Free Content Production',
  'culturalVow.finance.cardLabel': 'Card Number',
  'culturalVow.finance.shebaLabel': 'IBAN (Sheba)',
  'culturalVow.finance.holderLabel': 'Account Holder / Institution',
  'culturalVow.finance.copyButton': 'Copy',
  'culturalVow.finance.copiedButton': 'Copied',
  'culturalVow.finance.officialGatewayButton': 'Open Official Institution Gateway',
  'culturalVow.finance.noAccountInfo':
    'Bank account details or official gateway link have not been configured by the administrator yet.',
  'culturalVow.finance.onlineSectionTitle': 'Direct Online Payment',
  'culturalVow.finance.onlineUnavailableNotice':
    'Direct online payment will be enabled once connected to the backend server; please use the card/IBAN or official link above for now.',
  'culturalVow.finance.reportTitle': 'Submit Donation Receipt Report (optional)',
  'culturalVow.finance.reportSubtitle':
    'Optionally log your transfer amount, tracking code, and intention note for admin records.',
  'culturalVow.finance.field.amount': 'Amount (Toman)',
  'culturalVow.finance.field.amountPlaceholder': 'e.g. 100000',
  'culturalVow.finance.field.trackingCode': 'Tracking / Reference Code',
  'culturalVow.finance.field.donorName': 'Donor Name (optional)',
  'culturalVow.finance.field.intention': 'Intention or Note (optional)',
  'culturalVow.finance.submitReportButton': 'Submit Transfer Report',
  'culturalVow.finance.reportSuccess':
    'Your Cultural Vow transfer report has been recorded. Thank you for your support.',
  'culturalVow.finance.error.invalidAmount':
    'Amount must be a valid integer (minimum 1,000 Toman).',
  'culturalVow.finance.error.invalidTrackingCode':
    'Please enter a valid tracking code (at least 3 characters).',
  'admin.extensions.title': 'Extension Modules',
  'admin.extensions.subtitle':
    'Toggle audience participation and Cultural Vow extension modules independently of locked core flags.',
  'admin.extensions.trustedChannels.name': 'Verified Trusted Channels Directory',
  'admin.extensions.trustedChannels.desc':
    'Show the admin-curated Trusted Channels tab on the public participation & requests page.',
  'admin.extensions.culturalVow.name': 'Cultural Vow Page',
  'admin.extensions.culturalVow.desc':
    'Enable the Cultural Vow page (#/cultural-vow) and its links in the header nav, mobile drawer, and footer.',
  'admin.extensions.eitaa.title': 'Admin Eitaa Link for Content Submissions',
  'admin.extensions.eitaa.hint':
    'When a valid https:// URL is configured, the direct Eitaa shortcut card appears on the Submit Content tab.',
  'admin.extensions.eitaa.placeholder': 'https://eitaa.com/rassam_admin',
  'admin.extensions.eitaa.saveButton': 'Save Eitaa Link',
  'admin.extensions.eitaa.saved': 'Admin Eitaa link saved successfully.',
  'admin.extensions.flagUpdated': 'Extension module "{name}" updated.',
  'admin.extensions.error.invalidKey': 'Invalid extension module key.',
  'admin.extensions.error.invalidHttpsUrl':
    'Invalid URL; only secure links starting with https:// are allowed.',
  'admin.culturalVowFinance.title': 'Cultural Vow Financial Settings',
  'admin.culturalVowFinance.subtitle':
    'Configure description, card/IBAN details, account holder, and official gateway URL for the Financial Support tab.',
  'admin.culturalVowFinance.field.description': 'Usage Description',
  'admin.culturalVowFinance.field.cardNumber': 'Card Number',
  'admin.culturalVowFinance.field.shebaNumber': 'IBAN (Sheba)',
  'admin.culturalVowFinance.field.accountHolder': 'Account Holder / Institution',
  'admin.culturalVowFinance.field.gatewayUrl': 'Official Gateway URL (optional — https:// only)',
  'admin.culturalVowFinance.saveButton': 'Save Financial Settings',
  'admin.culturalVowFinance.saved': 'Cultural Vow financial settings saved.',
  'admin.participation.tabs.requests': 'Content Requests',
  'admin.participation.tabs.submissions': 'User Content Submissions',
  'admin.participation.tabs.channelSuggestions': 'User Channel Suggestions',
  'admin.participation.tabs.trustedChannels': 'Manage Trusted Channels',
  'admin.participation.tabs.culturalVow': 'Cultural Vow',
  'admin.participation.status.pending': 'Pending Review',
  'admin.participation.status.approved': 'Approved',
  'admin.participation.status.rejected': 'Rejected',
  'admin.participation.vowStatus.new': 'New',
  'admin.participation.vowStatus.in_review': 'In Review',
  'admin.participation.vowStatus.accepted': 'Accepted',
  'admin.participation.vowStatus.completed': 'Completed',
  'admin.participation.submissions.empty': 'No user content submissions yet.',
  'admin.participation.submissions.sourceLabel': 'Source / Producer',
  'admin.participation.submissions.topicLabel': 'Suggested Topic',
  'admin.participation.submissions.submitterLabel': 'Submitted by',
  'admin.participation.submissions.contactLabel': 'Contact',
  'admin.participation.submissions.openLink': 'Open Content Link',
  'admin.participation.submissions.previewFile': 'Preview / Play File',
  'admin.participation.submissions.downloadFile': 'Download Attachment',
  'admin.participation.submissions.deleteFile': 'Delete Attached File',
  'admin.participation.submissions.fileDeleted': 'Attached file removed from local storage.',
  'admin.participation.submissions.noFile': 'No attached file',
  'admin.participation.submissions.saveReview': 'Save Status & Note',
  'admin.participation.submissions.saved': 'Submission review saved.',
  'admin.participation.submissions.notePlaceholder': 'Admin response or review note...',
  'admin.participation.error.fileNotFound': 'Attached file was not found or has already been removed.',
  'admin.participation.suggestions.empty': 'No user channel suggestions yet.',
  'admin.participation.suggestions.promoteButton': 'Approve & Add to Trusted Channels',
  'admin.participation.suggestions.promotedBadge': 'Added to Trusted Channels',
  'admin.participation.suggestions.promotedSuccess':
    'Channel approved and added to Trusted Channels.',
  'admin.participation.suggestions.saved': 'Channel suggestion status updated.',
  'admin.trustedChannels.title': 'Manage Trusted Channels',
  'admin.trustedChannels.addButton': 'Add Trusted Channel',
  'admin.trustedChannels.saveButton': 'Save Channel Changes',
  'admin.trustedChannels.field.name': 'Channel Name',
  'admin.trustedChannels.field.topic': 'Topic',
  'admin.trustedChannels.field.ageGroup': 'Suitable Age Group',
  'admin.trustedChannels.field.description': 'Short Description',
  'admin.trustedChannels.field.isActive': 'Show actively in public directory',
  'admin.trustedChannels.empty': 'No trusted channels configured yet.',
  'admin.trustedChannels.saved': 'Trusted channels saved.',
  'admin.trustedChannels.deleted': 'Trusted channel deleted.',
  'admin.trustedChannels.error.invalidName': 'Channel name must be between 2 and 100 characters.',
  'admin.participation.vow.empty': 'No Cultural Vow entries yet.',
  'admin.participation.vow.filterAll': 'All Entries',
  'admin.participation.vow.filterParticipation': 'Volunteer Participation',
  'admin.participation.vow.filterDonation': 'Financial Reports',
  'admin.participation.vow.kindParticipation': 'Volunteer Vow',
  'admin.participation.vow.kindDonation': 'Financial Vow Report',
  'admin.participation.vow.amountLabel': 'Amount: {amount} Toman',
  'admin.participation.vow.trackingLabel': 'Tracking Code',
  'admin.participation.vow.saved': 'Cultural Vow status updated.',
  'tests.stage48.uxPack2Regressions.name':
    'UX Pack 2 regressions (content submissions + Magic Bytes, channel promotion, extension modules & payment stub)',
  'tests.stage48.uxPack2Regressions.desc':
    'Verifies DB_VERSION=35 & FEATURE_FLAG_KEYS=7 lock, content submission validation & fake file rejection, 1-click channel promotion, Extension.* toggles, Cultural Vow storage, and secret-free PaymentGatewayAdapter.',
  'participation.authRequired.error':
    'Please sign in to your account before submitting this form.',
  'participation.guest.submitContent.title':
    'Sign in to submit content to the Rassam team',
  'participation.guest.submitContent.subtitle':
    'Sign in or register to submit a content link or attachment and track its editorial review.',
  'participation.guest.suggestChannel.title':
    'Sign in to suggest a trusted channel',
  'participation.guest.suggestChannel.subtitle':
    'Sign in to your account to recommend beneficial channels for review and inclusion in the Trusted Channels directory.',
  'culturalVow.guest.participation.title':
    'Sign in to submit your Volunteer Cultural Vow',
  'culturalVow.guest.participation.subtitle':
    'After signing in, your volunteer skills and availability are recorded under your account for follow-up by the Rassam team.',
  'culturalVow.guest.financeReport.title':
    'Sign in to submit a donation receipt report',
  'culturalVow.guest.financeReport.subtitle':
    'Bank account details and the official gateway above are open to everyone; sign in to record your transfer tracking code for management review.',
  'home.culturalVowBanner.title': 'Cultural Vow & Community Participation',
  'home.culturalVowBanner.subtitle':
    'Contribute your skills, time, or financial support to help produce, translate, and expand free educational content for children, teens, and families.',
  'home.culturalVowBanner.cta': 'Explore Cultural Vow & Participate',
  'admin.platformIcon.label': 'Custom Icon (Optional)',
  'admin.platformIcon.hint':
    'Leave empty to show the built-in platform SVG icon. PNG, WebP, or JPEG up to 200 KB (auto-scaled to 96x96).',
  'admin.platformIcon.previewLabel': 'Current icon preview',
  'admin.platformIcon.uploadButton': 'Upload Custom Icon',
  'admin.platformIcon.processing': 'Optimizing...',
  'admin.platformIcon.resetButton': 'Remove & Reset to Default Icon',
  'admin.platformIcon.error.svgForbidden':
    'SVG uploads are forbidden for security; please choose a PNG, WebP, or JPEG image.',
  'admin.platformIcon.error.tooLarge':
    'Icon file size must not exceed 200 KB.',
  'admin.platformIcon.error.invalidImage':
    'The selected file is not a valid PNG, WebP, or JPEG image.',
  'tests.stage48.uxPack2PatchRegressions.name':
    'UX Pack 2 Patch regressions (401 Login Gate + userId, PNG/WebP/JPEG custom icons with SVG ban, and Home Cultural Vow banner)',
  'tests.stage48.uxPack2PatchRegressions.desc':
    'Verifies all 4 participation/vow submission methods enforce 401 AUTH_REQUIRED for guests and persist userId for members, spoofed SVG channel icons are rejected while valid PNG data URLs persist, and Cultural Vow moved from desktop header to Home banner.',
  'participation.ageChoice.child': 'Child (4–9)',
  'participation.ageChoice.teen': 'Teen (10–15)',
  'participation.ageChoice.youth': 'Youth & Adult (16+)',
  'participation.ageChoice.selectAll': 'All Age Groups',
  'participation.ageChoice.hint': 'Select at least one age group.',
  'participation.trustedChannels.allAgesBadge': 'Suitable for all age groups',
  'participation.trustedChannels.childFilterNotice':
    'Child filter is active: only child-appropriate channels are shown.',
  'participation.suggestChannel.error.ageGroupsRequired':
    'Please select at least one suitable age group.',
  'admin.nav.culturalVow': 'Cultural Vow',
  'admin.trustedChannels.error.ageGroupsRequired':
    'Please select at least one age group for the trusted channel.',
  'admin.culturalVowPage.navDesc':
    'Review volunteer Cultural Vow sign-ups and financial donation reports',
  'admin.culturalVowPage.title': 'Cultural Vow Management',
  'admin.culturalVowPage.subtitle':
    'Review and manage volunteer participations and financial donation reports',
  'admin.culturalVowPage.financeSettingsShortcut': 'Financial & Gateway Settings',
  'admin.culturalVowPage.disabledBannerTitle':
    'Public Cultural Vow page is currently disabled',
  'admin.culturalVowPage.disabledBannerBody':
    'Public Cultural Vow display is turned off in Settings; historical records remain accessible here.',
  'admin.culturalVowPage.kpi.total': 'Total Entries',
  'admin.culturalVowPage.kpi.participation': 'Volunteer Vows',
  'admin.culturalVowPage.kpi.donation': 'Donation Reports',
  'admin.culturalVowPage.kpi.newPending': 'New / Pending',
  'admin.culturalVowPage.tab.participation': 'Volunteer Participation',
  'admin.culturalVowPage.tab.donation': 'Financial Donation Reports',
  'tests.stage48.uxPack2Patch2Regressions.name':
    'UX Pack 2 Patch 2 regressions (multi-select channel ageGroups, zero-leak child filter, and standalone admin Cultural Vow page)',
  'tests.stage48.uxPack2Patch2Regressions.desc':
    'Verifies backward-compatible multi-select ageGroups (adult->youth, all->all 3), 1-click channel promotion transfer, empty ageGroups rejection, zero-leak child channel filtering, and standalone #/admin/cultural-vow route without altering ALL_PERMISSION_KEYS (10) or DB_VERSION (35).',
  'layout.nav.askExpert': 'FAQ & Ask an Expert',
  'layout.footer.linkAskExpert': 'FAQ & Ask an Expert',
  'meta.title.askExpert': 'FAQ & Ask an Expert',
  'expertQa.page.title': 'FAQ & Ask an Expert',
  'expertQa.page.subtitle':
    'Browse frequently asked questions or send your question directly to Rassam experts.',
  'expertQa.disabled.title': 'FAQ & Ask an Expert is currently disabled',
  'expertQa.disabled.body':
    'This section has been temporarily disabled by site administrators. You can continue browsing the rest of Rassam.',
  'expertQa.tabs.faq': 'Frequently Asked Questions',
  'expertQa.tabs.ask': 'Ask an Expert',
  'expertQa.tabs.my': 'My Questions',
  'expertQa.category.all': 'All Categories',
  'expertQa.status.pending': 'Pending Answer',
  'expertQa.status.answered': 'Answered',
  'expertQa.status.closed': 'Closed',
  'expertQa.defaultExpertName': 'Rassam Expert',
  'expertQa.answerHeader': 'Answer by {name}',
  'expertQa.linkedContentLabel': 'Related to content',
  'expertQa.authRequired.error':
    'Please sign in to submit a question or view your questions.',
  'expertQa.faq.childFilterNotice':
    'Child age filter is active: only child-approved FAQs are shown.',
  'expertQa.faq.searchPlaceholder': 'Search frequently asked questions...',
  'expertQa.faq.emptyTitle': 'No FAQs published yet',
  'expertQa.faq.emptyBody':
    'Could not find what you are looking for? Send your question directly to our experts.',
  'expertQa.faq.emptyCta': 'Ask an Expert',
  'expertQa.guest.ask.title': 'Sign in to ask an expert',
  'expertQa.guest.ask.subtitle':
    'Sign in to send your question directly to an expert and view replies under My Questions.',
  'expertQa.guest.my.title': 'Sign in to view your questions and replies',
  'expertQa.guest.my.subtitle':
    'Your submitted questions and expert answers are shown here once you sign in.',
  'expertQa.guest.contentAsk.title': 'Sign in to ask about this content',
  'expertQa.guest.contentAsk.subtitle':
    'After signing in, you will return directly to this content page to send your question to an expert.',
  'expertQa.form.title': 'Submit a New Question',
  'expertQa.form.subtitle':
    'Write your question clearly and a Rassam expert will reply to you.',
  'expertQa.form.categoryLabel': 'Category (Optional)',
  'expertQa.form.categoryOptionalPlaceholder': 'Select a category (optional)',
  'expertQa.form.subjectLabel': 'Question Title',
  'expertQa.form.subjectPlaceholder':
    'e.g. Clarification about the point discussed at minute 4',
  'expertQa.form.questionLabel': 'Question Details',
  'expertQa.form.questionPlaceholder': 'Write your question clearly...',
  'expertQa.form.replyDeliveryHint':
    'The expert reply will appear in your My Questions tab.',
  'expertQa.form.removeLinkedContent': 'Detach',
  'expertQa.form.submitButton': 'Submit Question to Expert',
  'expertQa.form.submittingButton': 'Submitting...',
  'expertQa.form.success':
    'Your question has been submitted. The expert reply will appear under My Questions.',
  'expertQa.form.viewMyQuestions': 'View My Questions',
  'expertQa.form.error.subjectInvalid':
    'Question title must be at least 3 characters.',
  'expertQa.form.error.questionInvalid':
    'Question text must be at least 5 characters.',
  'expertQa.my.empty': 'You have not submitted any questions yet.',
  'expertQa.my.awaitingAnswer':
    'Your question is awaiting review by an expert and the reply will appear here.',
  'expertQa.contentBox.title': 'Ask an Expert About This Content',
  'expertQa.contentBox.subtitle':
    'Browse FAQs for this item or ask a Rassam expert directly.',
  'expertQa.contentBox.faqHeading': 'FAQs About This Content',
  'expertQa.contentBox.tabExpert': 'Ask an Expert',
  'expertQa.contentBox.allQuestionsLink': 'FAQ & Ask an Expert',
  'expertQa.contentBox.promptText':
    'Have a question about this content? Ask our expert.',
  'expertQa.contentBox.openFormButton': 'Ask About This Item',
  'expertQa.contentBox.closeFormButton': 'Close Form',
  'expertQa.ai.tabTitle': 'AI Assistant (Coming Soon)',
  'expertQa.ai.title': 'AI Content Assistant (Coming Soon)',
  'expertQa.ai.comingSoonBadge': 'Backend Ready',
  'expertQa.ai.unavailableNotice':
    'The AI content assistant grounded on clip transcripts and subtitles will be enabled after connecting the Chabokan backend. Meanwhile, feel free to ask a human Rassam expert.',
  'expertQa.ai.dailyQuotaNotice':
    'Configured daily quota per user once enabled on server: {quota} questions/day',
  'expertQa.ai.askHumanInstead': 'Ask a Human Expert Instead',
  'admin.nav.expertQa': 'FAQ & Expert Q&A',
  'admin.expertQa.navDesc':
    'Answer user questions, manage FAQs, and configure custom categories',
  'admin.expertQa.pendingBadgeAria': '{count} pending questions',
  'admin.expertQa.title': 'FAQ & Expert Q&A Desk',
  'admin.expertQa.subtitle':
    'Reply directly to user questions, publish FAQs, and manage custom Q&A categories',
  'admin.expertQa.settingsShortcut': 'Extension Module Settings',
  'admin.expertQa.disabledBannerTitle':
    'Public FAQ & Ask an Expert is currently disabled in Settings',
  'admin.expertQa.disabledBannerBody':
    'Public access is turned off, while existing questions, FAQs, and categories remain manageable here.',
  'admin.expertQa.tabs.questions': 'User Questions',
  'admin.expertQa.tabs.faqs': 'Manage FAQs',
  'admin.expertQa.tabs.categories': 'Manage Categories',
  'admin.expertQa.kpi.total': 'Total Questions',
  'admin.expertQa.kpi.pending': 'Pending Answer',
  'admin.expertQa.kpi.answered': 'Answered',
  'admin.expertQa.filter.searchPlaceholder':
    'Search title, question, answer, or user...',
  'admin.expertQa.filter.statusLabel': 'Status filter',
  'admin.expertQa.filter.statusAll': 'All Statuses',
  'admin.expertQa.empty': 'No questions match the selected filters.',
  'admin.expertQa.askerLabel': 'Asked by',
  'admin.expertQa.answererNameLabel': 'Expert Display Name',
  'admin.expertQa.answerTextLabel': 'Expert Answer',
  'admin.expertQa.answerTextPlaceholder': 'Write your clear expert answer here...',
  'admin.expertQa.saveAnswerButton': 'Save Answer',
  'admin.expertQa.closeButton': 'Close Question',
  'admin.expertQa.deleteButton': 'Delete Question',
  'admin.expertQa.editButton': 'Edit',
  'admin.expertQa.deleteItemButton': 'Delete',
  'admin.expertQa.saveButton': 'Save',
  'admin.expertQa.confirmDeleteButton': 'Confirm Permanent Delete',
  'admin.expertQa.saved': 'Expert answer saved.',
  'admin.expertQa.closedSuccess': 'Question closed.',
  'admin.expertQa.deletedSuccess': 'Question deleted.',
  'admin.expertQa.error.answerRequired':
    'Please enter an answer (at least 2 characters) before saving.',
  'admin.expertQa.promote.button': 'Add to FAQs',
  'admin.expertQa.promote.alreadyPromoted': 'Added to FAQs',
  'admin.expertQa.promote.modalTitle': 'Publish as Frequently Asked Question (FAQ)',
  'admin.expertQa.promote.modalSubtitle':
    'Edit and anonymize the question and answer before publishing; no user details are ever exposed in FAQs.',
  'admin.expertQa.promote.publishButton': 'Publish to FAQs',
  'admin.expertQa.promote.success': 'New FAQ created and published.',
  'admin.expertQa.faq.createFormTitle': 'Add New FAQ',
  'admin.expertQa.faq.editFormTitle': 'Edit FAQ',
  'admin.expertQa.faq.questionLabel': 'FAQ Question',
  'admin.expertQa.faq.questionPlaceholder':
    'e.g. How can I find content suitable for children?',
  'admin.expertQa.faq.answerLabel': 'FAQ Answer',
  'admin.expertQa.faq.answerPlaceholder': 'Write a clear answer for all visitors...',
  'admin.expertQa.faq.ageGroupsLabel': 'Allowed age groups for this FAQ',
  'admin.expertQa.faq.noCategoriesHint':
    'No categories created yet (optional).',
  'admin.expertQa.faq.goToCategoriesLink': 'Add categories in Manage Categories tab',
  'admin.expertQa.faq.linkedContentLabel': 'Link to Specific Content (Optional)',
  'admin.expertQa.faq.contentSearchPlaceholder': 'Search content title or ID...',
  'admin.expertQa.faq.noLinkedContentOption': 'General site FAQ (no linked content)',
  'admin.expertQa.faq.isActiveLabel': 'Active and visible in public FAQs',
  'admin.expertQa.faq.addButton': 'Add FAQ',
  'admin.expertQa.faq.saveEditButton': 'Save Changes',
  'admin.expertQa.faq.emptyList': 'No FAQs have been created yet.',
  'admin.expertQa.faq.statusActive': 'Active',
  'admin.expertQa.faq.statusInactive': 'Inactive',
  'admin.expertQa.faq.activateButton': 'Activate',
  'admin.expertQa.faq.deactivateButton': 'Deactivate',
  'admin.expertQa.faq.created': 'FAQ created.',
  'admin.expertQa.faq.updated': 'FAQ updated.',
  'admin.expertQa.faq.deleted': 'FAQ deleted.',
  'admin.expertQa.faq.error.questionInvalid':
    'FAQ question must be at least 3 characters.',
  'admin.expertQa.faq.error.answerInvalid':
    'FAQ answer must be at least 2 characters.',
  'admin.expertQa.faq.error.ageGroupsRequired':
    'Select at least one allowed age group.',
  'admin.expertQa.faq.error.notFound': 'FAQ item not found.',
  'admin.expertQa.categories.addTitle': 'Add New Category',
  'admin.expertQa.categories.addHint':
    'Categories are 100% admin-controlled. Until you add a category, no category filter is shown on the site.',
  'admin.expertQa.categories.placeholder': 'New category name...',
  'admin.expertQa.categories.addButton': 'Add Category',
  'admin.expertQa.categories.emptyTitle': 'No categories defined yet',
  'admin.expertQa.categories.emptyBody':
    'Create any categories you need above. Deleting a category safely unlinks it without deleting any questions or FAQs.',
  'admin.expertQa.categories.moveUpAria': 'Move up',
  'admin.expertQa.categories.moveDownAria': 'Move down',
  'admin.expertQa.categories.created': 'Category created.',
  'admin.expertQa.categories.updated': 'Category renamed.',
  'admin.expertQa.categories.deleted':
    'Category deleted and safely unlinked from existing items.',
  'admin.expertQa.categories.error.invalidTitle':
    'Category title must be at least 2 characters.',
  'admin.expertQa.categories.error.duplicate':
    'A category with this title already exists.',
  'admin.expertQa.categories.error.notFound': 'Category not found.',
  'admin.extensions.expertQa.name': 'FAQ & Ask an Expert System',
  'admin.extensions.expertQa.desc':
    'Show the public FAQ & Ask an Expert page in footer/mobile drawer and the Q&A box on content, film, and book detail pages',
  'admin.extensions.aiPlaceholder.name':
    'Content AI Assistant Preview Tab (Backend Ready)',
  'admin.extensions.aiPlaceholder.desc':
    'Show the informational AI Assistant (Coming Soon) tab alongside Expert Q&A on content detail pages (100% offline, zero external calls)',
  'admin.extensions.aiQuota.title':
    'Daily AI Question Quota Per User (Server Phase)',
  'admin.extensions.aiQuota.hint':
    'Integer between 1 and 50 (default: 3). Enforced server-side once connected to Chabokan backend.',
  'admin.extensions.aiQuota.saveButton': 'Save Quota',
  'admin.extensions.aiQuota.saved': 'Daily AI quota saved.',
  'admin.extensions.aiQuota.errorRange':
    'Daily AI quota must be an integer between 1 and 50.',
  'tests.stage48.uxPack3ExpertQaAndAiStub.name':
    'UX Pack 3 rebuild regressions (FAQs, empty-default admin categories, personal Ask Expert, promote-to-FAQ, zero-leak child filter, AI stub)',
  'tests.stage48.uxPack3ExpertQaAndAiStub.desc':
    'Verifies default categories are [], category CRUD & safe unlinking on delete, FAQ CRUD with zero-leak child safety, 401 Login Gate on guest submission, expert_qa/expert_faq isolation, anonymized promoteQuestionToFaq, no desktop header link, and locked DB_VERSION=35 / FEATURE_FLAG_KEYS=7 / ALL_PERMISSION_KEYS=10.',
  'layout.nav.club': 'Club',
  'layout.footer.linkClub': 'Rassam Club',
  'club.page.title': 'Rassam Club',
  'club.page.subtitle':
    'Earn coins by watching or reading content, completing educational games, contributing culturally, and checking in daily.',
  'club.disabled.title': 'Rassam Club is currently disabled',
  'club.disabled.body':
    'The site administrator has currently disabled the Rassam Club module. Once enabled, you can track your coins and daily streaks here.',
  'club.guest.title': 'Sign in to access Rassam Club and earn coins',
  'club.guest.subtitle':
    'Sign in to record your earned coins in your club ledger and claim your 7-day daily check-in reward.',
  'club.mode.localPreview': 'Local Preview Mode (Chabokan Backend Ready)',
  'club.mode.backendHttp': 'Connected to Club Backend',
  'club.unit.coin': 'Coins',
  'club.kpi.balance': 'Coin Balance',
  'club.kpi.streak': 'Daily Streak',
  'club.kpi.streakDayOfSeven': 'Day {day} of 7',
  'club.kpi.todayAutoCap': 'Today Auto Cap',
  'club.kpi.adminRewardsExemptNote':
    'Admin-approved contribution rewards (submissions & non-financial vows) are exempt from the automatic daily cap.',
  'club.tab.streak': '7-Day Check-In',
  'club.tab.ways': 'Ways to Earn',
  'club.tab.history': 'History & My Rewards',
  'club.streak.heading': '7-Day Progressive Daily Check-In',
  'club.streak.subheading':
    'Visit Rassam Club each calendar day to claim that day’s progressive coin reward.',
  'club.streak.dayLabel': 'Day {day}',
  'club.streak.claimTodayButton': 'Claim Today’s Reward (+{coins} Coins)',
  'club.streak.claimedButton': 'Claimed Today',
  'club.streak.alreadyClaimedToday':
    'You have already claimed today’s daily check-in reward.',
  'club.streak.claimSuccess':
    'Great! +{coins} coins for Day {day} have been added to your Club balance.',
  'club.streak.statusClaimedToday':
    'Today’s reward is claimed. Come back tomorrow for the next day.',
  'club.streak.statusReadyToday':
    'Today’s reward is ready to claim (+{coins} coins).',
  'club.streak.cardState.claimed': 'Claimed',
  'club.streak.cardState.today': 'Ready Today',
  'club.streak.cardState.upcoming': 'Upcoming',
  'club.streak.resetRuleNote':
    'Missing a calendar day or completing Day 7 resets the consecutive streak back to Day 1.',
  'club.error.dailyCapReached':
    'You have reached today’s automatic coin earning cap.',
  'club.ways.todayQuotaLabel': 'Today’s Quota',
  'club.ways.content.title': 'Watch & Read Content',
  'club.ways.content.desc':
    'Watch at least {percent}% of a video/film/audio item or spend at least {seconds} active seconds reading articles, books, or slides to earn coins once per unique item.',
  'club.ways.content.cta': 'Browse Content Bank',
  'club.ways.game.title': 'Complete Educational Games',
  'club.ways.game.desc':
    'Play actively for at least {seconds} seconds and finish a round in educational games (fully independent of game score and leaderboard) to earn coins.',
  'club.ways.game.cta': 'Open Educational Games',
  'club.ways.submission.title': 'Submit Helpful Content (Admin Approved)',
  'club.ways.submission.desc':
    'Submit helpful content to admins; once approved, your coin reward is automatically credited with no daily cap.',
  'club.ways.submission.cta': 'Submit Content',
  'club.ways.vow.title': 'Non-Financial Cultural Vow (Admin Approved)',
  'club.ways.vow.desc':
    'Participate in a non-financial cultural vow; once accepted or completed by an admin, you earn coins. Financial donations are never eligible for coins.',
  'club.ways.vow.cta': 'Cultural Vow',
  'club.ways.streak.title': '7-Day Daily Check-In',
  'club.ways.streak.desc':
    'Check in daily at Rassam Club to collect progressive coin rewards from Day 1 through Day 7.',
  'club.ways.streak.cta': 'View 7-Day Calendar',
  'club.history.ledgerTitle': 'Coin Transaction Ledger',
  'club.history.totalEntries': '{count} transactions',
  'club.history.emptyTitle': 'No coin transactions yet',
  'club.history.emptyBody':
    'Claim your daily reward, watch or read content, finish a game, or contribute to start earning coins.',
  'club.history.col.date': 'Date & Time',
  'club.history.col.type': 'Activity',
  'club.history.col.title': 'Details',
  'club.history.col.coins': 'Coins',
  'club.rewardsSection.title': 'My Orders & Rewards',
  'club.rewardsSection.empty':
    'You have no store orders or wheel prizes yet. Redeem items in the Club Store or try the Wheel of Fortune.',
  'club.toast.coinsEarned': '+{coins} Rassam Club coins earned',
  'club.toast.balanceSummary': 'Current balance: {balance} coins',
  'club.toast.openClubLink': 'Open Club',
  'club.activity.daily_login': 'Daily Check-In',
  'club.activity.content_view': 'Content Watch / Read',
  'club.activity.game_complete': 'Educational Game Completed',
  'club.activity.content_submission_approved': 'Approved Content Submission',
  'club.activity.cultural_vow_participation_approved':
    'Approved Non-Financial Cultural Vow',
  'admin.nav.club': 'Rassam Club',
  'admin.extensions.clubModule.name': 'Rassam Club Module (Coins & Rewards)',
  'admin.extensions.clubModule.desc':
    'Enable the public Rassam Club page in navigation, coin ledger, 7-day check-in streak, and anti-cheat earning paths (disabled by default)',
  'admin.club.navDesc':
    'Manage Rassam Club coin rules, 7-day streak rewards, and user coin ledger',
  'admin.club.title': 'Rassam Club Management',
  'admin.club.subtitle':
    'Configure coin values, anti-cheat watch/read/game thresholds, daily caps, and inspect the user coin ledger.',
  'admin.club.openSettingsShortcut': 'Toggle Module in Settings',
  'admin.club.disabledBannerTitle':
    'Rassam Club is currently disabled for public visitors',
  'admin.club.disabledBannerBody':
    'You can configure and save rules here in advance, but the public Club page and coin rewards stay inactive until you enable "Rassam Club Module" in Site Settings.',
  'admin.club.kpi.totalTransactions': 'Total Ledger Transactions',
  'admin.club.kpi.totalCoinsGranted': 'Total Coins Granted',
  'admin.club.kpi.activeMembers': 'Members with Coins',
  'admin.club.tab.rules': 'Rules & Coin Values',
  'admin.club.tab.ledger': 'Transaction Ledger',
  'admin.club.section.content': 'Content Watch & Read (All Formats)',
  'admin.club.section.games': 'Educational Games (Independent of Game Score)',
  'admin.club.section.contributionsAndCap':
    'Admin-Approved Contributions & Daily Cap',
  'admin.club.section.dailyStreak': '7-Day Progressive Daily Check-In Rewards',
  'admin.club.section.dailyStreakHint':
    'Set the coin reward for each consecutive day from Day 1 to Day 7 (non-negative integers).',
  'admin.club.field.contentViewCoins': 'Coins per Unique Content Item',
  'admin.club.field.minMediaWatchPercent':
    'Minimum Real Video/Film/Audio Watch % (10–100%)',
  'admin.club.field.minNonMediaViewSeconds':
    'Minimum Active Reading Time (Seconds)',
  'admin.club.field.dailyContentCoinCap': 'Daily Content Coin Cap',
  'admin.club.field.gameCompleteCoins': 'Coins per Completed Educational Game',
  'admin.club.field.minGameDurationSeconds':
    'Minimum Active Game Duration (Seconds)',
  'admin.club.field.dailyGameCoinCap': 'Daily Game Coin Cap',
  'admin.club.field.approvedContentSubmissionCoins':
    'Coins for Admin-Approved Content Submission',
  'admin.club.field.approvedNonFinancialVowCoins':
    'Coins for Admin-Approved Non-Financial Cultural Vow',
  'admin.club.field.vowNonFinancialOnlyHint':
    'Financial donations are strictly ineligible for Club coins; only non-financial participation vows earn coins.',
  'admin.club.field.dailyTotalCoinCap':
    'Daily Total Automatic Coin Cap (Content + Games + Daily Check-In)',
  'admin.club.field.dailyTotalCapHint':
    'Admin-approved rewards (content submissions & non-financial vows) bypass this daily cap.',
  'admin.club.rules.saveButton': 'Save Club Rules',
  'admin.club.rules.resetDefaultsButton': 'Reset to Defaults',
  'admin.club.rules.saved': 'Rassam Club rules saved successfully.',
  'admin.club.error.invalidRules':
    'Invalid Club rules input. Watch percentage must be 10–100, minimum seconds 5–3600, and coin values non-negative integers.',
  'admin.club.grantConfirmedNote': ' (+{coins} Rassam Club coins granted)',
  'admin.club.ledger.searchPlaceholder': 'Search by user, description, or ID...',
  'admin.club.ledger.activityFilterLabel': 'Filter by Activity',
  'admin.club.ledger.filterAll': 'All Activities',
  'admin.club.ledger.empty': 'No ledger transactions match the current filter.',
  'admin.club.ledger.col.user': 'User',
  'club.tab.store': 'Store',
  'club.tab.wheel': 'Wheel of Fortune',
  'club.ways.wheel.title': 'Rassam Club Wheel of Fortune',
  'club.ways.wheel.desc':
    'Try your daily spin quota to win bonus Club coins or curated cultural prizes.',
  'club.ways.wheel.cta': 'Open Wheel of Fortune',
  'club.activity.store_purchase': 'Club Store Purchase',
  'club.activity.order_refund': 'Order Cancellation Refund',
  'club.activity.wheel_spin_cost': 'Wheel of Fortune Spin Cost',
  'club.activity.wheel_coin_reward': 'Wheel of Fortune Coin Prize',
  'club.store.heading': 'Rassam Club Rewards Store',
  'club.store.subheading':
    'Exchange your earned Club coins for cultural items, gift codes, and rewards defined by administrators.',
  'club.store.yourBalanceLabel': 'Your Balance: {coins} Coins',
  'club.store.emptyTitle': 'No store items available yet',
  'club.store.emptyBody':
    'As soon as administrators add store rewards, they will appear right here.',
  'club.store.disabled': 'The Club Store is currently disabled by administrators.',
  'club.store.stockUnlimited': 'Unlimited',
  'club.store.stockOut': 'Out of Stock',
  'club.store.stockRemaining': 'Stock: {count} left',
  'club.store.redeemButton': 'Redeem for {coins} Coins',
  'club.store.needMoreCoins': 'Need {missing} more coins',
  'club.store.purchaseSuccess':
    'Your order for "{title}" ({coins} coins) has been placed and queued for delivery.',
  'club.store.viewMyOrdersCta': 'View My Orders & Rewards',
  'club.store.error.insufficientBalance':
    'You do not have enough Club coins for this item.',
  'club.store.error.outOfStock': 'This store item is out of stock.',
  'club.store.error.unavailable': 'This store item is currently unavailable.',
  'club.store.modal.title': 'Confirm Store Redemption',
  'club.store.modal.itemPrice': 'Item Cost',
  'club.store.modal.balanceBefore': 'Current Balance',
  'club.store.modal.balanceAfter': 'Balance After Purchase',
  'club.store.modal.noteLabel': 'Delivery Note (Optional)',
  'club.store.modal.notePlaceholder':
    'e.g. phone number, messenger handle, or delivery instructions...',
  'club.store.modal.confirmButton': 'Confirm & Deduct Coins',
  'club.wheel.heading': 'Rassam Club Wheel of Fortune',
  'club.wheel.subheading':
    'Spin the wheel for a chance to win Club coins or special cultural prizes recorded automatically in your account.',
  'club.wheel.disabled': 'The Wheel of Fortune is currently disabled by administrators.',
  'club.wheel.emptyTitle': 'Wheel of Fortune is not configured yet',
  'club.wheel.emptyBody':
    'At least 2 active wheel segments must be configured by site administrators.',
  'club.wheel.quotaHeading': 'Today’s Spin Quota',
  'club.wheel.freeSpinsLabel': 'Daily Free Spins',
  'club.wheel.paidSpinsLabel': 'Paid Spins ({cost} Coins)',
  'club.wheel.spinFreeButton': 'Spin Free ({remaining} left today)',
  'club.wheel.spinPaidButton': 'Spin for {cost} Coins ({remaining} left today)',
  'club.wheel.spinningButton': 'Spinning...',
  'club.wheel.dailyLimitButton': 'Daily Spin Limit Reached',
  'club.wheel.insufficientBalanceButton': 'Insufficient Coins ({cost} Required)',
  'club.wheel.quotaExhaustedNote':
    'You have used all of today’s wheel spins. Come back tomorrow to spin again.',
  'club.wheel.confirmPaidSpinBody':
    'Your free spins for today are used. Would you like to spend {coins} coins from your balance for an extra spin?',
  'club.wheel.confirmPaidSpinAction': 'Confirm {coins} Coins & Spin',
  'club.wheel.resultHeading': 'Spin Result',
  'club.wheel.resultCoins': 'Congratulations! +{coins} coins added to your Club balance.',
  'club.wheel.resultCustomPrize': 'Congratulations! You won "{prize}".',
  'club.wheel.resultCustomPrizeHint':
    'Your prize has been added to "My Orders & Rewards" for admin delivery follow-up.',
  'club.wheel.resultEmpty': 'Result: "{label}" — no prize this time, try again next time.',
  'club.wheel.error.insufficientBalance':
    'You do not have enough coins for a paid spin.',
  'club.wheel.error.insufficientSegments':
    'The Wheel of Fortune requires at least 2 active segments.',
  'club.wheel.error.dailyLimitReached': 'You have reached today’s spin limit.',
  'club.orders.totalCount': '{count} items',
  'club.order.source.store': 'Club Store',
  'club.order.source.wheel': 'Wheel of Fortune',
  'club.order.status.pending_delivery': 'Pending Delivery',
  'club.order.status.delivered': 'Delivered',
  'club.order.status.cancelled': 'Cancelled',
  'club.order.freeWheelPrize': 'Wheel Prize',
  'club.order.userNoteLabel': 'Your Note',
  'club.order.adminNoteLabel': 'Admin Delivery Note / Code',
  'club.order.refundedBadge': 'Coins for this order have been refunded to your balance.',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'common.confirm': 'Confirm',
  'admin.club.tab.store': 'Store Management',
  'admin.club.tab.wheel': 'Wheel of Fortune',
  'admin.club.tab.orders': 'Orders & Delivery',
  'admin.club.store.toggleTitle': 'Club Store Visibility',
  'admin.club.store.toggleSubtitle':
    'When disabled, the Store tab is hidden on the public Club page while keeping all items and historical orders intact.',
  'admin.club.store.enableButton': 'Enable Store',
  'admin.club.store.disableButton': 'Disable Store',
  'admin.club.store.enabledSaved': 'Club Store enabled.',
  'admin.club.store.disabledSaved': 'Club Store disabled.',
  'admin.club.store.formCreateTitle': 'Add New Store Item',
  'admin.club.store.formEditTitle': 'Edit Store Item',
  'admin.club.store.field.title': 'Item / Prize Title',
  'admin.club.store.field.coinPrice': 'Price (Coins)',
  'admin.club.store.field.stock': 'Stock Quantity',
  'admin.club.store.field.description': 'Short Description',
  'admin.club.store.field.deliveryHint': 'Delivery Hint (Optional)',
  'admin.club.store.field.image': 'Item Image (Optional)',
  'admin.club.store.field.isActive': 'Active and visible to members',
  'admin.club.store.placeholder.title': 'e.g. Cultural Gift Book or Voucher',
  'admin.club.store.placeholder.description':
    'Short description of the item or redemption conditions...',
  'admin.club.store.placeholder.deliveryHint':
    'e.g. Gift code will appear in your Orders within 24 hours',
  'admin.club.store.uploadImageButton': 'Upload Item Image',
  'admin.club.store.removeImageButton': 'Remove Image',
  'admin.club.store.imageHint':
    'PNG, WebP, or JPEG up to 512 KB only (SVG uploads are strictly forbidden).',
  'admin.club.store.addButton': 'Add Item',
  'admin.club.store.updateButton': 'Save Item Changes',
  'admin.club.store.listTitle': 'Store Items',
  'admin.club.store.emptyList': 'No store items configured yet.',
  'admin.club.store.activateButton': 'Activate',
  'admin.club.store.deactivateButton': 'Deactivate',
  'admin.club.store.itemCreated': 'Store item added successfully.',
  'admin.club.store.itemUpdated': 'Store item updated successfully.',
  'admin.club.store.itemDeleted': 'Store item deleted.',
  'admin.club.store.error.invalidItem':
    'Please provide a valid title (2+ chars), positive coin price, and non-negative stock.',
  'admin.club.store.imageError.svgForbidden':
    'SVG uploads are forbidden for security; please choose a PNG, WebP, or JPEG image.',
  'admin.club.store.imageError.tooLarge': 'Item image must not exceed 512 KB.',
  'admin.club.store.imageError.invalidImage':
    'Selected file is not a valid PNG, WebP, or JPEG image.',
  'admin.club.wheel.policyTitle': 'Wheel of Fortune Policy & Enablement',
  'admin.club.wheel.policySubtitle':
    'Configure daily free spins, optional coin-paid spins, and all wheel segments.',
  'admin.club.wheel.loadTemplateButton': 'Load Suggested Template',
  'admin.club.wheel.templateLoadedNotice':
    'Suggested template loaded into draft. Click "Save Wheel Settings" to apply.',
  'admin.club.wheel.saveButton': 'Save Wheel Settings',
  'admin.club.wheel.saved': 'Wheel of Fortune settings and segments saved.',
  'admin.club.wheel.error.invalidConfig':
    'Invalid wheel configuration or segment data (weights 1–100, valid numeric limits).',
  'admin.club.wheel.field.enabled': 'Enable Wheel of Fortune Tab',
  'admin.club.wheel.field.freeSpinsPerDay': 'Free Spins / Day (0–20)',
  'admin.club.wheel.field.paidSpinEnabled': 'Allow Extra Paid Coin Spins',
  'admin.club.wheel.field.paidSpinCoinCost': 'Coin Cost / Spin',
  'admin.club.wheel.field.maxPaidSpinsPerDay': 'Max Paid Spins / Day',
  'admin.club.wheel.segmentFormAddTitle': 'Add Wheel Segment',
  'admin.club.wheel.segmentFormEditTitle': 'Edit Wheel Segment',
  'admin.club.wheel.seg.label': 'Wheel Slice Label',
  'admin.club.wheel.seg.labelPlaceholder': 'e.g. 20 Coins or Cultural Prize',
  'admin.club.wheel.seg.rewardType': 'Reward Type',
  'admin.club.wheel.seg.coinAmount': 'Reward Coins',
  'admin.club.wheel.seg.prizeTitle': 'Full Prize Title (for Orders)',
  'admin.club.wheel.seg.prizePlaceholder': 'e.g. Rassam Cultural Book Bundle',
  'admin.club.wheel.seg.weight': 'Weight (1–100)',
  'admin.club.wheel.seg.color': 'Slice Color',
  'admin.club.wheel.type.coins': 'Club Coins',
  'admin.club.wheel.type.custom_prize': 'Custom Prize (Order Delivery)',
  'admin.club.wheel.type.extra_spin': 'Extra Spin (+1 Free Spin)',
  'admin.club.wheel.type.empty': 'Empty (No Prize)',
  'admin.club.wheel.addSegmentButton': 'Add to Draft',
  'admin.club.wheel.updateSegmentButton': 'Update Segment',
  'admin.club.wheel.segmentsListTitle': 'Configured Segments',
  'admin.club.wheel.emptySegments':
    'No wheel segments configured yet. Add segments above or click "Load Suggested Template".',
  'admin.club.wheel.weightLabel': 'Weight: {weight}',
  'admin.club.wheel.chanceLabel': 'Chance: {percent}%',
  'admin.club.wheel.livePreviewTitle': 'Live Wheel Preview',
  'admin.club.wheel.livePreviewMeta': '{active} active slices • Total weight: {weight}',
  'admin.club.wheel.previewNeedTwo': 'Add at least 2 active slices',
  'admin.club.wheel.saveReminderNote':
    'After adding or editing slices, click "Save Wheel Settings" above to publish.',
  'admin.club.orders.searchPlaceholder': 'Search by user, prize title, or notes...',
  'admin.club.orders.filterSourceLabel': 'Filter by Source',
  'admin.club.orders.filterStatusLabel': 'Filter by Status',
  'admin.club.orders.sourceAll': 'All Sources (Store & Wheel)',
  'admin.club.orders.statusAll': 'All Statuses',
  'admin.club.orders.empty': 'No orders or rewards match the selected filters.',
  'admin.club.orders.adminNoteLabel': 'Delivery Note / Gift Code (Visible to User)',
  'admin.club.orders.adminNotePlaceholder':
    'e.g. gift voucher code, tracking number, or delivery details...',
  'admin.club.orders.markDeliveredButton': 'Mark Delivered',
  'admin.club.orders.saveNoteButton': 'Save Note',
  'admin.club.orders.cancelOrderButton': 'Cancel Order',
  'admin.club.orders.cancelConfirmTitle':
    'Confirm Order Cancellation & Coin/Stock Refund',
  'admin.club.orders.refundCoinsCheckbox': 'Refund {coins} coins to user balance',
  'admin.club.orders.restoreStockCheckbox': 'Restore 1 unit to store item stock',
  'admin.club.orders.confirmCancelButton': 'Confirm Cancellation',
  'admin.club.orders.stockRestoredBadge': 'Item stock has been restored.',
  'admin.club.orders.updatedSuccess': 'Order status and delivery note saved.',
  'admin.club.orders.cancelledWithRefund':
    'Order cancelled and {coins} coins refunded to user.',
  'admin.club.orders.updateError': 'Failed to update order status.',
  'tests.stage48.uxPack4AClubCoreAndRewards.name':
    'Rassam Club Part 4-A regressions (core, ledger, 5 anti-cheat earning paths, 7-day streak & financial vow ban)',
  'tests.stage48.uxPack4AClubCoreAndRewards.desc':
    'Verifies Extension.ClubModuleEnabled defaults to false, 7-day calendar streak (consecutive/duplicate/gap/day-8 wrap), anti-cheat watch % and dwell/game thresholds & daily caps, idempotent cap-exempt submission & non-financial vow grants, hard 400 rejection of financial donations, club_ledger isolation, and locked DB_VERSION=35 / FEATURE_FLAG_KEYS=7 / ALL_PERMISSION_KEYS=10.',
  'tests.stage48.uxPack4BClubStoreOrdersWheel.name':
    'Rassam Club Part 4-B regressions (Store + Magic Bytes image security, Orders + idempotent refund, and SVG Wheel of Fortune)',
  'tests.stage48.uxPack4BClubStoreOrdersWheel.desc':
    'Verifies empty [] defaults for StoreItems & WheelConfig.segments, strict SVG ban + PNG/WebP Magic Bytes acceptance, atomic store purchase/stock decrement/order creation, idempotent single-use coin refund & stock restore on cancellation, free/paid wheel quotas & deterministic weighted outcomes (coins/custom_prize/empty), full club_order/club_wheel_spin isolation, and locked DB_VERSION=35 / FEATURE_FLAG_KEYS=7 / ALL_PERMISSION_KEYS=10.',
  'club.store.deliveryBadge.instantCode': 'Instant Delivery (Code)',
  'club.store.deliveryBadge.instantFile': 'Instant Delivery (Digital File)',
  'club.store.deliveryBadge.manualDelivery': 'Admin Fulfillment',
  'club.store.instantPurchaseSuccess':
    'Purchase of "{title}" succeeded and instant delivery is ready.',
  'club.store.copyCodeButton': 'Copy Code',
  'club.store.copiedButton': 'Copied!',
  'club.store.downloadFileButton': 'Download Digital File',
  'club.store.downloadNamedFileButton': 'Download File ({fileName})',
  'club.store.openExternalLinkButton': 'Open File Link',
  'club.store.error.digitalFileMissing':
    'The digital file for this order is unavailable.',
  'club.store.modal.instantSuccessTitle': 'Instant Delivery Complete',
  'club.store.modal.instantSuccessSubtitle':
    'Your order for "{title}" was confirmed and delivered instantly.',
  'club.store.modal.instantSavedInHistoryNote':
    'This code/file will remain permanently available under "History & My Rewards".',
  'club.store.modal.instantDeliveryHint':
    'This reward is delivered automatically right after confirmation—no address or delivery note needed.',
  'club.order.deliveredCodeLabel': 'Your Delivered Code',
  'club.order.deliveredFileLabel': 'Delivered Digital File / Link',
  'club.wheel.bonusSpinsEarnedLabel': 'Bonus Spins Earned Today',
  'club.wheel.resultExtraSpin':
    'You won an extra spin! +1 free spin was added to your quota today.',
  'club.wheel.resultExtraSpinCapReached':
    'You landed on extra spin, but today’s daily cap ({max} bonus spins) has been reached.',
  'admin.club.store.field.deliveryType': 'Product Delivery Type',
  'admin.club.store.deliveryType.manual_delivery':
    'Manual / Physical Delivery (by Admin)',
  'admin.club.store.deliveryType.instant_code':
    'Instant Delivery — Discount Code / License',
  'admin.club.store.deliveryType.instant_file':
    'Instant Delivery — Digital File / PDF',
  'admin.club.store.codeMode.single_shared':
    'Single Shared Code (for all buyers)',
  'admin.club.store.codeMode.unique_pool':
    'Unique Code Pool (one unique code per purchase)',
  'admin.club.store.field.sharedCode': 'Shared Code',
  'admin.club.store.placeholder.sharedCode': 'e.g., RASSAM-20OFF',
  'admin.club.store.field.uniqueCodes': 'Unique Codes List (one code per line)',
  'admin.club.store.placeholder.uniqueCodes': 'CODE-001\nCODE-002\nCODE-003',
  'admin.club.store.uniqueCodesReadyCount': '{count} codes ready',
  'admin.club.store.uniqueCodesHint':
    'Each purchase pops and delivers the first code. Effective stock equals the remaining codes count.',
  'admin.club.store.uniquePoolStockAuto': 'Auto from unique codes: {count}',
  'admin.club.store.field.digitalFileUpload': 'Upload Digital File',
  'admin.club.store.uploadDigitalFileButton': 'Choose & Upload File',
  'admin.club.store.removeDigitalFileButton': 'Remove File',
  'admin.club.store.digitalFileHint':
    'Allowed formats: PDF, MP3, MP4, ZIP, PNG, JPG (max 25 MB; SVG forbidden).',
  'admin.club.store.field.digitalExternalUrl':
    'Or Secure External Download Link (https://)',
  'admin.club.store.digitalExternalUrlHint':
    'Only secure https:// links are accepted.',
  'admin.club.store.error.invalidSharedCode':
    'Please enter a valid shared code (at least 2 characters).',
  'admin.club.store.error.invalidUniqueCodes':
    'Please enter at least one unique code for unique-pool delivery.',
  'admin.club.store.error.invalidDigitalUrl':
    'The digital file URL must be a valid https:// link.',
  'admin.club.store.error.missingDigitalAsset':
    'For instant digital file products, please upload a file or provide a valid https:// link.',
  'admin.club.store.digitalFileError.svgForbidden':
    'SVG files are forbidden for security reasons.',
  'admin.club.store.digitalFileError.unsupportedType':
    'Unsupported file format (only PDF, MP3, MP4, ZIP, PNG, JPG allowed).',
  'admin.club.store.digitalFileError.tooLarge':
    'Digital file size must not exceed 25 MB.',
  'admin.club.store.digitalFileError.invalid':
    'Selected file is invalid or its content does not match its extension.',
  'tests.stage48.uxPack4BPatchDeliveryAndWheel.name':
    'Rassam Club Part 4-B Patch regressions (instant code/file delivery with Magic Bytes, real wheel extra_spin & rotation math)',
  'tests.stage48.uxPack4BPatchDeliveryAndWheel.desc':
    'Verifies instant_code (single_shared & unique_pool pop/stock sync/cancel restore), instant_file (Magic Bytes PDF upload, strict SVG & unsafe URL ban, owner/admin-only download), backward compatibility of legacy items to manual_delivery, real wheel extra_spin with daily cap 5 vs empty, and SVG wheel target rotation math without changing DB_VERSION=35 / FEATURE_FLAG_KEYS=7 / ALL_PERMISSION_KEYS=10.',
  'club.tab.lotteries': 'Lotteries',
  'club.activity.lottery_ticket_purchase': 'Lottery Ticket Purchase',
  'club.activity.lottery_ticket_refund': 'Lottery Cancellation Refund',
  'club.order.source.lottery': 'Club Lottery Prize',
  'club.order.freeLotteryPrize': 'Lottery Prize (Free)',
  'club.lottery.heading': 'Rassam Club Lotteries',
  'club.lottery.subheading':
    'Enter lotteries using your Club coins. All lotteries are open to all age groups.',
  'club.lottery.disabled': 'Club lotteries are currently disabled.',
  'club.lottery.emptyTitle': 'No lotteries available right now',
  'club.lottery.emptyBody':
    'Once admins create a new lottery, you will be able to purchase entries with coins here.',
  'club.lottery.activeSectionTitle': 'Active & Upcoming Lotteries',
  'club.lottery.drawnSectionTitle': 'Completed Lotteries & Winners',
  'club.lottery.status.draft': 'Draft',
  'club.lottery.status.open': 'Open',
  'club.lottery.status.closed': 'Closed (Awaiting Draw)',
  'club.lottery.status.drawn': 'Drawn',
  'club.lottery.status.cancelled': 'Cancelled',
  'club.lottery.winnerCountBadge': '{count} winner(s)',
  'club.lottery.prizeLabel': 'Prize',
  'club.lottery.drawDateLabel': 'Draw Date',
  'club.lottery.drawnAtLabel': 'Drawn At',
  'club.lottery.totalTicketsLabel': 'Total Tickets',
  'club.lottery.yourTicketsLabel': 'Your Tickets',
  'club.lottery.ticketCostLabel': 'Cost per Ticket',
  'club.lottery.unlimitedCap': 'Unlimited',
  'club.lottery.unit.ticket': 'ticket(s)',
  'club.lottery.unit.person': 'participant(s)',
  'club.lottery.closedButton': 'Registration Closed',
  'club.lottery.maxReachedButton': 'Maximum Ticket Limit Reached',
  'club.lottery.buyTicketButton': 'Buy Ticket ({coins} Coins)',
  'club.lottery.youWonBanner':
    'Congratulations! You won rank #{rank} for "{prize}".',
  'club.lottery.winnersListHeading': 'Winners List ({count})',
  'club.lottery.noWinnersNote': 'No winners recorded for this lottery.',
  'club.lottery.entrySuccess':
    '{count} ticket(s) purchased for "{title}" ({coins} coins deducted).',
  'club.lottery.modal.title': 'Confirm Lottery Entry',
  'club.lottery.modal.ticketCountLabel': 'Number of Tickets',
  'club.lottery.modal.maxAllowedHint': 'Max buyable: {max}',
  'club.lottery.modal.totalCost': 'Total Coins',
  'club.lottery.modal.confirmButton': 'Confirm & Enter',
  'club.lottery.error.insufficientBalance':
    'Insufficient coin balance for this number of tickets.',
  'club.lottery.error.maxTicketsExceeded':
    'Requested tickets exceed the maximum allowed per user.',
  'club.lottery.error.notOpen': 'This lottery is not currently open.',
  'club.lottery.error.notFound': 'Lottery not found.',
  'club.lottery.error.entryFailed': 'Failed to enter lottery.',
  'admin.club.tab.lotteries': 'Lotteries',
  'admin.club.tab.sms': 'Lottery SMS',
  'admin.club.lottery.toggleTitle': 'Show Lotteries Tab in Rassam Club',
  'admin.club.lottery.allAgesNote':
    'Club lotteries are displayed publicly to all age groups (Child, Teen, Youth & Adult).',
  'admin.club.lottery.enableButton': 'Enable Lotteries',
  'admin.club.lottery.disableButton': 'Disable Lotteries',
  'admin.club.lottery.enabledSuccess': 'Club lotteries tab enabled.',
  'admin.club.lottery.disabledSuccess': 'Club lotteries tab disabled.',
  'admin.club.lottery.createHeading': 'Create New Lottery',
  'admin.club.lottery.editHeading': 'Edit Lottery',
  'admin.club.lottery.field.title': 'Lottery Title',
  'admin.club.lottery.placeholder.title': 'e.g. Rassam Club Seasonal Grand Draw',
  'admin.club.lottery.field.prizeTitle': 'Prize Title',
  'admin.club.lottery.placeholder.prizeTitle': 'e.g. Cultural Book Set & Gift Card',
  'admin.club.lottery.field.description': 'Description (Optional)',
  'admin.club.lottery.placeholder.description': 'Prize details, rules, and delivery notes...',
  'admin.club.lottery.field.ticketCoinCost': 'Coin Cost per Ticket',
  'admin.club.lottery.field.winnerCount': 'Number of Unique Winners',
  'admin.club.lottery.field.maxTicketsPerUser': 'Max Tickets per User',
  'admin.club.lottery.field.drawAt': 'Scheduled Draw Date & Time',
  'admin.club.lottery.field.status': 'Status',
  'admin.club.lottery.field.image': 'Optional Lottery Image',
  'admin.club.lottery.createButton': 'Create Lottery',
  'admin.club.lottery.updateButton': 'Save Lottery Changes',
  'admin.club.lottery.savedSuccess': 'Lottery saved successfully.',
  'admin.club.lottery.listHeading': 'Lotteries List',
  'admin.club.lottery.emptyList': 'No lotteries created yet.',
  'admin.club.lottery.participantsButton': 'Participants ({count})',
  'admin.club.lottery.participantsHeading': 'Participants & Registered Tickets',
  'admin.club.lottery.noParticipantsYet': 'No participants have entered yet.',
  'admin.club.lottery.col.tickets': 'Tickets',
  'admin.club.lottery.col.coinsSpent': 'Coins Spent',
  'admin.club.lottery.sendSmsShortcut': 'Send SMS',
  'admin.club.lottery.executeDrawButton': 'Execute Draw',
  'admin.club.lottery.confirmDrawPrompt':
    'Confirm final draw? {winners} unique winner(s) will be selected from {participants} participant(s) ({tickets} tickets) and prize orders will be created.',
  'admin.club.lottery.confirmDrawAction': 'Confirm & Draw Winners',
  'admin.club.lottery.drawSuccess':
    'Draw completed! {count} unique winner(s) selected and added to prize delivery queue.',
  'admin.club.lottery.cancelLotteryButton': 'Cancel Lottery',
  'admin.club.lottery.confirmCancelPrompt': 'Are you sure you want to cancel this lottery?',
  'admin.club.lottery.refundTicketsCheckbox':
    'Automatically refund all participants’ coins to ledger (idempotent)',
  'admin.club.lottery.confirmCancelAction': 'Confirm Cancellation',
  'admin.club.lottery.cancelledSuccess': 'Lottery cancelled.',
  'admin.club.lottery.cancelledWithRefundSuccess':
    'Lottery cancelled and {coins} total coins refunded to participants.',
  'admin.club.lottery.error.immutable': 'Drawn or cancelled lotteries cannot be edited.',
  'admin.club.lottery.error.invalidLottery':
    'Please enter a valid title, prize, winner count, ticket cost, and draw date.',
  'admin.club.lottery.error.alreadyDrawn': 'This lottery has already been drawn.',
  'admin.club.lottery.error.noParticipants':
    'At least one participant is required to execute the draw.',
  'admin.club.lottery.error.cancelled': 'A cancelled lottery cannot be drawn.',
  'admin.club.lottery.error.drawFailed': 'Failed to execute lottery draw.',
  'admin.club.lottery.error.cannotCancelDrawn': 'A drawn lottery cannot be cancelled.',
  'admin.club.lottery.error.cancelFailed': 'Failed to cancel lottery.',
  'admin.club.sms.adapterBannerTitle':
    'SMS Adapter Status (Stage 47 Shared Service): {mode}',
  'admin.club.sms.adapterBannerBody':
    'Campaigns reuse the project’s secure SMS adapter. In local preview mode no external requests or API keys exist in the browser; real dispatch & scheduled queues activate automatically once connected to Chabokan.',
  'admin.club.sms.mode.mockLocal': 'Local Preview (Mock Local)',
  'admin.club.sms.mode.backendHttp': 'Chabokan Server Gateway (Backend HTTP)',
  'admin.club.sms.builderHeading': 'Create Lottery SMS Campaign',
  'admin.club.sms.builderSubheading':
    'Write your custom SMS text and choose immediate preview dispatch or scheduled server queue.',
  'admin.club.sms.field.campaignType': 'SMS Campaign Type',
  'admin.club.sms.field.targetLottery': 'Target Lottery',
  'admin.club.sms.field.messageText': 'SMS Message Text (Admin Editable)',
  'admin.club.sms.field.dispatchMode': 'Dispatch Timing',
  'admin.club.sms.field.scheduledAt': 'Scheduled Date & Time',
  'admin.club.sms.type.lottery_announcement':
    'Lottery Announcement (All Active Members)',
  'admin.club.sms.type.lottery_result':
    'Lottery Result Notification (Lottery Participants Only)',
  'admin.club.sms.noDrawnLotteries': 'No drawn lotteries available yet',
  'admin.club.sms.noLotteriesAvailable': 'No lotteries available yet',
  'admin.club.sms.audiencePreviewHeading': 'Live Recipient Preview',
  'admin.club.sms.audience.total': 'Total Eligible Audience',
  'admin.club.sms.audience.validPhone': 'Valid Mobile Numbers',
  'admin.club.sms.audience.missingPhone': 'Missing Mobile Numbers',
  'admin.club.sms.audience.maskedSampleLabel': 'Sample Recipients (Masked)',
  'admin.club.sms.insertVariableLabel': 'Insert Variable',
  'admin.club.sms.placeholder.messageText':
    'e.g. Dear member, lottery {title} with prize {prize} will be drawn on {drawDate}...',
  'admin.club.sms.editorHint':
    'Variables {title}, {prize}, and {drawDate} are automatically replaced when saving the campaign.',
  'admin.club.sms.charAndPageCount': '{chars} chars • {pages} Persian SMS page(s)',
  'admin.club.sms.dispatchMode.immediate': 'Send Immediately',
  'admin.club.sms.dispatchMode.immediateHint':
    'Dispatches via the active SMS adapter right away and logs in history.',
  'admin.club.sms.dispatchMode.scheduled': 'Schedule for Later',
  'admin.club.sms.dispatchMode.scheduledHint':
    'Saved in server schedule queue; editable or cancellable before execution.',
  'admin.club.sms.submitImmediateButton': 'Send SMS Now',
  'admin.club.sms.submitScheduledButton': 'Add to Scheduled Queue',
  'admin.club.sms.sentPreviewSuccess':
    'Immediate SMS recorded & dispatched in preview mode for {count} valid mobile recipient(s).',
  'admin.club.sms.scheduledSuccess':
    'SMS campaign added to the server schedule queue.',
  'admin.club.sms.updatedSuccess': 'Scheduled SMS campaign updated.',
  'admin.club.sms.cancelledSuccess': 'Scheduled SMS campaign cancelled.',
  'admin.club.sms.historyHeading': 'SMS History & Scheduled Queue',
  'admin.club.sms.emptyHistory': 'No SMS campaigns recorded yet.',
  'admin.club.sms.status.sent_preview': 'Sent (Preview)',
  'admin.club.sms.status.scheduled_for_server': 'Scheduled (Server Queue)',
  'admin.club.sms.status.cancelled': 'Cancelled',
  'admin.club.sms.recipientSummary': '{valid} valid phone(s) of {total} audience',
  'admin.club.sms.scheduledForLabel': 'Scheduled For',
  'admin.club.sms.executedAtLabel': 'Sent At',
  'admin.club.sms.editScheduledButton': 'Edit Schedule/Text',
  'admin.club.sms.cancelScheduledButton': 'Cancel Scheduled SMS',
  'admin.club.sms.error.lotteryNotFound': 'Selected lottery was not found.',
  'admin.club.sms.error.lotteryNotDrawn':
    'Result notifications can only be sent for drawn lotteries.',
  'admin.club.sms.error.invalidMessage':
    'SMS text must contain at least 5 valid characters.',
  'admin.club.sms.error.invalidScheduledTime':
    'Scheduled dispatch date/time must be in the future.',
  'admin.club.sms.error.notEditable':
    'This SMS campaign can no longer be edited or cancelled.',
  'tests.stage48.uxPack4CLotteriesAndSms.name':
    'Rassam Club Part 4-C regressions (multi-winner lotteries without replacement & dual immediate/scheduled SMS on Stage 47 adapter)',
  'tests.stage48.uxPack4CLotteriesAndSms.desc':
    'Verifies empty default lotteries ([]), strict SVG ban + valid PNG upload, ticket purchase coin deduction/max cap/idempotent cancel refund, multi-winner weighted draw without duplicates + auto lottery ClubOrder creation, immediate & scheduled SMS audience isolation with masked phones, record isolation, and locked DB_VERSION=35 / FEATURE_FLAG_KEYS=7 / ALL_PERMISSION_KEYS=10.',
  'club.order.status.awaiting_address': 'Awaiting Delivery Address',
  'club.order.awaitingAddressBanner':
    'Please submit your contact details and delivery address so we can ship this prize.',
  'club.order.shippingSummaryTitle': 'Submitted Delivery & Shipping Details',
  'club.order.trackingCodeLabel': 'Postal Tracking / Delivery Code',
  'club.wheel.resultAwaitingAddressHint':
    'This is a physical/manual prize. Please submit your delivery address and phone number now to receive it.',
  'club.shipping.formHeading': 'Recipient & Delivery Address Details (Required)',
  'club.shipping.modalTitle': 'Submit Delivery Address & Contact Details',
  'club.shipping.editModalTitle': 'Edit Delivery Address & Contact Details',
  'club.shipping.submitCta': 'Submit Delivery Info',
  'club.shipping.submitForPrizeCta': 'Submit Address to Claim Prize',
  'club.shipping.editCta': 'Edit Address',
  'club.shipping.saveButton': 'Save Delivery Address',
  'club.shipping.savedSuccess':
    'Delivery details for "{title}" were saved and your order is now queued for shipping.',
  'club.shipping.recipientNameLabel': 'Recipient Full Name',
  'club.shipping.recipientNamePlaceholder': 'e.g. Ali Mohammadi',
  'club.shipping.mobileLabel': 'Delivery Contact Mobile',
  'club.shipping.provinceCityLabel': 'Province / City (Optional)',
  'club.shipping.provinceCityPlaceholder': 'e.g. Tehran / Tehran',
  'club.shipping.postalCodeLabel': '10-Digit Postal Code',
  'club.shipping.fullAddressLabel': 'Full Postal Address',
  'club.shipping.fullAddressPlaceholder':
    'Street, alley, building number, unit, and delivery details...',
  'club.shipping.userNoteLabel': 'Additional Note for Admin / Preferred Time (Optional)',
  'club.shipping.userNotePlaceholder':
    'e.g. Call in the afternoon, or backup messenger handle...',
  'club.shipping.error.invalidName':
    'Please enter the recipient full name (at least 3 characters).',
  'club.shipping.error.invalidMobile':
    'The mobile phone number is invalid (expected format: 09123456789).',
  'club.shipping.error.invalidAddress':
    'Please enter a complete postal address (at least 10 characters).',
  'club.shipping.error.invalidPostalCode':
    'Postal code must be exactly 10 numeric digits.',
  'club.shipping.error.invalidShipping':
    'Delivery details are incomplete or invalid. Please check the fields.',
  'club.shipping.error.orderNotEditable':
    'This order can no longer be edited (already delivered or cancelled).',
  'admin.club.delivery.manualWinnerAddressNote':
    'For physical/manual delivery, winning orders start in "Awaiting Delivery Address" until the winner submits their address, mobile, and postal code.',
  'admin.club.store.uniqueCodesCount': '{count} unique code(s)',
  'admin.club.store.field.digitalFile':
    'Direct Digital File Upload (PDF / Audio / Video / ZIP / Image)',
  'admin.club.store.placeholder.digitalExternalUrl': 'https://example.com/prize-file.pdf',
  'admin.club.wheel.codesExhaustedBadge': 'Codes Exhausted',
  'admin.club.lottery.uniqueCodesMinWarning':
    'Unique code count ({codes}) is fewer than the lottery winner count ({winners}); provide at least one unique code per winner.',
  'admin.club.lottery.error.insufficientUniqueCodes':
    'Available unique codes are fewer than the number of winners. Please add more unique codes.',
  'admin.club.orders.recipientInfoTitle': 'Recipient & Contact Information',
  'admin.club.orders.profileContactLabel': 'Account Contact Info',
  'admin.club.orders.copyPostalButton': 'Copy Postal Label',
  'admin.club.orders.awaitingAddressHint':
    'The user has not submitted their shipping address and postal code yet. Full details will appear here once submitted.',
  'admin.club.orders.deliveredAtLabel': 'Delivered At',
  'admin.club.orders.trackingCodeLabel': 'Postal Tracking / Delivery Code (Copyable by User)',
  'admin.club.orders.trackingCodePlaceholder':
    'e.g. 24981000451234567890 or delivery reference code...',
  'tests.stage48.uxPack4UnifiedPrizeDelivery.name':
    'Unified Club Prize Delivery regressions (instant wheel/lottery delivery + mandatory shipping form & admin tracking)',
  'tests.stage48.uxPack4UnifiedPrizeDelivery.desc':
    'Verifies physical store orders enforce valid recipient/mobile/address/10-digit postalCode, wheel & lottery instant_code (auto-excluding exhausted wheel pool & enforcing uniqueCodes >= winnerCount in lotteries) and instant_file (strict SVG ban) deliver immediately, manual wheel/lottery wins start in awaiting_address with owner-only (403) edit transitioning to pending_delivery and locking once delivered, admin delivery desk enriches profile contact + persists trackingOrDeliveryCode/deliveredAt, and DB_VERSION=35 / FEATURE_FLAG_KEYS=7 / ALL_PERMISSION_KEYS=10 remain unchanged.',
  'searchAutocomplete.clearAria': 'Clear search query',
  'searchAutocomplete.listboxAria': 'Live search suggestions',
  'searchAutocomplete.directHeading': 'Suggested Topics',
  'searchAutocomplete.relatedHeading': 'Related & Similar Topics',
  'searchAutocomplete.countBadge': '{count} items',
  'searchAutocomplete.textSearchFooter': 'Search text "{query}" across all content',
  'searchAutocomplete.contentHeading': 'Content',
  'searchAutocomplete.recommendedHeading': 'Recommended Content',
  'searchAutocomplete.emptyDirect': 'No direct match found',
  'searchAutocomplete.fullSearchFooter': 'Full search for "{query}" across all content',
  'searchAutocomplete.matchReason.topic': 'Topic: {value}',
  'searchAutocomplete.matchReason.person': 'Person: {value}',
  'searchAutocomplete.matchReason.tag': 'Keyword: {value}',
  'tests.stage48.searchTopicAutocomplete.name':
    'Live Search Topic Autocomplete regressions (>=2 chars, Persian normalization, startsWith ranking & child zero-leak)',
  'tests.stage48.searchTopicAutocomplete.desc':
    'Verifies 0/1-char queries (including padded "  م  ") return empty results, >=2-char Persian/Arabic queries ("كتاب"->"کتاب") match with startsWith priority, parentTitle, and zero-overlap relatedSuggestions, empty/non-child topics never leak in child mode, safe highlight range works without HTML injection, and DB_VERSION=35 / FEATURE_FLAG_KEYS=7 / ALL_PERMISSION_KEYS=10 remain unchanged.',
  'tests.stage48.contentSearchAutocompleteAndRassamBrand.name':
    'Two-section content autocomplete (Content + Recommended Content) & Rassam display rebrand regressions',
  'tests.stage48.contentSearchAutocompleteAndRassamBrand.desc':
    'Verifies 0/1-char queries return empty lists, exact title matches rank first with format-aware routePath (#/films/, #/books/, #/content/), topic/person/tag matches populate directContents + zero-overlap recommendedContents (relation score > 0), strict child zero-leak blocks non-child items even on exact title match, legacy brand title migration maps "معراج اندیشه"->"رسام" and "Meraj Andisheh"->"Rassam" while preserving custom titles, and technical DB/backup/constants invariants remain untouched.',

  'layout.ageDropdown.label': 'Age:',
  'layout.ageDropdown.allShort': 'All',
  'layout.ageDropdown.allOption': 'All age groups',
  'layout.ageDropdown.ariaLabel': 'Filter content by age group',
  'layout.ageDropdown.advancedLink': 'Advanced filter in Content Bank',

  'home.slider.eyebrow': 'Curated Educational & Cultural Library',

  'layout.footer.contentTitle': 'Content Sections',
  'layout.footer.communityTitle': 'Community & Account',
  'layout.footer.helpTitle': 'Help & System',

  'auth.change.backToProfile': 'Back to Profile',
  'auth.setPassword.title': 'Set Initial Password',
  'auth.setPassword.subtitle':
    'Your account does not have a password yet. Choose a secure password (at least 8 characters) so you can also sign in with email and password.',
  'auth.setPassword.submit': 'Set Initial Password',
  'auth.setPassword.successTitle': 'Initial password set successfully',
  'auth.setPassword.successBody':
    'You can now sign in with your email and password in addition to your mobile number.',
  'auth.setPassword.error.alreadySet':
    'A password is already set for this account; please use the change password form.',

  'profile.contact.addPhoneButton': 'Add Mobile Number',
  'profile.contact.addEmailButton': 'Add Email',
  'profile.contact.setPasswordButton': 'Set Account Password',
  'profile.contact.phoneModalTitle': 'Add Mobile Number to Account',
  'profile.contact.phoneModalSubtitle':
    'After verifying the SMS code, this mobile number will be linked to your account so you can also sign in with SMS OTP.',
  'profile.contact.phoneSendButton': 'Send Verification Code',
  'profile.contact.phoneVerifyButton': 'Verify & Save Number',
  'profile.contact.phoneLinkedSuccess':
    'Mobile number {phone} was linked to your account. You can now sign in with SMS OTP as well.',
  'profile.contact.emailModalTitle': 'Add Email Address to Account',
  'profile.contact.emailModalSubtitle':
    'Enter a valid email address to link it to your current account.',
  'profile.contact.emailInputLabel': 'Email Address',
  'profile.contact.emailInputPlaceholder': 'name@example.com',
  'profile.contact.emailSubmitButton': 'Save Email',
  'profile.contact.emailSubmittingButton': 'Saving...',
  'profile.contact.emailLinkedSuccess': 'Email address linked successfully.',
  'profile.contact.emailLinkedSetPasswordHint':
    'To sign in with email, you can now define an initial password using the "Set Account Password" button.',
  'profile.contact.error.phoneAlreadySet':
    'A mobile number is already registered on this account.',
  'profile.contact.error.phoneAlreadyExists':
    'This mobile number is already registered to another account.',
  'profile.contact.error.emailAlreadySet':
    'An email address is already registered on this account.',
  'profile.contact.error.emailAlreadyExists':
    'This email address is already registered to another account.',
  'profile.contact.cancelButton': 'Cancel',

  'child5a.nav.ariaLabel': 'Rassam Kids Navigation',
  'child5a.nav.home': 'Home',
  'child5a.nav.films': 'Movies & Cartoons',
  'child5a.nav.books': 'Stories & Books',
  'child5a.nav.games': 'Games',
  'child5a.nav.allKids': 'All Kids Stuff',
  'child5a.topics.ariaLabel': 'Colorful Kids Topics',
  'child5a.topics.heading': 'What would you like to explore?',
  'child5a.topics.allTopics': 'All Topics',
  'child5a.empty.homeTitle': 'No stories or videos here yet!',
  'child5a.empty.homeBody':
    'Let us explore other sections and discover fun stories and games!',
  'child5a.empty.catalogTitle': 'Nothing found here yet!',
  'child5a.empty.catalogBody':
    'Pick another colorful topic or explore all kids content!',
  'child5a.empty.filmsTitle': 'No cartoons or movies here yet!',
  'child5a.empty.filmsBody':
    'Let us check out stories, books, or fun games instead!',
  'child5a.empty.booksTitle': 'No stories or books here yet!',
  'child5a.empty.booksBody':
    'Let us explore other sections while new stories arrive!',
  'child5a.empty.gamesTitle': 'No games here yet!',
  'child5a.empty.gamesBody':
    'Let us watch cartoons or read fun stories instead!',
  'child5a.empty.exploreButton': 'Explore All Kids Stuff',
  'child5a.mascot.booksGreeting': 'Hi friend! Which story shall we read?',
  'child5a.mascot.gamesGreeting': 'Hi champ! Ready to play?',
  'child5a.footer.safeSpaceLabel': 'Rassam Safe Kids Space',
  'child5a.footer.parentsExitButton':
    'Parents & Educators (Return to All Ages)',
  'child5a.badge.film': 'Cartoon & Film',
  'child5a.badge.book': 'Story & Book',
  'child5a.badge.game': 'Game',
  'child5a.badge.audio': 'Audio Story',

  // Granular 18-Section Permissions & Staff Lifecycle
  'permissions.collections.manage.label': 'Content Pathways & Dossiers',
  'permissions.collections.manage.desc':
    'Organize learning paths, courses, thematic dossiers, and multi-part series',
  'permissions.moderation.manage.label': 'Supervisor Moderation Desk',
  'permissions.moderation.manage.desc':
    'Quickly review pending content items, comments, and reports requiring supervisor action',
  'permissions.polls.manage.label': 'Advisory Polls',
  'permissions.polls.manage.desc':
    'Create advisory polls and review audience feedback to inform editorial decisions',
  'permissions.cultural_vow.manage.label': 'Cultural Vow & Participation',
  'permissions.cultural_vow.manage.desc':
    'Review and follow up on user cultural participation and support pledges',
  'permissions.expert_qa.manage.label': 'Ask an Expert (Q&A)',
  'permissions.expert_qa.manage.desc':
    'Manage expert categories and respond to audience questions',
  'permissions.club.manage.label': 'Rassam Club',
  'permissions.club.manage.desc':
    'Configure points, rewards, challenges, and rules for the Rassam member club',
  'permissions.link_health.manage.label': 'Link Health Monitor',
  'permissions.link_health.manage.desc':
    'Scan and repair broken external links across content items and references',
  'permissions.storage_test.manage.label': 'Secure File Storage Lab',
  'permissions.storage_test.manage.desc':
    'Test secure uploads, verify magic-byte signatures, and inspect stored files',
  'admin.home.fullAccessLabel': 'Full access to all {count} admin sections',
  'admin.home.activePermissionsOfTotalLabel': 'Active permissions: {count} of {total} sections',
  'admin.staff.allPermissionsTag': 'Full access to all {count} sections',
  'admin.staff.permissionsOfTotalTag': '{count} of {total} sections active',
  'admin.staff.permissionsSelectedCounter': '{count} of {total} sections selected',
  'admin.staff.editDetailsAction': 'Edit Details',
  'admin.staff.demoteAction': 'Demote to Member',
  'admin.staff.deleteAction': 'Delete Permanently',
  'admin.staff.modal.modeCreate': 'Create New Staff Account',
  'admin.staff.modal.modePromote': 'Promote Existing Member',
  'admin.staff.modal.editDetailsTitle': 'Edit Details for "{name}"',
  'admin.staff.promote.searchLabel': 'Search active regular member (name, email, or phone)',
  'admin.staff.promote.searchPlaceholder': 'Display name, email, or 09...',
  'admin.staff.promote.loadingMembers': 'Loading regular members...',
  'admin.staff.promote.noMembers': 'No active regular members match your search.',
  'admin.staff.promote.selectedHint':
    'Existing email, mobile number, and password are preserved without creating a duplicate account.',
  'admin.staff.promote.submit': 'Promote to Staff & Save Permissions',
  'admin.staff.promote.selectMemberRequired': 'Please select an existing member from the list first.',
  'admin.staff.field.editContactHint':
    'At least one email or mobile number is required. Uniqueness is checked across all users.',
  'admin.staff.modal.submitSaveDetails': 'Save Details',
  'admin.staff.confirm.demoteTitle': 'Demote Staff to Regular Member',
  'admin.staff.confirm.demoteBody':
    'Are you sure you want to change "{name}" to a regular Member? All admin permissions will be revoked and active sessions closed, while the user account remains intact.',
  'admin.staff.confirm.demoteSubmit': 'Confirm Demotion',
  'admin.staff.confirm.deleteTitle': 'Permanently Delete Staff Account',
  'admin.staff.confirm.deleteBody':
    'Are you sure you want to permanently delete "{name}"? This cannot be undone; all permissions and sessions will be erased and the email/phone will be freed immediately.',
  'admin.staff.confirm.deleteSubmit': 'Confirm Permanent Delete',
  'admin.staff.feedback.promoted': 'Member "{name}" was promoted to Staff successfully.',
  'admin.staff.feedback.detailsUpdated': 'Staff account details updated successfully.',
  'admin.staff.feedback.demoted':
    '"{name}" was demoted to a regular Member and all admin permissions were revoked.',
  'admin.staff.feedback.deleted':
    'Staff account "{name}" was permanently deleted and its email/phone freed.',
  'admin.staff.error.onlyMembersPromotable': 'Only active regular members can be promoted to staff.',
  'admin.staff.error.cannotDemoteSelf': 'You cannot demote your own active account.',
  'admin.staff.error.cannotDeleteSelf': 'You cannot permanently delete your own active account.',
  'admin.staff.error.deleteNotSupported': 'Permanent user deletion is not supported in this storage backend.',
  'admin.staff.error.duplicateEmail': 'This email address is already registered to another user.',
  'admin.staff.error.duplicatePhone': 'This mobile number is already registered to another user.',
  'admin.users.promoteToStaffAction': 'Promote to Staff',
};







