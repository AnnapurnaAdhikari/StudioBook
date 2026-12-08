import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const ISSUER = 'studio-booking';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    issuer: ISSUER,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { issuer: ISSUER });
}
