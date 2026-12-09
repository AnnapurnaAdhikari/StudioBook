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

export async function generateRecurringSessions(payload) {
  const { data } = await api.post('/sessions/recurring', payload);
  return data;
}

// Downloads are authenticated, so a plain <a href> cannot be used: the token
// lives in localStorage and is attached by the Axios interceptor.
export async function fetchAttendanceCsv(sessionId) {
  const response = await api.get(`/sessions/${sessionId}/attendance.csv`, {
    responseType: 'blob',
  });
  const disposition = response.headers['content-disposition'] || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return {
    blob: response.data,
    filename: match?.[1] || `attendance-${sessionId}.csv`,
  };
}
