// Local export only. Calendar entries intentionally contain no financial amounts.
import { addDays } from './haul.js';
export function calendarText({ due, annual }) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ragad//Pengingat//ID'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  for (const [key, date, title] of [
    ['haul', due, 'Periksa haul di Ragad'],
    ['annual', annual, 'Tanggal zakat tahunan di Ragad'],
  ]) {
    if (!date) continue;
    const compact = (d) => d.replaceAll('-', '');
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + key + '-' + compact(date) + '@ragad.local',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + compact(date),
      'DTEND;VALUE=DATE:' + compact(addDays(date, 1)),
      'SUMMARY:' + title,
      'BEGIN:VALARM',
      'TRIGGER:-P7D',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + title,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:PT0S',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + title,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  return [...lines, 'END:VCALENDAR', ''].join('\r\n');
}
export function weeklyReview(date, english = false) {
  const day = date.replaceAll('-', '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ragad//Weekly//ID',
    'BEGIN:VEVENT','UID:weekly-review@ragad.id','DTSTAMP:'+stamp,
    'DTSTART;VALUE=DATE:'+day,'RRULE:FREQ=WEEKLY',
    'SUMMARY:'+(english ? 'Review Ragad' : 'Tinjau Ragad'),
    'BEGIN:VALARM','TRIGGER:PT9H','ACTION:DISPLAY','DESCRIPTION:Ragad',
    'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}

export function downloadCalendar(z) {
  const url = URL.createObjectURL(new Blob([z.weekly ? weeklyReview(z.weekly,z.english) : calendarText(z)], { type: 'text/calendar;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'ragad-pengingat.ics' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
