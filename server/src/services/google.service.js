import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { apiOrigin, env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { hashPassword } from '../lib/password.js';
import { signToken } from '../lib/tokens.js';
import { serializeUser } from './auth.service.js';
import { HttpError } from '../utils/httpError.js';
import { ROLES } from '../constants.js';

const ISSUER = 'studio-booking';
const OAUTH_AUDIENCE = 'google-oauth';
const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export function isGoogleConfigured() {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function googleRedirectUri() {
  return (
    env.GOOGLE_REDIRECT_URI || `${apiOrigin}/api/auth/google/callback`
  );
}

// The state is a short-lived signed JWT rather than a server-side session. It
// proves that the callback started at this API and cannot be forged by a third
// party, without adding session storage to a stateless deployment.
export function createGoogleState() {
  return jwt.sign({ purpose: 'google-oauth' }, env.JWT_SECRET, {
    expiresIn: '10m',
    issuer: ISSUER,
    audience: OAUTH_AUDIENCE,
  });
}

export function verifyGoogleState(state) {
  let payload;
  try {
    payload = jwt.verify(state, env.JWT_SECRET, {
      issuer: ISSUER,
      audience: OAUTH_AUDIENCE,
    });
  } catch {
    throw new HttpError(401, 'Invalid Google sign-in state', 'INVALID_OAUTH_STATE');
  }
  if (payload.purpose !== 'google-oauth') {
    throw new HttpError(401, 'Invalid Google sign-in state', 'INVALID_OAUTH_STATE');
  }
  return payload;
}

export function buildGoogleAuthorizationUrl() {
  if (!isGoogleConfigured()) {
    throw new HttpError(
      503,
      'Google sign-in is not configured on this deployment',
      'GOOGLE_NOT_CONFIGURED',
    );
  }

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state: createGoogleState(),
    // Offline access is not needed; the app only reads the profile once.
    access_type: 'online',
    prompt: 'select_account',
  });

  return `${AUTHORIZE_URL}?${params.toString()}`;
}

async function exchangeCodeForToken(code) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(),
      grant_type: 'authorization_code',
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new HttpError(
      502,
      'Google sign-in could not be completed',
      'GOOGLE_EXCHANGE_FAILED',
    );
  }
  return data.access_token;
}

async function fetchGoogleProfile(accessToken) {
  const response = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(
      502,
      'Google profile could not be read',
      'GOOGLE_PROFILE_FAILED',
    );
  }

  const emailVerified = data.email_verified === true || data.email_verified === 'true';
  if (!data.email || !emailVerified) {
    throw new HttpError(
      403,
      'Google did not return a verified email address',
      'GOOGLE_EMAIL_UNVERIFIED',
    );
  }

  return {
    email: String(data.email).trim().toLowerCase(),
    name: String(data.name || data.email.split('@')[0]).trim().slice(0, 120),
  };
}

// A Google user is matched by the verified email address. Unknown addresses get
// an instructor account, the same role public registration creates; staff
// access is never granted by an OAuth login.
export async function completeGoogleSignIn(code) {
  const accessToken = await exchangeCodeForToken(code);
  const profile = await fetchGoogleProfile(accessToken);

  let user = await prisma.user.findUnique({ where: { email: profile.email } });

  if (!user) {
    try {
      user = await prisma.user.create({
        data: {
          name: profile.name,
          email: profile.email,
          role: ROLES.INSTRUCTOR,
          // Google users never use this random password; it exists because the
          // password column is required and keeps one account model.
          passwordHash: await hashPassword(randomBytes(32).toString('hex')),
        },
      });
    } catch (error) {
      if (error?.code === 'P2002') {
        user = await prisma.user.findUnique({ where: { email: profile.email } });
      } else {
        throw error;
      }
    }
  }

  if (!user) {
    throw new HttpError(
      502,
      'Google sign-in could not be completed',
      'GOOGLE_PROFILE_FAILED',
    );
  }

  return { token: signToken(user), user: serializeUser(user) };
}

const ERROR_SLUGS = {
  GOOGLE_NOT_CONFIGURED: 'google_not_configured',
  GOOGLE_EXCHANGE_FAILED: 'google_exchange_failed',
  GOOGLE_PROFILE_FAILED: 'google_profile_failed',
  GOOGLE_EMAIL_UNVERIFIED: 'google_email_unverified',
  INVALID_OAUTH_STATE: 'google_invalid_state',
};

export function googleErrorSlug(error) {
  return ERROR_SLUGS[error?.code] || 'google_sign_in_failed';
}
