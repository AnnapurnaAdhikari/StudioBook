import {
  createMember,
  getMember,
  listMembers,
  updateMember,
} from '../services/member.service.js';

export async function index(req, res) {
  const members = await listMembers();
  res.json({ members });
}

export async function show(req, res) {
  const member = await getMember(req.params.id);
  res.json({ member });
}

export async function create(req, res) {
  const member = await createMember(req.body);
  res.status(201).json({ member });
}

export async function update(req, res) {
  const member = await updateMember(req.params.id, req.body);
  res.json({ member });
}
