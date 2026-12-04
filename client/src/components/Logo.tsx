import { Link } from 'react-router';

export function Logo() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2 rounded-md font-semibold tracking-tight text-ink"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-7">
        <circle cx="12" cy="12" r="10.5" fill="none" stroke="var(--color-line)" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="6" fill="none" stroke="var(--color-petrol)" strokeWidth="1.5" />
        <path d="M13.2 6.8 9.8 12.6h2.6l-1.2 4.6 3.6-6h-2.7z" fill="var(--color-petrol)" />
      </svg>
      <span className="text-lg">ChargeRadar</span>
    </Link>
  );
}
