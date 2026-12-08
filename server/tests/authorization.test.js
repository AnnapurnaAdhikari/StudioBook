import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';

async function loginAs(email, password = PASSWORD) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.token;
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await resetDatabase();
  await createUserDirect({
    name: 'Staff Member',
    email: 'staff@test.local',
    password: PASSWORD,
    role: 'STAFF',
  });
  await createUserDirect({
    name: 'Instructor Person',
    email: 'instructor@test.local',
    password: PASSWORD,
    role: 'INSTRUCTOR',
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('staff-only account endpoints', () => {
  it('lets staff list accounts without exposing password hashes', async () => {
    const token = await loginAs('staff@test.local');
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(2);
    expect(res.body.users[0].passwordHash).toBeUndefined();
    expect(res.body.users.map((u) => u.role).sort()).toEqual(['INSTRUCTOR', 'STAFF']);
  });

  it('blocks an instructor from listing accounts even with a valid token', async () => {
    const token = await loginAs('instructor@test.local');
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks an instructor from creating accounts', async () => {
    const token = await loginAs('instructor@test.local');
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Sneaky Admin',
        email: 'sneaky@test.local',
        password: 'Password123!',
        role: 'STAFF',
      });

    expect(res.status).toBe(403);
    expect(await prisma.user.count({ where: { email: 'sneaky@test.local' } })).toBe(0);
  });

  it('lets staff create an instructor with a hashed password', async () => {
    const token = await loginAs('staff@test.local');
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'New Instructor',
        email: 'new.instructor@test.local',
        password: 'StrongPassword9!',
        role: 'INSTRUCTOR',
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('INSTRUCTOR');

    const stored = await prisma.user.findUnique({
      where: { email: 'new.instructor@test.local' },
    });
    expect(stored.passwordHash).not.toBe('StrongPassword9!');
    expect(await bcrypt.compare('StrongPassword9!', stored.passwordHash)).toBe(true);
  });

  it('rejects a duplicate email with 409', async () => {
    const token = await loginAs('staff@test.local');
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Duplicate',
        email: 'instructor@test.local',
        password: 'Password123!',
        role: 'INSTRUCTOR',
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('rejects an unknown role and a short password with 422', async () => {
    const token = await loginAs('staff@test.local');

    const badRole = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Escalation Attempt',
        email: 'admin@test.local',
        password: 'Password123!',
        role: 'ADMIN',
      });
    expect(badRole.status).toBe(422);

    const shortPassword = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Short Password',
        email: 'short@test.local',
        password: 'short',
        role: 'INSTRUCTOR',
      });
    expect(shortPassword.status).toBe(422);
  });

  it('uses the current database role, not a stale claim inside the token', async () => {
    const instructorToken = await loginAs('instructor@test.local');

    const before = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${instructorToken}`);
    expect(before.status).toBe(403);

    await prisma.user.update({
      where: { email: 'instructor@test.local' },
      data: { role: 'STAFF' },
    });

    const after = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${instructorToken}`);
    expect(after.status).toBe(200);
  });
});
