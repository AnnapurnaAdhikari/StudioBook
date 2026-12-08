import { authenticate, serializeUser } from '../services/auth.service.js';

export async function login(req, res) {
  const result = await authenticate(req.body);
  res.json(result);
}

export async function me(req, res) {
  res.json({ user: serializeUser(req.user) });
}

// JWTs are stateless. Logging out means the client discards its token; the
// endpoint exists so the action is explicit and testable. A production system
// needing immediate server-side revocation would keep a token denylist or use
// short-lived tokens with refresh rotation.
export async function logout(req, res) {
  res.json({ message: 'Signed out' });
}
