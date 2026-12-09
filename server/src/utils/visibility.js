import { ROLES } from '../constants.js';

// A session is visible to staff everywhere, while an instructor sees only the
// sessions they lead or co-teach. The user id always comes from the verified
// token. Keeping this in one helper means the booking list and the dashboard
// cannot drift apart in what they consider visible.
export function sessionVisibilityWhere(user) {
  if (!user || user.role === ROLES.STAFF) return {};
  if (user.role === ROLES.INSTRUCTOR) {
    return {
      OR: [
        { primaryInstructorId: user.id },
        { coInstructors: { some: { instructorId: user.id } } },
      ],
    };
  }
  // No valid token can carry another role, but fail closed if one ever does.
  return { id: '__no_visible_session__' };
}
