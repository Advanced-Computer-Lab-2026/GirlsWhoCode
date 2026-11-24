// Mock-only browser verification. Never connects to an application backend.
// Build with GWC_LOCAL_API_PORT=59999; start isolated Chrome on port 9223.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const artifacts=process.env.GWC_SCREENSHOTS||'/private/tmp/gwc-group-five';
await mkdir(artifacts,{recursive:true});
const termId='b'.repeat(24), templateId='c'.repeat(24), nextTerm='d'.repeat(24);
const students=Array.from({length:45},(_,i)=>({id:(i+1).toString(16).padStart(24,'0'),studentNumber:`64-${12345+i}`,fullName:i===0?'Nour Abdelrahman Mohamed El-Sayed — Long Student Name':`Student ${String(i+1).padStart(2,'0')}`,gucEmail:i===0?'nour.abdelrahman.mohamed.elsayed@student.guc.edu.eg':`student${i+1}@student.guc.edu.eg`,studentType:'NORMAL',major:'CS',currentSemester:5,academicStanding:'GOOD_STANDING',workflowStatus:'schedule_assigned',accountStatus:'active',faculty:'MET'}));
const group={_id:templateId,academicTermId:termId,major:'CS',semester:5,studyGroupNumber:2,publicationStatus:'PUBLISHED',updatedAt:'2026-11-16',courseAssignments:[{courseOfferingId:'offering',assignedSlotIds:['lecture','tutorial']}]};
let templates=[group,{...group,_id:'e'.repeat(24),studyGroupNumber:3,publicationStatus:'DRAFT'},{...group,_id:'f'.repeat(24),studyGroupNumber:4,major:'DMET'}];
let studentsFailure=false,templatesFailure=false,studentOverride=null,failMode='none',allowFakeMutations=false,mutationDelay=80;
const calls=[],mutations=[];
let studentLookupDelay=10,templateDelay=10,directoryDelay=30;
let active=0,maxActive=0;
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/api/')){
  calls.push({method:req.method,path:url.pathname,query:Object.fromEntries(url.searchParams)});
  res.setHeader('Content-Type','application/json');
  const send=(data,status=200,delay=10)=>setTimeout(()=>{res.statusCode=status;res.end(JSON.stringify(data));},delay);
  const route=url.pathname.slice(4),p=url.searchParams;
  if(req.method!=='GET'){
   assert.ok(allowFakeMutations,'Visual verification must never send assignment mutations');
   assert.match(route,/^\/students\/[a-f0-9]{24}\/standard-schedule$/);assert.equal(req.method,'PATCH');
   let body='';for await(const chunk of req)body+=chunk;const payload=JSON.parse(body);const id=route.split('/')[2];
   mutations.push({id,...payload});active++;maxActive=Math.max(maxActive,active);
   setTimeout(()=>{
    active--;
    if(failMode==='uncertain'&&mutations.length===2){res.writeHead(200);res.flushHeaders();res.write('{"data":');setTimeout(()=>res.destroy(),30);return;}
    if(failMode==='allfail'||failMode==='partial'&&id===students[1].id)return send({error:{message:'No available capacity for this group'}},409,0);
    return send({data:{studentId:id,academicTermId:payload.termId,standardTemplateId:payload.templateId,state:'PROCESSED',version:4,studyGroupNumber:2}},200,0);
   },mutationDelay);
   return;
  }
  if(route==='/auth/me')return send({data:{user:{fullName:'Coordinator Test',gucEmail:'coordinator@guc.edu.eg',role:'COORDINATOR'}}});
  if(route==='/auth/csrf-token')return send({data:{csrfToken:'isolated-fixture-token'}});
  if(route==='/profile/me')return send({data:{fullName:'Coordinator Test',gucEmail:'coordinator@guc.edu.eg',role:'COORDINATOR'}});
  if(route==='/notifications/unread-count')return send({data:{count:0}});
  if(route==='/notifications')return send({data:[],meta:{total:0,totalPages:0,page:1}});
  if(route==='/academic-terms')return send({data:[{_id:termId,academicYear:'2026/2027',season:'Winter',termStartDate:'2000-01-01',termEndDate:'2099-12-31'},{_id:nextTerm,academicYear:'2026/2027',season:'Spring',termStartDate:'2099-01-01',termEndDate:'2099-12-31'}]});
  if(route==='/students/options')return send({data:{majors:['CS','DMET'].map(value=>({value,label:value})),semesters:[5,7].map(value=>({value,label:String(value)}))}});
  if(route==='/standard-schedule-templates')return templatesFailure?send({error:{message:'Groups unavailable'}},503,templateDelay):send({data:templates.filter(item=>item.academicTermId===p.get('termId')),meta:{totalPages:1,page:1,total:templates.length}},200,templateDelay);
  if(route==='/course-offerings')return send({data:[{
   _id:'offering',courseId:{courseCode:'CSEN 501',name:'Database I',creditHours:6},
   slots:[
    {_id:'lecture',type:'LECTURE',groupNumber:2,day:1,startTime:'09:00',endTime:'10:30',maximumCapacity:20,assignedStudentCount:20},
    {_id:'tutorial',type:'TUTORIAL',groupNumber:2,day:2,startTime:'11:00',endTime:'12:30',maximumCapacity:20,assignedStudentCount:8},
   ],
  }],meta:{totalPages:1}});
  if(route==='/students'){
   if(studentsFailure)return send({error:{message:'Directory temporarily unavailable'}},503);
   const search=(p.get('search')||'').toLowerCase();let rows=students.filter(student=>(!p.get('major')||student.major===p.get('major'))&&(!p.get('currentSemester')||student.currentSemester===Number(p.get('currentSemester')))&&(!search||[student.fullName,student.studentNumber,student.gucEmail].some(value=>value.toLowerCase().includes(search))));
   const total=rows.length,page=Number(p.get('page')||1),pageSize=Number(p.get('pageSize')||20);
   return send({data:rows.slice((page-1)*pageSize,page*pageSize),meta:{total,page,pageSize,totalPages:Math.ceil(total/pageSize)}},200,search==='student'?700:directoryDelay);
  }
  if(/^\/students\/[a-f0-9]{24}$/.test(route)){const student=students.find(student=>student.id===route.split('/').at(-1));return send({data:{...student,...studentOverride}},200,studentLookupDelay);}
  return send({error:{message:`Unmocked API ${route}`}},404);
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
const route='/coordinator/student-group-assignment';
const query=new URLSearchParams({termId,major:'CS',semester:'5',groupId:templateId});
const step=async number=>{
 await click(`.scheduling-stepper li:nth-child(${number}) button`);
 await wait(`document.querySelector('.scheduling-stepper li:nth-child(${number}) button[aria-current=step]') && document.querySelector('.ga-step-panel:not(.is-hidden)')`);
};
const checkProgress = async (number, context) => {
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
 check(true, context);
};
const loaded=()=>wait("document.querySelectorAll('.ga-page .guc-student-table tbody tr').length===20");
const changeSelect=async(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
const clickText=async text=>evaluate(`[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===${JSON.stringify(text)}).click()`);
const choose=async count=>{for(let i=1;i<=count;i++)await click(`.ga-page tbody tr:nth-child(${i}) input[type=checkbox]`);};
const enterReview=async(mode='assign',count=3)=>{
 await go(`${route}?${query}&mode=${mode}`);await loaded();await step(3);await choose(count);await step(4);await click('.ga-step-footer--review button:last-child');await wait("document.querySelector('.ga-review')");
};
const reviewBack = '.ga-review .ga-confirm-row .ga-review-back';
const confirmTrigger = '.ga-review [data-slot="alert-dialog-trigger"]';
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
const readyToast = '[data-sonner-toast]:not([data-removed="true"]) .step-transition-toast[data-phase="countdown"]';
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
const fresh=async()=>{await evaluate('sessionStorage.clear()');mutations.length=0;failMode='none';studentOverride=null;templates=[group];};
try{
 await cdp('Page.enable');await cdp('Runtime.enable');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 templateDelay = 650;
 templatesFailure = true;
 await go(`${route}?${query}`);
 await wait("document.querySelector('#ga-major option[value=CS]')");
 await clickText('Continue to Study Group (Step 2) →');
 await wait(`document.querySelector('${loadingToast}')?.innerText.includes('Preparing study groups')`);
 await checkProgress(1, 'slow templates leave Step 1 active');
 await wait("document.body.innerText.includes('Groups could not be loaded')");
 await checkProgress(1, 'failed templates leave Step 1 active');
 templatesFailure = false;
 await clickText('Continue to Study Group (Step 2) →');
 await wait(`document.querySelector('${readyToast}')?.innerText.includes('Study groups are ready')`);
 await click(`${readyToast} .step-transition-stay`);
 await checkProgress(1, 'Stay here cancels the ready countdown');
 await clickText('Continue to Study Group (Step 2) →');
 await checkProgress(2, 'already loaded templates advance without a countdown');
 templateDelay = 10;

 directoryDelay = 1500;
 await go(`${route}?${query}`);
 await wait("!document.querySelector('#ga-group')?.disabled && document.querySelector('#ga-group')?.value");
 await clickText('Continue to Study Group (Step 2) →');
 await clickText('Continue to Select Students (Step 3) →');
 await wait(`document.querySelector('${loadingToast}')?.innerText.includes('Preparing student selection')`);
 await checkProgress(2, 'slow directory leaves Step 2 active');
 const directoryCalls = calls.filter(call => call.path === '/api/students').length;
 await clickText('Continue to Select Students (Step 3) →');
 check(calls.filter(call => call.path === '/api/students').length === directoryCalls,
   'repeated Continue does not duplicate the directory request');
 await wait(`document.querySelector('${readyToast}')?.innerText.includes('Student selection is ready')`);
 await click(`${readyToast} .step-transition-continue`);
 await checkProgress(3, 'Continue now advances only once the directory is ready');
 directoryDelay = 30;

 await go(route);await wait("document.querySelector('#ga-major option[value=CS]')");
 check((await text()).includes('Schedule operation') && (await text()).includes('Continue to Study Group'),'clear first-time entry and next step');
 await checkProgress(1, 'opens with only Step 1 active');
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
 await click('.acl-academic-term-option:last-child');
 await wait(`new URLSearchParams(location.search).get('termId') === '${nextTerm}'`);
 await click('#ga-term');
 await wait("document.querySelectorAll('.acl-academic-term-option').length === 3");
 await click('.acl-academic-term-option:nth-child(2)');
 await wait(`new URLSearchParams(location.search).get('termId') === '${termId}'`);
 check(true, 'shared selector highlights the default and updates the existing term query');
 check(await evaluate("document.querySelector('#ga-faculty').disabled"),'unsupported faculty filtering is honestly disabled');
 await changeSelect('#ga-major','CS');await changeSelect('#ga-semester','5');await loaded();
 check(calls.some(call=>call.path==='/api/students'&&call.query.studentType==='NORMAL'&&call.query.currentSemester==='5'&&call.query.major==='CS'),'supported Normal Student context sent to API');
 await clickText('Continue to Study Group (Step 2) →');
 await wait("document.querySelector('.scheduling-stepper li:nth-child(2) button[aria-current=step]')");
 await checkProgress(2, 'continuing to Step 2 completes only Step 1');
 await changeSelect('#ga-group',templateId);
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
 check(await evaluate("document.querySelectorAll('#ga-group option').length===2"),'only compatible published template is selectable');
 await clickText('Continue to Select Students (Step 3) →');
 await wait("document.querySelector('.scheduling-stepper li:nth-child(3) button[aria-current=step]')");
 await checkProgress(3, 'continuing to Step 3 completes Steps 1 and 2');
 await choose(1);
 await clickText('Continue to Review & Confirm (Step 4) →');
 await checkProgress(4, 'continuing to Step 4 completes Steps 1 through 3');
 await clickText('← Back to Select Students');
 await checkProgress(3, 'back from Step 4 resets its checkpoint and line');
 await clickText('← Back to Study Group');
 await checkProgress(2, 'back from Step 3 resets its checkpoint and line');
 await clickText('← Back to Cohort');
 await checkProgress(1, 'back to Step 1 returns every later checkpoint and line to upcoming');
 check(await evaluate(`document.querySelector('#ga-term .acl-academic-term-value').textContent === 'Winter 2026/2027' &&
   document.querySelector('#ga-major').value === 'CS' &&
   document.querySelector('#ga-semester').value === '5'`), 'backward navigation retains cohort fields');
 await clickText('Continue to Study Group (Step 2) →');
 await checkProgress(2, 'continuing again uses the current checkpoint despite saved selections');
 check(await evaluate(`document.querySelector('#ga-group').value === '${templateId}'`), 'continuing again retains the group');
 await clickText('Continue to Select Students (Step 3) →');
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
 check(await evaluate("document.querySelectorAll('tbody input:checked').length===20"),'Select All means current page only');
 await click('button[aria-label="Next page"]');await wait("new URLSearchParams(location.search).get('page')==='2' && document.querySelector('tbody tr strong')?.textContent==='64-12365'");
 await step(4);
 check((await text()).includes('20 selected outside this page or search.'),'hidden selections counted explicitly across pagination');
 await step(3);await choose(1);await step(4);
 check((await text()).includes('21 students selected'),'multi-page selection persists');
 await clickText('Clear Selection');check((await text()).includes('0 students selected'),'clear selection removes hidden selections');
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
 await choose(1);await changeSelect('#ga-semester','7');await wait("document.body.innerText.includes('No matching Normal Students')");
 check((await text()).includes('previous selection was cleared')&&await evaluate("document.querySelector('.ga-selection-summary strong').textContent.includes('0 students selected')"),'academic context change reconciles selection visibly');
 check((await text()).includes('Reset Filters'),'empty search/filter state offers reset');
 await go(`${route}?${query}`);await loaded();
 await checkProgress(1, 'prepopulated cohort and group leave later checkpoints upcoming');
 await step(3);
 studentsFailure=true;await changeInput('input[type=search]','fail');await wait("document.body.innerText.includes('Students could not be loaded')");
 studentsFailure=false;await clickText('Try again');await wait("document.body.innerText.includes('No matching Normal Students')");
 check(true,'student loading errors provide a working retry');
 await go(`${route}?${query}`);await loaded();await step(3);await choose(2);
 for(const width of [1440,1280,768,390,320]){
  await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(130);await evaluate('window.scrollTo(0,0)');
  check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`no page horizontal overflow at ${width}px`);
  check(await evaluate("document.querySelector('.guc-reference-table-scroll').scrollWidth>=document.querySelector('.guc-reference-table-scroll').clientWidth && ['auto','scroll'].includes(getComputedStyle(document.querySelector('.guc-reference-table-scroll')).overflowX)"),`all table columns horizontally accessible at ${width}px`);
  await screenshot(`assignment-${width}`);
 }
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await clickText('Continue to Review & Confirm (Step 4) →');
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
 await clickText('Continue to Review & Confirm (Step 4) →');
 await changeSelect('#ga-group',templateId);studentOverride={major:'DMET'};await click('.ga-step-footer--review button:last-child');
 await wait("document.body.innerText.includes('Student major differs')");
 check(await evaluate(`!document.querySelector('${reviewToast}')?.innerText.includes('Review is ready')`), 'failed preflight does not announce review success');
 studentOverride=null;
 await go(`${route}?${query}`);await loaded();await step(3);await choose(1);await step(4);templates=[];await click('.ga-step-footer--review button:last-child');
 await wait("document.body.innerText.includes('selected group has changed')");check(mutations.length===0,'stale or missing templates block review without mutations');
 templates=[group];
 await go(`${route}?${query}&mode=reassign`);await loaded();
 await checkProgress(1, 'Reassign: prepopulated context opens on Step 1');
 await clickText('Continue to Study Group (Step 2) →');
 await checkProgress(2, 'Reassign: Continue opens Step 2');
 await clickText('Continue to Select Students (Step 3) →');
 await checkProgress(3, 'Reassign: Continue opens Step 3');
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
 for(const width of [768,390,320]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(100);check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`review responsive at ${width}px`);await screenshot(`review-${width}`);}
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await checkReviewBack('Reassign');
 await clickText('← Back to Study Group');
 await checkProgress(2, 'Reassign: Back to Study Group clears later checkpoints');
 await clickText('← Back to Cohort');
 await checkProgress(1, 'Reassign: Back to Cohort clears later checkpoints');
 check(await evaluate(`document.querySelector('#ga-group').value === '${templateId}'
   && document.querySelector('#ga-term .acl-academic-term-value').textContent === 'Winter 2026/2027'`),'Reassign: backward navigation retains term and group');
 const visualStudents=students.slice(0,3);
 const visualReceipt={snapshot:{operationId:'visual-fixture',mode:'reassign',termId,templateId,termLabel:'2026/2027 · Winter',major:'CS',semester:'5',groupNumber:2,students:visualStudents},inProgress:false,results:visualStudents.map((student,index)=>({student,status:['success','failed','uncertain'][index],message:['Processed schedule confirmed.','Capacity is no longer available.','The response was interrupted; verify the schedule before repeating this assignment.'][index],...(index===0?{version:4}:{})}))};
 await evaluate(`sessionStorage.setItem('guc-standard-assignment:coordinator@guc.edu.eg',${JSON.stringify(JSON.stringify(visualReceipt))})`);
 await go(`${route}?${query}`);await wait("document.querySelector('.ga-results')");
 for(const width of [1440,768,390,320]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(100);check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`results responsive at ${width}px`);await screenshot(`results-${width}`);}
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 check(mutations.length===0,'read-only visual phase completed with no assignment requests');
 // Mutations below are simulated ONLY by this in-memory mock server, never MongoDB.
 allowFakeMutations=true;await fresh();await enterReview();
 await click('.ga-acknowledgement input');await click('.ga-review [data-slot=alert-dialog-trigger]');await wait("document.querySelector('[role=alertdialog]')");
 await evaluate("(()=>{const button=document.querySelector('[data-slot=alert-dialog-action]');button.click();button.click();})()");
 await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");
 check(mutations.length===3&&new Set(mutations.map(call=>call.id)).size===3,'double-click confirmation sends exactly one request per frozen student');
 check(maxActive===1,'bulk assignment processes one student at a time');
 check(await evaluate("document.querySelectorAll('.ga-result-status--success').length===3"),'all-success receipt confirms individual results');
 check(await evaluate("[...document.querySelectorAll('.ga-results tbody a')].every(link=>link.pathname.startsWith('/coordinator/students/'))"),'results link to permitted stable student profiles');
 const afterSuccess=mutations.length;
 const previousDocument = await evaluate('performance.timeOrigin');
 await cdp('Page.reload');
 await wait(`performance.timeOrigin !== ${previousDocument} && document.querySelector('.ga-results .ga-next-actions button')`);
 await pause(200);
 check(mutations.length===afterSuccess,'refresh restores receipt without repeating successful assignments');
 await clickText('Assign another group');await wait("document.querySelector('.ga-editor')");check(await evaluate("document.querySelector('.ga-selection-summary strong').textContent.includes('0 students selected')"),'new operation starts with clean selection and no automatic retries');
 await fresh();await enterReview('reassign');failMode='partial';await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");
 check(await evaluate("document.querySelectorAll('.ga-result-status--success').length===2&&document.querySelectorAll('.ga-result-status--failed').length===1"),'reassignment partial failure is reported accurately');
 check((await text()).includes('No available capacity'),'backend validation reason is displayed');
 await fresh();await enterReview();failMode='allfail';await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");
 check(await evaluate("document.querySelectorAll('.ga-result-status--failed').length===3&&!document.querySelector('.ga-result-status--success')"),'all-failure batch is never presented as success');
 await fresh();await enterReview();failMode='uncertain';await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Assignment results'");
 check(mutations.length===2,'interrupted response stops remaining assignments with no application retry');
 check(await evaluate("document.querySelectorAll('.ga-result-status--uncertain').length===1&&document.querySelectorAll('.ga-result-status--not_attempted').length===1"),'uncertain and unattempted outcomes stay distinct');
 check(await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent==='Assign another group').disabled"),'uncertain result requires acknowledgment before another operation');
 const count=mutations.length;await cdp('Page.reload');await wait("document.querySelector('.ga-results')");await pause(250);check(mutations.length===count,'uncertain outcome receipt survives refresh with no automatic retry');
 await fresh();await enterReview();mutationDelay=700;await confirm();await wait("document.querySelector('.ga-results h2')?.textContent==='Processing schedules' && document.querySelector('.ga-result-status--sending')");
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
