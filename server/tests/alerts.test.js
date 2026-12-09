import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { addDays, formatDateOnly, toDateOnly } from '../src/utils/dates.js';
import { createUserDirect, resetDatabase } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';
const today = toDateOnly(new Date());

let staff;
let instructor;
let members;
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

function makeMember(name, email, dayOffset) {
  return prisma.member.create({
    data: {
      name,
      email,
      membershipExpiry: addDays(today, dayOffset),
    },
  });
}

async function getAlerts(token = tokens.staff) {
  return request(app).get('/api/alerts/memberships').set(auth(token));
}

function dismiss(memberId, expiryDate, token = tokens.staff) {
  return request(app)
    .post(`/api/alerts/memberships/${memberId}/dismiss`)
    .set(auth(token))
    .send(expiryDate === undefined ? {} : { expiryDate });
}

function iso(date) {
  return formatDateOnly(date);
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
  instructor = await createUserDirect({
    name: 'Marcus Lee',
    email: 'marcus@test.local',
    role: 'INSTRUCTOR',
  });

  members = {
    expiredLong: await makeMember('Owen Clarke', 'owen@example.com', -10),
    expiredZoe: await makeMember('Zoe Adams', 'zoe@example.com', -1),
    expiredAmy: await makeMember('Amy Brown', 'amy@example.com', -1),
    today: await makeMember('Luis Romero', 'luis@example.com', 0),
    tomorrow: await makeMember('Hannah Kim', 'hannah@example.com', 1),
    threeDays: await makeMember('Priya Shah', 'priya@example.com', 3),
    sevenDays: await makeMember('Jonas Weber', 'jonas@example.com', 7),
    outside: await makeMember('Nina Park', 'nina@example.com', 8),
  };

  tokens = {
    staff: await login('staff@test.local'),
    instructor: await login('marcus@test.local'),
  };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('membership alert area', () => {
  it('requires staff authentication to read or dismiss alerts', async () => {
    expect(
      (await request(app).get('/api/alerts/memberships')).status,
    ).toBe(401);

    const asInstructor = await getAlerts(tokens.instructor);
    expect(asInstructor.status).toBe(403);
    expect(asInstructor.body.error.code).toBe('FORBIDDEN');

    const dismissAsInstructor = await dismiss(
      members.today.id,
      iso(members.today.membershipExpiry),
      tokens.instructor,
    );
    expect(dismissAsInstructor.status).toBe(403);

    expect(
      (
        await request(app)
          .post(`/api/alerts/memberships/${members.today.id}/dismiss`)
          .send({ expiryDate: iso(members.today.membershipExpiry) })
      ).status,
    ).toBe(401);
  });

  it('lists expired members and expiries inside the next seven days, most urgent first', async () => {
    const response = await getAlerts();
    expect(response.status).toBe(200);

    expect(response.body.count).toBe(7);
    expect(response.body.alerts.map((alert) => alert.name)).toEqual([
      'Owen Clarke',
      'Amy Brown',
      'Zoe Adams',
      'Luis Romero',
      'Hannah Kim',
      'Priya Shah',
      'Jonas Weber',
    ]);
    expect(response.body.alerts.map((alert) => alert.daysUntilExpiry)).toEqual([
      -10, -1, -1, 0, 1, 3, 7,
    ]);
    expect(response.body.today).toBe(today.toISOString());
    expect(response.body.windowEnd).toBe(
      addDays(today, 7).toISOString(),
    );

    const expired = response.body.alerts[0];
    expect(expired).toMatchObject({
      id: members.expiredLong.id,
      name: 'Owen Clarke',
      email: 'owen@example.com',
      status: 'EXPIRED',
    });
    expect(expired.membershipExpiry).toBe(
      addDays(today, -10).toISOString(),
    );

    expect(response.body.alerts[3]).toMatchObject({
      name: 'Luis Romero',
      daysUntilExpiry: 0,
      status: 'EXPIRING',
    });
    expect(response.body.alerts[6]).toMatchObject({
      name: 'Jonas Weber',
      daysUntilExpiry: 7,
      status: 'EXPIRING',
    });
    expect(
      response.body.alerts.some((alert) => alert.name === 'Nina Park'),
    ).toBe(false);
  });

  it('returns an empty alert list when nobody is inside the window', async () => {
    await prisma.member.updateMany({
      data: { membershipExpiry: addDays(today, 30) },
    });

    const response = await getAlerts();
    expect(response.status).toBe(200);
    expect(response.body.alerts).toEqual([]);
    expect(response.body.count).toBe(0);
  });

  it('dismisses one alert for staff, removes it from the list and keeps the dismissal', async () => {
    const expiryDate = iso(members.today.membershipExpiry);
    const response = await dismiss(members.today.id, expiryDate);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      memberId: members.today.id,
      count: 6,
    });
    expect(response.body.expiryDate).toBe(
      members.today.membershipExpiry.toISOString(),
    );

    const after = await getAlerts();
    expect(after.body.count).toBe(6);
    expect(after.body.alerts.some((alert) => alert.id === members.today.id)).toBe(
      false,
    );
    expect(
      after.body.alerts.some((alert) => alert.id === members.tomorrow.id),
    ).toBe(true);

    const stored = await prisma.membershipAlertDismissal.findMany({
      where: { memberId: members.today.id },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      memberId: members.today.id,
      expiryDate: members.today.membershipExpiry,
      dismissedById: staff.id,
    });
  });

  it('treats repeated dismissal of the same expiry as idempotent', async () => {
    const expiryDate = iso(members.threeDays.membershipExpiry);
    expect((await dismiss(members.threeDays.id, expiryDate)).status).toBe(200);
    const second = await dismiss(members.threeDays.id, expiryDate);
    expect(second.status).toBe(200);
    expect(second.body.count).toBe(6);

    expect(
      await prisma.membershipAlertDismissal.count({
        where: { memberId: members.threeDays.id },
      }),
    ).toBe(1);
  });

  it('brings the alert back when a later expiry date again falls inside the window', async () => {
    const originalExpiry = iso(members.threeDays.membershipExpiry);
    expect((await dismiss(members.threeDays.id, originalExpiry)).status).toBe(200);
    expect(
      (await getAlerts()).body.alerts.some((alert) => alert.id === members.threeDays.id),
    ).toBe(false);

    // A new date far outside the window: no alert.
    const later = addDays(today, 40);
    await prisma.member.update({
      where: { id: members.threeDays.id },
      data: { membershipExpiry: later },
    });
    expect(
      (await getAlerts()).body.alerts.some((alert) => alert.id === members.threeDays.id),
    ).toBe(false);

    // A new date that is already inside the window: the old dismissal does not
    // apply because it was tied to a different expiry date.
    await prisma.member.update({
      where: { id: members.threeDays.id },
      data: { membershipExpiry: addDays(today, 5) },
    });
    const returned = await getAlerts();
    const alert = returned.body.alerts.find(
      (row) => row.id === members.threeDays.id,
    );
    expect(alert).toMatchObject({
      daysUntilExpiry: 5,
      status: 'EXPIRING',
    });
  });

  it('rejects a stale expiry date and memberships outside the alert window', async () => {
    const stale = await dismiss(
      members.today.id,
      iso(addDays(today, 3)),
    );
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('ALERT_CHANGED');
    expect(
      await prisma.membershipAlertDismissal.count({
        where: { memberId: members.today.id },
      }),
    ).toBe(0);

    // A member whose expiry is eight days away is not an alert, so it cannot be
    // dismissed early and silently suppressed when it later enters the window.
    const notDue = await dismiss(
      members.outside.id,
      iso(members.outside.membershipExpiry),
    );
    expect(notDue.status).toBe(409);
    expect(notDue.body.error.code).toBe('ALERT_NOT_DUE');
    expect(
      await prisma.membershipAlertDismissal.count({
        where: { memberId: members.outside.id },
      }),
    ).toBe(0);
  });

  it('validates the dismissal payload and unknown members', async () => {
    const missing = await dismiss(members.today.id);
    expect(missing.status).toBe(422);
    expect(missing.body.error.code).toBe('VALIDATION_ERROR');

    const invalid = await dismiss(members.today.id, '2026-02-31');
    expect(invalid.status).toBe(422);

    const extra = await request(app)
      .post(`/api/alerts/memberships/${members.today.id}/dismiss`)
      .set(auth(tokens.staff))
      .send({
        expiryDate: iso(members.today.membershipExpiry),
        memberId: members.today.id,
      });
    expect(extra.status).toBe(422);

    const unknown = await dismiss(
      'missing-member',
      iso(members.today.membershipExpiry),
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');
  });
});
