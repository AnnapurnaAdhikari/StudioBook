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

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

async function login(email) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.token;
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

function recurringPayload(overrides = {}) {
  return {
    classId: classRow.id,
    startDate: '2030-01-07',
    endDate: '2030-01-28',
    weekdays: [1], // Mondays: 07, 14, 21 and 28 January 2030
    startTime: '09:00',
    primaryInstructorId: instructor.id,
    roomId: room.id,
    ...overrides,
  };
}

function generate(payload = recurringPayload(), token = staffToken) {
  return request(app)
    .post('/api/sessions/recurring')
    .set(auth(token))
    .send(payload);
}

async function makeExistingSession({
  date,
  startTime = '09:30',
  roomId = room.id,
  primaryInstructorId = otherInstructor.id,
  duration = 60,
} = {}) {
  return prisma.session.create({
    data: {
      classId: classRow.id,
      roomId,
      primaryInstructorId,
      date: new Date(`${date}T00:00:00.000Z`),
      startTime,
      duration,
      capacity: 12,
    },
  });
}

describe('recurring schedule generation', () => {
  it('creates one session per matching weekday with the class defaults', async () => {
    const res = await generate();

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({
      candidateCount: 4,
      createdCount: 4,
      skippedCount: 0,
    });
    expect(res.body.skipped).toEqual([]);
    expect(res.body.created.map((session) => session.date.slice(0, 10))).toEqual([
      '2030-01-07',
      '2030-01-14',
      '2030-01-21',
      '2030-01-28',
    ]);
    for (const session of res.body.created) {
      expect(session.startTime).toBe('09:00');
      expect(session.duration).toBe(classFixture.defaultDuration);
      expect(session.capacity).toBe(classFixture.defaultCapacity);
      expect(session.room.name).toBe('Studio A');
      expect(session.primaryInstructor.name).toBe('Marcus Lee');
    }
    expect(await prisma.session.count()).toBe(4);
  });

  it('supports several weekdays and per-session duration and capacity overrides', async () => {
    const res = await generate(
      recurringPayload({
        startDate: '2030-01-07',
        endDate: '2030-01-16',
        weekdays: [1, 3], // Mon 07, Wed 09, Mon 14, Wed 16
        duration: 45,
        capacity: 8,
      }),
    );

    expect(res.status).toBe(200);
    expect(res.body.summary.createdCount).toBe(4);
    expect(res.body.created.map((session) => session.date.slice(0, 10))).toEqual([
      '2030-01-07',
      '2030-01-09',
      '2030-01-14',
      '2030-01-16',
    ]);
    expect(res.body.created.every((s) => s.duration === 45 && s.capacity === 8)).toBe(
      true,
    );
  });

  it('reports room and instructor clashes as skipped without aborting the batch', async () => {
    // A room clash on 14 Jan and an instructor clash on 21 Jan.
    await makeExistingSession({
      date: '2030-01-14',
      roomId: room.id,
      primaryInstructorId: otherInstructor.id,
    });
    await makeExistingSession({
      date: '2030-01-21',
      roomId: otherRoom.id,
      primaryInstructorId: instructor.id,
    });

    const res = await generate();

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({
      candidateCount: 4,
      createdCount: 2,
      skippedCount: 2,
    });
    expect(res.body.created.map((session) => session.date.slice(0, 10))).toEqual([
      '2030-01-07',
      '2030-01-28',
    ]);

    const weekTwo = res.body.skipped.find((entry) => entry.date === '2030-01-14');
    expect(weekTwo.reason).toBe('SCHEDULE_CONFLICT');
    expect(weekTwo.conflicts.some((conflict) => conflict.type === 'ROOM')).toBe(true);
    expect(weekTwo.message).toContain('Scheduling conflict');

    const weekThree = res.body.skipped.find((entry) => entry.date === '2030-01-21');
    expect(weekThree.reason).toBe('SCHEDULE_CONFLICT');
    expect(
      weekThree.conflicts.some((conflict) => conflict.type === 'INSTRUCTOR'),
    ).toBe(true);

    expect(await prisma.session.count()).toBe(4); // 2 existing + 2 generated
  });

  it('reports duplicate occurrences and makes a second run idempotent', async () => {
    const first = await generate(
      recurringPayload({
        startDate: '2030-01-07',
        endDate: '2030-01-14',
      }),
    );
    expect(first.body.summary.createdCount).toBe(2);

    const second = await generate(
      recurringPayload({
        startDate: '2030-01-07',
        endDate: '2030-01-14',
      }),
    );

    expect(second.status).toBe(200);
    expect(second.body.summary).toEqual({
      candidateCount: 2,
      createdCount: 0,
      skippedCount: 2,
    });
    expect(second.body.skipped.map((entry) => entry.reason)).toEqual([
      'DUPLICATE',
      'DUPLICATE',
    ]);
    expect(await prisma.session.count()).toBe(2);
  });

  it('validates the date range, weekday selection and payload shape', async () => {
    const invalidPayloads = [
      recurringPayload({ endDate: '2030-01-01' }),
      recurringPayload({ startDate: '2030-01-01', endDate: '2031-03-01' }),
      recurringPayload({ weekdays: [] }),
      recurringPayload({ weekdays: [7] }),
      recurringPayload({ weekdays: [1, 1] }),
      recurringPayload({ startTime: '25:00' }),
      recurringPayload({ extra: true }),
      recurringPayload({ classId: undefined }),
    ];

    for (const payload of invalidPayloads) {
      const res = await generate(payload);
      expect(res.status, JSON.stringify(payload)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const reversed = await generate(recurringPayload({ endDate: '2030-01-01' }));
    expect(reversed.body.error.details.some((d) => d.path === 'endDate')).toBe(true);

    expect(await prisma.session.count()).toBe(0);
  });

  it('rejects an archived class, an invalid instructor, an invalid room and an unknown class', async () => {
    await prisma.class.update({
      where: { id: classRow.id },
      data: { archived: true, archivedAt: new Date() },
    });
    const archived = await generate();
    expect(archived.status).toBe(409);
    expect(archived.body.error.code).toBe('CLASS_ARCHIVED');

    await prisma.class.update({
      where: { id: classRow.id },
      data: { archived: false, archivedAt: null },
    });

    const badInstructor = await generate(
      recurringPayload({ primaryInstructorId: staff.id }),
    );
    expect(badInstructor.status).toBe(422);
    expect(badInstructor.body.error.code).toBe('INVALID_INSTRUCTOR');

    const badRoom = await generate(recurringPayload({ roomId: 'missing-room' }));
    expect(badRoom.status).toBe(422);
    expect(badRoom.body.error.code).toBe('INVALID_ROOM');

    const badClass = await generate(recurringPayload({ classId: 'missing-class' }));
    expect(badClass.status).toBe(404);

    expect(await prisma.session.count()).toBe(0);
  });

  it('is staff-only and requires authentication', async () => {
    const asInstructor = await generate(recurringPayload(), instructorToken);
    expect(asInstructor.status).toBe(403);
    expect(asInstructor.body.error.code).toBe('FORBIDDEN');

    const anonymous = await request(app)
      .post('/api/sessions/recurring')
      .send(recurringPayload());
    expect(anonymous.status).toBe(401);
    expect(await prisma.session.count()).toBe(0);
  });
});

describe('attendance CSV export', () => {
  async function makeSession(overrides = {}) {
    return prisma.session.create({
      data: {
        classId: classRow.id,
        roomId: room.id,
        primaryInstructorId: instructor.id,
        date: new Date('2030-01-07T00:00:00.000Z'),
        startTime: '09:00',
        duration: 60,
        capacity: 12,
        ...overrides,
      },
    });
  }

  async function makeMember({ name, email }) {
    return prisma.member.create({
      data: {
        name,
        email,
        membershipExpiry: new Date('2030-12-31T00:00:00.000Z'),
      },
    });
  }

  it('exports every booking with its member and current status as CSV', async () => {
    const session = await makeSession();
    const otherSession = await makeSession({ startTime: '11:00' });

    const ada = await makeMember({ name: 'Ada Lovelace', email: 'ada@test.local' });
    const grace = await makeMember({
      name: 'Grace, "Amazing" Hopper',
      email: 'grace@test.local',
    });
    const alan = await makeMember({ name: 'Alan Turing', email: 'alan@test.local' });
    const someoneElse = await makeMember({
      name: 'Not On This Session',
      email: 'other@test.local',
    });

    await prisma.booking.create({
      data: {
        memberId: ada.id,
        sessionId: session.id,
        status: 'BOOKED',
        activeSlot: 1,
        bookedAt: new Date('2030-01-01T10:00:00.000Z'),
      },
    });
    await prisma.booking.create({
      data: {
        memberId: grace.id,
        sessionId: session.id,
        status: 'ATTENDED',
        bookedAt: new Date('2030-01-01T11:00:00.000Z'),
        settledAt: new Date('2030-01-07T10:00:00.000Z'),
      },
    });
    await prisma.booking.create({
      data: {
        memberId: alan.id,
        sessionId: session.id,
        status: 'CANCELLED',
        bookedAt: new Date('2030-01-01T12:00:00.000Z'),
        cancelledAt: new Date('2030-01-02T09:00:00.000Z'),
      },
    });
    await prisma.booking.create({
      data: {
        memberId: someoneElse.id,
        sessionId: otherSession.id,
        status: 'BOOKED',
        activeSlot: 1,
      },
    });

    const res = await request(app)
      .get(`/api/sessions/${session.id}/attendance.csv`)
      .set(auth(staffToken));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain(
      'attendance-morning-ballet-2030-01-07-0900.csv',
    );

    const lines = res.text.trimEnd().split('\r\n');
    expect(lines[0]).toBe(
      'Class,Session date,Start time,Room,Member name,Member email,Status,Booked at,Cancelled at,Settled at',
    );
    expect(res.text).toContain('Ada Lovelace,ada@test.local,BOOKED');
    expect(res.text).toContain(
      '"Grace, ""Amazing"" Hopper",grace@test.local,ATTENDED',
    );
    expect(res.text).toContain('Alan Turing,alan@test.local,CANCELLED');
    expect(res.text).toContain('2030-01-01T10:00:00.000Z');
    expect(res.text).toContain('2030-01-07T10:00:00.000Z');
    expect(res.text).toContain('2030-01-02T09:00:00.000Z');
    // A booking on another session must not leak into this export.
    expect(res.text).not.toContain('Not On This Session');
    expect(lines).toHaveLength(4); // header + three bookings
  });

  it('neutralises spreadsheet formulas in text fields', async () => {
    const session = await makeSession();
    const member = await makeMember({
      name: '=SUM(1,2)',
      email: '+formula@test.local',
    });
    await prisma.booking.create({
      data: {
        memberId: member.id,
        sessionId: session.id,
        status: 'BOOKED',
        activeSlot: 1,
      },
    });

    const res = await request(app)
      .get(`/api/sessions/${session.id}/attendance.csv`)
      .set(auth(staffToken));

    expect(res.status).toBe(200);
    expect(res.text).toContain(`"'=SUM(1,2)"`);
    expect(res.text).toContain(`'+formula@test.local`);
  });

  it('returns just the header for a session with no bookings', async () => {
    const session = await makeSession();

    const res = await request(app)
      .get(`/api/sessions/${session.id}/attendance.csv`)
      .set(auth(staffToken));

    expect(res.status).toBe(200);
    expect(res.text.trimEnd().split('\r\n')).toHaveLength(1);
  });

  it('returns 404 for an unknown session and blocks instructors and anonymous callers', async () => {
    const session = await makeSession();

    const missing = await request(app)
      .get('/api/sessions/missing/attendance.csv')
      .set(auth(staffToken));
    expect(missing.status).toBe(404);

    const asInstructor = await request(app)
      .get(`/api/sessions/${session.id}/attendance.csv`)
      .set(auth(instructorToken));
    expect(asInstructor.status).toBe(403);

    const anonymous = await request(app).get(
      `/api/sessions/${session.id}/attendance.csv`,
    );
    expect(anonymous.status).toBe(401);
  });
});
