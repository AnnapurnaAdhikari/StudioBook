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
let coOne;
let coTwo;
let outsider;
let classRow;
let room;
let sessionA;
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

async function makeSession({ dayOffset = 10, startTime = '09:00' } = {}) {
  return prisma.session.create({
    data: {
      classId: classRow.id,
      roomId: room.id,
      primaryInstructorId: primary.id,
      date: addDays(today, dayOffset),
      startTime,
      duration: 60,
      capacity: 10,
    },
  });
}

function addCoInstructor(sessionId, instructorId, token = tokens.staff) {
  return request(app)
    .post(`/api/sessions/${sessionId}/co-instructors`)
    .set(auth(token))
    .send({ instructorId });
}

function removeCoInstructor(sessionId, instructorId, token = tokens.staff) {
  return request(app)
    .delete(`/api/sessions/${sessionId}/co-instructors/${instructorId}`)
    .set(auth(token));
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
  coOne = await createUserDirect({
    name: 'Priya Nair',
    email: 'priya@test.local',
    role: 'INSTRUCTOR',
  });
  coTwo = await createUserDirect({
    name: 'Diego Alvarez',
    email: 'diego@test.local',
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
      description: 'Classical technique.',
      discipline: 'Ballet',
      defaultDuration: 60,
      defaultCapacity: 10,
    },
  });
  room = await prisma.room.create({ data: { name: 'Studio A' } });
  sessionA = await makeSession();

  tokens = {
    staff: await login('staff@test.local'),
    primary: await login('marcus@test.local'),
    coOne: await login('priya@test.local'),
    coTwo: await login('diego@test.local'),
    outsider: await login('nina@test.local'),
  };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('managing co-instructors', () => {
  it('lets staff add several co-instructors and returns them on reads', async () => {
    const first = await addCoInstructor(sessionA.id, coOne.id);
    expect(first.status).toBe(201);
    expect(first.body.session.coInstructors).toEqual([
      expect.objectContaining({ id: coOne.id, name: 'Priya Nair', role: 'INSTRUCTOR' }),
    ]);

    const second = await addCoInstructor(sessionA.id, coTwo.id);
    expect(second.status).toBe(201);
    expect(second.body.session.coInstructors.map((row) => row.id)).toEqual([
      coOne.id,
      coTwo.id,
    ]);

    const shown = await request(app)
      .get(`/api/sessions/${sessionA.id}`)
      .set(auth(tokens.staff));
    expect(shown.status).toBe(200);
    expect(shown.body.session.coInstructors.map((row) => row.id)).toEqual([
      coOne.id,
      coTwo.id,
    ]);

    const listed = await request(app)
      .get('/api/sessions')
      .set(auth(tokens.staff));
    expect(listed.status).toBe(200);
    expect(listed.body.sessions[0].coInstructors).toHaveLength(2);
  });

  it('rejects duplicates, the primary instructor, non-instructors and bad ids', async () => {
    expect((await addCoInstructor(sessionA.id, coOne.id)).status).toBe(201);

    const duplicate = await addCoInstructor(sessionA.id, coOne.id);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ALREADY_CO_INSTRUCTOR');
    expect(duplicate.body.error.message).toContain('already a co-instructor');

    const primaryAttempt = await addCoInstructor(sessionA.id, primary.id);
    expect(primaryAttempt.status).toBe(409);
    expect(primaryAttempt.body.error.code).toBe('PRIMARY_INSTRUCTOR');

    const staffAttempt = await addCoInstructor(sessionA.id, staff.id);
    expect(staffAttempt.status).toBe(422);
    expect(staffAttempt.body.error.code).toBe('NOT_AN_INSTRUCTOR');

    const missingInstructor = await addCoInstructor(sessionA.id, 'missing-user');
    expect(missingInstructor.status).toBe(404);

    const missingSession = await addCoInstructor('missing-session', coOne.id);
    expect(missingSession.status).toBe(404);

    const empty = await request(app)
      .post(`/api/sessions/${sessionA.id}/co-instructors`)
      .set(auth(tokens.staff))
      .send({});
    expect(empty.status).toBe(422);

    const extra = await request(app)
      .post(`/api/sessions/${sessionA.id}/co-instructors`)
      .set(auth(tokens.staff))
      .send({ instructorId: coTwo.id, role: 'STAFF' });
    expect(extra.status).toBe(422);

    expect(await prisma.sessionInstructor.count()).toBe(1);
  });

  it('allows one instructor to co-teach many sessions', async () => {
    const sessionB = await makeSession({ startTime: '11:00' });
    const sessionC = await makeSession({ startTime: '13:00' });

    expect((await addCoInstructor(sessionA.id, coOne.id)).status).toBe(201);
    expect((await addCoInstructor(sessionB.id, coOne.id)).status).toBe(201);
    expect((await addCoInstructor(sessionC.id, coOne.id)).status).toBe(201);

    const mine = await request(app)
      .get('/api/sessions/mine')
      .set(auth(tokens.coOne));
    expect(mine.status).toBe(200);
    expect(mine.body.sessions.map((row) => row.id)).toEqual([
      sessionA.id,
      sessionB.id,
      sessionC.id,
    ]);
    expect(
      mine.body.sessions.every((row) =>
        row.coInstructors.some((instructor) => instructor.id === coOne.id),
      ),
    ).toBe(true);
  });

  it('removes a co-instructor in place and refuses unknown assignments', async () => {
    await addCoInstructor(sessionA.id, coOne.id);
    await addCoInstructor(sessionA.id, coTwo.id);

    const removed = await removeCoInstructor(sessionA.id, coOne.id);
    expect(removed.status).toBe(200);
    expect(removed.body.session.coInstructors.map((row) => row.id)).toEqual([
      coTwo.id,
    ]);

    const again = await removeCoInstructor(sessionA.id, coOne.id);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe('CO_INSTRUCTOR_NOT_FOUND');

    const missingSession = await removeCoInstructor('missing-session', coOne.id);
    expect(missingSession.status).toBe(404);

    expect(await prisma.sessionInstructor.count()).toBe(1);
  });

  it('only deletes the assignment, never the instructor account', async () => {
    await addCoInstructor(sessionA.id, coOne.id);
    await removeCoInstructor(sessionA.id, coOne.id);

    expect(await prisma.user.findUnique({ where: { id: coOne.id } })).not.toBeNull();
    expect(await prisma.session.findUnique({ where: { id: sessionA.id } })).not.toBeNull();
  });
});

describe('instructor timetable', () => {
  it('returns exactly the sessions where the caller is primary or co-instructor', async () => {
    const coTaught = await makeSession({ startTime: '11:00' });
    const untaught = await makeSession({ startTime: '13:00' });
    await prisma.session.update({
      where: { id: untaught.id },
      data: { primaryInstructorId: outsider.id },
    });
    await addCoInstructor(coTaught.id, coOne.id);

    const coOneList = await request(app)
      .get('/api/sessions/mine')
      .set(auth(tokens.coOne));
    expect(coOneList.status).toBe(200);
    expect(coOneList.body.sessions.map((row) => row.id)).toEqual([coTaught.id]);
    expect(coOneList.body.sessions[0].class.title).toBe('Morning Ballet');
    expect(coOneList.body.sessions[0].primaryInstructor.name).toBe('Marcus Lee');

    const primaryList = await request(app)
      .get('/api/sessions/mine')
      .set(auth(tokens.primary));
    expect(primaryList.status).toBe(200);
    expect(primaryList.body.sessions.map((row) => row.id)).toEqual([
      sessionA.id,
      coTaught.id,
    ]);

    const outsiderList = await request(app)
      .get('/api/sessions/mine')
      .set(auth(tokens.outsider));
    expect(outsiderList.status).toBe(200);
    expect(outsiderList.body.sessions.map((row) => row.id)).toEqual([untaught.id]);

    const coTwoList = await request(app)
      .get('/api/sessions/mine')
      .set(auth(tokens.coTwo));
    expect(coTwoList.body.sessions).toEqual([]);
  });

  it('keeps the instructor list read-only and staff-only on the schedule', async () => {
    expect((await addCoInstructor(sessionA.id, coOne.id)).status).toBe(201);

    const staffMine = await request(app)
      .get('/api/sessions/mine')
      .set(auth(tokens.staff));
    expect(staffMine.status).toBe(403);

    const instructorSchedule = await request(app)
      .get('/api/sessions')
      .set(auth(tokens.coOne));
    expect(instructorSchedule.status).toBe(403);

    const instructorAdd = await addCoInstructor(sessionA.id, coTwo.id, tokens.coOne);
    expect(instructorAdd.status).toBe(403);

    const instructorRemove = await removeCoInstructor(
      sessionA.id,
      coOne.id,
      tokens.coOne,
    );
    expect(instructorRemove.status).toBe(403);

    const unauthenticated = await request(app).get('/api/sessions/mine');
    expect(unauthenticated.status).toBe(401);

    expect(await prisma.sessionInstructor.count()).toBe(1);
  });
});

describe('session deletion', () => {
  it('cascades co-instructor assignments with the session', async () => {
    const removable = await makeSession({ startTime: '15:00' });
    await addCoInstructor(removable.id, coOne.id);

    const response = await request(app)
      .delete(`/api/sessions/${removable.id}`)
      .set(auth(tokens.staff));
    expect(response.status).toBe(200);

    expect(
      await prisma.sessionInstructor.count({ where: { sessionId: removable.id } }),
    ).toBe(0);
  });
});
