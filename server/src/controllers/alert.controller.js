import {
  dismissMembershipAlert,
  listMembershipAlerts,
} from '../services/alert.service.js';

export async function memberships(req, res) {
  const result = await listMembershipAlerts();
  res.json(result);
}

export async function dismissMembership(req, res) {
  const result = await dismissMembershipAlert(
    req.params.memberId,
    req.body,
    req.user,
  );
  res.json(result);
}
