import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { addDays, toDateOnly } from '../src/utils/dates.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';

const today = toDateOnly(new Date());
const iso = (date) => date.toISOString().slice(0, 10);
const futureDate = iso(addDays(today, 7));
const pastDate = iso(addDays(today, -1));

let staff;
let instructor;
let classRow;
let room;
let staffToken;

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

let memberCounter = 0;
async function makeMember({
  name,
  expiry = addDays(today, 30),
  email,
} = {}) {
  memberCounter += 1;
  return prisma.member.create({
    data: {
      name: name ?? `Member ${memberCounter}`,
      email: email ?? `member${memberCounter}@test.local`,
      membershipExpiry: expiry,
    },
  });
}

async function makeSession({
  date = futureDate,
  startTime = '09:00',
  capacity = 12,
  duration = 60,
} = {}) {
  return prisma.session.create({
    data: {
      classId: classRow.id,
      roomId: room.id,
      primaryInstructorId: instructor.id,
      date: new Date(`${date}T00:00:00.000Z`),
      startTime,
      duration,
      capacity,
    },
  });
}

async function createBooking(memberId, sessionId) {
  return request(app)
    .post('/api/bookings')
    .set(auth(staffToken))
    .send({ memberId, sessionId });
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
    email: 'instructor@test.local',
    password: PASSWORD,
    role: 'INSTRUCTOR',
  });
  classRow = await prisma.class.create({
    data: {
      title: 'Morning Ballet',
      description: 'Classical technique.',
      discipline: 'Ballet',
      defaultDuration: 60,
      defaultCapacity: 12,
    },
  });
  room = await prisma.room.create({ data: { name: 'Studio A' } });
  staffToken = await login('staff@test.local');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('members', () => {
  it('lets staff create, list, view and update members with normalised emails', async () => {
    const created = await request(app)
      .post('/api/members')
      .set(auth(staffToken))
      .send({
        name: 'Priya Shah',
        email: '  PRIYA@Example.COM ',
        membershipExpiry: iso(addDays(today, 40)),
      });

    expect(created.status).toBe(201);
    expect(created.body.member).toMatchObject({
      name: 'Priya Shah',
      email: 'priya@example.com',
    });
    expect(created.body.member.membershipExpiry).toBe(
      `${iso(addDays(today, 40))}T00:00:00.000Z`,
    );

    const list = await request(app).get('/api/members').set(auth(staffToken));
    expect(list.status).toBe(200);
    expect(list.body.members.map((m) => m.email)).toEqual(['priya@example.com']);

    const updated = await request(app)
      .patch(`/api/members/${created.body.member.id}`)
      .set(auth(staffToken))
      .send({ membershipExpiry: iso(addDays(today, 90)), name: 'Priya S.' });
    expect(updated.status).toBe(200);
    expect(updated.body.member.name).toBe('Priya S.');
    expect(updated.body.member.membershipExpiry).toBe(
      `${iso(addDays(today, 90))}T00:00:00.000Z`,
    );

    const shown = await request(app)
      .get(`/api/members/${created.body.member.id}`)
      .set(auth(staffToken));
    expect(shown.status).toBe(200);
    expect(shown.body.member.email).toBe('priya@example.com');
  });

  it('rejects duplicate emails, invalid dates and empty updates', async () => {
    const member = await makeMember({ email: 'dup@test.local' });

    const duplicate = await request(app)
      .post('/api/members')
      .set(auth(staffToken))
      .send({
        name: 'Someone Else',
        email: 'DUP@test.local',
        membershipExpiry: futureDate,
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('MEMBER_EMAIL_IN_USE');

    const badDate = await request(app)
      .post('/api/members')
      .set(auth(staffToken))
      .send({
        name: 'Bad Date',
        email: 'bad-date@test.local',
        membershipExpiry: '2026-02-30',
      });
    expect(badDate.status).toBe(422);

    const empty = await request(app)
      .patch(`/api/members/${member.id}`)
      .set(auth(staffToken))
      .send({});
    expect(empty.status).toBe(422);

    const missing = await request(app)
      .get('/api/members/does-not-exist')
      .set(auth(staffToken));
    expect(missing.status).toBe(404);
  });

  it('blocks instructors from every member endpoint', async () => {
    const member = await makeMember();
    const instructorToken = await login('instructor@test.local');
    const authHeader = auth(instructorToken);

    const responses = await Promise.all([
      request(app).get('/api/members').set(authHeader),
      request(app).get(`/api/members/${member.id}`).set(authHeader),
      request(app).post('/api/members').set(authHeader).send({
        name: 'Nope',
        email: 'nope@test.local',
        membershipExpiry: futureDate,
      }),
      request(app)
        .patch(`/api/members/${member.id}`)
        .set(authHeader)
        .send({ name: 'Hacked' }),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    const stored = await prisma.member.findUnique({ where: { id: member.id } });
    expect(stored.name).toBe(member.name);
  });
});

describe('booking creation', () => {
  it('books a seat when capacity remains and records the event', async () => {
    const session = await makeSession({ capacity: 2 });
    const member = await makeMember({ name: 'Ada Lovelace' });

    const res = await createBooking(member.id, session.id);

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      status: 'BOOKED',
      sessionId: session.id,
      memberId: member.id,
    });
    expect(res.body.booking.member.name).toBe('Ada Lovelace');
    expect(res.body.booking.session.class.title).toBe('Morning Ballet');
    expect(res.body.booking.bookedAt).toEqual(expect.any(String));

    const stored = await prisma.session.findUnique({ where: { id: session.id } });
    expect(stored.bookedCount).toBe(1);

    const events = await prisma.bookingEvent.findMany({
      where: { bookingId: res.body.booking.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'CREATED',
      toStatus: 'BOOKED',
      actorId: staff.id,
    });
  });

  it('waitlists after capacity is full and never overfills the counter', async () => {
    const session = await makeSession({ capacity: 2 });
    const [first, second, third] = await Promise.all([
      makeMember(),
      makeMember(),
      makeMember(),
    ]);

    const one = await createBooking(first.id, session.id);
    const two = await createBooking(second.id, session.id);
    const three = await createBooking(third.id, session.id);

    expect([one.body.booking.status, two.body.booking.status, three.body.booking.status])
      .toEqual(['BOOKED', 'BOOKED', 'WAITLISTED']);

    const stored = await prisma.session.findUnique({ where: { id: session.id } });
    expect(stored.bookedCount).toBe(2);
    expect(
      await prisma.booking.count({
        where: { sessionId: session.id, status: 'WAITLISTED' },
      }),
    ).toBe(1);
  });

  it('rejects expired memberships but accepts one expiring today', async () => {
    const session = await makeSession();
    const expired = await makeMember({
      name: 'Expired Member',
      expiry: addDays(today, -1),
    });
    const expiringToday = await makeMember({
      name: 'Last Day Member',
      expiry: today,
    });

    const rejected = await createBooking(expired.id, session.id);
    expect(rejected.status).toBe(409);
    expect(rejected.body.error.code).toBe('MEMBERSHIP_EXPIRED');
    expect(rejected.body.error.message).toContain('expired on');

    const allowed = await createBooking(expiringToday.id, session.id);
    expect(allowed.status).toBe(201);
    expect(allowed.body.booking.status).toBe('BOOKED');

    expect(await prisma.booking.count()).toBe(1);
  });

  it('rejects a duplicate active booking but allows rebooking after cancellation', async () => {
    const session = await makeSession();
    const member = await makeMember();

    const first = await createBooking(member.id, session.id);
    expect(first.status).toBe(201);

    const duplicate = await createBooking(member.id, session.id);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ALREADY_BOOKED');
    expect(duplicate.body.error.message).toContain('already has a booked booking');

    await request(app)
      .post(`/api/bookings/${first.body.booking.id}/cancel`)
      .set(auth(staffToken));

    const rebooked = await createBooking(member.id, session.id);
    expect(rebooked.status).toBe(201);
    expect(rebooked.body.booking.status).toBe('BOOKED');
    expect(await prisma.booking.count({ where: { memberId: member.id } })).toBe(2);
  });

  it('rejects invalid payloads and unknown records', async () => {
    const session = await makeSession();
    const member = await makeMember();

    const cases = [
      { memberId: member.id },
      { sessionId: session.id },
      { memberId: '', sessionId: session.id },
      { memberId: member.id, sessionId: session.id, status: 'ATTENDED' },
      { memberId: member.id, sessionId: session.id, extra: true },
    ];

    for (const payload of cases) {
      const res = await request(app)
        .post('/api/bookings')
        .set(auth(staffToken))
        .send(payload);
      expect(res.status, JSON.stringify(payload)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const unknownMember = await createBooking('missing-member', session.id);
    expect(unknownMember.status).toBe(404);

    const unknownSession = await createBooking(member.id, 'missing-session');
    expect(unknownSession.status).toBe(404);

    expect(await prisma.booking.count()).toBe(0);
  });

  it('fills exactly the remaining seats under concurrent requests', async () => {
    const session = await makeSession({ capacity: 3 });
    const members = await Promise.all(
      Array.from({ length: 10 }, () => makeMember()),
    );

    const responses = await Promise.all(
      members.map((member) => createBooking(member.id, session.id)),
    );

    for (const response of responses) {
      expect(response.status).toBe(201);
    }

    const statuses = responses.map((response) => response.body.booking.status);
    expect(statuses.filter((status) => status === 'BOOKED')).toHaveLength(3);
    expect(statuses.filter((status) => status === 'WAITLISTED')).toHaveLength(7);

    const stored = await prisma.session.findUnique({ where: { id: session.id } });
    expect(stored.bookedCount).toBe(3);
    expect(
      await prisma.booking.count({
        where: { sessionId: session.id, status: 'BOOKED' },
      }),
    ).toBe(3);
  });
});

describe('cancellation and waitlist promotion', () => {
  it('promotes the earliest waitlisted booking when a booked seat is cancelled', async () => {
    const session = await makeSession({ capacity: 1 });
    const [first, second, third] = await Promise.all([
      makeMember({ name: 'First Booked' }),
      makeMember({ name: 'Second Waitlisted' }),
      makeMember({ name: 'Third Waitlisted' }),
    ]);

    const booked = await createBooking(first.id, session.id);
    const waitOne = await createBooking(second.id, session.id);
    const waitTwo = await createBooking(third.id, session.id);
    expect(waitOne.body.booking.status).toBe('WAITLISTED');
    expect(waitTwo.body.booking.status).toBe('WAITLISTED');

    const res = await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set(auth(staffToken));

    expect(res.status).toBe(200);
    expect(res.body.booking.status).toBe('CANCELLED');
    expect(res.body.booking.cancelledAt).not.toBeNull();
    expect(res.body.promoted.id).toBe(waitOne.body.booking.id);
    expect(res.body.promoted.status).toBe('BOOKED');

    const stored = await prisma.session.findUnique({ where: { id: session.id } });
    expect(stored.bookedCount).toBe(1);

    const remaining = await prisma.booking.findMany({
      where: { sessionId: session.id },
      orderBy: { bookedAt: 'asc' },
    });
    expect(remaining.map((b) => b.status)).toEqual([
      'CANCELLED',
      'BOOKED',
      'WAITLISTED',
    ]);

    const promotedEvent = await prisma.bookingEvent.findFirst({
      where: { bookingId: waitOne.body.booking.id, toStatus: 'BOOKED' },
    });
    expect(promotedEvent.fromStatus).toBe('WAITLISTED');
    expect(promotedEvent.actorId).toBe(staff.id);
  });

  it('cancels a waitlisted booking without changing occupancy', async () => {
    const session = await makeSession({ capacity: 1 });
    const [first, second] = await Promise.all([makeMember(), makeMember()]);
    await createBooking(first.id, session.id);
    const waitlisted = await createBooking(second.id, session.id);

    const res = await request(app)
      .post(`/api/bookings/${waitlisted.body.booking.id}/cancel`)
      .set(auth(staffToken));

    expect(res.status).toBe(200);
    expect(res.body.promoted).toBeNull();
    const stored = await prisma.session.findUnique({ where: { id: session.id } });
    expect(stored.bookedCount).toBe(1);

    const again = await request(app)
      .post(`/api/bookings/${waitlisted.body.booking.id}/cancel`)
      .set(auth(staffToken));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('refuses to cancel a booked seat once the session has started', async () => {
    const session = await makeSession({ date: pastDate, startTime: '08:00' });
    const member = await makeMember();
    const booking = await createBooking(member.id, session.id);
    expect(booking.body.booking.status).toBe('BOOKED');

    const res = await request(app)
      .post(`/api/bookings/${booking.body.booking.id}/cancel`)
      .set(auth(staffToken));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
    expect(res.body.error.message).toContain('already started');
    expect(
      (await prisma.booking.findUnique({ where: { id: booking.body.booking.id } }))
        .status,
    ).toBe('BOOKED');
  });
});

describe('attendance settlement', () => {
  it('settles a booked seat as attended or no-show only after the start time', async () => {
    const session = await makeSession({ date: pastDate, startTime: '08:00' });
    const [attended, noShow] = await Promise.all([makeMember(), makeMember()]);
    const bookedOne = await createBooking(attended.id, session.id);
    const bookedTwo = await createBooking(noShow.id, session.id);

    const attendedRes = await request(app)
      .post(`/api/bookings/${bookedOne.body.booking.id}/settle`)
      .set(auth(staffToken))
      .send({ status: 'ATTENDED' });
    expect(attendedRes.status).toBe(200);
    expect(attendedRes.body.booking.status).toBe('ATTENDED');
    expect(attendedRes.body.booking.settledAt).not.toBeNull();

    const noShowRes = await request(app)
      .post(`/api/bookings/${bookedTwo.body.booking.id}/settle`)
      .set(auth(staffToken))
      .send({ status: 'NO_SHOW' });
    expect(noShowRes.status).toBe(200);
    expect(noShowRes.body.booking.status).toBe('NO_SHOW');

    const stored = await prisma.session.findUnique({ where: { id: session.id } });
    expect(stored.bookedCount).toBe(0);

    const settledRows = await prisma.booking.findMany({
      where: { sessionId: session.id },
    });
    expect(settledRows.every((row) => row.activeSlot === null)).toBe(true);

    const events = await prisma.bookingEvent.findMany({
      where: { bookingId: bookedOne.body.booking.id, type: 'STATUS_CHANGED' },
    });
    expect(events[0]).toMatchObject({
      fromStatus: 'BOOKED',
      toStatus: 'ATTENDED',
      actorId: staff.id,
    });
  });

  it('rejects settling before the start, settling non-booked rows and invalid outcomes', async () => {
    const future = await makeSession();
    const member = await makeMember();
    const futureBooking = await createBooking(member.id, future.id);

    const early = await request(app)
      .post(`/api/bookings/${futureBooking.body.booking.id}/settle`)
      .set(auth(staffToken))
      .send({ status: 'ATTENDED' });
    expect(early.status).toBe(409);
    expect(early.body.error.message).toContain('once the session has started');

    const invalidOutcome = await request(app)
      .post(`/api/bookings/${futureBooking.body.booking.id}/settle`)
      .set(auth(staffToken))
      .send({ status: 'BOOKED' });
    expect(invalidOutcome.status).toBe(422);

    const past = await makeSession({ date: pastDate, startTime: '08:00', capacity: 1 });
    const [bookedMember, waitMember] = await Promise.all([makeMember(), makeMember()]);
    const booked = await createBooking(bookedMember.id, past.id);
    const waitlisted = await createBooking(waitMember.id, past.id);

    const settleWaitlisted = await request(app)
      .post(`/api/bookings/${waitlisted.body.booking.id}/settle`)
      .set(auth(staffToken))
      .send({ status: 'ATTENDED' });
    expect(settleWaitlisted.status).toBe(409);
    expect(settleWaitlisted.body.error.message).toContain('waitlisted');

    const attended = await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/settle`)
      .set(auth(staffToken))
      .send({ status: 'ATTENDED' });
    expect(attended.status).toBe(200);

    const settleAgain = await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/settle`)
      .set(auth(staffToken))
      .send({ status: 'NO_SHOW' });
    expect(settleAgain.status).toBe(409);
    expect(settleAgain.body.error.message).toContain('already attended');

    const missing = await request(app)
      .post('/api/bookings/does-not-exist/settle')
      .set(auth(staffToken))
      .send({ status: 'NO_SHOW' });
    expect(missing.status).toBe(404);
  });
});

describe('booking listing and capacity editing', () => {
  it('lists one session’s bookings in booking order and validates the filter', async () => {
    const session = await makeSession({ capacity: 1 });
    const [first, second] = await Promise.all([makeMember(), makeMember()]);
    await createBooking(first.id, session.id);
    await createBooking(second.id, session.id);
    await makeSession({ date: iso(addDays(today, 8)) });

    const res = await request(app)
      .get(`/api/bookings?sessionId=${session.id}`)
      .set(auth(staffToken));
    expect(res.status).toBe(200);
    expect(res.body.bookings).toHaveLength(2);
    expect(res.body.bookings.map((b) => b.status)).toEqual(['BOOKED', 'WAITLISTED']);
    expect(res.body.bookings[0].member.name).toBe(first.name);

    // Goal 6 makes every filter optional: no filter now means the studio-wide
    // list, still paginated on the server.
    const noFilter = await request(app)
      .get('/api/bookings')
      .set(auth(staffToken));
    expect(noFilter.status).toBe(200);
    expect(noFilter.body.bookings).toHaveLength(2);
    expect(noFilter.body.pagination.total).toBe(2);

    const unknownSession = await request(app)
      .get('/api/bookings?sessionId=missing')
      .set(auth(staffToken));
    expect(unknownSession.status).toBe(404);
  });

  it('refuses to reduce capacity below the booked count', async () => {
    const session = await makeSession({ capacity: 2 });
    const [first, second] = await Promise.all([makeMember(), makeMember()]);
    await createBooking(first.id, session.id);
    await createBooking(second.id, session.id);

    const tooSmall = await request(app)
      .patch(`/api/sessions/${session.id}`)
      .set(auth(staffToken))
      .send({ capacity: 1 });
    expect(tooSmall.status).toBe(409);
    expect(tooSmall.body.error.code).toBe('CAPACITY_BELOW_BOOKINGS');

    const equal = await request(app)
      .patch(`/api/sessions/${session.id}`)
      .set(auth(staffToken))
      .send({ capacity: 2 });
    expect(equal.status).toBe(200);

    const larger = await request(app)
      .patch(`/api/sessions/${session.id}`)
      .set(auth(staffToken))
      .send({ capacity: 5 });
    expect(larger.status).toBe(200);
    expect(larger.body.session.capacity).toBe(5);
    expect(larger.body.session.bookedCount).toBe(2);
    expect(larger.body.session.waitlistCount).toBe(0);
  });

  it('lets instructors read their own bookings but never mutate them', async () => {
    const session = await makeSession();
    const member = await makeMember();
    const created = await createBooking(member.id, session.id);
    const instructorToken = await login('instructor@test.local');
    const authHeader = auth(instructorToken);

    // The instructor leads this session, so Goal 6 exposes its bookings to them.
    const read = await request(app)
      .get(`/api/bookings?sessionId=${session.id}`)
      .set(authHeader);
    expect(read.status).toBe(200);
    expect(read.body.bookings.map((booking) => booking.id)).toEqual([
      created.body.booking.id,
    ]);

    const mutations = await Promise.all([
      request(app)
        .post('/api/bookings')
        .set(authHeader)
        .send({ memberId: member.id, sessionId: session.id }),
      request(app)
        .post(`/api/bookings/${created.body.booking.id}/cancel`)
        .set(authHeader),
      request(app)
        .post(`/api/bookings/${created.body.booking.id}/settle`)
        .set(authHeader)
        .send({ status: 'ATTENDED' }),
    ]);

    for (const response of mutations) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    const stored = await prisma.booking.findUnique({
      where: { id: created.body.booking.id },
    });
    expect(stored.status).toBe('BOOKED');
  });

  it('requires authentication for member and booking endpoints', async () => {
    expect((await request(app).get('/api/members')).status).toBe(401);
    expect((await request(app).get('/api/bookings')).status).toBe(401);
    expect(
      (await request(app).post('/api/bookings').send({})).status,
    ).toBe(401);
  });
});
