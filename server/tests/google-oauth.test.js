import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import {
  completeGoogleSignIn,
  createGoogleState,
  verifyGoogleState,
} from '../src/services/google.service.js';
import { resetDatabase, createUserDirect } from './helpers/db.js';

const app = createApp();
const PASSWORD = 'Password123!';

function googleResponses({ profile, tokenStatus = 200 } = {}) {
  return vi.fn(async (url) => {
    if (String(url).includes('oauth2.googleapis.com/token')) {
      return {
        ok: tokenStatus === 200,
        status: tokenStatus,
        json: async () =>
          tokenStatus === 200 ? { access_token: 'google-access-token' } : {},
      };
    }
    if (String(url).includes('openidconnect.googleapis.com/v1/userinfo')) {
      return { ok: true, status: 200, json: async () => profile };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Google OAuth state', () => {
  it('round-trips a signed state and rejects a tampered one', () => {
    const state = createGoogleState();
    expect(verifyGoogleState(state).purpose).toBe('google-oauth');

    expect(() => verifyGoogleState(`${state}tampered`)).toThrowError(
      /Invalid Google sign-in state/,
    );
  });
});

describe('GET /api/auth/google', () => {
  it('redirects back to the sign-in screen when Google is not configured', async () => {
    const res = await request(app).get('/api/auth/google');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(
      'http://localhost:5173/login#error=google_not_configured',
    );
  });
});

describe('GET /api/auth/google/callback', () => {
  it('redirects with an error when the response is incomplete', async () => {
    const res = await request(app).get('/api/auth/google/callback');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(
      'http://localhost:5173/login#error=google_invalid_state',
    );
  });

  it('signs an existing staff user in and preserves their role', async () => {
    const staff = await createUserDirect({
      name: 'Google Staff',
      email: 'google.staff@test.local',
      password: PASSWORD,
      role: 'STAFF',
    });
    vi.stubGlobal(
      'fetch',
      googleResponses({
        profile: {
          email: 'Google.Staff@Test.Local',
          name: 'Google Staff',
          email_verified: true,
        },
      }),
    );

    const state = createGoogleState();
    const res = await request(app).get(
      `/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
    );

    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(
      /^http:\/\/localhost:5173\/auth\/callback#token=/,
    );

    const token = decodeURIComponent(res.headers.location.split('#token=')[1]);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(staff.id);
    expect(me.body.user.role).toBe('STAFF');

    const count = await prisma.user.count({
      where: { email: 'google.staff@test.local' },
    });
    expect(count).toBe(1);
  });

  it('creates an instructor account for a new verified Google email', async () => {
    vi.stubGlobal(
      'fetch',
      googleResponses({
        profile: {
          email: 'fresh.google@test.local',
          name: 'Fresh Google',
          email_verified: true,
        },
      }),
    );

    const state = createGoogleState();
    const res = await request(app).get(
      `/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
    );

    expect(res.status).toBe(302);
    const created = await prisma.user.findUnique({
      where: { email: 'fresh.google@test.local' },
    });
    expect(created).not.toBeNull();
    expect(created.role).toBe('INSTRUCTOR');
    expect(created.name).toBe('Fresh Google');
    expect(created.passwordHash).not.toBe('');
  });
});

describe('completeGoogleSignIn', () => {
  it('rejects an unverified Google email without creating an account', async () => {
    vi.stubGlobal(
      'fetch',
      googleResponses({
        profile: {
          email: 'unverified@test.local',
          name: 'Unverified',
          email_verified: false,
        },
      }),
    );

    await expect(completeGoogleSignIn('abc')).rejects.toMatchObject({
      code: 'GOOGLE_EMAIL_UNVERIFIED',
      status: 403,
    });
    expect(
      await prisma.user.findUnique({ where: { email: 'unverified@test.local' } }),
    ).toBeNull();
  });

  it('surfaces a failed code exchange as a 502', async () => {
    vi.stubGlobal('fetch', googleResponses({ tokenStatus: 400 }));

    await expect(completeGoogleSignIn('abc')).rejects.toMatchObject({
      code: 'GOOGLE_EXCHANGE_FAILED',
      status: 502,
    });
  });
});
