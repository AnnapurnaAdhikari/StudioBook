import { api } from './client.js';

export async function fetchSessions(filters = {}) {
  const { data } = await api.get('/sessions', { params: filters });
  return data.sessions;
}

export async function fetchMySessions() {
  const { data } = await api.get('/sessions/mine');
  return data.sessions;
}

export async function addCoInstructor(sessionId, instructorId) {
  const { data } = await api.post(`/sessions/${sessionId}/co-instructors`, {
    instructorId,
  });
  return data.session;
}

export async function removeCoInstructor(sessionId, instructorId) {
  const { data } = await api.delete(
    `/sessions/${sessionId}/co-instructors/${instructorId}`,
  );
  return data.session;
}

export async function fetchSession(id) {
  const { data } = await api.get(`/sessions/${id}`);
  return data.session;
}

export async function createSession(payload) {
  const { data } = await api.post('/sessions', payload);
  return data.session;
}

export async function updateSession(id, payload) {
  const { data } = await api.patch(`/sessions/${id}`, payload);
  return data.session;
}

export async function deleteSession(id) {
  const { data } = await api.delete(`/sessions/${id}`);
  return data;
}
