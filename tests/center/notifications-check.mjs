import assert from 'node:assert/strict';
import test from 'node:test';
import {nextOccurrence} from '../../server/notifications/schedule.mjs';
import {redirectForNotification} from '../../pwa-test/notification-route.mjs';

const site = 'https://itribgc.github.io';
test('staff notification preserves the selected thread through login',()=>{
  const start=new URL('/pwa-test/officer-center/?from=notification&member=abc_123',site);
  const login=new URL(redirectForNotification('/login/',start),site);
  assert.equal(redirectForNotification('/',login),'/pwa-test/officer-center/?member=abc_123');
});
test('notification survives login, mandatory password change and reauthentication', () => {
  let location = new URL('/official-chat/?from=notification',site);
  for (const route of ['/login/','/change-password/','/login/?passwordChanged=1']) {
    location = new URL(redirectForNotification(route,location),site);
    assert.equal(location.searchParams.get('noticeTarget'),'/official-chat/');
  }
  assert.equal(redirectForNotification('/',location),'/official-chat/');
});
test('ordinary navigation and unrecognized destinations use the existing fallback', () => {
  for (const path of ['/login/','/login/?noticeTarget=//outside.example','/login/?noticeTarget=%2Fadmin%2F','/login/?noticeTarget=%2F%255C%2Foutside']) {
    assert.equal(redirectForNotification('/',new URL(path,site)),'/');
  }
});
test('weekly Taipei schedule rolls across years and never repeats the same occurrence', () => {
  const schedule={kind:'weekly',weekday:3,time:'20:00'};
  const start=Date.parse('2026-12-30T12:00Z');
  assert.equal(nextOccurrence(schedule,start-1),start);
  assert.equal(nextOccurrence(schedule,start),Date.parse('2027-01-06T12:00Z'));
});
test('one-time deadlines, leap years and invalid calendar dates', () => {
  const schedule={kind:'once',date:'2028-02-29',time:'00:00'};
  const instant=Date.parse('2028-02-28T16:00Z');
  assert.equal(nextOccurrence(schedule,0),instant);
  assert.equal(nextOccurrence(schedule,instant),null);
  assert.throws(()=>nextOccurrence({...schedule,date:'2027-02-29'},0));
  assert.throws(()=>nextOccurrence({...schedule,time:'24:00'},0));
});
