import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { addDays, toDateOnly } from '../src/utils/dates.js';
import { createUserDirect, resetDatabase } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';
const today = toDateOnly(new Date());

let staff;
let primary;
let co;
let outsider;
let classRow;
let room;
let primarySession;
let coSession;
let outsiderSession;
let pastSession;
let alice;
let bob;
let carol;
let tokens;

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

async function makeSession({
  instructorId,
  dayOffset,
  startTime = '09:00',
  capacity = 10,
}) {
  return prisma.session.create({
    data: {
      classId: classRow.id,
      roomId: room.id,
      primaryInstructorId: instructorId,
      date: addDays(today, dayOffset),
      startTime,
      duration: 60,
      capacity,
    },
  });
}

async function makeMember(name, email) {
  return prisma.member.create({
    data: { name, email, membershipExpiry: addDays(today, 60) },
  });
}

function getHistory(bookingId, token = tokens.staff) {
  return request(app)
    .get(`/api/bookings/${bookingId}/history`)
    .set(auth(token));
}

function addNote(bookingId, note, token = tokens.staff) {
  return request(app)
    .post(`/api/bookings/${bookingId}/notes`)
    .set(auth(token))
    .send({ note });
}

async function book(memberId, sessionId, token = tokens.staff) {
  const response = await request(app)
    .post('/api/bookings')
    .set(auth(token))
    .send({ memberId, sessionId });
  expect(response.status).toBe(201);
  return response.body.booking;
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await resetDatabase();

  staff = await createUserDirect({
    name: 'Ava Thompson',
    email: 'staff@test.local',
    role: 'STAFF',
  });
  primary = await createUserDirect({
    name: 'Marcus Lee',
    email: 'marcus@test.local',
    role: 'INSTRUCTOR',
  });
  co = await createUserDirect({
    name: 'Priya Nair',
    email: 'priya@test.local',
    role: 'INSTRUCTOR',
  });
  outsider = await createUserDirect({
    name: 'Nina Park',
    email: 'nina@test.local',
    role: 'INSTRUCTOR',
  });

  classRow = await prisma.class.create({
    data: {
      title: 'Morning Ballet',
      description: 'Ballet technique.',
      discipline: 'Ballet',
      defaultDuration: 60,
      defaultCapacity: 10,
    },
  });
  room = await prisma.room.create({ data: { name: 'Studio A' } });

  primarySession = await makeSession({ instructorId: primary.id, dayOffset: 5 });
  coSession = await makeSession({ instructorId: outsider.id, dayOffset: 6 });
  await prisma.sessionInstructor.create({
    data: { sessionId: coSession.id, instructorId: co.id },
  });
  outsiderSession = await makeSession({
    instructorId: outsider.id,
    dayOffset: 7,
  });
  pastSession = await makeSession({
    instructorId: primary.id,
    dayOffset: -2,
    startTime: '08:00',
  });

  alice = await makeMember('Alice Smith', 'alice@example.com');
  bob = await makeMember('Bob Jones', 'bob@example.org');
  carol = await makeMember('Carol White', 'carol@example.net');

  tokens = {
    staff: await login('staff@test.local'),
    primary: await login('marcus@test.local'),
    co: await login('priya@test.local'),
    outsider: await login('nina@test.local'),
  };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('booking timeline', () => {
  it('requires authentication for history and notes', async () => {
    const booking = await book(alice.id, primarySession.id);

    expect(
      (await request(app).get(`/api/bookings/${booking.id}/history`)).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post(`/api/bookings/${booking.id}/notes`)
          .send({ note: 'Anonymous note' })
      ).status,
    ).toBe(401);
  });

  it('records creation, notes and every status change in order with the actor', async () => {
    const booking = await book(alice.id, primarySession.id);
    expect(booking.status).toBe('BOOKED');

    const created = await getHistory(booking.id);
    expect(created.status).toBe(200);
    expect(created.body.immutable).toBe(true);
    expect(created.body.booking).toMatchObject({
      id: booking.id,
      status: 'BOOKED',
      member: { name: 'Alice Smith' },
      session: { class: { title: 'Morning Ballet' } },
    });
    expect(created.body.timeline).toHaveLength(1);
    expect(created.body.timeline[0]).toMatchObject({
      type: 'CREATED',
      fromStatus: null,
      toStatus: 'BOOKED',
      note: null,
      actor: { id: staff.id, name: 'Ava Thompson', role: 'STAFF' },
    });
    expect(created.body.timeline[0].createdAt).toBeTruthy();
    expect(created.body.timeline[0].actor).not.toHaveProperty('passwordHash');

    const noted = await addNote(booking.id, '  Brings her own mat.  ');
    expect(noted.status).toBe(201);
    expect(noted.body.event).toMatchObject({
      type: 'NOTE',
      note: 'Brings her own mat.',
      actor: { id: staff.id, name: 'Ava Thompson' },
    });

    const cancelled = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(auth(tokens.staff));
    expect(cancelled.status).toBe(200);

    const after = await getHistory(booking.id);
    expect(after.status).toBe(200);
    expect(after.body.timeline.map((event) => event.type)).toEqual([
      'CREATED',
      'NOTE',
      'STATUS_CHANGED',
    ]);
    expect(after.body.timeline[1].note).toBe('Brings her own mat.');
    expect(after.body.timeline[2]).toMatchObject({
      type: 'STATUS_CHANGED',
      fromStatus: 'BOOKED',
      toStatus: 'CANCELLED',
      note: null,
      actor: { id: staff.id, name: 'Ava Thompson', role: 'STAFF' },
    });
  });

  it('records waitlist promotion as a status change by the staff member who cancelled', async () => {
    const waitlistSession = await makeSession({
      instructorId: primary.id,
      dayOffset: 8,
      capacity: 1,
    });

    const first = await book(alice.id, waitlistSession.id);
    const second = await book(bob.id, waitlistSession.id);
    expect(first.status).toBe('BOOKED');
    expect(second.status).toBe('WAITLISTED');

    const cancelled = await request(app)
      .post(`/api/bookings/${first.id}/cancel`)
      .set(auth(tokens.staff));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.promoted.id).toBe(second.id);

    const promoted = await getHistory(second.id);
    expect(promoted.body.timeline.map((event) => [event.type, event.fromStatus, event.toStatus])).toEqual([
      ['CREATED', null, 'WAITLISTED'],
      ['STATUS_CHANGED', 'WAITLISTED', 'BOOKED'],
    ]);
    expect(promoted.body.timeline[1].actor).toMatchObject({
      id: staff.id,
      name: 'Ava Thompson',
    });

    const cancelledTimeline = await getHistory(first.id);
    expect(cancelledTimeline.body.timeline.at(-1)).toMatchObject({
      type: 'STATUS_CHANGED',
      fromStatus: 'BOOKED',
      toStatus: 'CANCELLED',
      actor: { id: staff.id },
    });
  });

  it('records attendance settlement after the session starts', async () => {
    const booking = await prisma.booking.create({
      data: {
        memberId: alice.id,
        sessionId: pastSession.id,
        status: 'BOOKED',
        activeSlot: 1,
      },
    });
    await prisma.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: 'CREATED',
        toStatus: 'BOOKED',
        actorId: staff.id,
      },
    });
    await prisma.session.update({
      where: { id: pastSession.id },
      data: { bookedCount: 1 },
    });

    const settled = await request(app)
      .post(`/api/bookings/${booking.id}/settle`)
      .set(auth(tokens.staff))
      .send({ status: 'NO_SHOW' });
    expect(settled.status).toBe(200);

    const history = await getHistory(booking.id);
    expect(history.body.timeline.map((event) => [event.type, event.fromStatus, event.toStatus])).toEqual([
      ['CREATED', null, 'BOOKED'],
      ['STATUS_CHANGED', 'BOOKED', 'NO_SHOW'],
    ]);
    expect(history.body.timeline[1].actor).toMatchObject({ id: staff.id });
  });
});

describe('booking timeline access', () => {
  it('scopes history to the sessions an instructor leads or co-teaches', async () => {
    const primaryBooking = await book(alice.id, primarySession.id);
    const coBooking = await book(bob.id, coSession.id);
    const outsiderBooking = await book(carol.id, outsiderSession.id);

    expect((await getHistory(primaryBooking.id, tokens.primary)).status).toBe(200);
    expect((await getHistory(coBooking.id, tokens.primary)).status).toBe(404);
    expect((await getHistory(outsiderBooking.id, tokens.primary)).status).toBe(404);

    expect((await getHistory(coBooking.id, tokens.co)).status).toBe(200);
    expect((await getHistory(primaryBooking.id, tokens.co)).status).toBe(404);
    expect((await getHistory(outsiderBooking.id, tokens.co)).status).toBe(404);

    expect((await getHistory(outsiderBooking.id, tokens.outsider)).status).toBe(200);
    expect((await getHistory(primaryBooking.id, tokens.outsider)).status).toBe(404);
    expect((await getHistory(coBooking.id, tokens.outsider)).status).toBe(200);

    // A hidden booking and a missing booking are indistinguishable.
    const missing = await getHistory('does-not-exist', tokens.primary);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    // Instructors can read the timeline but cannot append to it.
    const forbidden = await addNote(primaryBooking.id, 'Trying to add', tokens.primary);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 404 for an unknown booking', async () => {
    const history = await getHistory('missing-booking');
    expect(history.status).toBe(404);
    expect(history.body.error.code).toBe('NOT_FOUND');

    const note = await addNote('missing-booking', 'Nothing to note');
    expect(note.status).toBe(404);
    expect(note.body.error.code).toBe('NOT_FOUND');
  });
});

describe('booking notes', () => {
  it('trims notes and rejects blank, overlong or extra fields', async () => {
    const booking = await book(alice.id, primarySession.id);

    const blank = await addNote(booking.id, '   ');
    expect(blank.status).toBe(422);
    expect(blank.body.error.code).toBe('VALIDATION_ERROR');

    const empty = await addNote(booking.id, '');
    expect(empty.status).toBe(422);

    const tooLong = await addNote(booking.id, 'x'.repeat(1001));
    expect(tooLong.status).toBe(422);

    const extra = await request(app)
      .post(`/api/bookings/${booking.id}/notes`)
      .set(auth(tokens.staff))
      .send({ note: 'Valid text', type: 'STATUS_CHANGED' });
    expect(extra.status).toBe(422);

    const missing = await request(app)
      .post(`/api/bookings/${booking.id}/notes`)
      .set(auth(tokens.staff))
      .send({});
    expect(missing.status).toBe(422);

    expect(await prisma.bookingEvent.count({ where: { bookingId: booking.id } })).toBe(1);
  });
});

describe('append-only enforcement', () => {
  it('exposes no route that can edit or delete an event', async () => {
    const booking = await book(alice.id, primarySession.id);
    const noted = await addNote(booking.id, 'Original note');
    expect(noted.status).toBe(201);
    const noteId = noted.body.event.id;

    const before = await prisma.bookingEvent.findMany({
      where: { bookingId: booking.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    const attempts = [
      request(app).put(`/api/bookings/${booking.id}/history`).set(auth(tokens.staff)),
      request(app).patch(`/api/bookings/${booking.id}/history`).set(auth(tokens.staff)),
      request(app).delete(`/api/bookings/${booking.id}/history`).set(auth(tokens.staff)),
      request(app).put(`/api/bookings/${booking.id}/notes`).set(auth(tokens.staff)),
      request(app).patch(`/api/bookings/${booking.id}/notes`).set(auth(tokens.staff)),
      request(app).delete(`/api/bookings/${booking.id}/notes`).set(auth(tokens.staff)),
      request(app).put(`/api/bookings/${booking.id}/notes/${noteId}`).set(auth(tokens.staff)),
      request(app).patch(`/api/bookings/${booking.id}/notes/${noteId}`).set(auth(tokens.staff)),
      request(app).delete(`/api/bookings/${booking.id}/notes/${noteId}`).set(auth(tokens.staff)),
      request(app).delete(`/api/bookings/${booking.id}`).set(auth(tokens.staff)),
    ];

    for (const response of await Promise.all(attempts)) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('NOT_FOUND');
    }

    const after = await prisma.bookingEvent.findMany({
      where: { bookingId: booking.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    expect(after).toEqual(before);

    const history = await getHistory(booking.id);
    expect(history.body.timeline).toHaveLength(2);
    expect(history.body.timeline[1].note).toBe('Original note');
  });
});
