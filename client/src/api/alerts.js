import { api } from './client.js';

export async function fetchMembershipAlerts() {
  const { data } = await api.get('/alerts/memberships');
  return data;
}

// The expiry date is sent so the server can refuse a dismissal that is based on
// a value the staff member never saw.
export async function dismissMembershipAlert(memberId, expiryDate) {
  const { data } = await api.post(`/alerts/memberships/${memberId}/dismiss`, {
    expiryDate,
  });
  return data;
}
