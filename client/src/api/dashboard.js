import { api } from './client.js';

// One scoped dashboard payload for both roles. The server decides what an
// instructor may see; the browser never sends a user id.
export async function fetchDashboard() {
  const { data } = await api.get('/dashboard');
  return data;
}
