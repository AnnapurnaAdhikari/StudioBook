import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import {
  addDays,
  formatDateOnly,
  startOfWeek,
  toDateOnly,
} from '../src/utils/dates.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';

const today = toDateOnly(new Date());
const weekStart = startOfWeek(new Date());

let staff;
let marcus;
let priya;
let nina;
let ballet;
let pilates;
let yoga;
let hipHop;
let room;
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

function getDashboard(token) {
  return request(app).get('/api/dashboard').set(auth(token));
}

async function makeSession({
  classRow = ballet,
  instructorId = marcus.id,
  date = today,
  startTime = '09:00',
}) {
  return prisma.session.create({
    data: {
      classId: classRow.id,
      roomId: room.id,
      primaryInstructorId: instructorId,
      date,
      startTime,
      duration: 60,
      capacity: 12,
    },
  });
}

async function makeMember(name) {
  return prisma.member.create({
    data: {
      name,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@test.local`,
      membershipExpiry: addDays(today, 90),
    },
  });
}

async function makeBooking({
  member,
  session,
  status = 'BOOKED',
  bookedAt = new Date(),
}) {
  return prisma.booking.create({
    data: {
      memberId: member.id,
      sessionId: session.id,
      status,
      activeSlot: ['BOOKED', 'WAITLISTED'].includes(status) ? 1 : null,
      bookedAt,
      cancelledAt: status === 'CANCELLED' ? bookedAt : null,
      settledAt: ['ATTENDED', 'NO_SHOW'].includes(status) ? bookedAt : null,
    },
  });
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
  marcus = await createUserDirect({
    name: 'Marcus Lee',
    email: 'marcus@test.local',
    role: 'INSTRUCTOR',
  });
  priya = await createUserDirect({
    name: 'Priya Nair',
    email: 'priya@test.local',
    role: 'INSTRUCTOR',
  });
  nina = await createUserDirect({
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
      defaultCapacity: 12,
    },
  });
  pilates = await prisma.class.create({
    data: {
      title: 'Pilates',
      description: 'Core strength.',
      discipline: 'Pilates',
      defaultDuration: 45,
      defaultCapacity: 12,
    },
  });
  yoga = await prisma.class.create({
    data: {
      title: 'Yoga',
      description: 'Breath-led movement.',
      discipline: 'Yoga',
      defaultDuration: 60,
      defaultCapacity: 12,
    },
  });
  hipHop = await prisma.class.create({
    data: {
      title: 'Hip Hop',
      description: 'Street dance.',
      discipline: 'Street',
      defaultDuration: 45,
      defaultCapacity: 12,
    },
  });
  room = await prisma.room.create({ data: { name: 'Studio A' } });

  tokens = {
    staff: await login('staff@test.local'),
    marcus: await login('marcus@test.local'),
    priya: await login('priya@test.local'),
    nina: await login('nina@test.local'),
  };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('dashboard analytics', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns zeroed headline numbers and eight empty weeks with no data', async () => {
    const res = await getDashboard(tokens.staff);

    expect(res.status).toBe(200);
    expect(res.body.scope).toEqual({ type: 'STUDIO', label: 'Studio-wide' });
    expect(res.body.generatedAt).toEqual(expect.any(String));
    expect(res.body.headline).toEqual({
      sessionsToday: 0,
      bookingsMadeToday: 0,
      noShowsThisWeek: 0,
      waitlistedMembers: 0,
    });
    expect(res.body.breakdowns.byStatus).toEqual([
      { status: 'BOOKED', count: 0 },
      { status: 'WAITLISTED', count: 0 },
      { status: 'ATTENDED', count: 0 },
      { status: 'NO_SHOW', count: 0 },
      { status: 'CANCELLED', count: 0 },
    ]);
    expect(res.body.breakdowns.byClass).toEqual([]);
    expect(res.body.attendanceByWeek).toHaveLength(8);
    expect(res.body.attendanceByWeek.every((week) => week.attended === 0)).toBe(
      true,
    );
    expect(res.body.attendanceByWeek[7].weekStart).toBe(formatDateOnly(weekStart));
  });

  it('computes the four headline numbers for staff', async () => {
    const todaySession = await makeSession({
      classRow: ballet,
      instructorId: marcus.id,
      date: today,
    });
    const todayOther = await makeSession({
      classRow: pilates,
      instructorId: nina.id,
      date: today,
      startTime: '11:00',
    });
    const weekSession = await makeSession({
      classRow: yoga,
      instructorId: priya.id,
      date: weekStart,
      startTime: '08:00',
    });
    const futureA = await makeSession({
      classRow: ballet,
      instructorId: marcus.id,
      date: addDays(today, 4),
      startTime: '09:00',
    });
    const futureB = await makeSession({
      classRow: pilates,
      instructorId: priya.id,
      date: addDays(today, 5),
      startTime: '10:00',
    });

    const ada = await makeMember('Ada Lovelace');
    const grace = await makeMember('Grace Hopper');

    await makeBooking({ member: ada, session: todaySession, status: 'BOOKED' });
    await makeBooking({
      member: grace,
      session: weekSession,
      status: 'NO_SHOW',
      bookedAt: addDays(today, -1),
    });
    // The same member appears on two waitlists; the count is distinct members.
    await makeBooking({
      member: ada,
      session: futureA,
      status: 'WAITLISTED',
      bookedAt: addDays(today, -1),
    });
    await makeBooking({
      member: grace,
      session: futureB,
      status: 'WAITLISTED',
      bookedAt: addDays(today, -1),
    });
    await makeBooking({
      member: ada,
      session: todayOther,
      status: 'BOOKED',
      bookedAt: addDays(today, -1),
    });

    const res = await getDashboard(tokens.staff);

    expect(res.status).toBe(200);
    expect(res.body.headline).toEqual({
      sessionsToday: 2,
      bookingsMadeToday: 1,
      noShowsThisWeek: 1,
      waitlistedMembers: 2,
    });
  });

  it('breaks bookings down by current status and by class', async () => {
    const balletSession = await makeSession({
      classRow: ballet,
      date: addDays(today, 3),
    });
    const pilatesSession = await makeSession({
      classRow: pilates,
      instructorId: priya.id,
      date: addDays(today, 4),
      startTime: '10:00',
    });

    const members = await Promise.all(
      ['Ada', 'Grace', 'Alan', 'Edsger', 'Barbara'].map((name) =>
        makeMember(`${name} Tester`),
      ),
    );

    await makeBooking({ member: members[0], session: balletSession, status: 'BOOKED' });
    await makeBooking({ member: members[1], session: balletSession, status: 'ATTENDED' });
    await makeBooking({ member: members[2], session: balletSession, status: 'CANCELLED' });
    await makeBooking({ member: members[3], session: pilatesSession, status: 'BOOKED' });
    await makeBooking({ member: members[4], session: pilatesSession, status: 'NO_SHOW' });

    const res = await getDashboard(tokens.staff);

    expect(res.status).toBe(200);
    expect(res.body.breakdowns.byStatus).toEqual([
      { status: 'BOOKED', count: 2 },
      { status: 'WAITLISTED', count: 0 },
      { status: 'ATTENDED', count: 1 },
      { status: 'NO_SHOW', count: 1 },
      { status: 'CANCELLED', count: 1 },
    ]);
    expect(res.body.breakdowns.byClass).toEqual([
      {
        classId: ballet.id,
        title: 'Ballet',
        archived: false,
        count: 3,
      },
      {
        classId: pilates.id,
        title: 'Pilates',
        archived: false,
        count: 2,
      },
    ]);
  });

  it('buckets attendance into the last eight Monday-based weeks', async () => {
    const members = await Promise.all(
      ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((name) =>
        makeMember(`${name} Member`),
      ),
    );

    const currentSession = await makeSession({
      date: weekStart,
      startTime: '08:00',
    });
    const previousSession = await makeSession({
      date: addDays(weekStart, -7),
      startTime: '08:00',
    });
    const olderSession = await makeSession({
      date: addDays(weekStart, -21),
      startTime: '08:00',
    });
    const tooOldSession = await makeSession({
      date: addDays(weekStart, -56),
      startTime: '08:00',
    });

    await makeBooking({ member: members[0], session: currentSession, status: 'ATTENDED' });
    await makeBooking({ member: members[1], session: currentSession, status: 'NO_SHOW' });
    await makeBooking({ member: members[2], session: previousSession, status: 'ATTENDED' });
    await makeBooking({ member: members[3], session: previousSession, status: 'CANCELLED' });
    await makeBooking({ member: members[4], session: olderSession, status: 'ATTENDED' });
    await makeBooking({ member: members[5], session: tooOldSession, status: 'ATTENDED' });

    const res = await getDashboard(tokens.staff);

    expect(res.status).toBe(200);
    const weeks = res.body.attendanceByWeek;
    expect(weeks).toHaveLength(8);
    expect(weeks[0].weekStart).toBe(formatDateOnly(addDays(weekStart, -49)));
    expect(weeks[7].weekStart).toBe(formatDateOnly(weekStart));

    const byStart = Object.fromEntries(weeks.map((week) => [week.weekStart, week]));
    expect(byStart[formatDateOnly(weekStart)]).toMatchObject({
      attended: 1,
      noShow: 1,
      cancelled: 0,
    });
    expect(byStart[formatDateOnly(addDays(weekStart, -7))]).toMatchObject({
      attended: 1,
      noShow: 0,
      cancelled: 1,
    });
    expect(byStart[formatDateOnly(addDays(weekStart, -21))]).toMatchObject({
      attended: 1,
      noShow: 0,
      cancelled: 0,
    });

    // The eight-weeks-ago session falls outside the reporting window.
    expect(weeks.reduce((sum, week) => sum + week.attended, 0)).toBe(3);
  });

  it('scopes an instructor to sessions they lead or co-teach', async () => {
    const marcusSession = await makeSession({
      classRow: ballet,
      instructorId: marcus.id,
      date: today,
      startTime: '09:00',
    });
    const coSession = await makeSession({
      classRow: pilates,
      instructorId: nina.id,
      date: today,
      startTime: '11:00',
    });
    const priyaSession = await makeSession({
      classRow: yoga,
      instructorId: priya.id,
      date: weekStart,
      startTime: '08:00',
    });
    const outsiderSession = await makeSession({
      classRow: hipHop,
      instructorId: nina.id,
      date: today,
      startTime: '15:00',
    });

    await prisma.sessionInstructor.create({
      data: { sessionId: coSession.id, instructorId: priya.id },
    });

    const [ada, grace, alan, carol, bob] = await Promise.all(
      ['Ada', 'Grace', 'Alan', 'Carol', 'Bob'].map((name) =>
        makeMember(`${name} Scoped`),
      ),
    );

    await makeBooking({ member: ada, session: marcusSession, status: 'BOOKED' });
    await makeBooking({ member: grace, session: marcusSession, status: 'WAITLISTED' });
    await makeBooking({ member: alan, session: coSession, status: 'BOOKED' });
    await makeBooking({ member: carol, session: priyaSession, status: 'NO_SHOW' });
    await makeBooking({ member: bob, session: outsiderSession, status: 'WAITLISTED' });

    const asStaff = await getDashboard(tokens.staff);
    expect(asStaff.body.headline).toMatchObject({
      sessionsToday: 3,
      noShowsThisWeek: 1,
      waitlistedMembers: 2,
    });

    const asMarcus = await getDashboard(tokens.marcus);
    expect(asMarcus.status).toBe(200);
    expect(asMarcus.body.scope).toEqual({
      type: 'INSTRUCTOR',
      label: 'Your sessions',
    });
    expect(asMarcus.body.headline).toMatchObject({
      sessionsToday: 1,
      noShowsThisWeek: 0,
      waitlistedMembers: 1,
    });
    expect(asMarcus.body.breakdowns.byClass.map((row) => row.title)).toEqual([
      'Ballet',
    ]);

    // Priya sees the session she co-teaches as well as the one she leads.
    const asPriya = await getDashboard(tokens.priya);
    expect(asPriya.body.headline).toMatchObject({
      sessionsToday: 1,
      noShowsThisWeek: 1,
      waitlistedMembers: 0,
    });
    expect(
      asPriya.body.breakdowns.byClass.map((row) => row.title).sort(),
    ).toEqual(['Pilates', 'Yoga']);

    // Nina leads the co-taught session and the outsider session, but must not
    // see Marcus's or Priya's bookings.
    const asNina = await getDashboard(tokens.nina);
    expect(asNina.body.headline).toMatchObject({
      sessionsToday: 2,
      noShowsThisWeek: 0,
      waitlistedMembers: 1,
    });
    expect(
      asNina.body.breakdowns.byClass.map((row) => row.title).sort(),
    ).toEqual(['Hip Hop', 'Pilates']);
  });
});
