import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Layers,
  Play,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCollectionActorKey,
  resolveCollectionContentHash,
  type PublicCollectionDetail,
  type PublicCollectionStep,
} from '../../core/services/collectionService';
import { useAuth } from '../auth/AuthContext';
import { SanitizedArticleBody } from '../components/players/SanitizedArticleBody';
import { Breadcrumb, Button, type BreadcrumbItem } from '../components/ui';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import { usePageMeta } from '../hooks/usePageMeta';
import { MainLayout } from '../layouts/MainLayout';
import type { ResourceKey } from '../resources/fa';
import { formatNumber } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import { NotFoundPage } from './NotFoundPage';

export interface CollectionDetailPageProps {
  currentRoute: string;
  slug: string;
}

export function CollectionDetailPage({
  currentRoute,
  slug,
}: CollectionDetailPageProps) {
  const { currentUser, siteTitle, isFilmsEnabled, isBooksEnabled, isAuthReady } =
    useAuth();
  const { effectiveAgeGroup, isAgeReady } = useAge();
  const { language, localeConfig } = useLocale();

  const [detail, setDetail] = useState<PublicCollectionDetail | null>(null);
  const [isNotFound, setIsNotFound] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [togglingContentId, setTogglingContentId] = useState<number | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const coverUrlRef = useRef<string | null>(null);

  usePageMeta({
    currentRoute,
    siteTitle,
    pageTitle: detail?.collection.title ?? t('meta.title.collections'),
    description: detail?.collection.summary ?? null,
  });

  const actorKey = useMemo(() => {
    const visitorId = appContainer.visitorIdStorage.getOrCreateVisitorId();
    return buildCollectionActorKey(currentUser?.id ?? null, visitorId);
  }, [currentUser?.id]);

  const loadDetail = useCallback(async () => {
    if (!isAgeReady || !isAuthReady) {
      return;
    }
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const res =
        await appContainer.collectionService.getPublicCollectionBySlugAsync(
          slug,
          effectiveAgeGroup,
          actorKey,
        );
      if (res.status === 'not_found') {
        setIsNotFound(true);
        setDetail(null);
      } else {
        setIsNotFound(false);
        setDetail(res.data);
      }
    } finally {
      setIsLoading(false);
    }
  }, [slug, effectiveAgeGroup, isAgeReady, isAuthReady, actorKey]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, language]);

  // Resolve cover image blob URL
  useEffect(() => {
    let active = true;
    const key = detail?.collection.coverImageKey ?? null;

    const loadCover = async () => {
      if (!key) {
        if (coverUrlRef.current) {
          URL.revokeObjectURL(coverUrlRef.current);
          coverUrlRef.current = null;
        }
        setCoverUrl(null);
        return;
      }
      try {
        const file = await appContainer.fileStorage.openReadAsync(key);
        if (!file || !active) {
          return;
        }
        const copy = new Uint8Array(file.bytes.byteLength);
        copy.set(file.bytes);
        const blob = new Blob([copy.buffer], {
          type: file.metadata.mimeType || 'image/jpeg',
        });
        const nextUrl = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(nextUrl);
          return;
        }
        if (coverUrlRef.current) {
          URL.revokeObjectURL(coverUrlRef.current);
        }
        coverUrlRef.current = nextUrl;
        setCoverUrl(nextUrl);
      } catch {
        setCoverUrl(null);
      }
    };

    void loadCover();

    return () => {
      active = false;
    };
  }, [detail?.collection.coverImageKey]);

  useEffect(() => {
    return () => {
      if (coverUrlRef.current) {
        URL.revokeObjectURL(coverUrlRef.current);
        coverUrlRef.current = null;
      }
    };
  }, []);

  const handleToggleStep = async (step: PublicCollectionStep) => {
    if (!detail || togglingContentId === step.content.id) {
      return;
    }
    setTogglingContentId(step.content.id);
    try {
      await appContainer.collectionService.toggleStepCompletedAsync(
        detail.collection.id,
        step.content.id,
        actorKey,
      );
      const refreshed =
        await appContainer.collectionService.getPublicCollectionBySlugAsync(
          slug,
          effectiveAgeGroup,
          actorKey,
        );
      if (refreshed.status === 'ok') {
        setDetail(refreshed.data);
      }
    } finally {
      setTogglingContentId(null);
    }
  };

  if (!isAgeReady || !isAuthReady || isLoading) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-10">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('collections.detail.loading')}
          </div>
        </div>
      </MainLayout>
    );
  }

  if (isNotFound || !detail) {
    return <NotFoundPage currentRoute={currentRoute} />;
  }

  const { collection, steps, sections, progress, totalEstimatedMinutes } = detail;
  const kindKey = `collections.kind.${collection.kind}` as ResourceKey;
  const ageLabel =
    detail.ageGroups.length > 0
      ? detail.ageGroups.map((ag) => ag.name).join('، ')
      : t('collections.portal.allAges');

  const breadcrumbItems: BreadcrumbItem[] = [
    { label: t('collections.detail.breadcrumbHome'), href: '#/' },
    { label: t('collections.detail.breadcrumbCollections'), href: '#/collections' },
    { label: collection.title },
  ];

  const primaryTargetStep =
    steps.find((s) => s.content.id === progress.nextRecommendedContentId) ??
    steps[0] ??
    null;

  const primaryCtaLabel =
    progress.totalCount > 0 && progress.completedCount >= progress.totalCount
      ? t('collections.detail.reviewCta')
      : progress.completedCount > 0
        ? t('collections.detail.continueCta')
        : t('collections.detail.startCta');

  const handlePrimaryCta = () => {
    if (!primaryTargetStep) {
      return;
    }
    const targetHash = resolveCollectionContentHash(primaryTargetStep.content, {
      isFilmsEnabled,
      isBooksEnabled,
    });
    navigateToHash(targetHash);
  };

  const ForwardArrow = localeConfig.dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
        <Breadcrumb
          items={breadcrumbItems}
          ariaLabel={t('collections.detail.breadcrumbCollections')}
        />

        {/* Collection Editorial Header */}
        <header className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden">
          {coverUrl && (
            <div className="aspect-[21/8] w-full bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)] overflow-hidden">
              <img
                src={coverUrl}
                alt={collection.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="p-5 sm:p-8 space-y-5">
            {/* Unboxed Metadata Row */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[var(--color-muted)] tabular-nums-strict">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-primary)]">
                <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(kindKey)}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t('collections.portal.stepsCount', {
                  count: formatNumber(steps.length),
                })}
              </span>
              {totalEstimatedMinutes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {t('collections.portal.durationMinutes', {
                        minutes: formatNumber(totalEstimatedMinutes),
                      })}
                    </span>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{ageLabel}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] leading-snug text-balance">
              {collection.title}
            </h1>

            {collection.summary && (
              <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed max-w-3xl">
                {collection.summary}
              </p>
            )}

            {collection.editorialIntro && (
              <div className="pt-3 border-t border-[var(--color-border)]">
                <SanitizedArticleBody html={collection.editorialIntro} />
              </div>
            )}

            {/* Progress Bar & Single Dominant Primary CTA */}
            {steps.length > 0 && (
              <div className="pt-4 border-t border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex-1 max-w-md space-y-2">
                  <div className="flex items-center justify-between text-xs sm:text-sm tabular-nums-strict">
                    <span className="font-medium text-[var(--color-text)]">
                      {t('collections.detail.progressLabel', {
                        completed: formatNumber(progress.completedCount),
                        total: formatNumber(progress.totalCount),
                      })}
                    </span>
                    <span className="font-semibold text-[var(--color-primary)]">
                      {t('collections.detail.progressPercent', {
                        percent: formatNumber(progress.percent),
                      })}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden"
                  >
                    <div
                      className="h-full bg-[var(--brand-primary)] transition-all duration-200 rounded-full"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="md"
                  onClick={handlePrimaryCta}
                  startIcon={<Play className="w-4 h-4" />}
                >
                  {primaryCtaLabel}
                </Button>
              </div>
            )}
          </div>
        </header>

        {/* Curriculum Timeline */}
        <section aria-labelledby="collection-curriculum-heading" className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="collection-curriculum-heading"
              className="text-lg sm:text-xl font-bold text-[var(--color-text)]"
            >
              {t('collections.detail.curriculumTitle')}
            </h2>
            <a
              href="#/collections"
              className="text-xs sm:text-sm font-medium text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
            >
              {t('collections.detail.backToPortal')}
            </a>
          </div>

          {steps.length === 0 ? (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center space-y-2.5">
              <p className="text-base font-semibold text-[var(--color-text)]">
                {t('collections.detail.emptyStepsTitle')}
              </p>
              <p className="text-sm text-[var(--color-muted)] max-w-md mx-auto">
                {t('collections.detail.emptyStepsBody')}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {sections.map((section, sectionIdx) => (
                <div
                  key={`${section.sectionTitle ?? 'ungrouped'}-${sectionIdx}`}
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden"
                >
                  {(section.sectionTitle || sections.length > 1) && (
                    <div className="px-5 py-3.5 bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] flex items-center justify-between gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                        {section.sectionTitle ??
                          t('collections.detail.ungroupedSection')}
                      </h3>
                      <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                        {t('collections.portal.stepsCount', {
                          count: formatNumber(section.steps.length),
                        })}
                      </span>
                    </div>
                  )}

                  <ol className="divide-y divide-[var(--color-border)]">
                    {section.steps.map((step) => {
                      const stepHref = resolveCollectionContentHash(step.content, {
                        isFilmsEnabled,
                        isBooksEnabled,
                      });
                      const formatKey =
                        `content.format.${step.content.format}` as ResourceKey;
                      const isBusy = togglingContentId === step.content.id;

                      return (
                        <li
                          key={step.item.id}
                          className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start gap-3.5 sm:gap-4 hover:bg-[var(--color-surface-alt)]/50 transition-colors"
                        >
                          {/* Completion Toggle Button (>= 40px touch target) */}
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-pressed={step.isCompleted}
                            aria-label={
                              step.isCompleted
                                ? t('collections.detail.unmarkCompleteAria')
                                : t('collections.detail.markCompleteAria')
                            }
                            onClick={() => void handleToggleStep(step)}
                            className={`shrink-0 w-10 h-10 rounded-full border inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                              step.isCompleted
                                ? 'bg-[var(--color-success-bg)] border-[var(--color-success-border)] text-[var(--color-success-text)]'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]'
                            }`}
                          >
                            {step.isCompleted ? (
                              <Check className="w-5 h-5" aria-hidden="true" />
                            ) : (
                              <span className="text-xs font-bold tabular-nums-strict">
                                {formatNumber(step.stepNumber)}
                              </span>
                            )}
                          </button>

                          {/* Step Details */}
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
                              <span className="font-medium text-[var(--color-text)]">
                                {t('collections.detail.stepNumber', {
                                  number: formatNumber(step.stepNumber),
                                })}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full font-semibold bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
                                {t(formatKey)}
                              </span>
                              {typeof step.content.readWatchMinutes === 'number' &&
                                step.content.readWatchMinutes > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {t('collections.portal.durationMinutes', {
                                        minutes: formatNumber(
                                          step.content.readWatchMinutes,
                                        ),
                                      })}
                                    </span>
                                  </>
                                )}
                              {step.isCompleted && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-[var(--color-success-text)]">
                                    {t('collections.detail.completedLabel')}
                                  </span>
                                </>
                              )}
                              {step.isLastVisited && !step.isCompleted && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-[var(--color-primary)]">
                                    {t('collections.detail.lastVisited')}
                                  </span>
                                </>
                              )}
                            </div>

                            <h4 className="text-base font-bold text-[var(--color-text)] leading-snug">
                              <a
                                href={stepHref}
                                className="hover:text-[var(--color-primary)] transition-colors"
                              >
                                {step.content.title}
                              </a>
                            </h4>

                            {step.item.stepNote && (
                              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                                {step.item.stepNote}
                              </p>
                            )}
                          </div>

                          {/* Open Step Action */}
                          <div className="shrink-0 flex items-center sm:self-center">
                            <a
                              href={stepHref}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] hover:border-[var(--brand-primary)] transition-colors whitespace-nowrap"
                            >
                              <span>{t('collections.detail.openStep')}</span>
                              <ForwardArrow className="w-4 h-4 shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </MainLayout>
  );
}

export default CollectionDetailPage;
