import type { IFileStorage } from '../../core/abstractions/fileStorage';
import { AdvancedAnalyticsService } from '../../core/services/advancedAnalyticsService';
import { AnalyticsDashboardService } from '../../core/services/analyticsDashboardService';
import { AnnouncementService } from '../../core/services/announcementService';
import { AuthService } from '../../core/services/authService';
import { BackupService } from '../../core/services/backupService';
import { BookPortalService } from '../../core/services/bookPortalService';
import { CollectionService } from '../../core/services/collectionService';
import { CommentService } from '../../core/services/commentService';
import { ContentCatalogService } from '../../core/services/contentCatalogService';
import { ContentDetailService } from '../../core/services/contentDetailService';
import { ContentIntegrityService } from '../../core/services/contentIntegrityService';
import { ContentManagementService } from '../../core/services/contentManagementService';
import { ContentRequestService } from '../../core/services/contentRequestService';
import { ContentRevisionService } from '../../core/services/contentRevisionService';
import { ContentSubtitleService } from '../../core/services/contentSubtitleService';
import { ContentTranslationService } from '../../core/services/contentTranslationService';
import { DailyStatAggregationService } from '../../core/services/dailyStatAggregationService';
import { DownloadService } from '../../core/services/downloadService';
import { FileUploadService } from '../../core/services/fileUploadService';
import { FilmPortalService } from '../../core/services/filmPortalService';
import { GamePortalService } from '../../core/services/gamePortalService';
import { HealthCheckService } from '../../core/services/HealthCheckService';
import { HomePageService } from '../../core/services/homePageService';
import { InitialSuperAdminService } from '../../core/services/initialSuperAdminService';
import { InteractionService } from '../../core/services/interactionService';
import { LayoutManagementService } from '../../core/services/layoutManagementService';
import { LinkHealthService } from '../../core/services/linkHealthService';
import {
  OfflineStubAiAdapter,
  type AiAssistantAdapter,
} from '../../core/services/aiAssistantAdapter';
import { AudienceParticipationService } from '../../core/services/audienceParticipationService';
import {
  LocalPreviewClubAdapter,
  type ClubBackendAdapter,
} from '../../core/services/clubBackendAdapter';
import { ClubService } from '../../core/services/clubService';
import { ExpertQaService } from '../../core/services/expertQaService';
import { ExtensionSettingsService } from '../../core/services/extensionSettingsService';
import { OfflineReadingService } from '../../core/services/offlineReadingService';
import { OfficialChannelsService } from '../../core/services/officialChannelsService';
import { OtpService } from '../../core/services/otpService';
import {
  OfflineStubPaymentAdapter,
  type PaymentGatewayAdapter,
} from '../../core/services/paymentGatewayAdapter';
import { PermissionPolicyService } from '../../core/services/permissionPolicyService';
import { PersonalizationService } from '../../core/services/personalizationService';
import { ProfileService } from '../../core/services/profileService';
import { RateLimiter } from '../../core/services/rateLimiter';
import {
  LocalContentSimilarityStrategy,
  RecommendationService,
} from '../../core/services/recommendationService';
import { S3PresignedUrlService } from '../../core/services/s3PresignedUrlService';
import { SearchNormalizer } from '../../core/services/searchNormalizer';
import { SearchSuggestionService } from '../../core/services/searchSuggestionService';
import { SearchSynonymService } from '../../core/services/searchSynonymService';
import { SettingsManagementService } from '../../core/services/settingsManagementService';
import { SitemapService } from '../../core/services/sitemapService';
import { SmartImportService } from '../../core/services/smartImportService';
import { StaffManagementService } from '../../core/services/staffManagementService';
import { StorageMigrationService } from '../../core/services/storageMigrationService';
import { StoryService } from '../../core/services/storyService';
import { StudioExclusiveGameService } from '../../core/services/studioExclusiveGameService';
import { StudyToolsService } from '../../core/services/studyToolsService';
import { SurvivalExportService } from '../../core/services/survivalExportService';
import { TaxonomyService } from '../../core/services/taxonomyService';
import { UserManagementService } from '../../core/services/userManagementService';
import { ViewTrackerService } from '../../core/services/viewTrackerService';
import { ModerationDeskService } from '../../core/services/moderationDeskService';
import { PollService } from '../../core/services/pollService';
import { RedirectService } from '../../core/services/redirectService';
import { TrashService } from '../../core/services/trashService';
import { OfflineBundleService } from '../../core/services/offlineBundleService';
import { OtpAuthService } from '../../core/services/otpAuthService';
import { PlaybackProgressService } from '../../core/services/playbackProgressService';
import { VisualElementsService } from '../../core/services/visualElementsService';
import { ZeroResultRadarService } from '../../core/services/zeroResultRadarService';
import { SystemClock } from '../../infrastructure/clock/SystemClock';
import { envConfig } from '../../infrastructure/config/envConfig';
import { StudioExclusiveGameCatalog } from '../../infrastructure/games/studioExclusiveGames/StudioExclusiveGameCatalog';
import { IndexedDbAccountCleanupRepository } from '../../infrastructure/data/IndexedDbAccountCleanupRepository';
import { IndexedDbAdminRepository } from '../../infrastructure/data/IndexedDbAdminRepository';
import { IndexedDbAnnouncementRepository } from '../../infrastructure/data/IndexedDbAnnouncementRepository';
import { IndexedDbAuthRepository } from '../../infrastructure/data/IndexedDbAuthRepository';
import { IndexedDbBackupRepository } from '../../infrastructure/data/IndexedDbBackupRepository';
import { IndexedDbBackupSnapshotProvider } from '../../infrastructure/data/IndexedDbBackupSnapshotProvider';
import { IndexedDbBookRepository } from '../../infrastructure/data/IndexedDbBookRepository';
import { IndexedDbCollectionRepository } from '../../infrastructure/data/IndexedDbCollectionRepository';
import { IndexedDbCommentRepository } from '../../infrastructure/data/IndexedDbCommentRepository';
import { IndexedDbContentRepository } from '../../infrastructure/data/IndexedDbContentRepository';
import { IndexedDbContentRequestRepository } from '../../infrastructure/data/IndexedDbContentRequestRepository';
import { IndexedDbContentRevisionRepository } from '../../infrastructure/data/IndexedDbContentRevisionRepository';
import { IndexedDbContentRedirectRepository } from '../../infrastructure/data/IndexedDbContentRedirectRepository';
import { IndexedDbContentSubtitleRepository } from '../../infrastructure/data/IndexedDbContentSubtitleRepository';
import { IndexedDbContentTranslationRepository } from '../../infrastructure/data/IndexedDbContentTranslationRepository';
import { IndexedDbDailyStatRepository } from '../../infrastructure/data/IndexedDbDailyStatRepository';
import { IndexedDbDataStore } from '../../infrastructure/data/IndexedDbDataStore';
import { IndexedDbDownloadEventRepository } from '../../infrastructure/data/IndexedDbDownloadEventRepository';
import { IndexedDbFilmRepository } from '../../infrastructure/data/IndexedDbFilmRepository';
import { IndexedDbGameRepository } from '../../infrastructure/data/IndexedDbGameRepository';
import { IndexedDbInteractionRepository } from '../../infrastructure/data/IndexedDbInteractionRepository';
import { IndexedDbLayoutRepository } from '../../infrastructure/data/IndexedDbLayoutRepository';
import { IndexedDbLinkHealthRepository } from '../../infrastructure/data/IndexedDbLinkHealthRepository';
import { IndexedDbSearchSynonymRepository } from '../../infrastructure/data/IndexedDbSearchSynonymRepository';
import { IndexedDbStudyRepository } from '../../infrastructure/data/IndexedDbStudyRepository';
import { IndexedDbSurvivalExportRepository } from '../../infrastructure/data/IndexedDbSurvivalExportRepository';
import { IndexedDbTaxonomyRepository } from '../../infrastructure/data/IndexedDbTaxonomyRepository';
import { IndexedDbUserTopicAffinityRepository } from '../../infrastructure/data/IndexedDbUserTopicAffinityRepository';
import { IndexedDbViewEventRepository } from '../../infrastructure/data/IndexedDbViewEventRepository';
import { IndexedDbOtpChallengeStore } from '../../infrastructure/data/IndexedDbOtpChallengeStore';
import { IndexedDbPlaybackProgressRepository } from '../../infrastructure/data/IndexedDbPlaybackProgressRepository';
import { IndexedDbPollRepository } from '../../infrastructure/data/IndexedDbPollRepository';
import { IndexedDbVisualElementsRepository } from '../../infrastructure/data/IndexedDbVisualElementsRepository';
import { IndexedDbZeroResultRadarRepository } from '../../infrastructure/data/IndexedDbZeroResultRadarRepository';
import { STORE_NAMES } from '../../infrastructure/data/migrations';
import { LocalSessionTokenStore } from '../../infrastructure/data/LocalSessionTokenStore';
import { DatabaseSeeder } from '../../infrastructure/data/seed';
import { ensureStage18LayoutSeededAsync } from '../../infrastructure/data/stage18LayoutSeed';
import { BackupScheduler } from '../../infrastructure/jobs/BackupScheduler';
import { DailyStatsAggregationJob } from '../../infrastructure/jobs/DailyStatsAggregationJob';
import { SurvivalExportScheduler } from '../../infrastructure/jobs/SurvivalExportScheduler';
import { AppLogger } from '../../infrastructure/logging/AppLogger';
import { DevEmailSender } from '../../infrastructure/messaging/DevEmailSender';
import { DevSmsSender } from '../../infrastructure/messaging/DevSmsSender';
import { BrowserLinkProbe } from '../../infrastructure/network/BrowserLinkProbe';
import { BrowserPasswordHasher } from '../../infrastructure/security/BrowserPasswordHasher';
import { HmacDownloadTokenProtector } from '../../infrastructure/security/HmacDownloadTokenProtector';
import { BrowserAffinityCookieStorage } from '../../infrastructure/storage/BrowserAffinityCookieStorage';
import { BrowserAgeCookieStorage } from '../../infrastructure/storage/BrowserAgeCookieStorage';
import { BrowserCultureCookieStorage } from '../../infrastructure/storage/BrowserCultureCookieStorage';
import { BrowserSessionAnnouncementDismissStorage } from '../../infrastructure/storage/BrowserSessionAnnouncementDismissStorage';
import { BrowserVisitorIdStorage } from '../../infrastructure/storage/BrowserVisitorIdStorage';
import { IndexedDbS3StorageConfigStore } from '../../infrastructure/storage/IndexedDbS3StorageConfigStore';
import { LocalIndexedDbFileStorage } from '../../infrastructure/storage/LocalIndexedDbFileStorage';
import { RoutingFileStorage } from '../../infrastructure/storage/RoutingFileStorage';
import { S3FileStorage } from '../../infrastructure/storage/S3FileStorage';
import { Html5GamePackageService } from '../../infrastructure/storage/html5GamePackageService';
import type { ISurvivalHostMirror } from '../../core/abstractions/survivalExportRepository';
import { isS3ConfigComplete } from '../../core/domain/storage';
import { t } from '../resources/i18n';

export interface AppContainer {
  clock: SystemClock;
  logger: AppLogger;
  dataStore: IndexedDbDataStore;
  healthCheckService: HealthCheckService;
  databaseSeeder: DatabaseSeeder;
  authRepository: IndexedDbAuthRepository;
  adminRepository: IndexedDbAdminRepository;
  taxonomyRepository: IndexedDbTaxonomyRepository;
  contentRepository: IndexedDbContentRepository;
  viewEventRepository: IndexedDbViewEventRepository;
  downloadEventRepository: IndexedDbDownloadEventRepository;
  interactionRepository: IndexedDbInteractionRepository;
  commentRepository: IndexedDbCommentRepository;
  contentRequestRepository: IndexedDbContentRequestRepository;
  layoutRepository: IndexedDbLayoutRepository;
  announcementRepository: IndexedDbAnnouncementRepository;
  dailyStatRepository: IndexedDbDailyStatRepository;
  userTopicAffinityRepository: IndexedDbUserTopicAffinityRepository;
  filmRepository: IndexedDbFilmRepository;
  bookRepository: IndexedDbBookRepository;
  gameRepository: IndexedDbGameRepository;
  collectionRepository: IndexedDbCollectionRepository;
  contentTranslationRepository: IndexedDbContentTranslationRepository;
  contentRevisionRepository: IndexedDbContentRevisionRepository;
  linkHealthRepository: IndexedDbLinkHealthRepository;
  studyRepository: IndexedDbStudyRepository;
  gamePackageStorage: Html5GamePackageService;
  studioExclusiveGameCatalog: StudioExclusiveGameCatalog;
  accountCleanupRepository: IndexedDbAccountCleanupRepository;
  backupRepository: IndexedDbBackupRepository;
  backupSnapshotProvider: IndexedDbBackupSnapshotProvider;
  survivalExportRepository: IndexedDbSurvivalExportRepository;
  searchSynonymRepository: IndexedDbSearchSynonymRepository;
  zeroResultRadarRepository: IndexedDbZeroResultRadarRepository;
  contentSubtitleRepository: IndexedDbContentSubtitleRepository;
  contentRedirectRepository: IndexedDbContentRedirectRepository;
  pollRepository: IndexedDbPollRepository;
  playbackProgressRepository: IndexedDbPlaybackProgressRepository;
  otpChallengeStore: IndexedDbOtpChallengeStore;
  visualElementsRepository: IndexedDbVisualElementsRepository;
  downloadTokenProtector: HmacDownloadTokenProtector;
  s3StorageConfigStore: IndexedDbS3StorageConfigStore;
  localFileStorage: LocalIndexedDbFileStorage;
  s3FileStorage: S3FileStorage;
  fileStorage: IFileStorage;
  agePreferenceStorage: BrowserAgeCookieStorage;
  cultureStorage: BrowserCultureCookieStorage;
  guestAffinityStorage: BrowserAffinityCookieStorage;
  visitorIdStorage: BrowserVisitorIdStorage;
  announcementDismissStorage: BrowserSessionAnnouncementDismissStorage;
  passwordHasher: BrowserPasswordHasher;
  emailSender: DevEmailSender;
  smsSender: DevSmsSender;
  rateLimiter: RateLimiter;
  searchNormalizer: SearchNormalizer;
  authService: AuthService;
  otpService: OtpService;
  initialSuperAdminService: InitialSuperAdminService;
  contentIntegrityService: ContentIntegrityService;
  permissionPolicyService: PermissionPolicyService;
  staffManagementService: StaffManagementService;
  userManagementService: UserManagementService;
  settingsManagementService: SettingsManagementService;
  officialChannelsService: OfficialChannelsService;
  extensionSettingsService: ExtensionSettingsService;
  paymentGatewayAdapter: PaymentGatewayAdapter;
  aiAssistantAdapter: AiAssistantAdapter;
  audienceParticipationService: AudienceParticipationService;
  expertQaService: ExpertQaService;
  clubBackendAdapter: ClubBackendAdapter;
  clubService: ClubService;
  fileUploadService: FileUploadService;
  taxonomyService: TaxonomyService;
  contentManagementService: ContentManagementService;
  contentCatalogService: ContentCatalogService;
  contentDetailService: ContentDetailService;
  recommendationService: RecommendationService;
  viewTrackerService: ViewTrackerService;
  downloadService: DownloadService;
  interactionService: InteractionService;
  commentService: CommentService;
  contentRequestService: ContentRequestService;
  personalizationService: PersonalizationService;
  filmPortalService: FilmPortalService;
  bookPortalService: BookPortalService;
  gamePortalService: GamePortalService;
  studioExclusiveGameService: StudioExclusiveGameService;
  collectionService: CollectionService;
  contentTranslationService: ContentTranslationService;
  contentRevisionService: ContentRevisionService;
  linkHealthService: LinkHealthService;
  studyToolsService: StudyToolsService;
  offlineReadingService: OfflineReadingService;
  homePageService: HomePageService;
  layoutManagementService: LayoutManagementService;
  announcementService: AnnouncementService;
  analyticsDashboardService: AnalyticsDashboardService;
  dailyStatAggregationService: DailyStatAggregationService;
  advancedAnalyticsService: AdvancedAnalyticsService;
  dailyStatsAggregationJob: DailyStatsAggregationJob;
  backupService: BackupService;
  backupScheduler: BackupScheduler;
  survivalExportService: SurvivalExportService;
  survivalExportScheduler: SurvivalExportScheduler;
  profileService: ProfileService;
  searchSuggestionService: SearchSuggestionService;
  searchSynonymService: SearchSynonymService;
  zeroResultRadarService: ZeroResultRadarService;
  contentSubtitleService: ContentSubtitleService;
  redirectService: RedirectService;
  trashService: TrashService;
  pollService: PollService;
  moderationDeskService: ModerationDeskService;
  sitemapService: SitemapService;
  smartImportService: SmartImportService;
  storyService: StoryService;
  s3PresignedUrlService: S3PresignedUrlService;
  storageMigrationService: StorageMigrationService;
  playbackProgressService: PlaybackProgressService;
  offlineBundleService: OfflineBundleService;
  otpAuthService: OtpAuthService;
  visualElementsService: VisualElementsService;
  recordStartupLogOnce: () => void;
  ensureInitializedAtStartup: () => Promise<void>;
}

const clock = new SystemClock();
const logger = new AppLogger(clock, envConfig.logStorageKey, envConfig.maxStoredLogs);
const dataStore = new IndexedDbDataStore(
  envConfig.databaseName,
  envConfig.databaseVersion,
  envConfig.metaStoreName,
);
const healthCheckService = new HealthCheckService(dataStore, logger, clock);
const databaseSeeder = new DatabaseSeeder(dataStore, logger);
const authRepository = new IndexedDbAuthRepository(dataStore);
const adminRepository = new IndexedDbAdminRepository(dataStore);
const taxonomyRepository = new IndexedDbTaxonomyRepository(dataStore);
const contentRepository = new IndexedDbContentRepository(dataStore);
const viewEventRepository = new IndexedDbViewEventRepository(dataStore);
const downloadEventRepository = new IndexedDbDownloadEventRepository(dataStore);
const interactionRepository = new IndexedDbInteractionRepository(dataStore);
const commentRepository = new IndexedDbCommentRepository(dataStore);
const contentRequestRepository = new IndexedDbContentRequestRepository(dataStore);
const layoutRepository = new IndexedDbLayoutRepository(dataStore);
const announcementRepository = new IndexedDbAnnouncementRepository(dataStore);
const dailyStatRepository = new IndexedDbDailyStatRepository(dataStore);
const userTopicAffinityRepository = new IndexedDbUserTopicAffinityRepository(dataStore);
const filmRepository = new IndexedDbFilmRepository(dataStore);
const bookRepository = new IndexedDbBookRepository(dataStore);
const gameRepository = new IndexedDbGameRepository(dataStore);
const collectionRepository = new IndexedDbCollectionRepository(dataStore);
const contentTranslationRepository = new IndexedDbContentTranslationRepository(dataStore);
const contentRevisionRepository = new IndexedDbContentRevisionRepository(dataStore);
const linkHealthRepository = new IndexedDbLinkHealthRepository(dataStore);
const browserLinkProbe = new BrowserLinkProbe();
const studyRepository = new IndexedDbStudyRepository(dataStore);
const gamePackageStorage = new Html5GamePackageService(dataStore);
const studioExclusiveGameCatalog = new StudioExclusiveGameCatalog();
const accountCleanupRepository = new IndexedDbAccountCleanupRepository(dataStore);
const backupRepository = new IndexedDbBackupRepository(dataStore, clock);
const backupSnapshotProvider = new IndexedDbBackupSnapshotProvider(dataStore);
const survivalExportRepository = new IndexedDbSurvivalExportRepository(dataStore);
const searchSynonymRepository = new IndexedDbSearchSynonymRepository(dataStore);
const zeroResultRadarRepository = new IndexedDbZeroResultRadarRepository(dataStore);
const contentSubtitleRepository = new IndexedDbContentSubtitleRepository(dataStore);
const contentRedirectRepository = new IndexedDbContentRedirectRepository(dataStore);
const pollRepository = new IndexedDbPollRepository(dataStore);
const playbackProgressRepository = new IndexedDbPlaybackProgressRepository(dataStore);
const otpChallengeStore = new IndexedDbOtpChallengeStore(dataStore);
const visualElementsRepository = new IndexedDbVisualElementsRepository(dataStore);
const downloadTokenProtector = new HmacDownloadTokenProtector();
const s3StorageConfigStore = new IndexedDbS3StorageConfigStore(dataStore);
const localFileStorage = new LocalIndexedDbFileStorage(dataStore, clock);
const s3FileStorage = new S3FileStorage(dataStore, s3StorageConfigStore, clock);
const fileStorage: IFileStorage = new RoutingFileStorage({
  localStorage: localFileStorage,
  s3Storage: s3FileStorage,
  configStore: s3StorageConfigStore,
});
const s3PresignedUrlService = new S3PresignedUrlService(clock);
const agePreferenceStorage = new BrowserAgeCookieStorage();
const cultureStorage = new BrowserCultureCookieStorage();
const guestAffinityStorage = new BrowserAffinityCookieStorage();
const visitorIdStorage = new BrowserVisitorIdStorage();
const announcementDismissStorage = new BrowserSessionAnnouncementDismissStorage();
const passwordHasher = new BrowserPasswordHasher();
const sessionTokenStore = new LocalSessionTokenStore(envConfig.sessionStorageKey);
const emailSender = new DevEmailSender(logger, t('logs.devEmailPrefix'));
const smsSender = new DevSmsSender(
  logger,
  t('logs.devSmsPrefix'),
  envConfig.isDevelopment,
);
const rateLimiter = new RateLimiter(clock, 20, 60 * 1000);
const searchNormalizer = new SearchNormalizer();

const personalizationService = new PersonalizationService({
  affinityRepository: userTopicAffinityRepository,
  guestAffinityStorage,
  adminRepository,
  contentRepository,
  taxonomyRepository,
  viewEventRepository,
  clock,
  logger,
});

const authService = new AuthService(
  authRepository,
  passwordHasher,
  emailSender,
  clock,
  logger,
  sessionTokenStore,
  {
    confirmSubject: t('auth.email.confirmSubject'),
    confirmBody: t('auth.email.confirmBody'),
    resetSubject: t('auth.email.resetSubject'),
    resetBody: t('auth.email.resetBody'),
  },
  rateLimiter,
  personalizationService,
);

const otpService = new OtpService(
  authRepository,
  passwordHasher,
  smsSender,
  clock,
  logger,
  sessionTokenStore,
  rateLimiter,
  t('auth.otp.smsTemplate'),
  personalizationService,
);

const initialSuperAdminService = new InitialSuperAdminService(
  authRepository,
  passwordHasher,
  clock,
  logger,
);

const contentIntegrityService = new ContentIntegrityService(authRepository);

const permissionPolicyService = new PermissionPolicyService(adminRepository, logger);
const staffManagementService = new StaffManagementService(
  adminRepository,
  passwordHasher,
  clock,
  logger,
  permissionPolicyService,
);
const userManagementService = new UserManagementService(
  adminRepository,
  logger,
  permissionPolicyService,
);
const settingsManagementService = new SettingsManagementService(
  adminRepository,
  logger,
  permissionPolicyService,
);
const officialChannelsService = new OfficialChannelsService(
  adminRepository,
  permissionPolicyService,
  logger,
);
const fileUploadService = new FileUploadService(
  fileStorage,
  adminRepository,
  permissionPolicyService,
  logger,
);
const taxonomyService = new TaxonomyService(
  taxonomyRepository,
  permissionPolicyService,
  fileUploadService,
  logger,
);
const contentRevisionService = new ContentRevisionService(
  contentRevisionRepository,
  permissionPolicyService,
  clock,
  logger,
);
const contentManagementService = new ContentManagementService(
  contentRepository,
  taxonomyRepository,
  permissionPolicyService,
  fileUploadService,
  searchNormalizer,
  clock,
  logger,
  contentRevisionService,
);
const linkHealthService = new LinkHealthService(
  contentRepository,
  linkHealthRepository,
  browserLinkProbe,
  permissionPolicyService,
  clock,
  logger,
);
const contentSubtitleService = new ContentSubtitleService({
  repository: contentSubtitleRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
  catalogInvalidationTarget: contentRepository,
});
const contentCatalogService = new ContentCatalogService(
  contentRepository,
  taxonomyRepository,
  adminRepository,
  searchNormalizer,
  { clock, searchSynonymRepository, contentSubtitleRepository },
);
const contentDetailService = new ContentDetailService(
  contentRepository,
  taxonomyRepository,
  fileStorage,
);
const recommendationService = new RecommendationService(
  new LocalContentSimilarityStrategy(contentRepository, taxonomyRepository, searchNormalizer),
);
const extensionSettingsService = new ExtensionSettingsService(
  adminRepository,
  permissionPolicyService,
  logger,
);
const paymentGatewayAdapter: PaymentGatewayAdapter = new OfflineStubPaymentAdapter();
const aiAssistantAdapter: AiAssistantAdapter = new OfflineStubAiAdapter();
const audienceParticipationService = new AudienceParticipationService({
  contentRequestRepository,
  adminRepository,
  fileStorage,
  extensionSettingsService,
  permissionPolicyService,
  clock,
  logger,
});
const expertQaService = new ExpertQaService({
  contentRequestRepository,
  adminRepository,
  permissionPolicyService,
  clock,
  logger,
});
const clubBackendAdapter: ClubBackendAdapter = new LocalPreviewClubAdapter(
  contentRequestRepository,
  clock,
);
const clubService = new ClubService({
  adapter: clubBackendAdapter,
  adminRepository,
  extensionSettingsService,
  permissionPolicyService,
  fileStorage,
  getSmsDispatcher: () => otpAuthService,
  clock,
  logger,
});
const viewTrackerService = new ViewTrackerService(
  viewEventRepository,
  contentRepository,
  clock,
  logger,
  taxonomyRepository,
  personalizationService,
);
const downloadService = new DownloadService(
  contentRepository,
  downloadEventRepository,
  fileStorage,
  downloadTokenProtector,
  clock,
  logger,
  {
    getStorageConfigAsync: () => s3StorageConfigStore.getConfigAsync(),
    presignedUrlService: s3PresignedUrlService,
  },
);
const interactionService = new InteractionService(
  interactionRepository,
  contentRepository,
  taxonomyRepository,
  clock,
  logger,
);
const commentService = new CommentService({
  commentRepository,
  contentRepository,
  adminRepository,
  taxonomyRepository,
  permissionPolicyService,
  searchNormalizer,
  clock,
  logger,
  deletedDisplayName: t('user.deletedDisplayName'),
});
const contentRequestService = new ContentRequestService({
  contentRequestRepository,
  contentRepository,
  adminRepository,
  taxonomyRepository,
  permissionPolicyService,
  searchNormalizer,
  clock,
  logger,
  deletedDisplayName: t('user.deletedDisplayName'),
});
const filmPortalService = new FilmPortalService({
  filmRepository,
  contentRepository,
  taxonomyRepository,
  adminRepository,
  policyService: permissionPolicyService,
  logger,
  searchNormalizer,
  fileStorage,
});
const bookPortalService = new BookPortalService({
  bookRepository,
  contentRepository,
  taxonomyRepository,
  adminRepository,
  policyService: permissionPolicyService,
  logger,
  searchNormalizer,
  fileStorage,
});
const gamePortalService = new GamePortalService({
  gameRepository,
  packageStorage: gamePackageStorage,
  taxonomyRepository,
  adminRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
  deletedDisplayName: t('user.deletedDisplayName'),
  searchNormalizer,
});
const studioExclusiveGameService = new StudioExclusiveGameService({
  catalog: studioExclusiveGameCatalog,
  gameRepository,
  packageStorage: gamePackageStorage,
  taxonomyRepository,
  adminRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
});
const collectionService = new CollectionService({
  collectionRepository,
  contentRepository,
  taxonomyRepository,
  policyService: permissionPolicyService,
  searchNormalizer,
  clock,
  logger,
});
const contentTranslationService = new ContentTranslationService({
  translationRepository: contentTranslationRepository,
  contentRepository,
  policyService: permissionPolicyService,
  searchNormalizer,
  clock,
  logger,
});
const studyToolsService = new StudyToolsService({
  studyRepository,
  contentRepository,
  clock,
  logger,
});
const offlineReadingService = new OfflineReadingService({
  studyRepository,
  contentRepository,
  clock,
  logger,
});
const homePageService = new HomePageService({
  layoutRepository,
  contentRepository,
  taxonomyRepository,
  adminRepository,
  viewEventRepository,
  clock,
  personalizationService,
  contentSubtitleRepository,
});
const layoutManagementService = new LayoutManagementService({
  layoutRepository,
  taxonomyRepository,
  permissionPolicyService,
  fileUploadService,
  fileStorage,
  logger,
});
const announcementService = new AnnouncementService({
  announcementRepository,
  adminRepository,
  dismissStorage: announcementDismissStorage,
  permissionPolicyService,
  clock,
  logger,
});
const analyticsDashboardService = new AnalyticsDashboardService({
  viewEventRepository,
  downloadEventRepository,
  contentRepository,
  permissionPolicyService,
  clock,
  logger,
});
const dailyStatAggregationService = new DailyStatAggregationService(
  dataStore,
  clock,
  logger,
  undefined,
  permissionPolicyService,
);
const advancedAnalyticsService = new AdvancedAnalyticsService({
  dailyStatRepository,
  dailyStatAggregationService,
  adminRepository,
  taxonomyRepository,
  permissionPolicyService,
  clock,
  logger,
});
const dailyStatsAggregationJob = new DailyStatsAggregationJob({
  aggregationService: dailyStatAggregationService,
  clock,
  logger,
});
const backupService = new BackupService({
  backupLogRepository: backupRepository,
  backupStorage: backupRepository,
  snapshotProvider: backupSnapshotProvider,
  permissionPolicyService,
  clock,
  logger,
});
const backupScheduler = new BackupScheduler({
  backupService,
  backupLogRepository: backupRepository,
  clock,
  logger,
});
const survivalHostMirror: ISurvivalHostMirror = {
  async isMirrorActiveAsync(): Promise<boolean> {
    const config = await s3StorageConfigStore.getConfigAsync();
    return config.provider === 's3' && isS3ConfigComplete(config);
  },
  async saveMirroredBytesAsync(input): Promise<boolean> {
    const config = await s3StorageConfigStore.getConfigAsync();
    if (config.provider !== 's3' || !isS3ConfigComplete(config)) {
      return false;
    }
    const ext = input.fileName.split('.').pop()?.toLowerCase() ?? 'xls';
    await s3FileStorage.saveExistingKeyAsync(
      {
        storageKey: input.storageKey,
        originalFileName: input.fileName,
        extension: ext,
        mimeType: input.mimeType,
        sizeBytes: input.bytes.byteLength,
        visibility: 'private',
        category: 'document',
        uploadedById: null,
        createdAt: clock.nowUtcIso(),
      },
      input.bytes,
      config.bucketName,
      null,
    );
    return true;
  },
  async deleteMirroredKeyAsync(storageKey: string): Promise<void> {
    await s3FileStorage.deleteAsync(storageKey);
  },
};
const survivalExportService = new SurvivalExportService({
  dataStore,
  repository: survivalExportRepository,
  permissionPolicyService,
  clock,
  logger,
  hostMirror: survivalHostMirror,
  appName: t('app.brand'),
  stageNumber: envConfig.stageNumber,
  databaseVersion: envConfig.databaseVersion,
});
const survivalExportScheduler = new SurvivalExportScheduler({
  survivalExportService,
  repository: survivalExportRepository,
  dataStore,
  clock,
  logger,
});
const profileService = new ProfileService({
  authRepository,
  contentRepository,
  interactionRepository,
  downloadEventRepository,
  cleanupRepository: accountCleanupRepository,
  passwordHasher,
  sessionTokenStore,
  clock,
  logger,
  deletedDisplayName: t('user.deletedDisplayName'),
});
const searchSuggestionService = new SearchSuggestionService(
  contentRepository,
  taxonomyRepository,
  searchNormalizer,
);
const searchSynonymService = new SearchSynonymService({
  repository: searchSynonymRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
  dataStore,
  searchNormalizer,
});
const zeroResultRadarService = new ZeroResultRadarService({
  repository: zeroResultRadarRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
  searchNormalizer,
});
const sitemapService = new SitemapService({
  contentRepository,
  layoutRepository,
  clock,
});
const smartImportService = new SmartImportService(
  taxonomyRepository,
  permissionPolicyService,
  searchNormalizer,
  logger,
  contentRepository,
);
const redirectService = new RedirectService({
  redirectRepository: contentRedirectRepository,
  contentRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
});
const trashService = new TrashService({
  contentRepository,
  redirectService,
  policyService: permissionPolicyService,
  clock,
  logger,
  subtitleRepository: contentSubtitleRepository,
  fileStorage,
});
const pollService = new PollService({
  pollRepository,
  contentRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
});
const moderationDeskService = new ModerationDeskService({
  contentRepository,
  taxonomyRepository,
  policyService: permissionPolicyService,
  searchNormalizer,
  clock,
  logger,
  revisionService: contentRevisionService,
  pollService,
});
const storyService = new StoryService({
  contentRepository,
  adminRepository,
  downloadEventRepository,
  clock,
  logger,
});
const storageMigrationService = new StorageMigrationService({
  configStore: s3StorageConfigStore,
  localStorage: localFileStorage,
  s3Storage: s3FileStorage,
  contentRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
});
const playbackProgressService = new PlaybackProgressService({
  repository: playbackProgressRepository,
  contentRepository,
  clock,
  logger,
});
const offlineBundleService = new OfflineBundleService({
  contentRepository,
  taxonomyRepository,
  subtitleRepository: contentSubtitleRepository,
  fileStorage,
  clock,
  logger,
});
const otpAuthService = new OtpAuthService({
  authRepository,
  adminRepository,
  challengeStore: otpChallengeStore,
  passwordHasher,
  sessionTokenStore,
  policyService: permissionPolicyService,
  clock,
  logger,
});
const visualElementsService = new VisualElementsService({
  repository: visualElementsRepository,
  policyService: permissionPolicyService,
  clock,
  logger,
});

export const STAGE16_COMMENTS_FLAG_META_KEY = 'stage16_comments_default_enabled_v1';

export async function ensureStage16CommentsDefaultFlagAsync(
  store: IndexedDbDataStore = dataStore,
): Promise<void> {
  const existingMeta = await store.getMeta(STAGE16_COMMENTS_FLAG_META_KEY);
  if (existingMeta) {
    return;
  }
  await store.putRecord(STORE_NAMES.FEATURE_FLAGS, {
    key: 'Comments',
    isEnabled: true,
  });
  await store.setMeta({
    key: STAGE16_COMMENTS_FLAG_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

export const STAGE17_CONTENT_REQUESTS_FLAG_META_KEY =
  'stage17_content_requests_default_enabled_v1';

export async function ensureStage17ContentRequestsDefaultFlagAsync(
  store: IndexedDbDataStore = dataStore,
): Promise<void> {
  const existingMeta = await store.getMeta(
    STAGE17_CONTENT_REQUESTS_FLAG_META_KEY,
  );
  if (existingMeta) {
    return;
  }
  await store.putRecord(STORE_NAMES.FEATURE_FLAGS, {
    key: 'ContentRequests',
    isEnabled: true,
  });
  await store.setMeta({
    key: STAGE17_CONTENT_REQUESTS_FLAG_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

export const STAGE23_FILMS_FLAG_META_KEY = 'stage23_films_default_enabled_v1';

export async function ensureStage23FilmsDefaultFlagAsync(
  store: IndexedDbDataStore = dataStore,
): Promise<void> {
  const existingMeta = await store.getMeta(STAGE23_FILMS_FLAG_META_KEY);
  if (existingMeta) {
    return;
  }
  await store.putRecord(STORE_NAMES.FEATURE_FLAGS, {
    key: 'Films',
    isEnabled: true,
  });
  await store.setMeta({
    key: STAGE23_FILMS_FLAG_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

export const STAGE24_BOOKS_FLAG_META_KEY = 'stage24_books_default_enabled_v1';

export async function ensureStage24BooksDefaultFlagAsync(
  store: IndexedDbDataStore = dataStore,
): Promise<void> {
  const existingMeta = await store.getMeta(STAGE24_BOOKS_FLAG_META_KEY);
  if (existingMeta) {
    return;
  }
  await store.putRecord(STORE_NAMES.FEATURE_FLAGS, {
    key: 'Books',
    isEnabled: true,
  });
  await store.setMeta({
    key: STAGE24_BOOKS_FLAG_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

export const STAGE25_STORY_GENERATOR_FLAG_META_KEY =
  'stage25_story_generator_default_enabled_v1';

export async function ensureStage25StoryGeneratorDefaultFlagAsync(
  store: IndexedDbDataStore = dataStore,
): Promise<void> {
  const existingMeta = await store.getMeta(STAGE25_STORY_GENERATOR_FLAG_META_KEY);
  if (existingMeta) {
    return;
  }
  await store.putRecord(STORE_NAMES.FEATURE_FLAGS, {
    key: 'StoryGenerator',
    isEnabled: true,
  });
  await store.setMeta({
    key: STAGE25_STORY_GENERATOR_FLAG_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

export const STAGE26_NEWS_TICKER_FLAG_META_KEY =
  'stage26_news_ticker_default_enabled_v1';

export async function ensureStage26NewsTickerDefaultFlagAsync(
  store: IndexedDbDataStore = dataStore,
): Promise<void> {
  const existingMeta = await store.getMeta(STAGE26_NEWS_TICKER_FLAG_META_KEY);
  if (existingMeta) {
    return;
  }
  await store.putRecord(STORE_NAMES.FEATURE_FLAGS, {
    key: 'NewsTicker',
    isEnabled: true,
  });
  await store.setMeta({
    key: STAGE26_NEWS_TICKER_FLAG_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

export const STAGE29_GAMES_FLAG_META_KEY =
  'stage29_games_default_enabled_v1';

export async function ensureStage29GamesDefaultFlagAsync(
  store: IndexedDbDataStore = dataStore,
): Promise<void> {
  const existingMeta = await store.getMeta(STAGE29_GAMES_FLAG_META_KEY);
  if (existingMeta) {
    return;
  }
  await store.putRecord(STORE_NAMES.FEATURE_FLAGS, {
    key: 'Games',
    isEnabled: true,
  });
  await store.setMeta({
    key: STAGE29_GAMES_FLAG_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

export const STAGE31_EXCLUSIVE_GAME_SEED_META_KEY =
  'stage31_exclusive_game_seeded_v1';

export async function ensureStage31ExclusiveGameSeededAsync(
  store: IndexedDbDataStore = dataStore,
  service: StudioExclusiveGameService = studioExclusiveGameService,
): Promise<void> {
  const existingMeta = await store.getMeta(STAGE31_EXCLUSIVE_GAME_SEED_META_KEY);
  if (existingMeta) {
    return;
  }
  await service.ensureDefaultExclusiveGameSeededAsync('media-literacy-detective');
  await store.setMeta({
    key: STAGE31_EXCLUSIVE_GAME_SEED_META_KEY,
    value: '1',
    updatedAtUtc: clock.nowUtcIso(),
  });
}

let startupRecordedInSession = false;
let startupInitPromise: Promise<void> | null = null;

function recordStartupLogOnce(): void {
  if (startupRecordedInSession) {
    return;
  }
  startupRecordedInSession = true;

  logger.info(t('logs.startupMessage'), {
    stage: envConfig.stageNumber,
    environment: envConfig.environment,
    database: envConfig.databaseName,
    databaseVersion: envConfig.databaseVersion,
    route:
      typeof window !== 'undefined'
        ? window.location.hash || envConfig.defaultHashRoute
        : envConfig.defaultHashRoute,
  });
}

function ensureInitializedAtStartup(): Promise<void> {
  if (!startupInitPromise) {
    startupInitPromise = (async () => {
      try {
        await databaseSeeder.seed(t('logs.seedExecuted'));
        await ensureStage16CommentsDefaultFlagAsync(dataStore);
        await ensureStage17ContentRequestsDefaultFlagAsync(dataStore);
        await ensureStage23FilmsDefaultFlagAsync(dataStore);
        await ensureStage24BooksDefaultFlagAsync(dataStore);
        await ensureStage25StoryGeneratorDefaultFlagAsync(dataStore);
        await ensureStage26NewsTickerDefaultFlagAsync(dataStore);
        await ensureStage29GamesDefaultFlagAsync(dataStore);
        await ensureStage18LayoutSeededAsync(dataStore);
        await ensureStage31ExclusiveGameSeededAsync(
          dataStore,
          studioExclusiveGameService,
        );
        await searchSynonymService.ensureDefaultSynonymsSeededAsync();
        await trashService.purgeExpiredTrash();
        contentCatalogService.invalidateCache();
        await initialSuperAdminService.bootstrapFromEnvIfConfigured(
          envConfig.initialSuperAdminEmail,
          envConfig.initialSuperAdminTempPassword,
          t('setup.defaultSuperAdminDisplayName'),
        );
      } catch (error) {
        logger.error(t('logs.seedFailed'), {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    })();
  }
  return startupInitPromise;
}

export const appContainer: AppContainer = {
  clock,
  logger,
  dataStore,
  healthCheckService,
  databaseSeeder,
  authRepository,
  adminRepository,
  taxonomyRepository,
  contentRepository,
  viewEventRepository,
  downloadEventRepository,
  interactionRepository,
  commentRepository,
  contentRequestRepository,
  layoutRepository,
  announcementRepository,
  dailyStatRepository,
  userTopicAffinityRepository,
  filmRepository,
  bookRepository,
  gameRepository,
  collectionRepository,
  contentTranslationRepository,
  contentRevisionRepository,
  linkHealthRepository,
  studyRepository,
  gamePackageStorage,
  studioExclusiveGameCatalog,
  accountCleanupRepository,
  backupRepository,
  backupSnapshotProvider,
  survivalExportRepository,
  searchSynonymRepository,
  zeroResultRadarRepository,
  contentSubtitleRepository,
  contentRedirectRepository,
  pollRepository,
  playbackProgressRepository,
  otpChallengeStore,
  visualElementsRepository,
  downloadTokenProtector,
  s3StorageConfigStore,
  localFileStorage,
  s3FileStorage,
  fileStorage,
  agePreferenceStorage,
  cultureStorage,
  guestAffinityStorage,
  visitorIdStorage,
  announcementDismissStorage,
  passwordHasher,
  emailSender,
  smsSender,
  rateLimiter,
  searchNormalizer,
  authService,
  otpService,
  initialSuperAdminService,
  contentIntegrityService,
  permissionPolicyService,
  staffManagementService,
  userManagementService,
  settingsManagementService,
  officialChannelsService,
  extensionSettingsService,
  paymentGatewayAdapter,
  aiAssistantAdapter,
  audienceParticipationService,
  expertQaService,
  clubBackendAdapter,
  clubService,
  fileUploadService,
  taxonomyService,
  contentManagementService,
  contentCatalogService,
  contentDetailService,
  recommendationService,
  viewTrackerService,
  downloadService,
  interactionService,
  commentService,
  contentRequestService,
  personalizationService,
  filmPortalService,
  bookPortalService,
  gamePortalService,
  studioExclusiveGameService,
  collectionService,
  contentTranslationService,
  contentRevisionService,
  linkHealthService,
  studyToolsService,
  offlineReadingService,
  homePageService,
  layoutManagementService,
  announcementService,
  analyticsDashboardService,
  dailyStatAggregationService,
  advancedAnalyticsService,
  dailyStatsAggregationJob,
  backupService,
  backupScheduler,
  survivalExportService,
  survivalExportScheduler,
  profileService,
  searchSuggestionService,
  searchSynonymService,
  zeroResultRadarService,
  contentSubtitleService,
  redirectService,
  trashService,
  pollService,
  moderationDeskService,
  sitemapService,
  smartImportService,
  storyService,
  s3PresignedUrlService,
  storageMigrationService,
  playbackProgressService,
  offlineBundleService,
  otpAuthService,
  visualElementsService,
  recordStartupLogOnce,
  ensureInitializedAtStartup,
};
