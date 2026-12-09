import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, RefreshCw, ShieldCheck, UsersRound } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import { useAlerts } from '../context/AlertsContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { formatDate } from '../lib/format.js';

function expirySentence(daysUntilExpiry) {
  if (daysUntilExpiry < 0) {
    const days = Math.abs(daysUntilExpiry);
    return `Expired ${days} ${days === 1 ? 'day' : 'days'} ago`;
  }
  if (daysUntilExpiry === 0) return 'Expires today';
  if (daysUntilExpiry === 1) return 'Expires tomorrow';
  return `Expires in ${daysUntilExpiry} days`;
}

export default function AlertsPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { alerts, windowEnd, loading, error, refresh, dismiss } = useAlerts();
  const [dismissingId, setDismissingId] = useState(null);

  async function handleDismiss(alert) {
    setDismissingId(alert.id);
    try {
      // The API returns an ISO timestamp; the dismissal endpoint expects the
      // date-only value that describes the membership expiry.
      await dismiss(alert.id, alert.membershipExpiry.slice(0, 10));
      notify.success(`Membership alert dismissed for ${alert.name}.`);
    } catch (dismissError) {
      notify.error(
        getErrorMessage(dismissError, 'Unable to dismiss the membership alert.'),
      );
      // A 409 means the expiry changed while the page was open; reload so the
      // staff member acts on the current date rather than the stale one.
      await refresh();
    } finally {
      setDismissingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Membership alerts"
        description={
          windowEnd
            ? `Memberships that have expired or expire by ${formatDate(windowEnd)}. A dismissal is tied to the expiry date it was shown for.`
            : 'Memberships that have expired or expire within the next seven days.'
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => refresh()}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button onClick={() => navigate('/members')}>
              <UsersRound className="h-4 w-4" />
              Manage members
            </Button>
          </>
        }
      />

      <Card>
        {loading && alerts.length === 0 ? (
          <InlineLoader label="Loading membership alerts…" />
        ) : error ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => refresh()}>
              Try again
            </Button>
          </div>
        ) : alerts.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title="No membership alerts"
            description="Nobody is expired or inside the seven-day window right now. New alerts appear here automatically as expiry dates approach."
            action={
              <Button variant="secondary" onClick={() => navigate('/members')}>
                <UsersRound className="h-4 w-4" />
                Manage members
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Membership expiry</th>
                  <th>Alert</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={alert.id} className="transition hover:bg-stone-50/70">
                    <td>
                      <p className="font-medium text-ink-900">{alert.name}</p>
                      <p className="text-xs text-ink-500">{alert.email}</p>
                    </td>
                    <td>
                      <p className="text-ink-700">
                        {formatDate(alert.membershipExpiry)}
                      </p>
                      <p className="text-xs text-ink-500">
                        {expirySentence(alert.daysUntilExpiry)}
                      </p>
                    </td>
                    <td>
                      {alert.status === 'EXPIRED' ? (
                        <Badge tone="red">Expired</Badge>
                      ) : (
                        <Badge tone="amber">Expiring</Badge>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={dismissingId === alert.id}
                          onClick={() => handleDismiss(alert)}
                          title={`Dismiss the alert for ${alert.name}`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Dismiss
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-4 max-w-3xl text-xs leading-5 text-ink-500">
        Dismissing hides this alert for the expiry date shown. If staff set a new
        expiry date and that date later falls within seven days again, the alert
        returns. Expired memberships keep an active alert until they are dismissed
        or the member&apos;s expiry date changes.
      </p>
    </div>
  );
}
