import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from './AuthContext.jsx';
import { getErrorMessage } from '../api/client.js';
import {
  dismissMembershipAlert as dismissMembershipAlertRequest,
  fetchMembershipAlerts,
} from '../api/alerts.js';

const AlertsContext = createContext(null);

// Membership alerts are a staff surface. Instructors are not given the nav item
// and the API refuses them, so the provider simply holds an empty list for them.
export function AlertsProvider({ children }) {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [windowEnd, setWindowEnd] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (user?.role !== 'STAFF') {
      setAlerts([]);
      setWindowEnd(null);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await fetchMembershipAlerts();
      setAlerts(data.alerts);
      setWindowEnd(data.windowEnd);
    } catch (requestError) {
      setError(
        getErrorMessage(requestError, 'Unable to load membership alerts.'),
      );
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const dismiss = useCallback(
    async (memberId, expiryDate) => {
      const result = await dismissMembershipAlertRequest(memberId, expiryDate);
      await refresh();
      return result;
    },
    [refresh],
  );

  const value = useMemo(
    () => ({
      alerts,
      count: alerts.length,
      windowEnd,
      loading,
      error,
      refresh,
      dismiss,
    }),
    [alerts, windowEnd, loading, error, refresh, dismiss],
  );

  return (
    <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>
  );
}

export function useAlerts() {
  const context = useContext(AlertsContext);
  if (!context) throw new Error('useAlerts must be used within AlertsProvider');
  return context;
}
