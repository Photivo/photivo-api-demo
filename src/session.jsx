import { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { api } from './api.js';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [state, setState] = useState({
    status: 'loading',
    session: null,
    error: null,
  });

  const load = useCallback(async (signal) => {
    try {
      const session = await api('/api/session', { signal });

      if (signal?.aborted) {
        return;
      }

      setState({ status: 'ready', session, error: null });
    } catch (err) {
      if (signal?.aborted || err.name === 'AbortError') {
        return;
      }

      setState({ status: 'error', session: null, error: err });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const reload = useCallback(() => load(), [load]);

  return (
    <SessionContext.Provider value={{ ...state, reload }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const value = useContext(SessionContext);

  if (!value) {
    throw new Error('useSession must be used inside SessionProvider');
  }

  return value;
}
