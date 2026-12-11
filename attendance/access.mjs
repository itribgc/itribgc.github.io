import {seatTesters} from '../meetings/config.mjs';
import {watchStaff} from '../officer-center/role.mjs';

export function watchAttendance(db,user,change) {
  if(!user || user.isAnonymous){change(false,false);return ()=>{};}
  return watchStaff(db,user,staff=>change(staff||Object.hasOwn(seatTesters,user.uid),staff));
}
