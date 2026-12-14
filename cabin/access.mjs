import {seatTesters} from '../meetings/config.mjs';

// Only the named pilot accounts, never the public meetings switch.
// A pilot always uses the member view here, even if testing other officer tools.
export function cabinRole(user, staff) {
  if (!user?.uid || user.isAnonymous) return null;
  if (Object.hasOwn(seatTesters, user.uid)) return 'member';
  return staff ? 'staff' : null;
}
