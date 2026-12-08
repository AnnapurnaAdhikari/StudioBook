import { api } from './client.js';

export async function fetchMembers() {
  const { data } = await api.get('/members');
  return data.members;
}

export async function createMember(payload) {
  const { data } = await api.post('/members', payload);
  return data.member;
}

export async function updateMember(id, payload) {
  const { data } = await api.patch(`/members/${id}`, payload);
  return data.member;
}
