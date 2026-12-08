import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

export function hashPassword(plain) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

// Used to spend roughly the same time hashing for unknown emails as for known
// ones, so login timing does not reveal whether an account exists.
export const DUMMY_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEe.7x0iopeA9VQhE0HkLwq3YwdOSpJwYb2';
