import { getDashboard } from '../services/dashboard.service.js';

export async function show(req, res) {
  const dashboard = await getDashboard(req.user);
  res.json(dashboard);
}
