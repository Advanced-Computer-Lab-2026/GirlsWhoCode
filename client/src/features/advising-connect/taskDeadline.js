const pad=n=>String(n).padStart(2,'0');
export const localDeadline=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
const numbers=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const aliases={tomorrow:'tmrw tmr tomo tomorow tommorow tommorw tomorw tomorroww tommorrow 2morrow tomoz',today:'tonight tonite tday tody',sunday:'sun sundy',monday:'mon mondayy monay',tuesday:'tue tues tusday teusday',wednesday:'wed weds wensday wednsday wednesdy',thursday:'thu thur thurs thurday thrusday',friday:'fri fridy',saturday:'sat saterday saturdy',next:'nxt',days:'dys',weeks:'wks wk',minutes:'mins min',hours:'hrs hr'};
const dictionary=new Map(Object.entries(aliases).flatMap(([key,values])=>values.split(' ').map(v=>[v,key])));
const fail=error=>({error});
export function parseDeadline(text,now=new Date()){
 if(typeof text!=='string'||!Number.isFinite(+now))return fail('Enter a valid deadline.');
 let s=text.trim().toLowerCase().replace(/\b([ap])\s*\.?\s*m\.?\b\.?/g,'$1m').replace(/(\d)\.(\d{2})(?=\s*[ap]m\b)/g,'$1:$2').replace(/[,;@]+/g,' ').replace(/\s+-\s+/g,' ').replace(/\s+/g,' ').trim();
 s=s.replace(/\b[\w]+\b/g,w=>dictionary.get(w)||w).replace(/^(?:please\s+)?(?:make it\s+)?(?:by\s+)?/,'').replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/g,'$1');
 const finish=d=>Number.isFinite(+d)&&d>now?{value:localDeadline(d)}:fail('Choose a future deadline.');
 const num=x=>/^\d+$/.test(x)?Number(x):x==='a'||x==='an'?1:numbers.indexOf(x);
 s=s.replace(/\b(half past|quarter past|quarter to) (\w+)\s*(am|pm)\b/g,(all,kind,n,period)=>{let h=num(n);if(h<1||h>12)return all;if(kind==='quarter to'){if(h===12)period=period==='am'?'pm':'am';h=h===1?12:h-1;}return `${h}:${kind==='half past'?'30':kind==='quarter past'?'15':'45'}${period}`;});
 const interval='(\\d+|a|an|'+numbers.join('|')+') (minutes?|hours?|days?|weeks?|months?)';
 const relativePattern=new RegExp('^(?:in |after )'+interval+'$|^'+interval+' from now$');
 const time='(?:noon|midnight|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)|\\d{1,2}:\\d{2}|\\d{4})';
 let date=s,t='';
 if(s.includes(' at ')){const p=s.split(' at ');if(p.length!==2)return fail('Enter one date and time.');[date,t]=p;}
 else if(!relativePattern.test(s)){
  const trailing=s.match(new RegExp('^(.+?) ('+time+')$')),leading=s.match(new RegExp('^('+time+') (.+)$'));
  // A trailing four-digit year in a named date is not a time.
  const namedYear=/^(?:\d{1,2} [a-z]+|[a-z]+ \d{1,2}) \d{4}$/;
  if(trailing&&!namedYear.test(s)){date=trailing[1];t=trailing[2];}else if(leading){t=leading[1];date=leading[2];}
 }
 let h=18,m=0;
 if(t){if(t==='noon')h=12;else if(t==='midnight')h=0;else{if(/^\d{4}$/.test(t))t=t.slice(0,2)+':'+t.slice(2);const a=t.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);if(!a)return fail('Use a time such as 5 PM or 17:30.');h=+a[1];m=+(a[2]||0);if(m>59||(a[3]?(h<1||h>12):h>23))return fail('Invalid time.');if(a[3])h=h%12+(a[3]==='pm'?12:0);else if(!a[2])return fail('Specify AM/PM or use HH:mm.');}}
 let d=new Date(now);const relative=date.match(relativePattern);
 if(relative){const n=num(relative[1]||relative[3]),unit=relative[2]||relative[4];if(n<1||n>365)return fail('Enter a valid interval.');if(/^(minute|hour)/.test(unit)){if(t)return fail('Use either a relative time or a clock time.');return finish(new Date(+now+n*(unit.startsWith('hour')?3600000:60000)));}if(unit.startsWith('month')){const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));}else d.setDate(d.getDate()+n*(unit.startsWith('week')?7:1));}
 else if(['today','tomorrow','day after tomorrow','the day after tomorrow','yesterday'].includes(date)){d.setDate(d.getDate()+({tomorrow:1,'day after tomorrow':2,'the day after tomorrow':2,yesterday:-1}[date]||0));}
 else if(date==='end of this month'||date==='end of month'){d.setMonth(d.getMonth()+1,0);}
 else if(weekdays.includes(date.replace(/^(next|this) /,''))){const target=weekdays.indexOf(date.replace(/^(next|this) /,''));let delta=(target-d.getDay()+7)%7;if(date.startsWith('next ')){const mondayOffset=(d.getDay()+6)%7;delta=7-mondayOffset+(target+6)%7;}else if(!delta&&!date.startsWith('this ')){const candidate=new Date(d);candidate.setHours(h,m,0,0);if(candidate<=now)delta=7;}d.setDate(d.getDate()+delta);}
 else {let day,month,year,explicit=false;let a=date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(a){year=+a[1];month=+a[2]-1;day=+a[3];explicit=true;}else if((a=date.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{4}))?$/))){day=+a[1];month=+a[2]-1;year=a[3]?+a[3]:now.getFullYear();explicit=!!a[3];}else{a=date.match(/^(\d{1,2}) ([a-z]+)(?: (\d{4}))?$/);if(!a){const b=date.match(/^([a-z]+) (\d{1,2})(?: (\d{4}))?$/);if(b)a=[b[0],b[2],b[1],b[3]];}if(!a)return fail('Try tomorrow, in 3 days at 6 PM, or 15 December at noon.');day=+a[1];month=months.findIndex(x=>x===a[2]||x.slice(0,3)===a[2]);year=a[3]?+a[3]:now.getFullYear();explicit=!!a[3];}if(year<1000||month<0||month>11||day<1||day>31)return fail('Invalid date.');d=new Date(year,month,day,h,m);if(d.getMonth()!==month||d.getDate()!==day)return fail('Invalid date.');if(!explicit&&d<=now){d.setFullYear(year+1);if(d.getMonth()!==month||d.getDate()!==day)return fail('Invalid date.');}}
 d.setHours(h,m,0,0);return finish(d);
}
