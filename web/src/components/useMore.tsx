import { useEffect, useRef, useState } from 'react';

const step = 120;

/**
 * Draws a long list a part at a time, the next one before the end is reached. `filters` tells when the list is another one,
 * to start again from the top. `more` goes after the list.
 */
export function useMore<T>(items: T[], filters: string) {
  const [drawn, setDrawn] = useState({ filters, limit: step });
  const limit = drawn.filters === filters ? drawn.limit : step;
  const end = useRef<HTMLDivElement>(null);
  const hasMore = items.length > limit;
  useEffect(() => {
    if (!hasMore) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting) setDrawn({ filters, limit: limit + step });
    }, { rootMargin: '1500px' });
    observer.observe(end.current!);
    return () => observer.disconnect();
  }, [hasMore, filters, limit]);
  return { visible: hasMore ? items.slice(0, limit) : items, more: hasMore && <div ref={end} className="loading">Carico…</div> };
}
