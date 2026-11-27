// Mock-only browser verification. Never connects to an application backend.
// Build with GWC_LOCAL_API_PORT=59999 VITE_WINTER_LOGIN=true; start isolated Chrome on port 9223.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const artifacts=process.env.GWC_SCREENSHOTS||'/private/tmp/gwc-group-five';
await mkdir(artifacts,{recursive:true});
const termId='b'.repeat(24), templateId='c'.repeat(24), nextTerm='d'.repeat(24), summerTerm='7'.repeat(24);
const students=Array.from({length:45},(_,i)=>({id:(i+1).toString(16).padStart(24,'0'),studentNumber:`64-${12345+i}`,fullName:i===0?'Nour Abdelrahman Mohamed El-Sayed — Long Student Name':`Student ${String(i+1).padStart(2,'0')}`,gucEmail:i===0?'nour.abdelrahman.mohamed.elsayed@student.guc.edu.eg':`student${i+1}@student.guc.edu.eg`,studentType:'NORMAL',major:'CS',currentSemester:5,academicStanding:'good_academic_standing',workflowStatus:'schedule_assigned',accountStatus:'active',faculty:'MET'}));
const group={_id:templateId,academicTermId:termId,major:'CS',semester:5,studyGroupNumber:2,publicationStatus:'PUBLISHED',updatedAt:'2026-11-16',courseAssignments:[{courseOfferingId:'offering',assignedSlotIds:['lecture','tutorial']}]};
let templates=[group,{...group,_id:'e'.repeat(24),studyGroupNumber:3,publicationStatus:'DRAFT'},{...group,_id:'f'.repeat(24),studyGroupNumber:4,major:'DMET'}];
const primarySchedule = { type:'STANDARD', templateId:'9'.repeat(24), revision:`${'8'.repeat(24)}:1`, groupNumber:1 };
const termStatuses = new Map();
const setReassignStudents = () => students.slice(0,3).forEach(student => termStatuses.set(student.id, primarySchedule));
let publishedOffering=true, denyTemplatePublication=false, templateCreationFailure=false, templatePublicationFailure=false;
let previewOfferings=[];
let slowGroupId='', emptyGroupId='';
let availabilityFailure=false, availabilityDelay=15, slowMajor='';
let recoveryCourseFixture;
let offeringsDelay=10;
let optionsFailure=false, studentsFailure=false,templatesFailure=false,studentOverride=null,failMode='none',allowFakeMutations=false,mutationDelay=80;
const calls=[],mutations=[];
let studentLookupDelay=10,templateDelay=10,directoryDelay=30;
let active=0,maxActive=0;
let routeAssetsRetired=false;
let coordinatorEmail='coordinator@guc.edu.eg';
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/api/')){
  calls.push({method:req.method,path:url.pathname,query:Object.fromEntries(url.searchParams)});
  res.setHeader('Content-Type','application/json');
  const send=(data,status=200,delay=10)=>setTimeout(()=>{res.statusCode=status;res.end(JSON.stringify(data));},delay);
  const route=url.pathname.slice(4),p=url.searchParams;
  if(req.method!=='GET' && route.startsWith('/standard-schedule-templates')){
   let body='';for await(const chunk of req)body+=chunk;const payload=JSON.parse(body);
   if(req.method==='POST'){
    if(templateCreationFailure) return send({error:{message:'Template could not be saved'}},409);
    const created={...payload,_id:templateId,publicationStatus:'DRAFT',updatedAt:group.updatedAt};
    templates.push(created);
    return send({data:created},201);
   }
   if(route.endsWith('/publication')&&denyTemplatePublication) return send({error:{message:'Publication not permitted'}},403);
   if(route.endsWith('/publication')&&templatePublicationFailure) return send({error:{message:'Publication temporarily blocked'}},409);
   const id=route.split('/')[2];
   assert.ok(templates.some(template=>template._id===id));
   templates=templates.map(template=>template._id===id?{...template,...payload}:template);
   return send({data:templates.find(template=>template._id===id)});
  }
  if(req.method!=='GET'){
   assert.ok(allowFakeMutations,'Visual verification must never send assignment mutations');
   assert.match(route,/^\/students\/[a-f0-9]{24}\/standard-schedule$/);assert.equal(req.method,'PATCH');
   let body='';for await(const chunk of req)body+=chunk;const payload=JSON.parse(body);const id=route.split('/')[2];
   mutations.push({id,...payload});active++;maxActive=Math.max(maxActive,active);
   setTimeout(()=>{
    active--;
    if(failMode==='uncertain'&&mutations.length===2){res.writeHead(200);res.flushHeaders();res.write('{"data":');setTimeout(()=>res.destroy(),30);return;}
    if(failMode==='allfail'||failMode==='partial'&&id===students[1].id)return send({error:{message:'No available capacity for this group'}},409,0);
    termStatuses.set(id, { ...primarySchedule, templateId:payload.templateId, groupNumber:2, revision:`${'8'.repeat(24)}:4` });
    return send({data:{studentId:id,academicTermId:payload.termId,standardTemplateId:payload.templateId,state:'PROCESSED',version:4,studyGroupNumber:2}},200,0);
   },mutationDelay);
   return;
  }
  if(route==='/auth/me')return send({data:{user:{fullName:'Coordinator Test',gucEmail:coordinatorEmail,role:'COORDINATOR'}}});
  if(route==='/auth/csrf-token')return send({data:{csrfToken:'isolated-fixture-token'}});
  if(route==='/profile/me')return send({data:{fullName:'Coordinator Test',gucEmail:'coordinator@guc.edu.eg',role:'COORDINATOR'}});
  if(route==='/notifications/unread-count')return send({data:{count:0}});
  if(route==='/notifications')return send({data:[],meta:{total:0,totalPages:0,page:1}});
  if(route==='/academic-terms')return send({data:[{_id:termId,academicYear:'2026/2027',season:'Winter',termStartDate:'2000-01-01',termEndDate:'2099-12-31'},{_id:nextTerm,academicYear:'2026/2027',season:'Spring',termStartDate:'2099-01-01',termEndDate:'2099-12-31'},{_id:summerTerm,academicYear:'2026/2027',season:'Summer',termStartDate:'2099-01-01',termEndDate:'2099-12-31'}]});
  if(route==='/students/standard-schedule-availability'){
   const matching=p.get('groupId')===emptyGroupId ? [] : students.filter(student=>student.major===p.get('major')&&student.currentSemester===Number(p.get('semester')));
   const groupId=p.get('groupId');
   const counts={matching:matching.length,assign:0,reassign:0,blocked:0,...(groupId&&{sameGroup:0})};
   for(const student of matching){
    const schedule=termStatuses.get(student.id);
    const category=!schedule?'assign':schedule.type!=='STANDARD'?'blocked':groupId&&schedule.templateId===groupId?'sameGroup':'reassign';
    counts[category]++;
   }
   return availabilityFailure ? send({error:{message:'Availability temporarily unavailable'}},503,availabilityDelay)
    : send({data:counts},200,p.get('major')===slowMajor || p.get('groupId')===slowGroupId ? 850 : availabilityDelay);
  }
  if(route==='/students/standard-schedule-status')return send({data:p.get('studentIds').split(',').map(studentId=>({studentId,type:null,...termStatuses.get(studentId)}))});
  if(route==='/students/options' && optionsFailure)return send({error:{message:'Major and semester choices unavailable'}},503);
  if(route==='/students/options')return send({data:{majors:['CS','DMET'].map(value=>({value,label:value})),semesters:(recoveryCourseFixture ? [3,5,6,7] : [3,5,7]).map(value=>({value,label:String(value)}))}});
  if(route==='/standard-schedule-templates')return templatesFailure?send({error:{message:'Groups unavailable'}},503,templateDelay):send({data:templates.filter(item=>item.academicTermId===p.get('termId')),meta:{totalPages:1,page:1,total:templates.length}},200,templateDelay);
  if(route==='/course-offerings' && recoveryCourseFixture && p.get('termId')===summerTerm) {
   if(recoveryCourseFixture.error) return send({error:{message:'Course offerings temporarily unavailable'}},503,offeringsDelay);
   return send({data:recoveryCourseFixture.offerings,meta:{totalPages:1}},200,offeringsDelay);
  }
  if(route==='/course-offerings')return send({data:[{
   _id:'offering',isPublished:publishedOffering,courseId:{courseCode:'CSEN 501',name:'Database I',creditHours:6},
   slots:[
    {_id:'lecture',type:'LECTURE',groupNumber:2,day:1,startTime:'09:00',endTime:'10:30',maximumCapacity:20,assignedStudentCount:20},
    {_id:'tutorial',type:'TUTORIAL',groupNumber:2,day:2,startTime:'11:00',endTime:'12:30',maximumCapacity:20,assignedStudentCount:8},
   ],
  },...previewOfferings],meta:{totalPages:1}});
  if(route==='/students'){
   if(studentsFailure)return send({error:{message:'Directory temporarily unavailable'}},503);
   const search=(p.get('search')||'').toLowerCase();let rows=students.filter(student=>(!p.get('major')||student.major===p.get('major'))&&(!p.get('currentSemester')||student.currentSemester===Number(p.get('currentSemester')))&&(!p.get('academicStanding')||student.academicStanding===p.get('academicStanding'))&&(!search||[student.fullName,student.studentNumber,student.gucEmail].some(value=>value.toLowerCase().includes(search))));
   const total=rows.length,page=Number(p.get('page')||1),pageSize=Number(p.get('pageSize')||20);
   return send({data:rows.slice((page-1)*pageSize,page*pageSize),meta:{total,page,pageSize,totalPages:Math.ceil(total/pageSize)}},200,search==='student'?700:directoryDelay);
  }
  if(/^\/students\/[a-f0-9]{24}$/.test(route)){const student=students.find(student=>student.id===route.split('/').at(-1));return send({data:{...student,...studentOverride}},200,studentLookupDelay);}
  return send({error:{message:`Unmocked API ${route}`}},404);
 }
 if (routeAssetsRetired && url.pathname.startsWith('/assets/')) {
   res.writeHead(404);
   return res.end('Build assets replaced');
 }
 try{let file=path.resolve(dist,`.${url.pathname}`);if(!file.startsWith(dist))throw new Error('bad path');if(!path.extname(file))file=path.join(dist,'index.html');res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end('Not found');}
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const base = `http://127.0.0.1:${server.address().port}`;
const target = await (await fetch('http://127.0.0.1:9223/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
let sequence = 0;
const pending = new Map(), errors = [];
ws.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) { const entry = pending.get(message.id); pending.delete(message.id); message.error ? entry.reject(new Error(JSON.stringify(message.error))) : entry.resolve(message.result); }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text + ': ' + message.params.exceptionDetails.exception?.description);
});
const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => { const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description); return result.result.value; };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (expression, message) => { for (let i = 0; i < 100; i++) { if (await evaluate(`Boolean(${expression})`)) return; await pause(50); } await screenshot('failure-state'); throw new Error(`Timed out: ${message ?? expression}; URL: ${await evaluate('location.href')}; page: ${(await text()).slice(0, 1800)}`); };
const go = async route => { await cdp('Page.navigate', { url: `${base}${route}` }); await wait("document.readyState === 'complete'"); };
const text = () => evaluate('document.body.innerText');
const click = async selector => { await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); };
const changeInput = async (selector, value) => evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
const screenshot = async name => { await pause(200); const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); await writeFile(path.join(artifacts, `${name}.png`), Buffer.from(shot.data, 'base64')); };
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; console.log(`PASS ${message}`); };
const catOnRail = `(() => {
  const cat = document.querySelector('.winter-persistent-cat');
  const workspace = document.querySelector('.guc-shell-content > main');
  if (!cat || cat.hidden) return false;
  const style = getComputedStyle(cat);
  if (document.querySelector('.ga-page')) {
    return !cat.hasAttribute('data-assignment-rail')
      && Math.abs(cat.getBoundingClientRect().width - (innerWidth < 600 ? 90 : 136)) < 1
      && style.opacity === '1' && style.pointerEvents === 'none' && style.visibility === 'visible'
      && workspace.scrollHeight <= workspace.clientHeight + 1;
  }
  if (!cat.hasAttribute('data-assignment-rail')) return false;
  return cat.getBoundingClientRect().top >= workspace.getBoundingClientRect().bottom - 1
    && style.opacity === '1' && style.pointerEvents === 'none' && style.visibility === 'visible';
})()`;
const checkDocumentScroll = async (selector, label) => {
  check(await evaluate(`(() => {
    const main = document.querySelector('.guc-shell-content > main');
    const header = document.querySelector('.guc-shell-topbar');
    const cat = document.querySelector('.winter-persistent-cat');
    const width = cat.getBoundingClientRect().width;
    const before = window.scrollY;
    window.scrollTo(0, 0);
    if (window.scrollY !== 0 || main.scrollHeight > main.clientHeight + 1) return false;
    window.scrollTo(0, document.scrollingElement.scrollHeight);
    const footer = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    const reached = footer.bottom <= innerHeight + 1 && footer.bottom > header.getBoundingClientRect().bottom
      && header.getBoundingClientRect().top === 0 && cat.getBoundingClientRect().width === width;
    window.scrollTo(0, 0);
    const returned = window.scrollY === 0;
    window.scrollTo(0, before);
    return reached && returned;
  })()`), label);
};
const route='/coordinator/student-group-assignment';
const query=new URLSearchParams({termId,major:'CS',semester:'5',groupId:templateId});
const step = async number => {
 const forward = [
   'Continue to Study Group (Step 2) →',
   'Continue to Select Students (Step 3) →',
   'Continue to Review & Confirm (Step 4) →',
 ];
 const back = ['← Back to Academic Details', '← Back to Study Group', '← Back to Select Students'];
 await wait("document.querySelector('.scheduling-stepper [aria-current=step]')");
 let current = await evaluate(`[...document.querySelectorAll('.scheduling-stepper__item')].findIndex(item => item.querySelector('[aria-current=step]')) + 1`);
 while (current !== number) {
   const next = current + Math.sign(number - current);
   const label = next > current ? forward[current - 1] : back[current - 2];
   await wait(`[...document.querySelectorAll('.ga-step-panel:not(.is-hidden) button')].some(button => button.textContent.trim() === ${JSON.stringify(label)} && !button.disabled)`);
   await clickText(label);
   await wait(`document.querySelector('.scheduling-stepper li:nth-child(${next}) [aria-current=step]')`);
   current = next;
 }
};
const checkProgress = async (number, context) => {
 await wait(`document.querySelector('.scheduling-stepper li:nth-child(${number}) [aria-current=step]')`);
 const selectors = '.scheduling-stepper__button, .scheduling-stepper__connector';
 const state = await evaluate(`Array.from(document.querySelectorAll('${selectors}'), node => {
   if (node.classList.contains('scheduling-stepper__connector')) {
     return node.classList.contains('is-completed') ? 'reached line' : 'upcoming line';
   }
   const checkpoint = node.querySelector('.scheduling-stepper__circle');
   const kind = node.classList.contains('is-active') ? 'active' :
     node.classList.contains('is-completed') ? 'completed' : 'upcoming';
   return [kind, checkpoint.querySelector('svg') ? 'checkmark' : checkpoint.textContent,
     node.getAttribute('aria-current')];
 })`);
 const expected = Array.from({length: 4}, (_, index) => {
   const position = index + 1;
   const checkpoint = position < number ? ['completed', 'checkmark', null] :
     position === number ? ['active', String(position), 'step'] : ['upcoming', String(position), null];
   return position === 4 ? [checkpoint] :
     [checkpoint, position < number ? 'reached line' : 'upcoming line'];
 }).flat();
 assert.deepEqual(state, expected, context);
 await wait(catOnRail, "Cat remains visible outside the current wizard step");
 check(true, context);
};
const loaded=()=>wait("document.querySelectorAll('.ga-page .guc-student-table tbody tr').length===10");
const menu = '.ga-winter-options[data-open]';
const changeSelect = async (selector, label) => {
 await click(selector);
 await wait(`Array.from(document.querySelectorAll('${menu} [role=option]')).some(option=>option.textContent.trim().startsWith(${JSON.stringify(label)}))`);
 await evaluate(`Array.from(document.querySelectorAll('${menu} [role=option]')).find(option=>option.textContent.trim().startsWith(${JSON.stringify(label)})).click()`);
 await wait(`!document.querySelector('${menu}')`);
};
const waitForEligible = () => wait("document.querySelector('.ga-context .ga-availability-success')");
const clickText=async text=>evaluate(`[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===${JSON.stringify(text)}).click()`);
const choose=async count=>{for(let i=1;i<=count;i++)await click(`.ga-page tbody tr:nth-child(${i}) input[type=checkbox]`);};
const enterReview=async(mode='assign',count=3)=>{
 if (mode === 'reassign') setReassignStudents();
 await go(`${route}?${query}&mode=${mode}`);await loaded();await step(3);await choose(count);await step(4);await click('.ga-step-footer--review button:last-child');await wait("document.querySelector('.ga-review')");
};
const reviewBack = '.ga-review .ga-confirm-row .ga-review-back';
const confirmTrigger = '.ga-review [data-slot="alert-dialog-trigger"]';
const cleanConfirmation = `(() => {
 const dialog = document.querySelector('.ga-confirm-dialog');
 if (!dialog) return false;
 const style = selector => getComputedStyle(dialog.querySelector(selector));
 return style('.winter-confirmation__pine').display === 'none'
   && style('.winter-confirmation__icon').display === 'none'
   && style('[data-slot=alert-dialog-action]').backgroundColor === 'rgb(96, 64, 44)'
   && style('[data-slot=alert-dialog-action]').color === 'rgb(255, 255, 255)'
   && style('[data-slot=alert-dialog-cancel]').backgroundColor === 'rgb(244, 233, 218)';
})()`;
const confirmationDisabled = `document.querySelector('${confirmTrigger}').matches(':disabled, [aria-disabled="true"]')`;
const checkReviewBack = async (mode) => {
 check(await evaluate(`document.querySelectorAll('.ga-review .ga-review-back').length === 1
   && document.querySelector('${reviewBack} svg') !== null`), `${mode}: review has one Back button with an arrow in the footer`);
 await click(reviewBack);
 await wait("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-selection-summary')");
 await wait("document.activeElement === document.querySelector('.ga-step-footer--review button:last-child')");
 await checkProgress(4, `${mode}: selection summary remains on Step 4`);
 check((await text()).includes('2 students selected'), `${mode}: summary retains selected identities`);
 await clickText('← Back to Select Students');
 await wait("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-students')");
 await checkProgress(3, `${mode}: returning to Select Students resets Step 4 and its line`);
 check(await evaluate("document.querySelectorAll('.ga-students tbody input:checked').length === 2"),
   `${mode}: returning to Select Students retains the checked students`);
};
const checkCohortAlignment = async (columns, mode) => {
 check(await evaluate(`(() => {
   const fields = [...document.querySelectorAll('.ga-context-fields > div')];
   const labels = fields.map(field => field.querySelector('label').getBoundingClientRect());
   const controls = fields.map(field => field.querySelector('select, [role=combobox]').getBoundingClientRect());
   const close = (a, b) => Math.abs(a - b) <= 1;
   return fields.length === 4
     && new Set(controls.map(control => Math.round(control.top))).size === 4 / ${columns}
     && controls.every((control, index) => {
       const groupStart = Math.floor(index / ${columns}) * ${columns};
       return close(control.width, fields[index].getBoundingClientRect().width)
         && close(control.width, controls[0].width) && close(control.height, controls[0].height)
         && close(control.top, controls[groupStart].top)
         && close(control.bottom, controls[groupStart].bottom)
         && close(control.top - labels[index].bottom, controls[0].top - labels[0].bottom);
     })
     && document.querySelector('#ga-term').matches('.acl-academic-term-field-trigger')
     && Boolean(document.querySelector('#ga-term svg.lucide-calendar-days'));
 })()`), `${mode}: all four labeled cohort controls align in the ${columns}-column grid`);
};
const checkSummaryFooter = async (width) => {
 await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
 check(await evaluate(`(() => {
   const panel = document.querySelector('.ga-step-panel:not(.is-hidden)');
   const footer = panel.querySelector('.ga-step-footer--review');
   const [back, review] = [...footer.querySelectorAll('button')].map(button => button.getBoundingClientRect());
   return back.right <= review.left && Math.abs(back.top - review.top) <= 1
     && !panel.innerText.includes('Ready to review. No schedules change until confirmation.');
 })()`), `summary footer actions share one row at ${width}px with no inline notice`);
};
const loadingToast = '[data-sonner-toast]:not([data-removed="true"]) .step-transition-toast[data-phase="loading"]';
const readyToast = '[data-sonner-toast]:not([data-removed="true"]) .step-transition-toast[data-phase="complete"]';
const reviewToast = '[data-sonner-toast]:not([data-removed="true"]) .step-transition-toast[data-phase="complete"]';
const openReviewWithChecking = async operation => {
 studentLookupDelay = 650;
 await click('.ga-step-footer--review button:last-child');
 await wait(`document.querySelector('${loadingToast}')?.innerText.includes('Checking selection')`);
 check(await evaluate(`(() => {
   const notice = document.querySelector('${loadingToast}');
   const styles = getComputedStyle(notice);
   return notice.innerText.includes('No schedules are being changed.')
     && styles.backgroundColor === 'rgb(252, 249, 243)'
     && !notice.querySelector('.step-transition-continue, .step-transition-progress')
     && !document.querySelector('.ga-page > .ga-progress');
 })()`), `${operation}: shared warm loading toast has no countdown or duplicate banner`);
 await checkProgress(4, `${operation}: Step 4 stays active during preflight`);
 await wait("document.querySelector('.ga-review')");
 studentLookupDelay = 10;
};
const checkReviewToast = async operation => {
 await wait(`document.querySelector('${reviewToast}')?.innerText.includes('Review is ready')`);
 check(await evaluate(`(() => {
   const notices = document.querySelectorAll('${reviewToast}');
   return notices.length === 1 && notices[0].innerText.includes('No schedules will change until you confirm the ${operation}.');
 })()`), `${operation}: shared success toast preserves the confirmation safety message`);
};
const confirm=async()=>{await click('.ga-acknowledgement input');await click('.ga-review [data-slot=alert-dialog-trigger]');await wait("document.querySelector('[role=alertdialog]')");await click('[data-slot=alert-dialog-action]');};
const fresh=async()=>{await evaluate('sessionStorage.clear()');mutations.length=0;termStatuses.clear();failMode='none';studentOverride=null;templates=[group];};
try{
 await cdp('Page.enable');await cdp('Runtime.enable');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});

 const originalRoster = students.slice(0,12);
 const filterGroup = {...group,major:'DMET',semester:7};
 templates=[filterGroup];
 students.splice(0,12,...originalRoster.map((student,index)=>({
   ...student,major:'DMET',currentSemester:7,academicStanding:index<8?'probation':'good_academic_standing',
 })));
 for (const index of [1,2,10,11]) termStatuses.set(students[index].id,primarySchedule);
 const filterQuery = new URLSearchParams({mode:'reassign',termId,major:'DMET',semester:'7',groupId:templateId});
 const rows = async indices => {
   const expected = indices.map(index => students[index].studentNumber);
   await wait(`JSON.stringify([...document.querySelectorAll('.ga-students tbody tr td:nth-child(2) strong')].map(cell=>cell.textContent))===${JSON.stringify(JSON.stringify(expected))}`);
 };
 const openFilters = () => clickText('Filters');
 const filterOption = async (field,label) => {
   await click(`#ga-directory-${field}`);
   await wait(`[...document.querySelectorAll('[role=option]')].some(option=>option.textContent.trim().toLowerCase()===${JSON.stringify(label.toLowerCase())})`);
   await evaluate(`[...document.querySelectorAll('[role=option]')].find(option=>option.textContent.trim().toLowerCase()===${JSON.stringify(label.toLowerCase())}).click()`);
 };
 await go(`${route}?${filterQuery}`);
 await step(3);
 await loaded();
 await click('button[aria-label="Next page"]');
 await rows([10,11]);
 await choose(1);
 await openFilters();
 await filterOption('academicStanding','Good Standing');
 await filterOption('eligibility','Eligible for Review');
 await clickText('Apply Filters');
 await rows([10,11]);
 check(await evaluate("!new URLSearchParams(location.search).has('page') && document.querySelector('.ga-student-counts').innerText.includes('2 matching students') && document.querySelector('.ga-students tbody input').checked && !document.querySelector('button[aria-label=\"Next page\"]:enabled')"),'combined filters reset page 2 and preserve selection with the filtered count');
 await openFilters();
 await filterOption('eligibility','All Students');
 await clickText('Apply Filters');
 await rows([8,9,10,11]);
 check(await evaluate("document.querySelectorAll('.ga-students tbody input:disabled').length===2"),'standing alone returns eligible and ineligible matching students');
 await openFilters();
 await filterOption('academicStanding','All Standings');
 await filterOption('eligibility','Eligible for Review');
 await clickText('Apply Filters');
 await rows([1,2,10,11]);
 check(await evaluate("document.querySelector('.ga-student-counts').innerText.includes('4 matching students')"),'eligibility alone returns matching students from both directory pages');
 await clickText('Sort');
 await clickText('Student Name (Z–A)');
 await rows([11,10,2,1]);
 await clickText('Sort');
 await clickText('Student number');
 await changeInput('.ga-search-row input[type="search"]',students[11].studentNumber);
 await rows([11]);
 check(await evaluate("document.querySelector('.ga-student-counts').innerText.includes('1 matching students')"),'search and sort still operate with eligibility filtering active');
 await changeInput('.ga-search-row input[type="search"]','');
 await rows([1,2,10,11]);
 await openFilters();
 check(await evaluate(`(() => {
   const clear = getComputedStyle(document.querySelector('#ga-directory-filters .guc-directory-clear-filters'));
   const apply = getComputedStyle(document.querySelector('#ga-directory-filters .guc-directory-apply-filters'));
   return clear.height===apply.height && clear.fontSize===apply.fontSize && clear.padding===apply.padding
     && clear.borderRadius===apply.borderRadius && clear.textDecorationLine==='none'
     && clear.borderTopStyle==='solid' && clear.backgroundColor!=='rgba(0, 0, 0, 0)';
 })()`),'Step 3 Clear Filters uses a matching outlined button');
 await clickText('Clear Filters');
 await loaded();
 check(await evaluate("document.querySelector('.ga-student-counts').innerText.includes('12 matching students') && document.querySelector('.ga-student-counts').innerText.includes('1 selected') && !document.querySelector('button[aria-label=\"Next page\"]').disabled"),'clearing filters restores the unfiltered roster, pagination and selection');
 filterQuery.set('mode','assign');
 await go(`${route}?${filterQuery}`);
 await step(3);
 await loaded();
 await openFilters();
 await filterOption('academicStanding','Good Standing');
 await filterOption('eligibility','Eligible for Review');
 await clickText('Apply Filters');
 await rows([8,9]);
 check(await evaluate("document.querySelectorAll('.ga-students tbody input:enabled').length===2"),'Assign uses its own eligibility rules with the same combined filters');
 students.splice(0,12,...originalRoster);
 await fresh();
 templateDelay = 650;
 templatesFailure = true;
 await go(`${route}?${query}`);
 await waitForEligible();
 await clickText('Continue to Study Group (Step 2) →');
 await wait(`document.querySelector('${loadingToast}')?.innerText.includes('Preparing study groups')`);
 await checkProgress(1, 'slow templates leave Step 1 active');
 await wait("document.body.innerText.includes('Groups could not be loaded')");
 await checkProgress(1, 'failed templates leave Step 1 active');
 templatesFailure = false;
 await clickText('Retry loading study groups');
 await wait(`document.querySelector('${readyToast}')?.innerText.includes('Study groups are ready')`);
 await checkProgress(2, 'retry advances as soon as templates are ready');
 templateDelay = 10;

 directoryDelay = 1500;
 await go(`${route}?${query}`);
 await waitForEligible();
 await wait("!document.querySelector('#ga-group')?.disabled && document.querySelector('#ga-group')?.textContent.includes('Group 2')");
 await clickText('Continue to Study Group (Step 2) →');
 await wait(`document.querySelector('.ga-step-panel:not(.is-hidden) [role="status"][aria-busy="true"][aria-label="Checking eligible students for Group 2"]')`);
 await checkProgress(2, 'slow directory leaves Step 2 active');
 check(await evaluate("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child').disabled"), 'Continue is disabled while group readiness is checked');
 await wait("document.body.innerText.includes('Your study group is ready!')");
 await checkProgress(2, 'finished loading keeps Step 2 active until Continue');
 await step(3);
 directoryDelay = 30;

 await go(route);await wait("document.querySelector('#ga-major:not(:disabled)')");
 check((await text()).includes('Schedule operation') && (await text()).includes('Continue to Study Group'),'clear first-time entry and next step');
 await checkProgress(1, 'opens with only Step 1 active');
 check(await evaluate(`[...document.querySelectorAll('.scheduling-stepper__button')].every(item => {
   item.click();
   item.focus();
   return document.activeElement !== item && getComputedStyle(item).pointerEvents === 'none'
     && !item.matches('button, a, [role=button], [tabindex]');
 })`), 'all four milestones ignore clicks and cannot receive keyboard focus');
 for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Tab' });
 check(await evaluate(`!document.querySelector('.scheduling-stepper').contains(document.activeElement)`), 'Tab skips the milestone indicators');
 await evaluate(`document.querySelectorAll('.scheduling-stepper__button').forEach(item => {
   for (const key of ['Enter', ' ']) item.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
 })`);
 await checkProgress(1, 'keyboard interactions cannot advance through milestones');
 await evaluate(`[...document.querySelectorAll('.ga-step-footer button')].filter(button => button.textContent.includes('Continue')).forEach(button => button.click())`);
 await checkProgress(1, 'later Continue controls cannot bypass the academic context and current-step guards');

 await clickText('Reassign Schedule');
 await wait("document.querySelector('.ga-mode [aria-pressed=true]')?.textContent==='Reassign Schedule'");
 check((await text()).includes('replaces an existing standard schedule'),'Reassign mode is visibly selected');
 await checkProgress(1, 'Reassign mode keeps Step 1 active');
 await checkCohortAlignment(4, 'Reassign');
 await screenshot('cohort-reassign-desktop');
 await clickText('Assign Schedule');
 await wait("document.querySelector('.ga-mode [aria-pressed=true]')?.textContent==='Assign Schedule'");
 await checkProgress(1, 'Assign mode keeps Step 1 active');
 check(await evaluate(`(() => {
   const active = document.querySelector('.ga-mode .guc-directory-tab--active');
   const card = getComputedStyle(active.closest('.ga-editor'));
   const probe = document.createElement('span');
   probe.style.color = card.getPropertyValue('--primary-foreground');
   active.append(probe);
   const matches = getComputedStyle(active).color === getComputedStyle(probe).color;
   probe.remove();
   return matches;
 })()`),'active operation mode inherits the workspace primary foreground');
 check(await evaluate(`(() => {
   const checkpoints = document.querySelector('.ga-page > .scheduling-stepper');
   const card = document.querySelector('.ga-page > .ga-editor');
   const active = checkpoints.querySelector('.is-active .scheduling-stepper__circle');
   const style = getComputedStyle(active);
   return checkpoints.querySelectorAll('.scheduling-stepper__connector').length === 3
     && checkpoints.getBoundingClientRect().bottom < card.getBoundingClientRect().top
     && style.borderRadius === '11px' && style.outlineStyle === 'solid';
 })()`),'original connected checkpoints remain above the card');
 await checkCohortAlignment(4, 'Assign');
 await screenshot('cohort-desktop');
 await cdp('Emulation.setDeviceMetricsOverride',{width:768,height:950,deviceScaleFactor:1,mobile:false});
 await checkCohortAlignment(2, 'Assign tablet');
 await screenshot('cohort-tablet');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 check(await evaluate(`document.querySelector('#ga-term .acl-academic-term-value').textContent==='Winter 2026/2027'`),'active academic term selected from term dates');
 await click('#ga-term');
 await wait("document.querySelector('.acl-academic-term-dropdown [aria-selected=true]')?.textContent.includes('Winter 2026/2027')");
 await click('.acl-academic-term-option:nth-child(2)');
 await wait(`new URLSearchParams(location.search).get('termId') === '${nextTerm}'`);
 await click('#ga-term');
 await wait("document.querySelectorAll('.acl-academic-term-option').length === 3");
 await click('.acl-academic-term-option:first-child');
 await wait(`new URLSearchParams(location.search).get('termId') === '${termId}'`);
 check(true, 'shared selector highlights the default and updates the existing term query');
 check(await evaluate("document.querySelector('#ga-faculty').disabled"),'unsupported faculty filtering is honestly disabled');
 await changeSelect('#ga-major','CS');await changeSelect('#ga-semester','5');await loaded();
 check(calls.some(call=>call.path==='/api/students'&&call.query.studentType==='NORMAL'&&call.query.currentSemester==='5'&&call.query.major==='CS'),'supported Normal Student context sent to API');
 await clickText('Continue to Study Group (Step 2) →');
 await wait("document.querySelector('.scheduling-stepper li:nth-child(2) [aria-current=step]')");
 await checkProgress(2, 'continuing to Step 2 completes only Step 1');
 await wait("document.querySelector('.ga-group-empty')");
 check(await evaluate("!!document.querySelector('.ga-group-empty') && document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child').disabled"), 'unselected Step 2 shows the empty state and keeps Continue disabled');
 await evaluate("document.querySelector('.ga-group-empty').scrollIntoView({block:'center'})");
 await checkDocumentScroll('.ga-step-panel:not(.is-hidden) .ga-step-footer', 'Unselected Step 2 scrolls to the footer and back');
 check(await evaluate(`(() => {
   const cat = document.querySelector('.winter-persistent-cat');
   cat.setAttribute('data-advising-control-overlap', '');
   const style = getComputedStyle(cat);
   const staysOpaque = style.opacity === '1' && style.pointerEvents === 'none';
   cat.removeAttribute('data-advising-control-overlap');
   return staysOpaque;
 })()`), 'a leftover overlap flag cannot fade or enable pointer events on Assignment');
 await screenshot('study-group-empty');
 await changeSelect('#ga-group','Group 2');
 await wait("document.querySelector('.ga-group-picker-box .ga-curriculum')");
 await wait("document.querySelector('.ga-curriculum')?.innerText.includes('8/20 occupied')");
 check(/CSEN 501[\s\S]*LECTURE[\s\S]*20\/20 occupied[\s\S]*TUTORIAL[\s\S]*8\/20 occupied/.test(await text()),'preview displays lecture and tutorial slots with current occupancy');
 await screenshot('group-desktop');
 await cdp('Emulation.setDeviceMetricsOverride',{width:320,height:780,deviceScaleFactor:1,mobile:false});
 const panelFits = `(() => { const panel = document.querySelector('.ga-step-panel:not(.is-hidden)'); return panel.scrollWidth <= panel.clientWidth + 1; })()`;
 check(await evaluate(panelFits),'study group panel fits at 320px');
 await screenshot('group-mobile');
 await step(1);
 check(await evaluate(panelFits),'cohort panel fits at 320px');
 await checkCohortAlignment(1, 'Assign mobile');
 await screenshot('cohort-mobile');
 await step(2);
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await click('#ga-group');
 await wait(`document.querySelector('${menu}')`);
 check(await evaluate(`document.querySelectorAll('${menu} [role=option]').length===1`),'only compatible published template is selectable');
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait(`!document.querySelector('${menu}')`);
 await step(3);
 await wait("document.querySelector('.scheduling-stepper li:nth-child(3) [aria-current=step]')");
 await checkProgress(3, 'continuing to Step 3 completes Steps 1 and 2');
 await clickText('Continue to Review & Confirm (Step 4) →');
 await checkProgress(3, 'Step 4 is blocked without eligible students');
 await choose(1);
 studentOverride = { major: 'DMET' };
 await clickText('Continue to Review & Confirm (Step 4) →');
 await wait("document.body.innerText.includes('Student major differs')");
 await checkProgress(3, 'failed compatibility preflight keeps Step 4 upcoming');
 studentOverride = null;
 await wait("!document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child').disabled");
 await clickText('Recheck eligibility');
 await checkProgress(4, 'successful eligibility retry opens the selection summary');
 await step(3);
 await click('tbody input');

 await choose(1);
 await clickText('Continue to Review & Confirm (Step 4) →');
 await checkProgress(4, 'continuing to Step 4 completes Steps 1 through 3');
 await clickText('← Back to Select Students');
 await checkProgress(3, 'back from Step 4 resets its checkpoint and line');
 const restoredMilestoneColors = `(() => {
   const circles = [...document.querySelectorAll('.scheduling-stepper__circle')];
   const backgrounds = circles.map(circle => getComputedStyle(circle).backgroundColor);
   return backgrounds[3] === 'rgb(255, 255, 255)' && backgrounds[0] === backgrounds[2]
     && backgrounds[2] !== backgrounds[3] && Boolean(circles[0].querySelector('svg')) && circles[2].textContent === '3';
 })()`;
 await wait(restoredMilestoneColors);
 check(true, 'completed and current circles stay brown and Step 4 returns to white');

 await clickText('← Back to Study Group');
 await checkProgress(2, 'back from Step 3 resets its checkpoint and line');
 await clickText('← Back to Academic Details');
 await checkProgress(1, 'back to Step 1 returns every later checkpoint and line to upcoming');
 await waitForEligible();
 assert.deepEqual(await evaluate(`['term','major','semester'].map(field=>document.querySelector('#ga-'+field+' .acl-academic-term-value').textContent.trim())`), ['Winter 2026/2027','CS','5']);
 check(true, 'backward navigation retains academic details');
 await clickText('Continue to Study Group (Step 2) →');
 await checkProgress(2, 'continuing again uses the current checkpoint despite saved selections');
 check(await evaluate(`new URLSearchParams(location.search).get('groupId') === '${templateId}'`), 'continuing again retains the group');
 await step(3);
 check(await evaluate("document.querySelector('.ga-students tbody input').checked"), 'continuing again retains the checked student');
 check(await evaluate(`(() => {
   const [selected, , unselected] = document.querySelectorAll('.ga-students tbody tr');
   return getComputedStyle(selected.cells[1]).backgroundColor !== getComputedStyle(unselected.cells[1]).backgroundColor;
 })()`),'selected rows stand out in Storybook');
 await evaluate("document.querySelector('tbody input').focus()");
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
 check(await evaluate("!document.querySelector('tbody input').checked"),'row checkbox is keyboard operable');
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
 check(await evaluate("getComputedStyle(document.activeElement).outlineStyle!=='none'"),'keyboard checkbox focus is visible');
 check(await evaluate("document.querySelector('thead input').indeterminate"),'Select All exposes indeterminate state after individual selection');
 await click('thead input');
 check(await evaluate("document.querySelectorAll('tbody input:checked').length===10"),'Select All means current page only');
 await click('button[aria-label="Next page"]');await wait("new URLSearchParams(location.search).get('page')==='2' && document.querySelector('tbody tr strong')?.textContent==='64-12355'");
 await step(4);
 check((await text()).includes('10 selected outside this page or search.'),'hidden selections counted explicitly across pagination');
 await step(3);await choose(1);await step(4);
 check((await text()).includes('11 students selected'),'multi-page selection persists');
 await click('.ga-selected-list summary');
 await evaluate("document.querySelector('.ga-selected-list').scrollIntoView({block:'center'})");
 await screenshot('selected-student-table');
 const openRemoval = async () => {
   await click('.ga-selected-table tbody button');
   await wait("document.querySelector('[role=alertdialog]')?.textContent.includes('Remove this student?')");
 };
 await openRemoval();
 await screenshot('remove-student-confirmation');
 check((await text()).includes('11 students selected'),'opening Remove preserves the selection');
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait("!document.querySelector('[role=alertdialog]')");
 await wait("document.activeElement===document.querySelector('.ga-selected-table tbody button')");
 check((await text()).includes('11 students selected'),'Escape preserves the selection and restores focus to Remove');
 await openRemoval();
 await clickText('Keep student');
 await wait("!document.querySelector('[role=alertdialog]')");
 check((await text()).includes('11 students selected'),'Keep student preserves the selection');
 await openRemoval();
 await evaluate("(() => { const confirm = document.querySelector('[role=alertdialog] [data-slot=alert-dialog-action]'); confirm.click(); confirm.click(); })()");
 await wait("!document.querySelector('[role=alertdialog]')");
 check((await text()).includes('10 students selected'),'Double-clicking confirm removes exactly one selected identity');
 await clickText('Clear Selection');
 await wait("document.querySelector('[role=alertdialog]')?.textContent.includes('Clear selected students?')");
 check((await text()).includes('10 students selected'),'opening Clear Selection preserves cross-page selections');
 await clickText('Keep selection');
 await wait("!document.querySelector('[role=alertdialog]')");
 check((await text()).includes('10 students selected'),'cancelling clear preserves the selection');
 await clickText('Clear Selection');
 await wait("document.querySelector('[role=alertdialog]')");
 await clickText('Clear selection');
 await wait("!document.querySelector('[role=alertdialog]')");
 check((await text()).includes('0 students selected'),'clear selection removes hidden selections');
 await step(3);
 for(const search of ['64-12345','Nour Abdelrahman','nour.abdelrahman.mohamed.elsayed@student.guc.edu.eg']){
  await changeInput('input[type=search]',search);await wait("document.querySelectorAll('tbody tr').length===1 && document.querySelector('tbody tr strong')?.textContent==='64-12345'");
  check((await text()).includes('Nour Abdelrahman'),`search supports ${search.includes('@')?'email':search.startsWith('64')?'ID':'name'}`);
 }
 await changeInput('input[type=search]','student');await pause(290);await changeInput('input[type=search]','Nour');await pause(1100);
 check(await evaluate("document.querySelectorAll('tbody tr').length===1"),'stale slower responses cannot replace current search');
 const before=calls.filter(call=>call.path==='/api/students').length;
 await changeInput('input[type=search]','N');await pause(20);await changeInput('input[type=search]','No');await pause(20);await changeInput('input[type=search]','Nour Abdel');await pause(400);
 check(calls.filter(call=>call.path==='/api/students').length-before===1,'search typing is debounced');
 await choose(1);await step(1);await changeSelect('#ga-semester','7');
 await wait("document.body.innerText.includes('Academic details updated. Your previous student selection was cleared.')");
 check(await evaluate("document.querySelector('.ga-selection-summary strong').textContent.includes('0 students selected')"),'academic context change reconciles selection visibly');
 await wait("document.querySelector('.ga-context').innerText.includes('No matching Normal Students')");
 check(await evaluate("!new URLSearchParams(location.search).has('groupId') && document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button').disabled"),'changing academic details clears the group and blocks Continue when no Normal Students match');
 await go(`${route}?${query}`);await loaded();
 await checkProgress(1, 'prepopulated cohort and group leave later checkpoints upcoming');
 await clickText('Continue to Select Students (Step 3) →');
 await checkProgress(1, 'even a valid preloaded group cannot skip Step 2');

 await step(3);
 studentsFailure=true;await changeInput('input[type=search]','fail');await wait("document.body.innerText.includes('Students could not be loaded')");
 studentsFailure=false;await clickText('Retry loading students');await wait("document.body.innerText.includes('No matching Normal Students')");
 check(true,'student loading errors provide a working retry');
 await go(`${route}?${query}`);await loaded();await step(3);await choose(2);
 termStatuses.set(students[2].id, primarySchedule);
 await changeInput('input[type=search]', 'Student');
 await wait("document.querySelector('.ga-students .is-assigned')?.textContent === 'Already assigned'");
 check(await evaluate(`[...document.querySelectorAll('.ga-students tbody tr')].some(row =>
   row.querySelector('.is-assigned')?.title.includes('Use Reassign Schedule') && row.querySelector('input').disabled && !row.querySelector('input').checked && !!row.querySelector('.ga-assigned-indicator'))`),
 'Assign: an already assigned student shows a compact badge, an explanation and a disabled checkbox');
 check(await evaluate("document.querySelector('.ga-student-counts').textContent.includes('9 eligible on this page')"),
 'counts reflect the current page eligibility');
 await changeInput('input[type=search]', '');
 await wait("document.querySelector('.ga-students tbody strong')?.textContent === '64-12345'");
 for(const width of [1440,1280,768,390,320]){
  await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(130);
  await evaluate("document.querySelector('.ga-students').scrollIntoView({block:'start'})");
  check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`no page horizontal overflow at ${width}px`);
  check(await evaluate(catOnRail), `cat uses shared sizing without intercepting the page at ${width}px`);
  check(await evaluate(`(() => {
    const table = document.querySelector('.ga-students table');
    const viewport = table.parentElement;
    const headers = [...table.tHead.rows[0].cells].map(cell => cell.getBoundingClientRect());
    const row = table.tBodies[0].rows[0];
    const checkbox = row.cells[0].firstElementChild.getBoundingClientRect();
    const visible = viewport.getBoundingClientRect();
    return headers.every((rect, i) => {
      const body = row.cells[i].getBoundingClientRect();
      return Math.abs(body.left - rect.left) < 1 && Math.abs(body.width - rect.width) < 1;
    }) && checkbox.left >= visible.left && row.cells[1].getBoundingClientRect().right <= visible.right
      && getComputedStyle(viewport).scrollbarWidth === 'none';
  })()`), `header and body align with selection and ID visible at ${width}px`);
  check(await evaluate(`(() => {
    const viewport = document.querySelector('.ga-students .guc-reference-table-scroll');
    const cell = viewport.querySelector('th');
    viewport.scrollTop = 100;
    const sticky = viewport.scrollTop > 0 && Math.abs(cell.getBoundingClientRect().top - viewport.getBoundingClientRect().top) < 2;
    viewport.scrollTop = 0;
    return sticky && getComputedStyle(cell).color === 'rgb(255, 255, 255)';
  })()`), `opaque sticky header and vertical scrolling at ${width}px`);
  if (width >= 1280) {
    check(await evaluate("document.querySelector('.ga-students .guc-reference-table-scroll').scrollWidth <= document.querySelector('.ga-students .guc-reference-table-scroll').clientWidth + 1"), `table fits desktop at ${width}px`);
  }
  await screenshot(`assignment-${width}`);
  if (width === 390) {
    check(await evaluate(`(() => {
      const viewport = document.querySelector('.ga-students .guc-reference-table-scroll');
      viewport.scrollLeft = viewport.scrollWidth;
      const end = viewport.querySelector('th:last-child').getBoundingClientRect().right;
      return viewport.scrollLeft > 0 && end <= viewport.getBoundingClientRect().right + 1;
    })()`), 'mobile horizontal scrolling reveals Eligibility');
    await screenshot('assignment-390-eligibility');
    await clickText('← Back to Study Group');
    await step(3);
    check(await evaluate("document.querySelector('.ga-students .guc-reference-table-scroll').scrollLeft === 0"), 'returning to Step 3 resets horizontal scroll');
  }
 }
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await evaluate("document.querySelector('.ga-students').scrollIntoView({block:'start'})");
 await screenshot('student-eligibility-rows');
 termStatuses.delete(students[2].id);
 await step(4);
 await checkSummaryFooter(320);
 await checkSummaryFooter(1440);
 await openReviewWithChecking('assignment');
 await checkReviewToast('assignment');
 await checkProgress(4, 'after preflight Step 4 remains active with its number');
 check(await evaluate("document.activeElement===document.querySelector('.ga-review h2')"),'review heading receives focus');
 check(await evaluate("document.querySelector('.ga-review [data-slot=alert-dialog-trigger]').disabled || document.querySelector('.ga-review [data-slot=alert-dialog-trigger]').getAttribute('aria-disabled')==='true'"),'confirmation requires explicit term-assignment verification');
 check(await evaluate(`(() => {
   const back = document.querySelector('${reviewBack}');
   const confirm = document.querySelector('${confirmTrigger}');
   const style = getComputedStyle(back);
   const left = back.getBoundingClientRect();
   const right = confirm.getBoundingClientRect();
   return style.borderStyle === 'solid' && parseFloat(style.borderWidth) > 0
     && left.height >= 40 && left.right < right.left && Math.abs(left.top - right.top) <= 1;
 })()`),'review footer places the outlined Back button opposite confirmation');
 await evaluate(`document.querySelector('${reviewBack}').focus()`);
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 check(await evaluate(`document.activeElement === document.querySelector('${reviewBack}')
   && getComputedStyle(document.activeElement).outlineStyle === 'solid'`),'review Back button has a visible keyboard focus indicator');
 await screenshot('review-desktop');
 await click('.ga-acknowledgement input');await click('.ga-review [data-slot=alert-dialog-trigger]');await wait("document.querySelector('[role=alertdialog]')");
 await wait("document.querySelector('.ga-confirm-dialog')?.contains(document.activeElement)");check(true,'short final confirmation manages focus');
 check(await evaluate(cleanConfirmation), 'Assign confirmation uses brown and beige without winter decorations');
 await screenshot('confirmation-desktop');
 await cdp('Emulation.setDeviceMetricsOverride',{width:320,height:580,deviceScaleFactor:1,mobile:false});
 check(await evaluate(`(() => {
   const dialog = document.querySelector('.ga-confirm-dialog');
   const bounds = dialog.getBoundingClientRect();
   return bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight;
 })()`),'dialog fits mobile viewport');
 await screenshot('confirmation-mobile');
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 check(await evaluate("getComputedStyle(document.querySelector('.ga-confirm-dialog')).animationName==='none'"),'dialog respects reduced motion');
 await cdp('Emulation.setEmulatedMedia',{features:[]});
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait("!document.querySelector('[role=alertdialog]')");
 await wait("document.activeElement?.dataset.slot==='alert-dialog-trigger'");
 await click('.ga-review [data-slot=alert-dialog-trigger]');
 await wait("document.querySelector('[role=alertdialog]')");
 await click('[data-slot=alert-dialog-cancel]');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 check(mutations.length===0,'all visual checks and cancelled confirmations send zero mutation requests');
 await checkReviewBack('Assign');
 await step(4);
 studentOverride={major:'DMET'};await click('.ga-step-footer--review button:last-child');
 await wait("document.body.innerText.includes('Student major differs')");
 check(await evaluate(`!document.querySelector('${reviewToast}')?.innerText.includes('Review is ready')`), 'failed preflight does not announce review success');
 studentOverride=null;
 await wait("[...document.querySelectorAll('.ga-feedback button')].some(button=>button.textContent==='Recheck eligibility' && !button.disabled)");
 await clickText('Recheck eligibility');
 await wait("document.querySelector('.ga-review')");
 check(mutations.length===0,'Recheck eligibility opens review without writing');
 await go(`${route}?${query}`);await loaded();await step(3);await choose(1);await step(4);templates=[];await click('.ga-step-footer--review button:last-child');
 await wait("document.body.innerText.includes('selected group has changed')");check(mutations.length===0,'stale or missing templates block review without mutations');
 templates=[group];
 setReassignStudents();
 await go(`${route}?${query}&mode=reassign`);await loaded();
 check(mutations.length===0,'reassignment status lookup performs no mutations');
 await checkProgress(1, 'Reassign: prepopulated context opens on Step 1');
 await clickText('Continue to Study Group (Step 2) →');
 await checkProgress(2, 'Reassign: Continue opens Step 2');
 await step(3);
 termStatuses.set(students[2].id, {...primarySchedule, templateId, groupNumber: 2});
 await checkProgress(3, 'Reassign: Continue opens Step 3');
 await changeInput('input[type=search]', 'Student');
 await wait("document.querySelector('.ga-students .is-neutral')?.textContent === 'Already in this group' || [...document.querySelectorAll('.ga-students .is-neutral')].some(node => node.textContent === 'Already in this group')");
 check(await evaluate(`[...document.querySelectorAll('.ga-students tbody tr')].some(row =>
   row.querySelector('.is-neutral')?.textContent === 'Already in this group' && row.querySelector('input').disabled)`),
 'Reassign: current group is shown as a neutral, non-selectable status');
 await changeInput('input[type=search]', '');
 await wait("document.querySelector('.ga-students tbody strong')?.textContent === '64-12345'");
 await evaluate("document.querySelector('.ga-students').scrollIntoView({block:'start'})");
 await screenshot('reassignment-1440');
 termStatuses.set(students[2].id, primarySchedule);
 await choose(2);
 await clickText('Continue to Review & Confirm (Step 4) →');
 await checkProgress(4, 'Reassign: Continue opens Step 4');
 studentLookupDelay = 650;
 await click('.ga-step-footer--review button:last-child');
 await wait(`document.querySelector('${loadingToast}')?.innerText.includes('Checking selection')`);
 await click(`${loadingToast} .step-transition-stay`);
 await wait("!document.querySelector('.ga-step-footer--review button:last-child')?.disabled");
 await pause(studentLookupDelay + 50);
 await checkProgress(4, 'Stay here during preflight keeps the summary and Step 4 active');
 check(await evaluate("!document.querySelector('.ga-review') && document.querySelector('.ga-selection-summary strong').textContent.includes('2 students selected')"),
   'cancelled preflight cannot reopen detailed review and preserves selection');
 await openReviewWithChecking('reassignment');
 await checkReviewToast('reassignment');
 check(await evaluate(confirmationDisabled),'Reassign confirmation requires acknowledgement');
 await click('.ga-acknowledgement input');
 check(await evaluate(`!(${confirmationDisabled})`),'Reassign confirmation is enabled after acknowledgement');
 check((await text()).includes('Existing standard schedule assignments will be replaced'),'reassignment explains replacement consequence');
 check(await evaluate("document.querySelector('.ga-review-list tbody tr td:nth-child(3)').textContent==='Group 1' && document.querySelector('.ga-review-list tbody tr td:nth-child(4)').textContent==='Group 2'"),'review shows current and destination groups');
 for(const width of [768,390,320]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(100);check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`review responsive at ${width}px`);await screenshot(`review-${width}`);}
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await click(confirmTrigger);
 await wait("document.querySelector('.ga-confirm-dialog [data-slot=alert-dialog-action]')?.textContent==='Reassign schedules'");
 check(await evaluate(cleanConfirmation), 'Reassign confirmation uses the same undecorated palette');
 await screenshot('confirmation-reassign');
 await clickText('Keep reviewing');
 await wait("!document.querySelector('.ga-confirm-dialog')");
 await click('[aria-label="Account menu"]');
 await wait("document.querySelector('[role=menuitem]')");
 await evaluate("[...document.querySelectorAll('[role=menuitem]')].find(item=>item.textContent.trim()==='Sign out').click()");
 await wait("document.querySelector('[role=alertdialog]')?.textContent.includes('Log out?')");
 check(await evaluate(`(() => {
   const dialog = document.querySelector('[role=alertdialog]');
   const style = selector => getComputedStyle(dialog.querySelector(selector));
   return style('.winter-confirmation__pine').display !== 'none'
     && style('.winter-confirmation__icon').display !== 'none'
     && style('[data-slot=alert-dialog-action]').backgroundColor === 'rgb(191, 229, 213)';
 })()`), 'Logout retains its decorations and mint button');
 await screenshot('confirmation-logout');
 await click('[role=alertdialog] [data-slot=alert-dialog-cancel]');
 await wait("!document.querySelector('[role=alertdialog]')");
 await checkReviewBack('Reassign');
 await clickText('← Back to Study Group');
 await checkProgress(2, 'Reassign: Back to Study Group clears later checkpoints');
 await clickText('← Back to Academic Details');
 await checkProgress(1, 'Reassign: Back to Academic Details clears later checkpoints');
 check(await evaluate(`new URLSearchParams(location.search).get('groupId') === '${templateId}'
   && document.querySelector('#ga-term .acl-academic-term-value').textContent === 'Winter 2026/2027'`),'Reassign: backward navigation retains term and group');
 const visualStudents=students.slice(0,3);
 const visualReceipt={snapshot:{operationId:'visual-fixture',mode:'reassign',termId,templateId,termLabel:'2026/2027 · Winter',major:'CS',semester:'5',groupNumber:2,students:visualStudents},inProgress:false,results:visualStudents.map((student,index)=>({student,status:['success','failed','uncertain'][index],message:['Processed schedule confirmed.','Capacity is no longer available.','The response was interrupted; verify the schedule before repeating this assignment.'][index],...(index===0?{version:4}:{})}))};
 await evaluate(`sessionStorage.setItem('guc-standard-assignment:coordinator@guc.edu.eg',${JSON.stringify(JSON.stringify(visualReceipt))})`);
 await go(`${route}?${query}`);await wait("document.querySelector('.ga-results')");
 for(const width of [1440,768,390,320]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(100);check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`results responsive at ${width}px`);await screenshot(`results-${width}`);}
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 check(mutations.length===0,'read-only visual phase completed with no assignment requests');
 await fresh();
 // Verify the preliminary gate independently of templates and of individual selection.
 const stepOneContinue = '.ga-step-panel:not(.is-hidden) .ga-step-footer button';
 const withoutMatching = new URLSearchParams({...Object.fromEntries(query),termId:summerTerm,major:'DMET',semester:'3'});
 availabilityDelay=400;
 await go(`${route}?${withoutMatching}`);
 await wait(`document.querySelector('.ga-step-panel:not(.is-hidden) [role="status"][aria-busy="true"][aria-label="Checking eligible students"]')`);
 check(await evaluate(`document.querySelector('${stepOneContinue}').disabled && !document.body.innerText.includes('No matching Normal Students')`),
   'availability loading disables Continue without a false zero');
 await wait("document.querySelector('.ga-context').innerText.includes('There are no Normal Students matching your selected academic details.')");
 check(await evaluate(`document.querySelector('${stepOneContinue}').disabled && !document.querySelector('.ga-template-toggle')`),
   'Summer DMET Semester 3 with no matching students cannot reach template recovery');
 availabilityDelay=15;

 availabilityFailure=true;
 await go(`${route}?${query}`);
 await wait("document.body.innerText.includes('Unable to check student availability.')");
 check(await evaluate(`document.querySelector('${stepOneContinue}').disabled && !document.body.innerText.includes('No matching Normal Students')`),
   'availability API failure has its own message and blocks Continue');
 availabilityFailure=false;
 await clickText('Try again');
 await waitForEligible();
 check((await text()).includes('45 eligible Normal Students found'), 'Retry uses the actual eligible count');

 await click('#ga-major');
 await wait(`document.querySelector('${menu} [aria-selected=true]')`);
 check(await evaluate(`(() => {
   const popup=document.querySelector('${menu}');
   const option=popup.querySelector('[aria-selected=true]');
   const style=getComputedStyle(popup);
   const r=style.backgroundColor.match(/\\d+/g).map(Number);
   const checkmark=getComputedStyle(option.querySelector('svg')).color.match(/\\d+/g).map(Number);
   return r[0]>r[1] && r[1]>r[2] && r[0]>200 && checkmark[0]>checkmark[2]
     && style.overflowY==='auto' && option.textContent==='CS';
 })()`), 'Major uses a scrollable warm beige menu with a brown selected checkmark');
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
 await wait(`document.querySelector('${menu} [data-highlighted]')?.textContent==='DMET'`);
 check(true,'arrow keys move focus between Major options');
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait(`!document.querySelector('${menu}') && document.activeElement.id==='ga-major'`);
 check(true,'Escape closes Major and restores focus');
 await click('#ga-major');
 await wait(`document.querySelector('${menu}')`);
 await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:5,y:5,button:'left',clickCount:1});
 await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:5,y:5,button:'left',clickCount:1});
 await wait(`!document.querySelector('${menu}')`);
 check(true,'outside click closes the Major menu');

 slowMajor='DMET';
 await changeSelect('#ga-major','DMET');
 await changeSelect('#ga-major','CS');
 await waitForEligible();
 await pause(900);
 check((await text()).includes('45 eligible Normal Students found'), 'slow responses for old academic details cannot replace the current count');
 slowMajor='';

 for(const student of students) termStatuses.set(student.id,primarySchedule);
 await go(`${route}?${query}`);
 await wait("document.body.innerText.includes('No eligible students for assignment')");
 check(await evaluate(`document.querySelector('${stepOneContinue}').disabled`), 'existing standard schedules block Assign in Step 1');
 await clickText('Switch to Reassign Schedule');
 await waitForEligible();
 check(await evaluate("new URLSearchParams(location.search).get('mode')==='reassign' && document.querySelector('#ga-major .acl-academic-term-value').textContent.trim()==='CS'"), 'switching to Reassign preserves academic details and reloads eligibility');
 termStatuses.clear();
 await go(`${route}?${query}&mode=reassign`);
 await wait("document.body.innerText.includes('No eligible students for reassignment')");
 await clickText('Switch to Assign Schedule');
 await waitForEligible();
 check(await evaluate("new URLSearchParams(location.search).get('mode')==='assign'"), 'Reassign with no existing schedules offers an eligible switch to Assign');

 for(const student of students) termStatuses.set(student.id,{type:'ADVISING'});
 await go(`${route}?${query}`);
 await wait("document.querySelector('.ga-context')?.innerText.includes('non-standard schedules')");
 check(await evaluate("!Array.from(document.querySelectorAll('.ga-context button')).some(button=>button.textContent.includes('Switch to'))"), 'non-standard schedules explain the block and offer no invalid operation switch');
 templates.push({...group,_id:'5'.repeat(24),studyGroupNumber:5});
 for(const student of students) termStatuses.set(student.id,{...primarySchedule,templateId});
 await go(`${route}?${query}&mode=reassign`);
 await step(2);
 await wait("document.body.innerText.includes('No eligible students for this group')");
 check(await evaluate("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child').disabled && document.querySelector('.ga-step-panel:not(.is-hidden)').innerText.includes('already in this study group')"), 'preliminary Reassign eligibility cannot bypass a same-group result');
 check(await evaluate("document.querySelector('.ga-feedback .ga-template-primary')?.textContent.trim()==='Create schedule template' && !!document.querySelector('.ga-feedback .ga-template-primary svg')"), 'same-group recovery offers creation with a plus icon even when another published group exists');
 await changeSelect('#ga-group','Group 5');
 await step(3);
 check(await evaluate("!document.querySelector('.ga-group-picker-box .ga-feedback .ga-template-primary')"), 'another published destination can proceed through normal eligibility');


 await fresh();
 const alternateGroup = {...group,_id:'4'.repeat(24),studyGroupNumber:4};
 templates.push(alternateGroup);
 slowGroupId=templateId;
 emptyGroupId=alternateGroup._id;
 await go(`${route}?${query}`);
 await step(2);
 await wait(`document.querySelector('.ga-step-panel:not(.is-hidden) [role="status"][aria-busy="true"][aria-label="Checking eligible students for Group 2"]')`);
 await changeSelect('#ga-group','Group 4');
 await wait("document.querySelector('.ga-step-panel:not(.is-hidden)').innerText.includes('No matching Normal Students')");
 await pause(900);
 check(await evaluate("document.querySelector('#ga-group').innerText.includes('Group 4') && document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child').disabled && !document.body.innerText.includes('Your study group is ready!')"), 'older group response cannot override the current group’s empty roster');
 slowGroupId=''; emptyGroupId='';

 await fresh();
 previewOfferings = Array.from({length: 4}, (_, index) => ({
   _id: `preview-${index}`, courseId: {courseCode: `CSEN70${index + 1}`, name: `Preview course ${index + 1}`, creditHours: 4},
   slots: [{_id: `lab-${index}`, type:'LAB', groupNumber:10, day:3, startTime:'14:00', endTime:'15:30', maximumCapacity:18, assignedStudentCount:6}],
 }));
 const multiGroup = {...alternateGroup, courseAssignments: [...group.courseAssignments,
   ...previewOfferings.map(offering => ({courseOfferingId:offering._id, assignedSlotIds:[offering.slots[0]._id]}))]};
 templates.push(multiGroup, {...group, _id:'6'.repeat(24), studyGroupNumber:6, courseAssignments:[]});
 const carousel = '.ga-course-carousel';
 const assertCourse = async (index, code) => {
   const expected = `Course ${index + 1} of 5`;
   await wait(`document.querySelector('${carousel} [role=status]')?.textContent==='${expected}'`);
   check(await evaluate(`(() => {
     const view = document.querySelector('${carousel}');
     const tabs = [...view.querySelectorAll('[role=tab]')];
     const dots = [...view.querySelectorAll('.ga-course-dots button')];
     const panels = view.querySelectorAll('[role=tabpanel]:not([hidden])');
     return tabs[${index}].getAttribute('aria-selected')==='true'
       && tabs[${index}].textContent==='${code}' && dots[${index}].getAttribute('aria-current')==='true'
       && panels.length===1 && panels[0].querySelector('strong').textContent==='${code}'
       && view.querySelector('.ga-course-previous').disabled===${index === 0}
       && view.querySelector('.ga-course-next').disabled===${index === 4};
   })()`), `preview controls stay synchronized for ${expected}`);
 };
 await go(`${route}?${query}`);
 await step(2);
 await wait(`document.querySelector('${carousel} [role=status]')?.textContent==='Course 1 of 1'`);
 check(await evaluate(`document.querySelectorAll('${carousel} button:disabled').length===2
   && !document.querySelector('${carousel} .ga-course-dots')`), 'one-course preview has no redundant dots and both arrows are disabled');
 await changeSelect('#ga-group','Group 4');
 const codes = ['CSEN 501', ...previewOfferings.map(offering=>offering.courseId.courseCode)];
 await assertCourse(0,codes[0]);
 for (const [index, code] of codes.entries()) {
   await click(`${carousel} [role=tab]:nth-child(${index + 1})`);
   await assertCourse(index,code);
 }
 check(await evaluate(`document.querySelector('${carousel} [role=tabpanel]:not([hidden])').innerText.includes('LAB (G10)')
   && document.querySelector('${carousel} [role=tabpanel]:not([hidden])').innerText.includes('6/18 occupied')`), 'preview preserves the assigned lab group and occupancy');
 await click(`${carousel} .ga-course-previous`);
 await assertCourse(3,codes[3]);
 await click(`${carousel} .ga-course-next`);
 await assertCourse(4,codes[4]);
 await click(`${carousel} .ga-course-dots button:first-child`);
 await assertCourse(0,codes[0]);
 await evaluate(`document.querySelector('${carousel} [role=tab][aria-selected=true]').focus()`);
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
 await assertCourse(1,codes[1]);
 check(await evaluate('document.activeElement.getAttribute("aria-selected")==="true"'), 'course tabs support roving keyboard focus');
 await evaluate(`document.querySelector('${carousel}').scrollIntoView({block:'center'})`);
 await screenshot('curriculum-preview-desktop');
 await cdp('Emulation.setDeviceMetricsOverride',{width:320,height:780,deviceScaleFactor:1,mobile:false});
 await pause(150);
 await evaluate(`document.querySelector('${carousel}').scrollIntoView({block:'center'})`);
 check(await evaluate(`document.querySelector('${carousel}').scrollWidth <= document.querySelector('${carousel}').clientWidth
   && document.documentElement.scrollWidth<=innerWidth+1`), 'course preview fits 320px without horizontal overflow');
 await screenshot('curriculum-preview-mobile');
 const footerReachable = `(() => {
   const main = document.querySelector('.guc-shell-content > main');
   const button = document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child');
   const cat = document.querySelector('.winter-persistent-cat');
   const width = cat.getBoundingClientRect().width;
   window.scrollTo(0, 0);
   if (window.scrollY !== 0) return false;
   window.scrollTo(0, document.scrollingElement.scrollHeight);
   const box = button.getBoundingClientRect();
   return box.top >= document.querySelector('.guc-shell-topbar').getBoundingClientRect().bottom && box.bottom <= innerHeight + 1
     && (button.disabled || button.contains(document.elementFromPoint(box.x + box.width/2, box.y + box.height/2)))
     && width === cat.getBoundingClientRect().width;
 })()`;
 for (const [width,height,deviceScaleFactor] of [[320,440,1],[768,700,1],[1090,640,1.25],[1440,900,1]]) {
   await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false});
   await pause(150);
   for (const number of [2,1,3,4]) {
     if (number===4 && !await evaluate("!!document.querySelector('.ga-students tbody input:checked')")) await choose(1);
     await step(number);
     check(await evaluate(footerReachable), `Step ${number} footer is reachable at ${width} × ${height}, scale ${deviceScaleFactor}`);
   }
 }
 await step(2);
 await changeSelect('#ga-group','Group 6');
 await wait("document.querySelector('.ga-curriculum')?.innerText.includes('This template has no course assignments.')");
 check(await evaluate(`!document.querySelector('${carousel}')`), 'empty groups show the existing message without carousel controls');
 await changeSelect('#ga-group','Group 4');
 await assertCourse(0,codes[0]);
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 const verifyReviewCarousel = async mode => {
   await step(3);
   if (!await evaluate("!!document.querySelector('.ga-students tbody input:checked')")) await choose(1);
   await step(4);
   await click('.ga-step-footer--review button:last-child');
   await wait("document.querySelector('.ga-review .ga-course-carousel')");
   await assertCourse(0,codes[0]);
   await click('.ga-review .ga-course-next');
   await assertCourse(1,codes[1]);
   await evaluate("document.querySelector('.ga-review .ga-curriculum').scrollIntoView({block:'center'})");
   await checkDocumentScroll('.ga-confirm-row', `Detailed review scrolls down and back in ${mode} mode`);
   await screenshot(`review-course-carousel-${mode}`);
 };
 await verifyReviewCarousel('assign');
 setReassignStudents();
 await go(`${route}?${query}&mode=reassign`);
 await step(2);
 await changeSelect('#ga-group','Group 4');
 await assertCourse(0,codes[0]);
 await click(`${carousel} .ga-course-next`);
 await assertCourse(1,codes[1]);
 await verifyReviewCarousel('reassign');
 previewOfferings=[];


 await fresh();
 optionsFailure = true;
 await go(`${route}?${query}`);
 await wait("document.body.innerText.includes('Major and semester choices unavailable')");
 check(await evaluate("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button').disabled"), 'unavailable cohort options block Continue');
 optionsFailure = false;
 await clickText('Retry loading majors and semesters');
 await wait("!document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button').disabled");
 check(true, 'cohort Retry restores the valid selection');
 await go(`${route}?${new URLSearchParams({...Object.fromEntries(query),major:'invalid'})}`);
 await wait("document.querySelector('#ga-major[aria-invalid=true]')");
 check(await evaluate("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button').disabled"), 'stale cohort value is marked invalid and blocks Continue');
 templates = [{...group, publicationStatus:'DRAFT'}];
 await go(`${route}?${query}`);
 await waitForEligible();
 await clickText('Continue to Study Group (Step 2) →');
 await wait("document.body.innerText.includes('No published groups match')");
 check(await evaluate("document.querySelector('.ga-template-toggle').getAttribute('aria-expanded')==='false' && document.querySelector('#ga-group').disabled"), 'unpublished groups cannot be selected and template guidance starts collapsed');
 await clickText('Change academic details');
 await checkProgress(1, 'empty group recovery returns to the cohort');
 templates = [group];
 setReassignStudents();
 await go(`${route}?${query}`); await loaded(); await step(3);
 check(await evaluate("document.querySelector('.ga-students tbody tr input').disabled"), 'Assign blocks students with an existing schedule');
 await clickText('Switch to Reassign Schedule');
 await wait("new URLSearchParams(location.search).get('mode')==='reassign'");
 await loaded();
 check(await evaluate("!document.querySelector('.ga-students tbody tr input').disabled && new URLSearchParams(location.search).get('groupId')"), 'switching to Reassign keeps the destination and enables the eligible student');
 await choose(1); await step(4); await click('.ga-step-footer--review button:last-child');
 await wait("document.querySelector('.ga-review')");
 termStatuses.set(students[0].id, { ...primarySchedule, templateId, groupNumber:2, revision:`${'8'.repeat(24)}:2` });
 allowFakeMutations=true;
 await confirm();
 await wait("document.body.innerText.includes('already in the selected group')");
 check(mutations.length===0, 'a change before confirmation blocks requests without losing progress');
 await clickText('Back to selection');
 await checkProgress(3, 'eligibility recovery returns to student selection');
 check(await evaluate("document.querySelector('.ga-selection-summary strong').textContent.includes('1 student selected')"), 'ineligible selections stay visible until the Coordinator removes them');
 await clickText('Remove flagged students');
 check(await evaluate("document.querySelector('.ga-selection-summary strong').textContent.includes('0 students selected')"), 'remove flagged students clears only flagged identities');
 await changeInput('input[type=search]','no matching name');
 await wait("document.body.innerText.includes('No matching Normal Students')");
 await click('.ga-start-state button');
 await loaded();
 check(await evaluate("document.querySelector('input[type=search]').value===''"), 'Clear search restores the cohort results');
 const { groupId: _groupId, ...cohortParams } = Object.fromEntries(query);
 await go(`${route}?${new URLSearchParams(cohortParams)}`);
 await loaded();
 await step(2);
 await changeSelect('#ga-group', 'Group 2');
 await step(3);
 await evaluate('history.back()');
 await wait("!new URLSearchParams(location.search).has('groupId')");
 await checkProgress(1, 'browser history clears progress when it restores a different academic context');
 // Exercise the inline guidance, saved draft, and return from verified publication.
 const editorPath = '/coordinator/standard-schedule-templates';
 const recoveryReturn = 'Return to Student Group Assignment';
 const publicationContinue = 'Continue to Student Group Assignment';
 const disclosure = '.ga-template-toggle';
 const recoveryAction = '.ga-template-guidance .ga-template-primary';
 const notice = '.schedule-template-confirmation';
 const openRecovery = async (mode = 'assign') => {
   await go(`${route}?${new URLSearchParams({...cohortParams,mode})}`);
   await step(2);
   await wait(`document.querySelector('${disclosure}')`);
 };
 const openEditor = async () => {
   await click(recoveryAction);
   await wait("document.querySelector('.template-builder')");
   await wait(catOnRail, "Cat remains visible while editing a template");
 };
 const refreshEditor = async mode => {
   const documentStart = await evaluate('performance.timeOrigin');
   await cdp('Page.reload');
   await wait(`performance.timeOrigin !== ${documentStart} && document.querySelector('#template-new-study-group')`);
   check(await evaluate(`history.state.usr.assignmentRecovery.mode === '${mode}'
     && document.querySelector('#template-search-Major').value === 'CS'
     && document.querySelector('#template-search-Semester').value === '5'
     && document.body.innerText.includes('2026/2027 · Winter')`), `${mode}: refresh preserves the recovery editor and prefilled details`);
 };
 const addCourse = async () => {
   if (await evaluate("!!document.querySelector('#template-new-study-group')")) await clickText('Build schedule');
   await click('[aria-label="Course list"] button:first-child');
   await clickText('Add');
   await wait("document.querySelector('.template-slot-options input')");
   await click('.template-slot-options input');
   await clickText('Next: Tutorial');
   await click('.template-slot-options input');
   await clickText('Add to schedule');
 };
 const saveDraft = async title => {
   await clickText('Review & save');
   await clickText(title.includes('created') ? 'Save draft' : 'Save changes');
   await wait(`document.querySelector('${notice} h2')?.textContent===${JSON.stringify(title)}`);
 };
 const publishAndReturn = async mode => {
   await clickText('Publish template');
   await wait(`document.querySelector('${notice} h2')?.textContent==='Your study group is ready!'`);
   check(await evaluate("document.querySelector('.schedule-template-published-badge')?.textContent==='Published'"), `${mode}: publication success is confirmed`);
   const groupReads = calls.filter(call=>call.path==='/api/standard-schedule-templates').length;
   if (mode === 'assign') studentsFailure = true;
   check(await evaluate(`(() => {
     const card = document.querySelector('.schedule-template-confirmation');
     const area = card.parentElement.getBoundingClientRect();
     const rect = card.getBoundingClientRect();
     const context = card.querySelector('.schedule-template-handoff-context');
     return Math.abs((rect.left + rect.right - area.left - area.right) / 2) < 2
       && Math.abs((rect.top + rect.bottom - area.top - area.bottom) / 2) < 2
       && getComputedStyle(context).gridTemplateColumns.split(' ').length === 2
       && !card.querySelector('.ga-success-mark');
   })()`), `${mode}: published card is centered with a static check and two-column summary`);
   check(await evaluate(catOnRail), `${mode}: publication keeps the cat visible outside the card`);
   await screenshot(`published-${mode}`);
   if (mode === 'assign') {
     await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:820,deviceScaleFactor:1,mobile:false});
     await wait(catOnRail);
     await screenshot('published-mobile');
     await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
   }
   await clickText(publicationContinue);
   await checkProgress(2, `${mode}: return opens Step 2 only`);
   if (mode === 'assign') {
     await wait("document.body.innerText.includes('Unable to load eligible students')");
     check(await evaluate("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child').disabled && document.body.innerText.includes('Schedule template successfully published') && !document.body.innerText.includes('Your study group is ready!')"),
       'directory failure after publication keeps the group selected and Continue disabled');
     const rosterReads = calls.filter(call=>call.path==='/api/students').length;
     studentsFailure = false;
     await clickText('Retry loading students');
     await wait("document.body.innerText.includes('Your study group is ready!')");
     check(calls.filter(call=>call.path==='/api/students').length>rosterReads, 'inline Retry repeats the directory request');
   }

   await wait(`new URLSearchParams(location.search).get('groupId')==='${templateId}' && document.querySelector('.ga-template-published')`);
   check(calls.filter(call=>call.path==='/api/standard-schedule-templates').length>groupReads
     && await evaluate(`new URLSearchParams(location.search).get('mode')==='${mode}' && !document.querySelector('#ga-template-guidance')`),
     `${mode}: return fetches and preselects the confirmed group with the original mode`);
   await step(3);
   check(mutations.length===0,`${mode}: Continue loads students after published group validation without assigning anyone`);
 };

 // Same-group recovery remains available alongside a working published destination.
 await fresh();
 const currentDestination = {...group,_id:'4'.repeat(24),major:'DMET',studyGroupNumber:40};
 const soleStudent=students[0];
 const originalMajor=soleStudent.major;
 soleStudent.major='DMET';
 termStatuses.set(soleStudent.id,{...primarySchedule,templateId:currentDestination._id,groupNumber:40});
 const otherDestination = {...currentDestination,_id:'1'.repeat(24),studyGroupNumber:1};
 templates=[currentDestination,otherDestination];
 const sameGroupQuery=new URLSearchParams({mode:'reassign',termId,major:'DMET',semester:'5',groupId:currentDestination._id});
 await go(`${route}?${sameGroupQuery}`);
 await step(2);
 await wait("document.querySelector('.ga-feedback .ga-template-primary')?.textContent.trim()==='Create schedule template'");
 await changeSelect('#ga-group','Group 1');
 await step(3);
 await go(`${route}?${sameGroupQuery}`);
 await step(2);
 await wait("document.querySelector('.ga-feedback .ga-template-primary')?.textContent.trim()==='Create schedule template'");
 check(await evaluate("document.querySelector('.ga-step-panel:not(.is-hidden) .ga-step-footer button:last-child').disabled && !document.querySelector('.ga-feedback').innerText.includes('Choose another study group')"),'Group 40 offers creation while Continue remains blocked');
 await click('.ga-feedback .ga-template-primary');
 await wait("document.querySelector('#template-search-Major')");
 check(await evaluate(`history.state.usr.assignmentRecovery.mode==='reassign'
   && history.state.usr.assignmentRecovery.termId==='${termId}'
   && document.querySelector('#template-search-Major').value==='DMET'
   && document.querySelector('#template-search-Semester').value==='5'`), 'replacement builder opens with the same academic details despite the existing published group');
 if (await evaluate("!document.querySelector('#template-new-study-group')")) await clickText('Create new group');
 await changeInput('#template-new-study-group','2');
 await addCourse();
 await saveDraft('Schedule template created successfully!');
 await publishAndReturn('reassign');
 check(templates.some(item=>item._id===currentDestination._id && item.publicationStatus==='PUBLISHED'), 'replacement publication preserves the existing group');
 templates=[currentDestination,otherDestination,{...currentDestination,_id:'d'.repeat(24),studyGroupNumber:41,publicationStatus:'DRAFT'}];
 await go(`${route}?${sameGroupQuery}`);
 await step(2);
 await wait("document.querySelector('.ga-feedback .ga-template-primary')?.textContent==='Complete or update Group 41'");
 await click('.ga-feedback .ga-template-primary');
 await wait("document.querySelector('h1')?.textContent==='Edit Template' && document.querySelector('.template-builder')");
 check(await evaluate("document.querySelector('.template-builder').innerText.includes('Group 41')"), 'Group 40 reuses the compatible existing draft');
 soleStudent.major=originalMajor;

 await fresh(); templates=[];
 await openRecovery();
 await cdp('Page.bringToFront');
 await evaluate(`document.querySelector('${disclosure}').focus()`);
 await wait(`document.activeElement.matches('${disclosure}')`);
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent', {type,key:' ',code:'Space',windowsVirtualKeyCode:32});
 await wait("!document.querySelector('#ga-template-guidance').hidden");
 check(await evaluate(`location.pathname==='${route}' && document.querySelectorAll('.ga-template-steps li').length===3
    && ['Winter','CS','5'].every(label=>document.querySelector('.ga-template-context').textContent.includes(label))`),
   'keyboard expands three numbered steps without navigation and shows the cohort');
 await click(disclosure);
 check(await evaluate("document.querySelector('#ga-template-guidance').hidden"), 'second click collapses the inline guidance');
 await click(disclosure);
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:850,deviceScaleFactor:1,mobile:false});
 check(await evaluate(`(() => {
   const button = document.querySelector('${recoveryAction}');
   button.scrollIntoView({block:'center'});
   const bounds = button.getBoundingClientRect();
   return document.documentElement.scrollWidth<=innerWidth+1 && button.contains(document.elementFromPoint(bounds.x + bounds.width/2, bounds.y + bounds.height/2));
 })()`), 'inline guidance fits mobile and its primary action is unobstructed');
 await clickText('Close guidance');
 check(await evaluate(`document.querySelector('#ga-template-guidance').hidden && document.activeElement.matches('${disclosure}')`), 'Close guidance restores focus to the disclosure');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await click(disclosure);
 routeAssetsRetired = true;
 try {
   await openEditor();
   check(await evaluate("!!document.querySelector('.guc-shell-topbar') && !!document.querySelector('.guc-shell-sidebar')"), 'the recovery editor opens with the workspace intact after replacing build assets');
 } finally {
   routeAssetsRetired = false;
 }
 await refreshEditor('assign');
 check(await evaluate(`location.pathname==='${editorPath}' && document.querySelector('#template-search-Major').value==='CS'
   && document.querySelector('#template-search-Semester').value==='5' && document.querySelector('h1')?.textContent==='Create Template'
   && !document.querySelector('.schedule-templates-toolbar')`), 'Create goes directly to the prefilled existing form');
 await changeInput('#template-new-study-group','2');
 await clickText(recoveryReturn);
 await wait("document.querySelector('[role=alertdialog]')?.textContent.includes('Discard unsaved changes?')");
 await screenshot('discard-template-modal');
 await clickText('Stay on page');
 await wait("!document.querySelector('[role=alertdialog]')");
 await wait("document.activeElement?.textContent.trim()==='Return to Student Group Assignment'");
 check(await evaluate("document.querySelector('#template-new-study-group').value==='2'"), 'declining the unsaved changes prompt keeps the form intact');
 await addCourse();
 templateCreationFailure=true;
 await clickText('Review & save');
 await clickText('Save draft');
 await wait("document.body.innerText.includes('Template could not be saved')");
 check(await evaluate(`!document.querySelector('${notice}') && document.querySelector('.template-builder').textContent.includes('Group 2')`), 'failed creation preserves the form and shows no success');
 templateCreationFailure=false;
 const beforeCreate = calls.filter(call=>call.method==='POST' && call.path==='/api/standard-schedule-templates').length;
 await evaluate(`(() => { const submit=[...document.querySelectorAll('[role=dialog] button')].find(button=>button.textContent.trim()==='Save draft'); submit.click(); submit.click(); })()`);
 await wait(`document.querySelector('${notice} h2')?.textContent==='Schedule template created successfully!'`);
 check(calls.filter(call=>call.method==='POST' && call.path==='/api/standard-schedule-templates').length===beforeCreate+1
   && await evaluate(`document.querySelector('${notice}').innerText.includes('Group 2') && !document.querySelector('.schedule-template-published-badge')`),
   'creation records the actual group once and keeps it unpublished until confirmation');
 templates[0] = {...templates[0], courseAssignments: []};
 const otherDraft = {...templates[0],_id:'d'.repeat(24),studyGroupNumber:6};
 templates.push(otherDraft);
 await clickText(recoveryReturn);
 await checkProgress(2, 'return without publishing restores the original step');
 check(await evaluate("document.querySelector('#ga-group').disabled && !document.querySelector('.ga-template-published')"), 'unpublished draft remains unavailable with no false success');

 await click(disclosure);
 check(await evaluate("document.querySelector('#ga-recovery-draft[role=combobox]') && !document.querySelector('.ga-template-primary').textContent.includes('Create')"), 'multiple compatible drafts are selectable; duplicate creation is not offered');
 await changeSelect('#ga-recovery-draft','Group 6');
 await wait("document.querySelector('.ga-template-primary').textContent.includes('Group 6')");
 await changeSelect('#ga-recovery-draft','Group 2');
 templateDelay=700;
 await click(recoveryAction);
 await wait("document.querySelector('.template-recovery-skeleton .template-builder-workspace')");
 await screenshot('draft-builder-skeleton');
 check(await evaluate("!document.querySelector('.template-recovery-empty')"),'draft loading shows the schedule builder skeleton without an empty flash');
 await wait("document.querySelector('.template-builder')");
 templateDelay=10;
 check(await evaluate("document.querySelector('h1')?.textContent==='Edit Template' && document.querySelector('.template-builder').textContent.includes('Group 2')"), 'selected compatible draft opens directly in the existing edit form');
 await addCourse();
 await saveDraft('Schedule template updated successfully!');
 templatePublicationFailure=true;
 await clickText('Publish template');
 await wait("document.body.innerText.includes('Publication temporarily blocked')");
 check(await evaluate("!document.querySelector('.schedule-template-published-badge')"), 'failed publication preserves the draft confirmation');
 templatePublicationFailure=false;
 await publishAndReturn('assign');
 await choose(1);
 await step(4);
 await click('.ga-step-footer--review button:last-child');
 await wait("document.querySelector('.ga-review')");
 check(mutations.length===0, 'the recovered Assign flow reaches review before sending any assignment');
 await confirm();
 await wait("document.querySelector('.ga-results .ga-result-status--success')");
 check(mutations.length===1 && mutations[0].mode==='assign' && mutations[0].templateId===templateId, 'guided template recovery completes assignment to the newly published group');

 await fresh(); templates=[]; setReassignStudents();
 await openRecovery('reassign');
 await click(disclosure);
 await openEditor();
 await refreshEditor('reassign');
 await changeInput('#template-new-study-group','2');
 await addCourse();
 await saveDraft('Schedule template created successfully!');
 denyTemplatePublication=true;
 await clickText('Publish template');
 await wait("document.body.innerText.includes('Ask an authorized Coordinator')");
 check(await evaluate(`!document.querySelector('.schedule-template-published-badge') && !Array.from(document.querySelectorAll('${notice} button')).some(button=>button.textContent==='Publish template')`), 'publication denial removes the publish action and leaves the template a draft');
 denyTemplatePublication=false;
 await clickText(recoveryReturn);
 await checkProgress(2, 'permission denial can return safely to Step 2');
 publishedOffering=false;
 await click(disclosure);
 await openEditor();
 check(await evaluate("document.querySelector('.template-builder').textContent.includes('Offering is unpublished')"), 'the incoming builder explains the unavailable publication dependency');
 await clickText(recoveryReturn);
 await checkProgress(2, 'incomplete dependency can return without a false success');
 publishedOffering=true;
 await click(disclosure);
 templatesFailure=true;
 await click(recoveryAction);
 await wait("document.body.innerText.includes('Groups unavailable')");
 templatesFailure=false;
 await clickText('Try again');
 await wait("document.querySelector('.template-builder')");
 await saveDraft('Schedule template updated successfully!');
 await publishAndReturn('reassign');
 await choose(1);await step(4);
 await click('.ga-step-footer--review button:last-child');
 await wait("document.querySelector('.ga-review')");
 check(mutations.length===0,'template recovery and review make no student schedule writes');
 await confirm();
 await wait("document.querySelector('.ga-results .ga-result-status--success')");
 check(mutations.length===1 && mutations[0].mode==='reassign' && mutations[0].templateId===templateId, 'guided template recovery completes reassignment to the newly published group');
 await click(`a[href="${editorPath}"]`);
 await wait("document.querySelector('.schedule-templates-toolbar')");
 check(await evaluate(`!Array.from(document.querySelectorAll('button')).some(button=>button.textContent.includes('${recoveryReturn}'))`), 'normal sidebar access retains the existing listing without recovery controls');
 await go(`${editorPath}?direct=1`);
 await wait("document.querySelector('.schedule-templates-toolbar')");
 const directDocument = await evaluate('performance.timeOrigin');
 await cdp('Page.reload');
 await wait(`performance.timeOrigin !== ${directDocument} && document.querySelector('.schedule-templates-toolbar')`);
 check(await evaluate("!history.state?.usr?.assignmentRecovery && !document.querySelector('.template-builder')"), 'direct Templates entry and refresh work without recovery state');
 await fresh();
 templates=[];
 const summerStudent = students[0];
 const originalAcademic = {major:summerStudent.major,currentSemester:summerStudent.currentSemester};
 Object.assign(summerStudent,{major:'DMET',currentSemester:6});
 const summerOffer = {_id:'summer-offer',isPublished:true,eligibleGroups:[{major:'DMET',semester:5}],
   courseId:{_id:'summer-course',courseCode:'DMET601',name:'Summer course',creditHours:3},
   slots:[{_id:'summer-lecture',type:'LECTURE',groupNumber:8,day:1,startTime:'09:00',endTime:'10:30'}]};
 let summerRecoveryVisit=0;
 const summerRecovery = async mode => {
   await go(`${route}?${new URLSearchParams({mode,termId:summerTerm,major:'DMET',semester:'6',probe:++summerRecoveryVisit})}`);
   await step(2);
   await click(disclosure);
   await click(recoveryAction);
 };
 const assertSummerContext = async mode => {
   await checkProgress(2,`${mode}: return restores Step 2`);
   check(await evaluate(`new URLSearchParams(location.search).get('termId')==='${summerTerm}'
     && new URLSearchParams(location.search).get('mode')==='${mode}'
     && new URLSearchParams(location.search).get('major')==='DMET'
     && new URLSearchParams(location.search).get('semester')==='6'`), `${mode}: Summer academic context is preserved`);
 };
 for (const mode of ['assign','reassign']) {
   if(mode==='reassign') termStatuses.set(summerStudent.id,primarySchedule);
   recoveryCourseFixture={offerings:mode==='assign'?[summerOffer]:[]};
   if(mode==='reassign') {
     await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:850,deviceScaleFactor:1,mobile:false});
     await wait('innerWidth===390');
   }
   offeringsDelay=1250;
   await summerRecovery(mode);
   await wait("document.querySelector('.template-recovery-skeleton')");
   check(await evaluate(`(() => {
     const skeleton=document.querySelector('.template-recovery-skeleton');
     const button=document.querySelector('.schedule-template-handoff-actions button');
     return skeleton.querySelectorAll('.template-recovery-field').length===3
       && button.getBoundingClientRect().width < skeleton.getBoundingClientRect().width
       && !document.querySelector('.template-recovery-empty');
   })()`), `${mode}: loading skeleton matches the form and keeps the return action compact`);
   if(mode==='assign') await screenshot('create-details-skeleton');
   if(mode==='reassign') {
     check(await evaluate("document.documentElement.scrollWidth<=innerWidth+1 && document.querySelector('.template-recovery-skeleton').scrollWidth<=document.querySelector('.template-recovery-skeleton').clientWidth+1"), 'recovery skeleton fits the mobile viewport');
     await screenshot('create-details-skeleton-mobile');
     await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
   }
   await wait("document.querySelector('.template-recovery-empty')");
   check(await evaluate("document.querySelector('.template-recovery-empty').innerText.includes('2026/2027 · Summer · DMET · Semester 6')"), `${mode}: zero compatible offerings produce a contextual empty state`);
   if(mode==='assign') await screenshot('after-empty');
   await clickText(recoveryReturn);
   await assertSummerContext(mode);

   recoveryCourseFixture={error:true};
   offeringsDelay=10;
   await summerRecovery(mode);
   await wait("document.querySelector('.schedule-template-handoff [role=alert]')?.textContent.includes('Course offerings temporarily unavailable')");
   check(await evaluate("!document.querySelector('.template-recovery-empty')"), `${mode}: offering failure is distinct from an empty result`);
   recoveryCourseFixture={offerings:[{...summerOffer,eligibleGroups:[{major:'DMET',semester:6}]}]};
   await clickText('Try again');
   await wait("document.querySelector('#template-new-study-group')");
   if(mode==='assign') await screenshot('create-details-loaded');
   await clickText(recoveryReturn);
   await assertSummerContext(mode);
   check(await evaluate("!document.querySelector('[role=alertdialog]')"), `${mode}: prefilled details alone can be left without prompting`);

   await summerRecovery(mode);
   await wait("document.querySelector('#template-new-study-group')");
   await changeInput('#template-new-study-group',mode==='assign'?'2':'7');
   await clickText('Build schedule');
   await wait("document.querySelector('.template-course-list')?.innerText.includes('DMET601')");
   await clickText(recoveryReturn);
   await wait("document.querySelector('.schedule-template-discard-dialog')");
   for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await wait("!document.querySelector('.schedule-template-discard-dialog')");
   check(await evaluate("document.querySelector('.template-builder').innerText.includes('DMET601')"), `${mode}: Escape retains the builder and entered details`);
   await clickText(recoveryReturn);
   await wait("document.querySelector('.schedule-template-discard-dialog')");
   await clickText('Discard and leave');
   await assertSummerContext(mode);

   await summerRecovery(mode);
   await wait("document.querySelector('#template-new-study-group')");
   await changeInput('#template-new-study-group','9');
   await evaluate('history.back()');
   await wait(`location.pathname==='${route}' && document.querySelector('.ga-editor')`);
   check(await evaluate("!document.querySelector('[role=alertdialog]') && !!document.querySelector('.guc-shell-topbar')"), `${mode}: browser Back restores Assignment without a dialog or navigation loop`);
 }
 Object.assign(summerStudent,originalAcademic);
 recoveryCourseFixture=undefined;
 offeringsDelay=10;
 await fresh(); templates=[];
 await openRecovery();
 await click(disclosure);
 for(const student of students) termStatuses.set(student.id,primarySchedule);
 await click(recoveryAction);
 await wait("document.body.innerText.includes('No eligible students for assignment')");
 await checkProgress(1,'a fresh check blocks template creation when availability changes in Step 2');
 termStatuses.clear();
 await go(`${route}?${new URLSearchParams({...cohortParams,mode:'assign'})}`);
 await step(2);
 await click(disclosure);
 await openEditor();
 await changeInput('#template-new-study-group','2');
 await addCourse();
 await saveDraft('Schedule template created successfully!');
 await clickText('Publish template');
 await wait("document.body.innerText.includes('Your study group is ready!')");
 for(const student of students) termStatuses.set(student.id,primarySchedule);
 await clickText(publicationContinue);
 await wait("document.body.innerText.includes('No eligible students for assignment')");
 check(templates[0].publicationStatus==='PUBLISHED' && await evaluate("new URLSearchParams(location.search).get('major')==='CS' && !document.querySelector('.ga-template-toggle')"),
   'return rechecks eligibility, preserves academic details, and leaves the published template intact when availability changes');
 // Mutations below are simulated ONLY by this in-memory mock server, never MongoDB.
 allowFakeMutations=true;await fresh();await enterReview();
 mutationDelay=250;
 await click('.ga-acknowledgement input');await click('.ga-review [data-slot=alert-dialog-trigger]');await wait("document.querySelector('[role=alertdialog]')");
 await evaluate("(()=>{const button=document.querySelector('[data-slot=alert-dialog-action]');button.click();button.click();})()");
 await wait("document.querySelector('.ga-progress strong')?.textContent==='1 of 3 students processed'");
 check(await evaluate("!document.querySelector('.ga-success-mark, .ga-result-totals')"), 'processing progress increases after a confirmed student result');
 await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment successful!'");
 mutationDelay=80;
 check(mutations.length===3&&new Set(mutations.map(call=>call.id)).size===3,'double-click confirmation sends exactly one request per frozen student');
 check(maxActive===1,'bulk assignment processes one student at a time');
 check(await evaluate("document.querySelectorAll('.ga-result-status--success').length===3"),'all-success receipt confirms individual results');
 check(await evaluate("[...document.querySelectorAll('.ga-results tbody a')].every(link=>link.pathname.startsWith('/coordinator/students/'))"),'results link to permitted stable student profiles');
 check(await evaluate("!document.querySelector('.ga-receipt-secondary, .ga-receipt-home, .ga-result-totals') && !!document.querySelector('.ga-receipt-primary')"),'receipt keeps the primary action and omits extra links and statistics cards');
 check(await evaluate(`document.querySelector('.ga-success-mark.is-animated')
   && document.querySelectorAll('.scheduling-stepper__button.is-completed').length === 4
   && document.body.innerText.includes('3 students have been successfully assigned to Study Group 2.')
   && !!document.querySelector('.ga-receipt-primary svg')`), 'complete success shows the fresh check animation and actual count');
 await pause(1050);
 check(await evaluate(catOnRail), 'results keep the standard-sized cat visible');
 await checkDocumentScroll('.ga-receipt-primary', 'Completed assignment receipt scrolls down and back');
 await screenshot('successful-assignment');
 await evaluate("document.querySelector('.ga-receipt-actions').scrollIntoView({block:'end'})");
 await screenshot('successful-assignment-actions');
 const afterSuccess=mutations.length;
 await click('.ga-outcomes a');
 await wait("location.pathname.includes('/coordinator/students/') && document.querySelector('a[data-slot=button]') && document.body.innerText.includes('Back to Assignment Results')");
 check(await evaluate("document.querySelector('a[href^=\"/coordinator/student-group-assignment\"]') && !document.querySelector('.ga-results')"),'View Profile opens in the same tab with a receipt return action');
 await cdp('Page.reload');
 await wait("document.body.innerText.includes('Back to Assignment Results')");
 await click('.coordinator-profile-workspace a[href^="/coordinator/student-group-assignment"]');
 await wait("document.querySelector('.ga-success-mark:not(.is-animated)')");
 check(mutations.length===afterSuccess,'profile refresh and return restore the receipt without sending requests or replaying animation');
 await click('.ga-outcomes a');
 await wait("location.pathname.includes('/coordinator/students/')");
 await evaluate('history.back()');
 await wait("document.querySelector('.ga-success-mark:not(.is-animated)')");
 check(mutations.length===afterSuccess,'Browser Back from the profile restores the receipt without new requests');
 const previousDocument = await evaluate('performance.timeOrigin');
 await cdp('Page.reload');
 await wait(`performance.timeOrigin !== ${previousDocument} && document.querySelector('.ga-results .ga-next-actions button')`);
 await pause(200);
 check(mutations.length===afterSuccess,'refresh restores receipt without repeating successful assignments');
 const receiptUrl = await evaluate('location.pathname + location.search');
 coordinatorEmail='another-coordinator@guc.edu.eg';
 await go(receiptUrl);
 await wait("document.querySelector('.ga-editor')");
 check(await evaluate("!document.querySelector('.ga-results')"), 'another authenticated Coordinator cannot restore the prior account receipt');
 coordinatorEmail='coordinator@guc.edu.eg';
 await go(receiptUrl);
 await wait("document.querySelector('.ga-results')");
 await clickText('Assign more students');await wait("document.querySelector('.ga-editor')");check(await evaluate("document.querySelector('.ga-selection-summary strong').textContent.includes('0 students selected')"),'new operation starts with clean selection and no automatic retries');
 await fresh();await enterReview('reassign');
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await confirm();
 await wait("document.querySelector('.ga-results h2')?.textContent==='Reassignment successful!'");
 check(await evaluate("getComputedStyle(document.querySelector('.ga-success-mark circle')).animationName==='none'"), 'reduced motion retains a static complete-success check');
 await checkDocumentScroll('.ga-receipt-primary', 'Completed reassignment receipt scrolls down and back');
 await screenshot('successful-reassignment');
 await cdp('Emulation.setEmulatedMedia',{features:[]});
 check(await evaluate("document.querySelectorAll('.ga-result-status--success').length===3") && mutations.every(call=>call.mode==='reassign'),
   'reassignment completes successfully for all selected students');
 await fresh();await enterReview('reassign');failMode='partial';await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");
 check(await evaluate("document.querySelectorAll('.ga-result-status--success').length===2&&document.querySelectorAll('.ga-result-status--failed').length===1 && !document.querySelector('.ga-success-mark')"),'reassignment partial failure is reported accurately without full-success artwork');
 check((await text()).includes('No available capacity'),'backend validation reason is displayed');
 check(mutations.every(call => call.mode === 'reassign' && call.expectedRevision === primarySchedule.revision),'reassign requests carry the reviewed revision');
 await clickText('Review unsuccessful students');
 await checkProgress(1, 'recovery starts at the cohort with the prior context retained');
 await step(3);
 check(await evaluate("document.querySelector('.ga-selection-summary strong').textContent.includes('1 student selected') && new URLSearchParams(location.search).get('groupId')"),'partial recovery retains only unsuccessful students and preserves the destination');
 await fresh();await enterReview();failMode='allfail';await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");
 check(await evaluate("document.querySelectorAll('.ga-result-status--failed').length===3&&!document.querySelector('.ga-result-status--success')"),'all-failure batch is never presented as success');
 await fresh();await enterReview();failMode='uncertain';await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");
 check(mutations.length===2,'interrupted response stops remaining assignments with no application retry');
 check(await evaluate("document.querySelectorAll('.ga-result-status--uncertain').length===1&&document.querySelectorAll('.ga-result-status--not_attempted').length===1"),'uncertain and unattempted outcomes stay distinct');
 check(await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent==='Assign more students').disabled"),'uncertain result requires acknowledgment before another operation');
 await clickText('Check current term groups');
 await wait("document.body.innerText.includes('Current term assignment: No schedule')");
 check(mutations.length===2,'checking an uncertain receipt reads current groups without resubmitting');
 const count=mutations.length;await cdp('Page.reload');await wait("document.querySelector('.ga-results')");await pause(250);check(mutations.length===count,'uncertain outcome receipt survives refresh with no automatic retry');
 await fresh();await enterReview();mutationDelay=700;await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Assigning student schedules...' && document.querySelector('.ga-result-status--sending')");
 check(await evaluate(`document.querySelector('.ga-processing-spinner') && !document.querySelector('.ga-success-mark')
   && document.querySelector('.ga-progress strong').textContent === '0 of 3 students processed'`), 'processing shows real settled outcomes and no success check');
 await wait(catOnRail, 'processing keeps the cat visible outside the progress card');
 await checkDocumentScroll('.ga-outcomes', 'Processing receipt scrolls down and back');
 await screenshot('assignment-processing');
 check(!await evaluate("document.querySelector('#ga-group')"),'operation controls are unavailable during submission');
 for(let index=0;index<50&&!mutations.length;index++)await pause(20);
 await cdp('Page.reload');await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");await pause(900);
 check(mutations.length===1,'reload during a sent request stops remainder without resending');
 check(await evaluate("document.querySelectorAll('.ga-result-status--uncertain').length===1"),'reload marks interrupted sending outcome for verification');
 await go('/coordinator/students');
 await wait("document.querySelector('.coordinator-directory')");
 check(await evaluate("!document.querySelector('.ga-editor') && !getComputedStyle(document.querySelector('.coordinator-directory')).getPropertyValue('--ga-paper')"),'Student Directory stays outside assignment styling');
 check(errors.length===0,`no browser runtime errors: ${errors.join('; ')}`);
 check(!calls.some(call=>/\/schedule$/.test(call.path)),'no unreliable Normal Student schedule lookup is used to infer eligibility');
 await writeFile(path.join(artifacts,'verification.json'),JSON.stringify({checks,errors,visualMutationRequests:0,mockMutationRequests:mutations.length,allApiTraffic:'isolated in-memory mock server'},null,2));
 console.log(`Completed ${checks} checks. Screenshots: ${artifacts}`);
} finally {ws.close();await fetch(`http://127.0.0.1:9223/json/close/${target.id}`);await new Promise(resolve=>server.close(resolve));}
