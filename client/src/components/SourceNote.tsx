/** Attribution required by the data providers (docs/API-RESEARCH.md, chapter 8). */
export function SourceNote({ className = '' }: { className?: string }) {
  const link = 'underline decoration-line underline-offset-2 hover:text-ink';
  return (
    <p className={`text-xs leading-relaxed text-ink-muted ${className}`}>
      Daten:{' '}
      <a
        className={link}
        href="https://opendata.swiss/de/dataset/ladestationen-fuer-elektroautos"
        target="_blank"
        rel="noopener noreferrer"
      >
        Bundesamt für Energie BFE, ich-tanke-strom.ch
      </a>
      . Karte und Ortssuche:{' '}
      <a
        className={link}
        href="https://www.swisstopo.admin.ch/"
        target="_blank"
        rel="noopener noreferrer"
      >
        swisstopo
      </a>
      . Preise sind Angaben der Betreiber, ohne Gewähr.
    </p>
  );
}
