import { useTranslation } from 'react-i18next';
import { usageLevel } from '../../lib/billing';

type Props = {
  used: number | null;
  limit: number | null;
  unlimited: boolean;
  reserved?: number | null;
  /** Server-provided percent; when absent it is derived from used/limit for display only. */
  percent?: number | null;
};

const barTone = {
  ok: 'bg-primary',
  warning: 'bg-amber-500',
  critical: 'bg-orange-600',
  exhausted: 'bg-red-600',
  unknown: 'bg-gray-300',
};

export default function UsageMeter({ used, limit, unlimited, reserved, percent }: Props) {
  const { t } = useTranslation();
  if (unlimited) {
    return <div className="h-2 w-full rounded-full bg-emerald-100" aria-label={t('billing.usage.unlimited')} />;
  }
  const pct =
    percent ?? (used !== null && limit !== null && limit > 0 ? (used / limit) * 100 : limit === 0 && used !== null && used > 0 ? 100 : null);
  const level = usageLevel(pct);
  const width = pct === null ? 0 : Math.min(100, Math.max(0, pct));
  const reservedWidth =
    reserved && limit && limit > 0 ? Math.min(100 - width, Math.max(0, (reserved / limit) * 100)) : 0;
  return (
    <div
      className="flex h-2 w-full overflow-hidden rounded-full bg-gray-100"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct === null ? undefined : Math.round(width)}
    >
      <div className={`${barTone[level]} h-full`} style={{ width: `${width}%` }} />
      {reservedWidth > 0 ? <div className="h-full bg-gray-300" style={{ width: `${reservedWidth}%` }} /> : null}
    </div>
  );
}
