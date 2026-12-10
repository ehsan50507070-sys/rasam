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
};

