import {seatTesters,MEETINGS_PUBLIC_ENABLED} from '../meetings/config.mjs';
import {watchStaff} from '../officer-center/role.mjs';

export function watchAttendance(db,user,change) {
  if(!user || user.isAnonymous){change(false,false);return ()=>{};}
  return watchStaff(db,user,staff=>change(MEETINGS_PUBLIC_ENABLED||staff||Object.hasOwn(seatTesters,user.uid),staff));
}
