import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Users } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import MemberFormModal from '../components/members/MemberFormModal.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAlerts } from '../context/AlertsContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { fetchMembers } from '../api/members.js';
import { formatDate } from '../lib/format.js';
import { isMembershipExpired } from '../lib/schedule.js';

export default function MembersPage() {
  const { notify } = useToast();
  const { refresh: refreshAlerts } = useAlerts();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [memberToEdit, setMemberToEdit] = useState(null);

  const loadMembers = useCallback(async () => {
    setLoadError('');
    try {
      setMembers(await fetchMembers());
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load members.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  function openCreate() {
    setMemberToEdit(null);
    setFormOpen(true);
  }

  function openEdit(member) {
    setMemberToEdit(member);
    setFormOpen(true);
  }

  async function handleSaved(saved, wasEditing) {
    setFormOpen(false);
    notify.success(
      wasEditing ? `${saved.name} was updated.` : `${saved.name} was added as a member.`,
    );
    await loadMembers();
    // An expiry edit can add or remove an alert, so keep the navigation badge
    // in step without requiring a page reload.
    await refreshAlerts();
  }

  return (
    <div>
      <PageHeader
        title="Members"
        description="Everyone who can book classes. A membership is valid through its expiry date; past that, new bookings are refused."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New member
          </Button>
        }
      />

      <Card>
        {loading ? (
          <InlineLoader label="Loading members…" />
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">{loadError}</p>
            <Button variant="secondary" size="sm" onClick={loadMembers}>
              Try again
            </Button>
          </div>
        ) : members.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No members yet"
            description="Add members with their membership expiry date before booking them into sessions."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                New member
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Email</th>
                  <th>Membership expiry</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => {
                  const expired = isMembershipExpired(member);
                  return (
                    <tr key={member.id} className="transition hover:bg-stone-50/70">
                      <td className="font-medium text-ink-900">{member.name}</td>
                      <td className="text-ink-600">{member.email}</td>
                      <td className="text-ink-600">{formatDate(member.membershipExpiry)}</td>
                      <td>
                        {expired ? (
                          <Badge tone="red">Expired</Badge>
                        ) : (
                          <Badge tone="green">Active</Badge>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(member)}
                            title="Edit member"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <MemberFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
        memberToEdit={memberToEdit}
      />
    </div>
  );
}
