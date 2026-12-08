import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';

const validClass = {
  title: 'Morning Ballet',
  description: 'A gentle classical ballet class for returning dancers.',
  discipline: 'Ballet',
  defaultDuration: 60,
  defaultCapacity: 12,
};

async function loginAs(email) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.token;
}

async function createClassAsStaff(payload = validClass) {
  const token = await loginAs('staff@test.local');
  const res = await request(app)
    .post('/api/classes')
    .set('Authorization', `Bearer ${token}`)
    .send(payload);
  expect(res.status).toBe(201);
  return res.body.class;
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

describe('class management', () => {
  it('lets staff create a class with all required fields', async () => {
    const created = await createClassAsStaff();

    expect(created).toMatchObject(validClass);
    expect(created.archived).toBe(false);
    expect(created.archivedAt).toBeNull();
    expect(created.sessionCount).toBe(0);
    expect(created.id).toEqual(expect.any(String));

    const stored = await prisma.class.findUnique({ where: { id: created.id } });
    expect(stored.title).toBe(validClass.title);
  });

  it('rejects invalid class payloads with 422', async () => {
    const token = await loginAs('staff@test.local');

    const cases = [
      { ...validClass, title: '   ' },
      { ...validClass, description: '' },
      { ...validClass, discipline: '' },
      { ...validClass, defaultDuration: 0 },
      { ...validClass, defaultDuration: 3.5 },
      { ...validClass, defaultCapacity: 0 },
      { ...validClass, archived: true },
    ];

    for (const payload of cases) {
      const res = await request(app)
        .post('/api/classes')
        .set('Authorization', `Bearer ${token}`)
        .send(payload);
      expect(res.status, JSON.stringify(payload)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(await prisma.class.count()).toBe(0);
  });

  it('rejects a missing description', async () => {
    const token = await loginAs('staff@test.local');
    const { description, ...withoutDescription } = validClass;

    const res = await request(app)
      .post('/api/classes')
      .set('Authorization', `Bearer ${token}`)
      .send(withoutDescription);

    expect(res.status).toBe(422);
    expect(res.body.error.details.some((d) => d.path === 'description')).toBe(true);
  });

  it('hides archived classes by default and exposes them through the filter', async () => {
    const archived = await createClassAsStaff({
      ...validClass,
      title: 'Retired Pilates',
      discipline: 'Pilates',
    });
    await createClassAsStaff({ ...validClass, title: 'Active Yoga', discipline: 'Yoga' });

    const token = await loginAs('staff@test.local');
    const archivedRes = await request(app)
      .post(`/api/classes/${archived.id}/archive`)
      .set('Authorization', `Bearer ${token}`);
    expect(archivedRes.status).toBe(200);

    const activeList = await request(app)
      .get('/api/classes')
      .set('Authorization', `Bearer ${token}`);
    expect(activeList.status).toBe(200);
    expect(activeList.body.classes.map((c) => c.title)).toEqual(['Active Yoga']);

    const archivedList = await request(app)
      .get('/api/classes?status=archived')
      .set('Authorization', `Bearer ${token}`);
    expect(archivedList.body.classes.map((c) => c.title)).toEqual(['Retired Pilates']);
    expect(archivedList.body.classes[0].archived).toBe(true);

    const allList = await request(app)
      .get('/api/classes?status=all')
      .set('Authorization', `Bearer ${token}`);
    expect(allList.body.classes).toHaveLength(2);
  });

  it('rejects an invalid status filter', async () => {
    const token = await loginAs('staff@test.local');
    const res = await request(app)
      .get('/api/classes?status=deleted')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(422);
    expect(res.body.error.details[0].path).toBe('status');
  });

  it('views a single class and returns 404 for an unknown id', async () => {
    const created = await createClassAsStaff();
    const token = await loginAs('staff@test.local');

    const found = await request(app)
      .get(`/api/classes/${created.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(found.status).toBe(200);
    expect(found.body.class.title).toBe(validClass.title);

    const missing = await request(app)
      .get('/api/classes/does-not-exist')
      .set('Authorization', `Bearer ${token}`);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('edits a class and validates partial updates', async () => {
    const created = await createClassAsStaff();
    const token = await loginAs('staff@test.local');

    const updated = await request(app)
      .patch(`/api/classes/${created.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Morning Ballet Advanced', defaultCapacity: 16 });

    expect(updated.status).toBe(200);
    expect(updated.body.class.title).toBe('Morning Ballet Advanced');
    expect(updated.body.class.defaultCapacity).toBe(16);
    expect(updated.body.class.description).toBe(validClass.description);

    const empty = await request(app)
      .patch(`/api/classes/${created.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(empty.status).toBe(422);

    const badCapacity = await request(app)
      .patch(`/api/classes/${created.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ defaultCapacity: -1 });
    expect(badCapacity.status).toBe(422);

    const missing = await request(app)
      .patch('/api/classes/does-not-exist')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Nope' });
    expect(missing.status).toBe(404);
  });

  it('archives and restores without touching sessions or bookings', async () => {
    const created = await createClassAsStaff();
    const token = await loginAs('staff@test.local');

    const instructor = await prisma.user.findUnique({
      where: { email: 'instructor@test.local' },
    });
    const room = await prisma.room.create({ data: { name: 'Studio A' } });
    const member = await prisma.member.create({
      data: {
        name: 'Booking Member',
        email: 'member@test.local',
        membershipExpiry: new Date('2030-01-01T00:00:00.000Z'),
      },
    });
    const session = await prisma.session.create({
      data: {
        classId: created.id,
        roomId: room.id,
        primaryInstructorId: instructor.id,
        date: new Date('2030-01-07T00:00:00.000Z'),
        startTime: '09:00',
        duration: 60,
        capacity: 12,
      },
    });
    const booking = await prisma.booking.create({
      data: {
        memberId: member.id,
        sessionId: session.id,
        status: 'BOOKED',
        activeSlot: 1,
      },
    });

    const archived = await request(app)
      .post(`/api/classes/${created.id}/archive`)
      .set('Authorization', `Bearer ${token}`);
    expect(archived.status).toBe(200);
    expect(archived.body.class.archived).toBe(true);
    expect(archived.body.class.archivedAt).not.toBeNull();
    expect(archived.body.class.sessionCount).toBe(1);

    expect(await prisma.session.count({ where: { classId: created.id } })).toBe(1);
    expect(await prisma.booking.count({ where: { id: booking.id } })).toBe(1);

    const restored = await request(app)
      .post(`/api/classes/${created.id}/restore`)
      .set('Authorization', `Bearer ${token}`);
    expect(restored.status).toBe(200);
    expect(restored.body.class.archived).toBe(false);
    expect(restored.body.class.archivedAt).toBeNull();
    expect(await prisma.session.count({ where: { classId: created.id } })).toBe(1);
  });

  it('rejects repeated archive and restore actions', async () => {
    const created = await createClassAsStaff();
    const token = await loginAs('staff@test.local');

    const restoreActive = await request(app)
      .post(`/api/classes/${created.id}/restore`)
      .set('Authorization', `Bearer ${token}`);
    expect(restoreActive.status).toBe(409);
    expect(restoreActive.body.error.code).toBe('NOT_ARCHIVED');

    await request(app)
      .post(`/api/classes/${created.id}/archive`)
      .set('Authorization', `Bearer ${token}`);

    const archiveAgain = await request(app)
      .post(`/api/classes/${created.id}/archive`)
      .set('Authorization', `Bearer ${token}`);
    expect(archiveAgain.status).toBe(409);
    expect(archiveAgain.body.error.code).toBe('ALREADY_ARCHIVED');

    const missingRestore = await request(app)
      .post('/api/classes/does-not-exist/restore')
      .set('Authorization', `Bearer ${token}`);
    expect(missingRestore.status).toBe(404);
  });
});

describe('class authorisation', () => {
  it('blocks instructors from every class endpoint', async () => {
    const created = await createClassAsStaff();
    const instructorToken = await loginAs('instructor@test.local');
    const auth = { Authorization: `Bearer ${instructorToken}` };

    const requests = [
      request(app).get('/api/classes').set(auth),
      request(app).get(`/api/classes/${created.id}`).set(auth),
      request(app).post('/api/classes').set(auth).send(validClass),
      request(app).patch(`/api/classes/${created.id}`).set(auth).send({ title: 'Hacked' }),
      request(app).post(`/api/classes/${created.id}/archive`).set(auth),
      request(app).post(`/api/classes/${created.id}/restore`).set(auth),
    ];

    for (const response of await Promise.all(requests)) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    const stored = await prisma.class.findUnique({ where: { id: created.id } });
    expect(stored.title).toBe(validClass.title);
    expect(stored.archived).toBe(false);
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/classes');
    expect(res.status).toBe(401);
  });
});
