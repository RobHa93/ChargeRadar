import type { StationSummary } from '@chargeradar/shared';
import { Skeleton } from '../../components/Skeleton';
import { StationListItem } from './StationListItem';

export function StationList({
  stations,
  onSelect,
}: {
  stations: StationSummary[];
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="divide-y divide-line" aria-label="Ladestationen">
      {stations.map((station) => (
        <StationListItem key={station.id} station={station} onSelect={onSelect} />
      ))}
    </ul>
  );
}

export function StationListSkeleton() {
  return (
    <ul className="divide-y divide-line" aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index} className="grid grid-cols-[auto_1fr_auto] gap-x-3 px-5 py-4">
          <Skeleton className="size-5 rounded-full" />
          <span className="space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="mt-3 h-3 w-2/3" />
          </span>
          <Skeleton className="h-3 w-10" />
        </li>
      ))}
    </ul>
  );
}
