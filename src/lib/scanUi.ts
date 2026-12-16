import { t } from '@/i18n';

/** Shared scan result labels (kept pure for unit testing when i18n defaults to English). */
export function matchStatusLabel(status?: string) {
  switch (status) {
    case 'exact':
      return t('match.exact');
    case 'possible':
      return t('match.possible');
    case 'pending_review':
      return t('match.pending_review');
    case 'unidentified':
      return t('match.unidentified');
    case 'failed':
      return t('match.failed');
    default:
      return t('match.default');
  }
}
