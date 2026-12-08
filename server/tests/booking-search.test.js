import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { addDays, toDateOnly } from '../src/utils/dates.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';
const today = toDateOnly(new Date());

let staff;
let primary;
let co;
let outsider;
let ballet;
let pilates;
let room;
let s1;
let s2;
let s3;
let s4;
let alice;
let bob;
let carol;
let dave;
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
  classRow,
  instructorId,
  dayOffset,
  startTime,
}) {
  return prisma.session.create({
    data: {
      classId: classRow.id,
      roomId: room.id,
      primaryInstructorId: instructorId,
      date: addDays(today, dayOffset),
      startTime,
      duration: 60,
      capacity: 10,
    },
  });
}

async function makeBooking({ member, session, status, bookedAt }) {
  return prisma.booking.create({
    data: {
      memberId: member.id,
      sessionId: session.id,
      status,
      activeSlot: ['BOOKED', 'WAITLISTED'].includes(status) ? 1 : null,
      bookedAt,
    },
  });
}

// Stable, readable identifier for ordering assertions.
function key(booking) {
  return `${booking.member.name} ${booking.session.startTime}`;
}

function getBookings(query = {}, token = tokens.staff) {
  return request(app).get('/api/bookings').query(query).set(auth(token));
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await resetDatabase();

  staff = await createUserDirect({
    name: 'Staff Member',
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

  ballet = await prisma.class.create({
    data: {
      title: 'Ballet',
      description: 'Ballet technique.',
      discipline: 'Ballet',
      defaultDuration: 60,
      defaultCapacity: 10,
    },
  });
  pilates = await prisma.class.create({
    data: {
      title: 'Pilates',
      description: 'Core strength.',
      discipline: 'Pilates',
      defaultDuration: 60,
      defaultCapacity: 10,
    },
  });
  room = await prisma.room.create({ data: { name: 'Studio A' } });

  s1 = await makeSession({
    classRow: ballet,
    instructorId: primary.id,
    dayOffset: 5,
    startTime: '09:00',
  });
  s2 = await makeSession({
    classRow: ballet,
    instructorId: outsider.id,
    dayOffset: 6,
    startTime: '10:00',
  });
  s3 = await makeSession({
    classRow: pilates,
    instructorId: primary.id,
    dayOffset: 7,
    startTime: '18:00',
  });
  s4 = await makeSession({
    classRow: pilates,
    instructorId: outsider.id,
    dayOffset: 8,
    startTime: '19:00',
  });
  await prisma.sessionInstructor.create({
    data: { sessionId: s3.id, instructorId: co.id },
  });

  const makeMember = (name, email) =>
    prisma.member.create({
      data: { name, email, membershipExpiry: addDays(today, 60) },
    });
  alice = await makeMember('Alice Smith', 'alice@example.com');
  bob = await makeMember('Bob Jones', 'bob@example.org');
  carol = await makeMember('Carol White', 'carol@example.net');
  dave = await makeMember('Dave Brown', 'dave@example.com');

  const t = (minute) => new Date(Date.UTC(2026, 0, 1, 9, minute, 0));
  await makeBooking({
    member: alice,
    session: s1,
    status: 'BOOKED',
    bookedAt: t(0),
  });
  await makeBooking({
    member: bob,
    session: s1,
    status: 'WAITLISTED',
    bookedAt: t(1),
  });
  await makeBooking({
    member: carol,
    session: s2,
    status: 'BOOKED',
    bookedAt: t(2),
  });
  await makeBooking({
    member: alice,
    session: s3,
    status: 'CANCELLED',
    bookedAt: t(3),
  });
  await makeBooking({
    member: dave,
    session: s3,
    status: 'BOOKED',
    bookedAt: t(4),
  });
  await makeBooking({
    member: bob,
    session: s4,
    status: 'ATTENDED',
    bookedAt: t(5),
  });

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

describe('studio-wide booking list', () => {
  it('paginates on the server and reports the total number of matches', async () => {
    const first = await getBookings({ pageSize: 2 });
    expect(first.status).toBe(200);
    expect(first.body.bookings).toHaveLength(2);
    expect(first.body.pagination).toEqual({
      page: 1,
      pageSize: 2,
      total: 6,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: false,
    });
    // Default sort is bookedAt ascending, so the oldest booking is page 1.
    expect(first.body.bookings.map(key)).toEqual(['Alice Smith 09:00', 'Bob Jones 09:00']);

    const last = await getBookings({ pageSize: 2, page: 3 });
    expect(last.body.bookings.map(key)).toEqual(['Dave Brown 18:00', 'Bob Jones 19:00']);
    expect(last.body.pagination.hasNextPage).toBe(false);
    expect(last.body.pagination.hasPreviousPage).toBe(true);

    const noDuplicates = new Set(
      [
        ...first.body.bookings,
        ...(await getBookings({ pageSize: 2, page: 2 })).body.bookings,
        ...last.body.bookings,
      ].map((booking) => booking.id),
    );
    expect(noDuplicates.size).toBe(6);
  });

  it('clamps an out-of-range page to the last page', async () => {
    const response = await getBookings({ pageSize: 2, page: 99 });
    expect(response.status).toBe(200);
    expect(response.body.pagination.page).toBe(3);
    expect(response.body.bookings.map(key)).toEqual([
      'Dave Brown 18:00',
      'Bob Jones 19:00',
    ]);
  });

  it('searches member name and email, case-insensitively, on the server', async () => {
    const byName = await getBookings({ search: 'alice' });
    expect(byName.status).toBe(200);
    expect(byName.body.pagination.total).toBe(2);
    expect(byName.body.bookings.map(key).sort()).toEqual([
      'Alice Smith 09:00',
      'Alice Smith 18:00',
    ]);

    const byEmail = await getBookings({ search: 'EXAMPLE.ORG' });
    expect(byEmail.body.pagination.total).toBe(2);
    expect(byEmail.body.bookings.map(key).sort()).toEqual([
      'Bob Jones 09:00',
      'Bob Jones 19:00',
    ]);

    const noMatch = await getBookings({ search: 'nobody-here' });
    expect(noMatch.status).toBe(200);
    expect(noMatch.body.bookings).toEqual([]);
    expect(noMatch.body.pagination).toEqual({
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  });

  it('combines class, session and status filters', async () => {
    const balletOnly = await getBookings({ classId: ballet.id });
    expect(balletOnly.body.pagination.total).toBe(3);

    const balletWaitlist = await getBookings({
      classId: ballet.id,
      status: 'WAITLISTED',
    });
    expect(balletWaitlist.body.bookings.map(key)).toEqual(['Bob Jones 09:00']);

    const oneSession = await getBookings({ sessionId: s1.id });
    expect(oneSession.body.pagination.total).toBe(2);

    const sessionAndStatus = await getBookings({
      sessionId: s1.id,
      status: 'BOOKED',
    });
    expect(sessionAndStatus.body.bookings.map(key)).toEqual(['Alice Smith 09:00']);

    const contradictory = await getBookings({
      classId: pilates.id,
      sessionId: s1.id,
    });
    expect(contradictory.body.pagination.total).toBe(0);
  });

  it('sorts by booked time, status or session in both directions', async () => {
    const oldestFirst = await getBookings({ sort: 'bookedAt', direction: 'asc' });
    expect(oldestFirst.body.bookings.map(key)).toEqual([
      'Alice Smith 09:00',
      'Bob Jones 09:00',
      'Carol White 10:00',
      'Alice Smith 18:00',
      'Dave Brown 18:00',
      'Bob Jones 19:00',
    ]);

    const newestFirst = await getBookings({ sort: 'bookedAt', direction: 'desc' });
    expect(newestFirst.body.bookings.map(key)).toEqual([
      'Bob Jones 19:00',
      'Dave Brown 18:00',
      'Alice Smith 18:00',
      'Carol White 10:00',
      'Bob Jones 09:00',
      'Alice Smith 09:00',
    ]);

    const byStatus = await getBookings({ sort: 'status', direction: 'asc' });
    expect(byStatus.body.bookings.map((booking) => booking.status)).toEqual([
      'ATTENDED',
      'BOOKED',
      'BOOKED',
      'BOOKED',
      'CANCELLED',
      'WAITLISTED',
    ]);
    expect(byStatus.body.bookings.map(key)).toEqual([
      'Bob Jones 19:00',
      'Alice Smith 09:00',
      'Carol White 10:00',
      'Dave Brown 18:00',
      'Alice Smith 18:00',
      'Bob Jones 09:00',
    ]);

    const bySession = await getBookings({ sort: 'session', direction: 'asc' });
    expect(bySession.body.bookings.map(key)).toEqual([
      'Alice Smith 09:00',
      'Bob Jones 09:00',
      'Carol White 10:00',
      'Alice Smith 18:00',
      'Dave Brown 18:00',
      'Bob Jones 19:00',
    ]);

    const latestSessionFirst = await getBookings({
      sort: 'session',
      direction: 'desc',
    });
    expect(latestSessionFirst.body.bookings.map(key)).toEqual([
      'Bob Jones 19:00',
      'Alice Smith 18:00',
      'Dave Brown 18:00',
      'Carol White 10:00',
      'Alice Smith 09:00',
      'Bob Jones 09:00',
    ]);
  });

  it('keeps the single-session contract for staff', async () => {
    const response = await getBookings({ sessionId: s3.id });
    expect(response.status).toBe(200);
    expect(response.body.bookings.map(key)).toEqual([
      'Alice Smith 18:00',
      'Dave Brown 18:00',
    ]);

    const unknown = await getBookings({ sessionId: 'missing-session' });
    expect(unknown.status).toBe(404);
  });
});

describe('instructor booking scope', () => {
  it('shows an instructor only sessions they lead or co-teach', async () => {
    const leading = await getBookings({}, tokens.primary);
    expect(leading.status).toBe(200);
    expect(leading.body.pagination.total).toBe(4);
    expect(leading.body.bookings.map((booking) => booking.sessionId).sort()).toEqual(
      [s1.id, s1.id, s3.id, s3.id].sort(),
    );

    const coTaught = await getBookings({}, tokens.co);
    expect(coTaught.status).toBe(200);
    expect(coTaught.body.bookings.map(key)).toEqual([
      'Alice Smith 18:00',
      'Dave Brown 18:00',
    ]);

    const other = await getBookings({}, tokens.outsider);
    expect(other.body.pagination.total).toBe(2);
    expect(other.body.bookings.map(key)).toEqual(['Carol White 10:00', 'Bob Jones 19:00']);
  });

  it('cannot widen the list with a class or session filter', async () => {
    // s2 is a Ballet session, but Marcus does not teach it.
    const balletAsMarcus = await getBookings({ classId: ballet.id }, tokens.primary);
    expect(balletAsMarcus.body.pagination.total).toBe(2);
    expect(
      balletAsMarcus.body.bookings.every((booking) => booking.sessionId === s1.id),
    ).toBe(true);

    // Asking for someone else's session returns an empty page, not 404, so the
    // response does not reveal whether that session exists.
    const forbiddenSession = await getBookings({ sessionId: s2.id }, tokens.primary);
    expect(forbiddenSession.status).toBe(200);
    expect(forbiddenSession.body.bookings).toEqual([]);
    expect(forbiddenSession.body.pagination.total).toBe(0);

    const searchOutside = await getBookings({ search: 'Carol' }, tokens.primary);
    expect(searchOutside.body.pagination.total).toBe(0);
  });

  it('scopes filter options to the same visible sessions', async () => {
    const staffOptions = await request(app)
      .get('/api/bookings/options')
      .set(auth(tokens.staff));
    expect(staffOptions.status).toBe(200);
    expect(staffOptions.body.classes.map((row) => row.title)).toEqual([
      'Ballet',
      'Pilates',
    ]);
    expect(staffOptions.body.sessions).toHaveLength(4);

    const primaryOptions = await request(app)
      .get('/api/bookings/options')
      .set(auth(tokens.primary));
    expect(primaryOptions.status).toBe(200);
    expect(primaryOptions.body.classes.map((row) => row.title)).toEqual([
      'Ballet',
      'Pilates',
    ]);
    expect(primaryOptions.body.sessions.map((row) => row.id)).toEqual([s1.id, s3.id]);

    const coOptions = await request(app)
      .get('/api/bookings/options')
      .set(auth(tokens.co));
    expect(coOptions.body.classes.map((row) => row.title)).toEqual(['Pilates']);
    expect(coOptions.body.sessions.map((row) => row.id)).toEqual([s3.id]);
    expect(coOptions.body.sessions[0]).toMatchObject({
      classId: pilates.id,
      classTitle: 'Pilates',
      startTime: '18:00',
      room: 'Studio A',
    });
  });

  it('still refuses every instructor mutation', async () => {
    const booking = await prisma.booking.findFirst({
      where: { memberId: alice.id, sessionId: s1.id },
    });

    const responses = await Promise.all([
      request(app)
        .post('/api/bookings')
        .set(auth(tokens.primary))
        .send({ memberId: alice.id, sessionId: s4.id }),
      request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set(auth(tokens.primary)),
      request(app)
        .post(`/api/bookings/${booking.id}/settle`)
        .set(auth(tokens.primary))
        .send({ status: 'ATTENDED' }),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    expect(
      await prisma.booking.count({ where: { sessionId: s4.id } }),
    ).toBe(1);
    expect(
      (await prisma.booking.findUnique({ where: { id: booking.id } })).status,
    ).toBe('BOOKED');
  });
});

describe('booking list validation', () => {
  it('rejects unsupported filters, sorts, directions and page sizes', async () => {
    const cases = [
      { status: 'PENDING' },
      { sort: 'member' },
      { direction: 'sideways' },
      { page: 0 },
      { pageSize: 101 },
      { memberId: alice.id },
    ];

    for (const query of cases) {
      const response = await getBookings(query);
      expect(response.status, JSON.stringify(query)).toBe(422);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('treats empty query values as omitted filters', async () => {
    const response = await getBookings({
      search: '',
      status: '',
      classId: '',
      sessionId: '',
      sort: '',
      direction: '',
      page: '',
      pageSize: '',
    });
    expect(response.status).toBe(200);
    expect(response.body.pagination.page).toBe(1);
    expect(response.body.pagination.pageSize).toBe(20);
    expect(response.body.pagination.total).toBe(6);
    expect(response.body.filters).toMatchObject({
      search: null,
      classId: null,
      sessionId: null,
      status: null,
      sort: 'bookedAt',
      direction: 'asc',
    });
  });

  it('requires authentication for the list and its options', async () => {
    expect((await request(app).get('/api/bookings')).status).toBe(401);
    expect((await request(app).get('/api/bookings/options')).status).toBe(401);
  });
});
