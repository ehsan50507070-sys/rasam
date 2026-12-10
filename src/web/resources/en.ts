import type { ResourceKey } from './fa';

/**
 * Partial experimental English translation dictionary for Stage 30.
 * Any key omitted here falls back automatically and safely to `faResources`.
 */
export const enResources: Partial<Record<ResourceKey, string>> = {
  // Brand & Global
  'app.name': 'Meraj Andisheh',
  'app.subtitle': 'Persian Educational Content Bank',
  'app.stageLabel': 'Stage {stage} of {total}',
  'app.footerNote': 'Meraj Andisheh Platform · Age-Adaptive Educational Content Bank',

  // Meta Titles
  'meta.titleFormat': '{page} | {site}',
  'meta.defaultDescription':
    'Meraj Andisheh — age-adaptive educational content bank with curated articles, films, books, and interactive learning games.',
  'meta.title.home': 'Home',
  'meta.title.catalog': 'Content Bank',
  'meta.title.films': 'Films & Documentaries',
  'meta.title.books': 'Books',
  'meta.title.search': 'Search',
  'meta.title.requests': 'Content Requests',
  'meta.title.health': 'System Health',

  // Header & Navigation
  'layout.header.searchPlaceholder': 'Search title, topic, or keyword...',
  'layout.header.searchAriaLabel': 'Search in Meraj Andisheh',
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
  'layout.header.profileAction': 'My Profile',
  'layout.header.changePasswordAction': 'Change Password',
  'layout.header.logoutAction': 'Logout',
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
  'layout.footer.studioTitle': 'Meraj Andisheh Studio',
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
  'games.portal.exclusiveBadge': 'Meraj Andisheh Studio Exclusive',
  'games.portal.title': 'Meraj Andisheh Educational Games',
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

  // Stage 32: Collections, Courses & Thematic Dossiers
  'meta.title.collections': 'Collections, Courses & Thematic Dossiers',
  'layout.nav.collections': 'Collections & Dossiers',
  'layout.footer.linkCollections': 'Collections & Dossiers',
  'admin.nav.collections': 'Collections & Courses',

  'collections.kind.all': 'All Collections',
  'collections.kind.Dossier': 'Thematic Dossier',
  'collections.kind.Course': 'Course & Learning Path',
  'collections.kind.Series': 'Multi-Part Series',
  'collections.status.1': 'Draft',
  'collections.status.2': 'Published',
  'collections.status.3': 'Archived',

  'collections.portal.title': 'Collections, Courses & Thematic Dossiers',
  'collections.portal.subtitle':
    'Structured learning paths, curated editorial dossiers, and multi-part series assembled from Meraj Andisheh content.',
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
  'collections.detail.breadcrumbCollections': 'Collections & Dossiers',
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

  'admin.collections.title': 'Manage Collections, Courses & Dossiers',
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
};


