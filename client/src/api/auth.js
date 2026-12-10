import { api } from './client.js';

export const googleSignInUrl = `${api.defaults.baseURL}/auth/google`;

export async function loginRequest(email, password) {
  const { data } = await api.post('/auth/login', { email, password });
  return data;
}

export async function registerRequest({ name, email, password }) {
  const { data } = await api.post('/auth/register', { name, email, password });
  return data;
}

export async function fetchAuthProviders() {
  const { data } = await api.get('/auth/providers');
  return data;
}

export async function fetchMe() {
  const { data } = await api.get('/auth/me');
  return data.user;
}

export async function logoutRequest() {
  await api.post('/auth/logout');
}
