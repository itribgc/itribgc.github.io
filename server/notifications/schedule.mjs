const minute = 60_000;
const day = 24 * 60 * minute;
const taipeiOffset = 8 * 60 * minute;

export function nextOccurrence(schedule, after) {
  if (!Number.isFinite(after) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.time)) throw Error('請填寫有效時間');
  const [hour, minutes] = schedule.time.split(':').map(Number);
  if (schedule.kind === 'once') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(schedule.date)) throw Error('請填寫有效日期');
    const instant = Date.parse(schedule.date + 'T' + schedule.time + ':00+08:00');
    if (!Number.isFinite(instant) || new Date(instant + taipeiOffset).toISOString().slice(0,10) !== schedule.date) throw Error('請填寫有效日期');
    return instant > after ? instant : null;
  }
  if (schedule.kind !== 'weekly' || !Number.isInteger(schedule.weekday) || schedule.weekday < 0 || schedule.weekday > 6) throw Error('請選擇有效星期');
  const local = new Date(after + taipeiOffset);
  const daysAhead = (schedule.weekday - local.getUTCDay() + 7) % 7;
  const candidate = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + daysAhead, hour, minutes) - taipeiOffset;
  return candidate > after ? candidate : candidate + 7 * day;
}
