import { api } from './client.js';

export async function fetchUsers() {
  const { data } = await api.get('/users');
  return data.users;
}

export async function createUser(payload) {
  const { data } = await api.post('/users', payload);
  return data.user;
}
