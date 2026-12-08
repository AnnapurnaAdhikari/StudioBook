import { listRooms, createRoom } from '../services/room.service.js';

export async function index(req, res) {
  const rooms = await listRooms();
  res.json({ rooms });
}

export async function create(req, res) {
  const room = await createRoom(req.body);
  res.status(201).json({ room });
}
