import type { StationStatus } from '@chargeradar/shared';
import { Ban, CircleCheck, CircleHelp, CircleMinus, type LucideIcon } from 'lucide-react';
import { STATUS_LABEL } from '../utils/format';

// Every status has its own symbol as well as its colour, so it never depends on colour alone.
const ICON: Record<StationStatus, LucideIcon> = {
  available: CircleCheck,
  occupied: CircleMinus,
  outOfService: Ban,
  unknown: CircleHelp,
};

export const STATUS_TEXT_CLASS: Record<StationStatus, string> = {
  available: 'text-status-available',
  occupied: 'text-status-busy',
  outOfService: 'text-status-busy',
  unknown: 'text-status-unknown',
};

export function StatusIcon({
  status,
  className = 'size-5',
}: {
  status: StationStatus;
  className?: string;
}) {
  const Icon = ICON[status];
  return <Icon aria-hidden className={`${STATUS_TEXT_CLASS[status]} ${className}`} />;
}

export function StatusBadge({ status }: { status: StationStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${STATUS_TEXT_CLASS[status]}`}>
      <StatusIcon status={status} className="size-4" />
      {STATUS_LABEL[status]}
    </span>
  );
}
