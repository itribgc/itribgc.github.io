import {seatTesters} from '../meetings/config.mjs';

// Only staff can enter. A seat tester who also holds office retains a non-manager view.
export function cabinRole(user, staff) {
  if (!user?.uid || user.isAnonymous || !staff) return null;
  if (Object.hasOwn(seatTesters, user.uid)) return 'member';
  return 'staff';
}
