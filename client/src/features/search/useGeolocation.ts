import { useCallback, useState } from 'react';
import type { Coordinates } from '@chargeradar/shared';

const MESSAGES: Record<number, string> = {
  1: 'Der Standortzugriff wurde nicht erlaubt. Gib stattdessen eine PLZ oder einen Ort ein.',
  2: 'Der Standort konnte nicht bestimmt werden. Gib stattdessen eine PLZ oder einen Ort ein.',
  3: 'Die Standortbestimmung hat zu lange gedauert. Versuche es nochmals.',
};

export function useGeolocation() {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(
    () =>
      new Promise<Coordinates | null>((resolve) => {
        if (!('geolocation' in navigator)) {
          setError('Dein Browser kann den Standort nicht bestimmen.');
          resolve(null);
          return;
        }
        setLocating(true);
        setError(null);
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            setLocating(false);
            resolve({ lat: coords.latitude, lng: coords.longitude });
          },
          (failure) => {
            setLocating(false);
            setError(MESSAGES[failure.code] ?? MESSAGES[2] ?? null);
            resolve(null);
          },
          { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
        );
      }),
    [],
  );

  return { locate, locating, error };
}
