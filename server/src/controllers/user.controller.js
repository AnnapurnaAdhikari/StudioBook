import { listUsers, createUser } from '../services/user.service.js';

export async function index(req, res) {
  const users = await listUsers();
  res.json({ users });
}

export async function create(req, res) {
  const user = await createUser(req.body);
  res.status(201).json({ user });
}
