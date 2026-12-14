import { useEffect, useRef } from 'react';

export function useRealtimeRefresh(refresh, enabled = true) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!enabled) return undefined;
    const stream = new EventSource('/api/events/stream', { withCredentials: true });
    stream.addEventListener('update', () => refreshRef.current?.());
    return () => stream.close();
  }, [enabled]);
}
