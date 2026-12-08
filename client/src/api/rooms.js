import { api } from './client.js';

export async function fetchRooms() {
  const { data } = await api.get('/rooms');
  return data.rooms;
}

export async function createRoom(payload) {
  const { data } = await api.post('/rooms', payload);
  return data.room;
}
