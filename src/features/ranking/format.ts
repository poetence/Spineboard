import { formatNumber } from '@/i18n/format';

// Scores always show one decimal ("10.0", "8.5"), in the reader's locale.
export function formatScore(score: number): string {
  return formatNumber(score, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
