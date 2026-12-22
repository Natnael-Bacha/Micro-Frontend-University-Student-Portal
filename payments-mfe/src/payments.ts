import type { Currency } from './types';

export const COURSE_FEE_PER_CREDIT = 500;
export const DEFAULT_CURRENCY: Currency = 'ETB';

export const courseFee = (creditHours: number): number =>
  creditHours * COURSE_FEE_PER_CREDIT;

export const formatMoney = (amount: number, currency: string): string =>
  `${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;

export const formatDate = (value: string | null): string => {
  if (!value) {
    return '—';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
