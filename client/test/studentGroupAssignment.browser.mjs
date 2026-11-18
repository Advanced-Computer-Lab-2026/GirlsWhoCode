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
const group={_id:templateId,academicTermId:termId,major:'CS',semester:5,studyGroupNumber:2,publicationStatus:'PUBLISHED',updatedAt:'2026-11-16',courseAssignments:[]};
let templates=[group,{...group,_id:'e'.repeat(24),studyGroupNumber:3,publicationStatus:'DRAFT'},{...group,_id:'f'.repeat(24),studyGroupNumber:4,major:'DMET'}];
let studentsFailure=false,templatesFailure=false,studentOverride=null,failMode='none',allowFakeMutations=false,mutationDelay=80;
const calls=[],mutations=[];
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
  if(route==='/standard-schedule-templates')return templatesFailure?send({error:{message:'Groups unavailable'}},503):send({data:templates.filter(item=>item.academicTermId===p.get('termId')),meta:{totalPages:1,page:1,total:templates.length}});
  if(route==='/students'){
   if(studentsFailure)return send({error:{message:'Directory temporarily unavailable'}},503);
   const search=(p.get('search')||'').toLowerCase();let rows=students.filter(student=>(!p.get('major')||student.major===p.get('major'))&&(!p.get('currentSemester')||student.currentSemester===Number(p.get('currentSemester')))&&(!search||[student.fullName,student.studentNumber,student.gucEmail].some(value=>value.toLowerCase().includes(search))));
   const total=rows.length,page=Number(p.get('page')||1),pageSize=Number(p.get('pageSize')||20);
   return send({data:rows.slice((page-1)*pageSize,page*pageSize),meta:{total,page,pageSize,totalPages:Math.ceil(total/pageSize)}},200,search==='student'?700:30);
  }
  if(/^\/students\/[a-f0-9]{24}$/.test(route)){const student=students.find(student=>student.id===route.split('/').at(-1));return send({data:{...student,...studentOverride}});}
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
const loaded=()=>wait("document.querySelectorAll('.ga-page .guc-student-table tbody tr').length===20");
const changeSelect=async(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
const clickText=async text=>evaluate(`[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===${JSON.stringify(text)}).click()`);
const choose=async count=>{for(let i=1;i<=count;i++)await click(`.ga-page tbody tr:nth-child(${i}) input[type=checkbox]`);};
const enterReview=async(mode='assign',count=3)=>{
 await go(`${route}?${query}&mode=${mode}`);await loaded();await choose(count);await click('.ga-review-cta button');await wait("document.querySelector('.ga-review')");
};
const confirm=async()=>{await click('.ga-acknowledgement input');await click('.ga-review [data-slot=alert-dialog-trigger]');await wait("document.querySelector('[role=alertdialog]')");await click('[data-slot=alert-dialog-action]');};
const fresh=async()=>{await evaluate('sessionStorage.clear()');mutations.length=0;failMode='none';studentOverride=null;templates=[group];};
try{
 await cdp('Page.enable');await cdp('Runtime.enable');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await go(route);await wait("document.querySelector('#ga-major option[value=CS]')");
 check((await text()).includes('Choose the academic context to find students'),'clear first-time entry and next step');
 check(await evaluate("getComputedStyle(document.querySelector('.ga-mode .guc-directory-tab--active')).color==='rgb(255, 255, 255)'"),'active operation mode has white text on navy for accessible contrast');
 check(await evaluate(`document.querySelector('#ga-term').value===${JSON.stringify(termId)}`),'active academic term selected from term dates');
 check(await evaluate("document.querySelector('#ga-faculty').disabled"),'unsupported faculty filtering is honestly disabled');
 await changeSelect('#ga-major','CS');await changeSelect('#ga-semester','5');await loaded();
 check(calls.some(call=>call.path==='/api/students'&&call.query.studentType==='NORMAL'&&call.query.currentSemester==='5'&&call.query.major==='CS'),'supported Normal Student context sent to API');
 await changeSelect('#ga-group',templateId);
 check(await evaluate("document.querySelectorAll('#ga-group option').length===2"),'only compatible published template is selectable');
 await choose(1);
 await evaluate("document.querySelector('tbody input').focus()");
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
 check((await text()).includes('0 students selected'),'row checkbox is keyboard operable');
 for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
 check(await evaluate("getComputedStyle(document.activeElement).outlineStyle!=='none'"),'keyboard checkbox focus is visible');
 check(await evaluate("document.querySelector('thead input').indeterminate"),'Select All exposes indeterminate state after individual selection');
 await click('thead input');
 check((await text()).includes('20 students selected'),'Select All means current page only');
 await click('button[aria-label="Next page"]');await wait("new URLSearchParams(location.search).get('page')==='2' && document.querySelector('tbody tr strong')?.textContent==='64-12365'");
 check((await text()).includes('20 selected outside this page or search.'),'hidden selections counted explicitly across pagination');
 await choose(1);check((await text()).includes('21 students selected'),'multi-page selection persists');
 await clickText('Clear Selection');check((await text()).includes('0 students selected'),'clear selection removes hidden selections');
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
 check((await text()).includes('0 students selected')&&(await text()).includes('previous selection was cleared'),'academic context change reconciles selection visibly');
 check((await text()).includes('Reset Filters'),'empty search/filter state offers reset');
 await go(`${route}?${query}`);await loaded();
 studentsFailure=true;await changeInput('input[type=search]','fail');await wait("document.body.innerText.includes('Students could not be loaded')");
 studentsFailure=false;await clickText('Try again');await wait("document.body.innerText.includes('No matching Normal Students')");
 check(true,'student loading errors provide a working retry');
 await go(`${route}?${query}`);await loaded();await choose(2);
 for(const width of [1440,1280,768,390,320]){
  await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(130);await evaluate('window.scrollTo(0,0)');
  check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`no page horizontal overflow at ${width}px`);
  check(await evaluate("document.querySelector('.guc-reference-table-scroll').scrollWidth>=document.querySelector('.guc-reference-table-scroll').clientWidth && ['auto','scroll'].includes(getComputedStyle(document.querySelector('.guc-reference-table-scroll')).overflowX)"),`all table columns horizontally accessible at ${width}px`);
  await screenshot(`assignment-${width}`);
 }
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await click('.ga-review-cta button');await wait("document.querySelector('.ga-review')");
 check(await evaluate("document.activeElement===document.querySelector('.ga-review h2')"),'review heading receives focus');
 check(await evaluate("document.querySelector('.ga-review [data-slot=alert-dialog-trigger]').disabled || document.querySelector('.ga-review [data-slot=alert-dialog-trigger]').getAttribute('aria-disabled')==='true'"),'confirmation requires explicit term-assignment verification');
 await screenshot('review-desktop');
 await click('.ga-acknowledgement input');await click('.ga-review [data-slot=alert-dialog-trigger]');await wait("document.querySelector('[role=alertdialog]')");
 await wait("document.querySelector('.ga-confirm-dialog')?.contains(document.activeElement)");check(true,'short final confirmation manages focus');
 await screenshot('confirmation-desktop');await click('[data-slot=alert-dialog-cancel]');
 check(mutations.length===0,'all visual checks and cancelled confirmations send zero mutation requests');
 await clickText('Back to selection');await wait("document.querySelector('.ga-editor')");
 check((await text()).includes('2 students selected'),'Back to selection retains selected identities and context');
 await changeSelect('#ga-group',templateId);studentOverride={major:'DMET'};await click('.ga-review-cta button');
 await wait("document.body.innerText.includes('Student major differs')");check(true,'preflight catches changed student compatibility before mutations');
 studentOverride=null;
 await go(`${route}?${query}`);await loaded();await choose(1);templates=[];await click('.ga-review-cta button');
 await wait("document.body.innerText.includes('selected group has changed')");check(mutations.length===0,'stale or missing templates block review without mutations');
 templates=[group];
 await enterReview('reassign',2);
 check((await text()).includes('Existing standard schedule assignments will be replaced'),'reassignment explains replacement consequence');
 for(const width of [768,390,320]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await pause(100);check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`review responsive at ${width}px`);await screenshot(`review-${width}`);}
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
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
 const afterSuccess=mutations.length;await cdp('Page.reload');await wait("document.querySelector('.ga-results')");await pause(200);
 check(mutations.length===afterSuccess,'refresh restores receipt without repeating successful assignments');
 await clickText('Assign another group');await wait("document.querySelector('.ga-editor')");check((await text()).includes('0 students selected'),'new operation starts with clean selection and no automatic retries');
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
 check(errors.length===0,`no browser runtime errors: ${errors.join('; ')}`);
 check(!calls.some(call=>/\/schedule$/.test(call.path)),'no unreliable Normal Student schedule lookup is used to infer eligibility');
 await writeFile(path.join(artifacts,'verification.json'),JSON.stringify({checks,errors,visualMutationRequests:0,mockMutationRequests:mutations.length,allApiTraffic:'isolated in-memory mock server'},null,2));
 console.log(`Completed ${checks} checks. Screenshots: ${artifacts}`);
} finally {ws.close();await fetch(`http://127.0.0.1:9223/json/close/${target.id}`);await new Promise(resolve=>server.close(resolve));}
