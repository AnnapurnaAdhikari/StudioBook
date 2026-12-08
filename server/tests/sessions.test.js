import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';

const classFixture = {
  title: 'Morning Ballet',
  description: 'Classical technique for returning dancers.',
  discipline: 'Ballet',
  defaultDuration: 60,
  defaultCapacity: 12,
};

let staff;
let instructor;
let otherInstructor;
let classRow;
let room;
let otherRoom;
let staffToken;
let instructorToken;

async function login(email) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.token;
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await resetDatabase();

  staff = await createUserDirect({
    name: 'Staff Member',
    email: 'staff@test.local',
    password: PASSWORD,
    role: 'STAFF',
  });
  instructor = await createUserDirect({
    name: 'Marcus Lee',
    email: 'marcus@test.local',
    password: PASSWORD,
    role: 'INSTRUCTOR',
  });
  otherInstructor = await createUserDirect({
    name: 'Priya Nair',
    email: 'priya@test.local',
    password: PASSWORD,
    role: 'INSTRUCTOR',
  });
  classRow = await prisma.class.create({ data: classFixture });
  room = await prisma.room.create({ data: { name: 'Studio A' } });
  otherRoom = await prisma.room.create({ data: { name: 'Studio B' } });

  staffToken = await login('staff@test.local');
  instructorToken = await login('marcus@test.local');
});

afterAll(async () => {
  await prisma.$disconnect();
});

function sessionPayload(overrides = {}) {
  return {
    classId: classRow.id,
    date: '2030-01-07',
    startTime: '09:00',
    primaryInstructorId: instructor.id,
    roomId: room.id,
    ...overrides,
  };
}

async function createSession(payload = sessionPayload()) {
  return request(app)
    .post('/api/sessions')
    .set(auth(staffToken))
    .send(payload);
}

describe('rooms', () => {
  it('lets staff list and create rooms', async () => {
    const before = await request(app).get('/api/rooms').set(auth(staffToken));
    expect(before.status).toBe(200);
    expect(before.body.rooms.map((r) => r.name)).toEqual(['Studio A', 'Studio B']);

    const created = await request(app)
      .post('/api/rooms')
      .set(auth(staffToken))
      .send({ name: 'Studio C' });
    expect(created.status).toBe(201);
    expect(created.body.room.name).toBe('Studio C');

    const duplicate = await request(app)
      .post('/api/rooms')
      .set(auth(staffToken))
      .send({ name: 'Studio C' });
    expect(duplicate.status).toBe(409);

    const invalid = await request(app)
      .post('/api/rooms')
      .set(auth(staffToken))
      .send({ name: '   ' });
    expect(invalid.status).toBe(422);
  });

  it('blocks instructors from rooms', async () => {
    const list = await request(app).get('/api/rooms').set(auth(instructorToken));
    expect(list.status).toBe(403);

    const create = await request(app)
      .post('/api/rooms')
      .set(auth(instructorToken))
      .send({ name: 'Hacked Room' });
    expect(create.status).toBe(403);
  });
});

describe('session creation', () => {
  it('creates a session with explicit values', async () => {
    const res = await createSession(
      sessionPayload({ duration: 75, capacity: 8 }),
    );

    expect(res.status).toBe(201);
    expect(res.body.session).toMatchObject({
      classId: classRow.id,
      roomId: room.id,
      primaryInstructorId: instructor.id,
      startTime: '09:00',
      duration: 75,
      capacity: 8,
      bookedCount: 0,
      bookingCount: 0,
    });
    expect(res.body.session.room.name).toBe('Studio A');
    expect(res.body.session.primaryInstructor.name).toBe('Marcus Lee');
    expect(res.body.session.class.title).toBe('Morning Ballet');
    expect(res.body.session.date).toBe('2030-01-07T00:00:00.000Z');
  });

  it('falls back to the class defaults when duration and capacity are omitted', async () => {
    const res = await createSession(sessionPayload());
    expect(res.status).toBe(201);
    expect(res.body.session.duration).toBe(classFixture.defaultDuration);
    expect(res.body.session.capacity).toBe(classFixture.defaultCapacity);
  });

  it('rejects invalid session payloads', async () => {
    const validationCases = [
      { ...sessionPayload(), date: '2030-02-30' },
      { ...sessionPayload(), date: 'tomorrow' },
      { ...sessionPayload(), startTime: '25:10' },
      { ...sessionPayload(), startTime: '9:00' },
      { ...sessionPayload(), duration: 0 },
      { ...sessionPayload(), capacity: 0 },
      { ...sessionPayload(), extra: true },
      { ...sessionPayload(), date: undefined },
    ];

    for (const payload of validationCases) {
      const res = await createSession(payload);
      expect(res.status, JSON.stringify(payload)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const staffInstructor = await createSession(
      sessionPayload({ primaryInstructorId: staff.id }),
    );
    expect(staffInstructor.status).toBe(422);
    expect(staffInstructor.body.error.code).toBe('INVALID_INSTRUCTOR');

    const badRoom = await createSession(sessionPayload({ roomId: 'missing-room' }));
    expect(badRoom.status).toBe(422);
    expect(badRoom.body.error.code).toBe('INVALID_ROOM');

    const badClass = await createSession(
      sessionPayload({ classId: 'missing-class' }),
    );
    expect(badClass.status).toBe(404);

    expect(await prisma.session.count()).toBe(0);
  });

  it('rejects a session that crosses midnight', async () => {
    const res = await createSession(
      sessionPayload({ startTime: '23:30', duration: 60 }),
    );

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_TIME_RANGE');
  });

  it('rejects scheduling inside an archived class', async () => {
    await prisma.class.update({
      where: { id: classRow.id },
      data: { archived: true, archivedAt: new Date() },
    });

    const res = await createSession();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CLASS_ARCHIVED');
    expect(await prisma.session.count()).toBe(0);
  });

  it('detects overlapping room and instructor bookings but allows touching times', async () => {
    const first = await createSession(
      sessionPayload({ startTime: '09:00', duration: 60 }),
    );
    expect(first.status).toBe(201);

    const roomClash = await createSession(
      sessionPayload({
        startTime: '09:30',
        duration: 30,
        primaryInstructorId: otherInstructor.id,
      }),
    );
    expect(roomClash.status).toBe(409);
    expect(roomClash.body.error.code).toBe('SCHEDULE_CONFLICT');
    expect(roomClash.body.error.details.conflicts.some((c) => c.type === 'ROOM')).toBe(
      true,
    );

    const instructorClash = await createSession(
      sessionPayload({ startTime: '09:30', roomId: otherRoom.id }),
    );
    expect(instructorClash.status).toBe(409);
    expect(
      instructorClash.body.error.details.conflicts.some((c) => c.type === 'INSTRUCTOR'),
    ).toBe(true);

    const touching = await createSession(
      sessionPayload({
        startTime: '10:00',
        primaryInstructorId: otherInstructor.id,
        roomId: room.id,
      }),
    );
    expect(touching.status).toBe(201);

    const differentDay = await createSession(
      sessionPayload({ date: '2030-01-08', startTime: '09:00' }),
    );
    expect(differentDay.status).toBe(201);
  });
});

describe('session editing, listing and deletion', () => {
  it('lists sessions for one class in chronological order', async () => {
    await createSession(sessionPayload({ date: '2030-01-08', startTime: '11:00' }));
    await createSession(sessionPayload({ date: '2030-01-07', startTime: '09:00' }));
    const otherClass = await prisma.class.create({
      data: { ...classFixture, title: 'Other Class' },
    });
    await createSession(
      sessionPayload({ classId: otherClass.id, date: '2030-01-07', startTime: '08:00' }),
    );

    const res = await request(app)
      .get(`/api/sessions?classId=${classRow.id}`)
      .set(auth(staffToken));

    expect(res.status).toBe(200);
    expect(res.body.sessions).toHaveLength(2);
    expect(res.body.sessions.map((s) => s.date.slice(0, 10))).toEqual([
      '2030-01-07',
      '2030-01-08',
    ]);

    const filtered = await request(app)
      .get(`/api/sessions?classId=${classRow.id}&from=2030-01-08&to=2030-01-08`)
      .set(auth(staffToken));
    expect(filtered.body.sessions).toHaveLength(1);
  });

  it('edits a session and checks conflicts while excluding itself', async () => {
    const created = await createSession();
    const id = created.body.session.id;

    const capacityOnly = await request(app)
      .patch(`/api/sessions/${id}`)
      .set(auth(staffToken))
      .send({ capacity: 20, startTime: '09:00' });
    expect(capacityOnly.status).toBe(200);
    expect(capacityOnly.body.session.capacity).toBe(20);

    await createSession(
      sessionPayload({
        date: '2030-01-09',
        startTime: '09:00',
        primaryInstructorId: otherInstructor.id,
      }),
    );

    const conflict = await request(app)
      .patch(`/api/sessions/${id}`)
      .set(auth(staffToken))
      .send({ date: '2030-01-09' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('SCHEDULE_CONFLICT');
  });

  it('returns 404 for an unknown session and rejects an empty update', async () => {
    const missing = await request(app)
      .get('/api/sessions/missing')
      .set(auth(staffToken));
    expect(missing.status).toBe(404);

    const created = await createSession();
    const empty = await request(app)
      .patch(`/api/sessions/${created.body.session.id}`)
      .set(auth(staffToken))
      .send({});
    expect(empty.status).toBe(422);
  });

  it('deletes a session without bookings', async () => {
    const created = await createSession();
    const id = created.body.session.id;

    const res = await request(app)
      .delete(`/api/sessions/${id}`)
      .set(auth(staffToken));
    expect(res.status).toBe(200);
    expect(await prisma.session.count({ where: { id } })).toBe(0);
  });

  it('refuses to delete a session with booking history', async () => {
    const created = await createSession();
    const id = created.body.session.id;
    const member = await prisma.member.create({
      data: {
        name: 'Member One',
        email: 'member@test.local',
        membershipExpiry: new Date('2030-12-31T00:00:00.000Z'),
      },
    });
    await prisma.booking.create({
      data: { memberId: member.id, sessionId: id, status: 'CANCELLED' },
    });

    const res = await request(app)
      .delete(`/api/sessions/${id}`)
      .set(auth(staffToken));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SESSION_HAS_BOOKINGS');
    expect(await prisma.session.count({ where: { id } })).toBe(1);
  });
});

describe('session authorisation', () => {
  it('blocks instructors from all session endpoints', async () => {
    const created = await createSession();
    const id = created.body.session.id;

    const requests = [
      request(app).get('/api/sessions').set(auth(instructorToken)),
      request(app).get(`/api/sessions/${id}`).set(auth(instructorToken)),
      request(app)
        .post('/api/sessions')
        .set(auth(instructorToken))
        .send(sessionPayload({ date: '2030-02-01' })),
      request(app)
        .patch(`/api/sessions/${id}`)
        .set(auth(instructorToken))
        .send({ capacity: 5 }),
      request(app).delete(`/api/sessions/${id}`).set(auth(instructorToken)),
    ];

    for (const response of await Promise.all(requests)) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    expect(await prisma.session.count()).toBe(1);
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/sessions');
    expect(res.status).toBe(401);
  });
});
