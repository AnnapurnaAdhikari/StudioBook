import { z } from 'zod';
import { dateOnly } from './common.js';

// The client sends the expiry date it actually displayed. The service compares
// it with the member's current expiry so a stale dismissal cannot suppress a
// newer alert.
export const dismissMembershipAlertSchema = z
  .object({ expiryDate: dateOnly })
  .strict();
