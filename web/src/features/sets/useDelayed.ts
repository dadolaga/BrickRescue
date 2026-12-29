import { useEffect, useState } from 'react';

/** The value as it was some time ago: used to wait until someone stops typing. */
export function useDelayed(value: string, milliseconds: number) {
  const [delayed, setDelayed] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(value), milliseconds);
    return () => clearTimeout(timer);
  }, [value, milliseconds]);
  return delayed;
}
