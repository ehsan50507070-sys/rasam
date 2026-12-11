import { MessageSquarePlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  MAX_OPEN_CONTENT_REQUESTS,
  type UserContentRequestView,
} from '../../../../core/services/contentRequestService';
import { UserRequestsList } from '../../../components/UserRequestsList';
import { Button, Tag } from '../../../components/ui';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { navigateToHash } from '../../../router/HashRouter';
import { appContainer } from '../../../services/appContainer';
import type { ProfileTabUserProps } from './types';

export function ProfileRequestsTab({ currentUser }: ProfileTabUserProps) {
  const [userRequests, setUserRequests] = useState<UserContentRequestView[]>([]);
  const [openRequestsCount, setOpenRequestsCount] = useState<number>(0);
  const [maxOpenRequests, setMaxOpenRequests] = useState<number>(
    MAX_OPEN_CONTENT_REQUESTS,
  );
  const [isLoadingRequests, setIsLoadingRequests] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const loadRequests = async () => {
      setIsLoadingRequests(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const res =
          await appContainer.contentRequestService.listUserContentRequestsAsync(
            currentUser,
            currentUser.id,
          );
        if (active && res.ok && res.items) {
          setUserRequests(res.items);
          setOpenRequestsCount(res.openCount ?? 0);
          setMaxOpenRequests(res.maxOpen ?? MAX_OPEN_CONTENT_REQUESTS);
        }
      } finally {
        if (active) {
          setIsLoadingRequests(false);
        }
      }
    };

    void loadRequests();
    return () => {
      active = false;
    };
  }, [currentUser]);

  return (
    <section className="space-y-5">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <MessageSquarePlus
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
              {t('profile.requests.title')}
            </h2>
            <Tag
              label={t('profile.requests.openQuotaBadge', {
                open: toPersianDigits(openRequestsCount),
                max: toPersianDigits(maxOpenRequests),
              })}
              variant={
                openRequestsCount >= maxOpenRequests ? 'warning' : 'primary'
              }
            />
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-2xl">
            {t('profile.requests.subtitle')}
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          startIcon={<MessageSquarePlus className="w-4 h-4" />}
          onClick={() => navigateToHash('/requests')}
        >
          {t('profile.requests.newRequestButton')}
        </Button>
      </div>

      <UserRequestsList items={userRequests} isLoading={isLoadingRequests} />
    </section>
  );
}

export default ProfileRequestsTab;
