import { api } from './client.js';

export async function fetchClasses(status = 'active') {
  const { data } = await api.get('/classes', { params: { status } });
  return data.classes;
}

export async function fetchClass(id) {
  const { data } = await api.get(`/classes/${id}`);
  return data.class;
}

export async function createClass(payload) {
  const { data } = await api.post('/classes', payload);
  return data.class;
}

export async function updateClass(id, payload) {
  const { data } = await api.patch(`/classes/${id}`, payload);
  return data.class;
}

export async function archiveClass(id) {
  const { data } = await api.post(`/classes/${id}/archive`);
  return data.class;
}

export async function restoreClass(id) {
  const { data } = await api.post(`/classes/${id}/restore`);
  return data.class;
}
