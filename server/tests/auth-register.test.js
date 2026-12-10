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
    name: 'Existing Staff',
    email: 'taken@test.local',
    password: PASSWORD,
    role: 'STAFF',
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/auth/register', () => {
  it('creates an instructor account and returns a usable token', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'New Teacher',
      email: 'new.teacher@test.local',
      password: PASSWORD,
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      name: 'New Teacher',
      email: 'new.teacher@test.local',
      role: 'INSTRUCTOR',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('new.teacher@test.local');
  });

  it('stores a bcrypt hash that the new account can log in with', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Login Later',
      email: 'login.later@test.local',
      password: PASSWORD,
    });

    const stored = await prisma.user.findUnique({
      where: { email: 'login.later@test.local' },
    });
    expect(stored.passwordHash).not.toBe(PASSWORD);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login.later@test.local', password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('INSTRUCTOR');
  });

  it('normalises email whitespace and casing', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '  Spaced Name  ',
      email: '  Mixed.Case@Test.Local ',
      password: PASSWORD,
    });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('mixed.case@test.local');
    expect(res.body.user.name).toBe('Spaced Name');
  });

  it('never grants the staff role from a public form', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@test.local',
      password: PASSWORD,
      role: 'STAFF',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('INSTRUCTOR');

    const stored = await prisma.user.findUnique({
      where: { email: 'sneaky@test.local' },
    });
    expect(stored.role).toBe('INSTRUCTOR');
  });

  it('rejects an email that already exists', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Someone Else',
      email: 'TAKEN@test.local',
      password: PASSWORD,
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('rejects a short password with a field-level message', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Short Pass',
      email: 'short@test.local',
      password: 'short',
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'password',
          message: 'Password must be at least 8 characters',
        }),
      ]),
    );
  });

  it('rejects a missing name, invalid email and empty password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '   ',
      email: 'not-an-email',
      password: '',
    });

    expect(res.status).toBe(422);
    const paths = res.body.error.details.map((detail) => detail.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });
});

describe('GET /api/auth/providers', () => {
  it('reports registration as available and Google as unconfigured by default', async () => {
    const res = await request(app).get('/api/auth/providers');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ google: false, registration: true });
  });
});
