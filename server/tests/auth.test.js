import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';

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

describe('POST /api/auth/login', () => {
  it('signs in a staff account and returns a usable JWT', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@test.local', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      email: 'staff@test.local',
      role: 'STAFF',
      name: 'Staff Member',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);

    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('staff@test.local');
  });

  it('signs in an instructor account', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'instructor@test.local', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('INSTRUCTOR');
  });

  it('normalises email casing and whitespace', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: '  STAFF@Test.Local ', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('staff@test.local');
  });

  it('rejects a wrong password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@test.local', password: 'WrongPassword1!' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects an unknown email with the same generic message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  it('rejects malformed input with 422 and field details', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });
});

describe('protected session endpoints', () => {
  it('rejects /api/auth/me without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a tampered token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.real.token');
    expect(res.status).toBe(401);
  });

  it('rejects a token whose user no longer exists', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'instructor@test.local', password: PASSWORD });

    await prisma.user.delete({ where: { email: 'instructor@test.local' } });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);

    expect(res.status).toBe(401);
  });

  it('logs out explicitly', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@test.local', password: PASSWORD });

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${login.body.token}`);

    expect(res.status).toBe(200);
  });
});
