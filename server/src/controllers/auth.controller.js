import { authenticate, register, serializeUser } from '../services/auth.service.js';
import {
  buildGoogleAuthorizationUrl,
  completeGoogleSignIn,
  googleErrorSlug,
  isGoogleConfigured,
  verifyGoogleState,
} from '../services/google.service.js';
import { primaryClientOrigin } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export async function login(req, res) {
  const result = await authenticate(req.body);
  res.json(result);
}

export async function registerAccount(req, res) {
  const result = await register(req.body);
  res.status(201).json(result);
}

// Public capability probe so the sign-in screen can show Google only when it is
// actually configured, instead of offering a button that dead-ends.
export function providers(req, res) {
  res.json({ google: isGoogleConfigured(), registration: true });
}

export function googleStart(req, res) {
  try {
    res.redirect(buildGoogleAuthorizationUrl());
  } catch (error) {
    res.redirect(
      `${primaryClientOrigin}/login#error=${googleErrorSlug(error)}`,
    );
  }
}

export async function googleCallback(req, res) {
  const failureUrl = `${primaryClientOrigin}/login`;

  try {
    if (req.query.error) {
      return res.redirect(`${failureUrl}#error=google_denied`);
    }
    if (!req.query.code || !req.query.state) {
      throw new HttpError(
        400,
        'Google sign-in response was incomplete',
        'INVALID_OAUTH_STATE',
      );
    }

    verifyGoogleState(String(req.query.state));
    const result = await completeGoogleSignIn(String(req.query.code));

    // The token travels in the fragment, which browsers do not send to servers,
    // so it stays out of proxy and access logs.
    return res.redirect(
      `${primaryClientOrigin}/auth/callback#token=${encodeURIComponent(result.token)}`,
    );
  } catch (error) {
    return res.redirect(`${failureUrl}#error=${googleErrorSlug(error)}`);
  }
}

export async function me(req, res) {
  res.json({ user: serializeUser(req.user) });
}

// JWTs are stateless. Logging out means the client discards its token; the
// endpoint exists so the action is explicit and testable. A production system
// needing immediate server-side revocation would keep a token denylist or use
// short-lived tokens with refresh rotation.
export async function logout(req, res) {
  res.json({ message: 'Signed out' });
}
