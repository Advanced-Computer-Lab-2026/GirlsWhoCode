import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root=fileURLToPath(new URL('../',import.meta.url));
const source='1'.repeat(24),target='2'.repeat(24),offeringId='3'.repeat(24),slotId='4'.repeat(24);
const terms=[{_id:source,academicYear:'2025/2026',season:'WINTER'},{_id:target,academicYear:'2026/2027',season:'SPRING'}];
const course={courseOfferingId:offeringId,courseCode:'TEST101',name:'Draft course',isPublished:true,assignedSlotIds:[],
  slots:[{slotId,type:'LECTURE',groupNumber:1,day:1,startTime:'09:00',endTime:'10:00',room:'Test room',remainingCapacity:1,isFull:false,conflicts:false}]};
async function setup(t){
  const cacheDir=await mkdtemp(join(tmpdir(),'acl-sprint2-ui-'));
  const state=[],refs=[],effects=[],slots=[];let cursor=0;
  const runtime={calls:[],previewCalls:[],assigned:0,options:{student:{fullName:'Test student',studentNumber:'TEST'},updatedAt:'2026-01-01T00:00:00.000Z',courses:[structuredClone(course)]},
    useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value;}];},
    useRef(initial){const i=cursor++;return refs[i]??={current:initial};},
    useEffect(fn,deps){const i=cursor++;if(!slots[i]||deps.some((value,j)=>value!==slots[i].deps[j])){slots[i]?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn();});}},
    mutation(kind,...args){return new Promise((resolve,reject)=>runtime.calls.push({kind,args,resolve,reject}));},
  };
  globalThis.__sprint2UiTest=runtime;
  const vite=await createServer({root,cacheDir,optimizeDeps:{noDiscovery:true,include:[]},configFile:`${root}vite.config.js`,logLevel:'error',server:{middlewareMode:true,hmr:false,ws:false,watch:null},
    plugins:[{name:'isolated-sprint2-ui',enforce:'pre',resolveId(id){if(id==='virtual:sprint2-hooks')return `\0${id}`;},
      load(id){if(id==='\0virtual:sprint2-hooks')return `export const useState=(...args)=>globalThis.__sprint2UiTest.useState(...args);export const useRef=(...args)=>globalThis.__sprint2UiTest.useRef(...args);export const useEffect=(...args)=>globalThis.__sprint2UiTest.useEffect(...args);`;},
      transform(code,id){
        if(id.endsWith('/DuplicateCourseOfferingsPage.jsx')||id.endsWith('/AdvisingSlotAssignmentPanel.jsx')||id.endsWith('/AdvisingAvailableSlotsPanel.jsx'))return code.replace("from 'react';","from 'virtual:sprint2-hooks';");
        if(id.endsWith('/api/studentFeatures.js'))return `export const getAdvisingEligibleCourses=async()=>({courses:globalThis.__sprint2UiTest.options.courses});export const getAdvisingAvailableSlots=async()=>({slots:globalThis.__sprint2UiTest.options.courses[0].slots});`;
        if(id.endsWith('/useAcademicTerms.js'))return `export const useAcademicTerms=()=>({status:'success',terms:${JSON.stringify(terms)}});`;
        if(id.endsWith('/api/courseOfferingsApi.js'))return `export const listOfferings=async()=>({data:[{_id:'${offeringId}',course:{courseCode:'TEST101',name:'Source course'},slots:[{}]}],meta:{totalPages:1}});`;
        if(id.endsWith('/api/sprint2Scheduling.js'))return `export const previewOfferingDuplication=async(...args)=>{const runtime=globalThis.__sprint2UiTest;runtime.previewCalls.push(args);return runtime.previewPromise??{data:runtime.preview??{copied:[{}],skipped:[],conflicts:[]}};};export const duplicateOfferings=(...args)=>globalThis.__sprint2UiTest.mutation('duplicate',...args);export const getDraftSlotOptions=async()=>({data:globalThis.__sprint2UiTest.options});export const assignDraftSlots=(...args)=>globalThis.__sprint2UiTest.mutation('assign',...args);`;
      }}]});
  t.after(async()=>{slots.forEach(slot=>slot?.cleanup?.());await vite.close();delete globalThis.__sprint2UiTest;await rm(cacheDir,{recursive:true,force:true,maxRetries:10,retryDelay:100});});
  const {DuplicateCourseOfferingsPage:Duplicate}=await vite.ssrLoadModule('/src/pages/DuplicateCourseOfferingsPage.jsx');
  const {AdvisingSlotAssignmentPanel:Assign}=await vite.ssrLoadModule('/src/features/student-scheduling/AdvisingSlotAssignmentPanel.jsx');
  const {AdvisingAvailableSlotsPanel:Available}=await vite.ssrLoadModule('/src/features/student-scheduling/AdvisingAvailableSlotsPanel.jsx');
  const {ScheduleCalendar:Calendar,ScheduleCourseList:CourseList}=await vite.ssrLoadModule('/src/features/student-scheduling/ScheduleCalendar.jsx');
  const props={schedule:{state:'DRAFT'},studentId:'5'.repeat(24),termId:target,onAssigned:()=>{runtime.assigned++;}};
  function render(Page=Duplicate){cursor=0;return Page(props);}
  function findAll(node,predicate){if(!node||typeof node!=='object')return[];return[...(predicate(node)?[node]:[]),...[node.props?.children].flat(Infinity).flatMap(child=>findAll(child,predicate))];}
  async function flush(){effects.splice(0).forEach(fn=>fn());for(let i=0;i<5;i++)await Promise.resolve();}
  return{runtime,render,Assign,Available,Calendar,CourseList,flush,findAll,resetUI(){slots.forEach(slot=>slot?.cleanup?.());state.length=0;refs.length=0;slots.length=0;effects.length=0;},html:tree=>renderToStaticMarkup(h(MemoryRouter,null,tree))};
}

test('duplication selects readable source/target and offerings, confirms, and displays target summary',async t=>{
  const app=await setup(t);let tree=app.render();let selects=app.findAll(tree,n=>n.type==='select');
  selects[0].props.onChange({target:{value:source}});selects[1].props.onChange({target:{value:target}});
  app.render();await app.flush();tree=app.render();
  assert.match(app.html(tree),/Source course/);
  app.findAll(tree,n=>n.type==='input')[0].props.onChange({target:{checked:true}});
  tree=app.render();await app.findAll(tree,n=>Array.isArray(n.props?.children)&&n.props.children.includes('Preview conflicts'))[0].props.onClick();
  tree=app.render();app.findAll(tree,n=>n.props?.children==='Review duplication')[0].props.onClick();
  tree=app.render();assert.match(app.html(tree),/Confirm duplication/);
  const pending=app.findAll(tree,n=>Array.isArray(n.props?.children)&&n.props.children.includes('Confirm duplication'))[0].props.onClick();
  assert.deepEqual(app.runtime.calls[0].args[0],{sourceTermId:source,targetTermId:target,offeringIds:[offeringId]});
  app.runtime.calls[0].resolve({data:{sourceTermId:source,targetTermId:target,copied:[{offeringId:'new',courseCode:'TEST101',name:'Source course'}],skipped:[],conflicts:[]}});await pending;
  assert.match(app.html(app.render()),/1 copied/);assert.match(app.html(app.render()),new RegExp(`termId=${target}`));
});

test('assignment loads actual draft courses, preserves selected slot IDs and refreshes only after success',async t=>{
  const app=await setup(t);app.render(app.Assign);await app.flush();let tree=app.render(app.Assign);
  assert.match(app.html(tree),/Test student/);
  app.findAll(tree,n=>n.type==='select')[0].props.onChange({target:{value:offeringId}});
  tree=app.render(app.Assign);app.findAll(tree,n=>n.type==='input')[0].props.onChange({target:{checked:true}});
  tree=app.render(app.Assign);const submit=app.findAll(tree,n=>n.type==='form')[0].props.onSubmit;
  const pending=submit({preventDefault(){}});await submit({preventDefault(){}});
  assert.equal(app.runtime.calls.length,1);assert.equal(app.runtime.assigned,0);
  assert.deepEqual(app.runtime.calls[0].args[3].slotIds,[slotId]);
  assert.match(app.html(app.render(app.Assign)),/Assigning slots/);
  app.runtime.calls[0].resolve({data:{assignedSlotIds:[slotId]}});await pending;assert.equal(app.runtime.assigned,1);
});

test('assignment errors preserve selections and do not refresh the schedule',async t=>{
  const app=await setup(t);app.render(app.Assign);await app.flush();let tree=app.render(app.Assign);
  app.findAll(tree,n=>n.type==='select')[0].props.onChange({target:{value:offeringId}});tree=app.render(app.Assign);
  app.findAll(tree,n=>n.type==='input')[0].props.onChange({target:{checked:true}});tree=app.render(app.Assign);
  const pending=app.findAll(tree,n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});
  app.runtime.calls[0].reject({status:409,code:'SLOT_FULL',message:'Slot full'});await pending;
  const html=app.html(app.render(app.Assign));assert.match(html,/Slot full/);assert.match(html,/1 new slot/);assert.equal(app.runtime.assigned,0);
});
test('empty drafts explain the Req63/71 dependency rather than inventing courses',async t=>{
  const app=await setup(t);app.runtime.options.courses=[];app.render(app.Assign);await app.flush();
  assert.match(app.html(app.render(app.Assign)),/Requirement 63 or 71/);
});
test('full and conflicting slots are unavailable for selection',async t=>{
  const app=await setup(t);app.runtime.options.courses[0].slots[0].isFull=true;
  app.render(app.Assign);await app.flush();let tree=app.render(app.Assign);app.findAll(tree,n=>n.type==='select')[0].props.onChange({target:{value:offeringId}});
  tree=app.render(app.Assign);assert.equal(app.findAll(tree,n=>n.type==='input')[0].props.disabled,true);assert.match(app.html(tree),/Full/);
});
test('both features are integrated into existing protected navigation and staff workflow',async()=>{
  const app=await readFile(new URL('../src/App.jsx',import.meta.url),'utf8');assert.match(app,/path="\/admin\/course-offerings\/duplicate"/);assert.match(app,/const DuplicateCourseOfferingsPage = lazy/);
  const page=await readFile(new URL('../src/pages/StaffStudentSchedulingPage.jsx',import.meta.url),'utf8');
  assert.match(page,/<AdvisingAvailableSlotsPanel/);assert.match(page,/<AdvisingSlotAssignmentPanel/);assert.match(page,/setActiveTab\('schedule'\)/);
});

test('required components disable incomplete submission and bundled meetings submit together',async t=>{
  const app=await setup(t);
  app.runtime.options.courses[0].slots.push({...course.slots[0],slotId:'second-meeting',day:2},
    {...course.slots[0],slotId:'lab',type:'LAB',day:3});
  app.render(app.Assign);await app.flush();let tree=app.render(app.Assign);
  app.findAll(tree,n=>n.type==='select')[0].props.onChange({target:{value:offeringId}});
  tree=app.render(app.Assign);assert.match(app.html(tree),/Required: LECTURE, LAB/);
  assert.equal(app.findAll(tree,n=>n.type==='input').length,2);
  app.findAll(tree,n=>n.type==='input')[0].props.onChange({target:{checked:true}});
  tree=app.render(app.Assign);assert.equal(app.findAll(tree,n=>n.props?.type==='submit')[0].props.disabled,true);
  app.findAll(tree,n=>n.type==='input')[1].props.onChange({target:{checked:true}});
  tree=app.render(app.Assign);assert.equal(app.findAll(tree,n=>n.props?.type==='submit')[0].props.disabled,false);
  const pending=app.findAll(tree,n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});
  assert.deepEqual(app.runtime.calls[0].args[3].slotIds,[slotId,'second-meeting','lab']);
  app.runtime.calls[0].resolve({data:{}});await pending;assert.equal(app.runtime.assigned,1);
});

async function selectDuplication(app) {
  let tree=app.render();const selects=app.findAll(tree,node=>node.type==='select');
  selects[0].props.onChange({target:{value:source}});selects[1].props.onChange({target:{value:target}});
  app.render();await app.flush();tree=app.render();app.findAll(tree,node=>node.type==='input')[0].props.onChange({target:{checked:true}});
}
function previewButton(app) {return app.findAll(app.render(),node=>Array.isArray(node.props?.children)&&node.props.children.includes('Preview conflicts'))[0];}
test('preview displays readable room and instructor warnings without duplication and invalidates changed selections',async t=>{
  const app=await setup(t);await selectDuplication(app);
  app.runtime.preview={copied:[{}],skipped:[{sourceOfferingId:'skip',courseCode:'TEST303',name:'Existing course'}],conflicts:[
    {sourceCourseCode:'TEST101',sourceCourseName:'Source course',targetCourseCode:'TEST202',targetCourseName:'Target course',message:'Room conflict: TEST101 and TEST202 share room C7 on Monday, 10:00–11:00.'},
    {sourceCourseCode:'TEST101',sourceCourseName:'Source course',message:'Instructor conflict: Test Instructor, Monday 10:00–11:00.'}]};
  await previewButton(app).props.onClick();
  let html=app.html(app.render());assert.match(html,/room C7/);assert.match(html,/Test Instructor/);assert.match(html,/Target course/);assert.match(html,/will be skipped/);
  assert.equal(app.runtime.calls.length,0);assert.deepEqual(app.runtime.previewCalls[0][0],{sourceTermId:source,targetTermId:target,offeringIds:[offeringId]});
  app.findAll(app.render(),node=>node.type==='input')[0].props.onChange({target:{checked:false}});
  html=app.html(app.render());assert.doesNotMatch(html,/room C7|Review duplication|Confirm unpublished copies/);
});
test('clean preview says no conflicts and stale preview responses cannot restore confirmation',async t=>{
  const app=await setup(t);await selectDuplication(app);await previewButton(app).props.onClick();
  assert.match(app.html(app.render()),/No conflicts detected/);assert.equal(app.runtime.calls.length,0);
  let resolve;app.runtime.previewPromise=new Promise(done=>{resolve=done;});
  const pending=previewButton(app).props.onClick();
  app.findAll(app.render(),node=>node.type==='select')[1].props.onChange({target:{value:''}});
  resolve({data:{copied:[{}],skipped:[],conflicts:[]}});await pending;
  assert.doesNotMatch(app.html(app.render()),/Review duplication|No conflicts detected/);
  assert.equal(app.runtime.calls.length,0);
});

test('stored day 1 and day 5 consistently render Monday and Friday in Assign, Available and Weekly views',async t=>{
  const app=await setup(t);
  app.runtime.options.courses[0].slots=[{...course.slots[0],room:'ROOM-MONDAY'},
    {...course.slots[0],slotId:'lab',type:'LAB',day:5,room:'ROOM-FRIDAY'}];
  const before=structuredClone(app.runtime.options.courses[0].slots);
  app.render(app.Assign);await app.flush();let tree=app.render(app.Assign);
  app.findAll(tree,node=>node.type==='select')[0].props.onChange({target:{value:offeringId}});
  let html=app.html(app.render(app.Assign));assert.match(html,/Monday 09:00–10:00/);assert.match(html,/Friday 09:00–10:00/);
  const calendarCourse={courseOfferingId:offeringId,courseCode:'TEST101',courseName:'Test course',slots:before.map(slot=>({...slot,startMinute:540,endMinute:600}))};
  html=app.html(h(app.Calendar,{schedule:{state:'DRAFT',daysOff:[6,7],courses:[calendarCourse]}}));
  const rows=html.match(/<tr\b[\s\S]*?<\/tr>/g);
  assert.match(rows.find(row=>row.includes('>Monday</th>')),/ROOM-MONDAY/);
  assert.match(rows.find(row=>row.includes('>Friday</th>')),/ROOM-FRIDAY/);
  assert.doesNotMatch(rows.find(row=>row.includes('>Saturday</th>')),/TEST101/);
  assert.match(html,/Saturday, Sunday/);
  html=app.html(h(app.CourseList,{courses:[calendarCourse]}));assert.match(html,/Monday, 09:00/);assert.match(html,/Friday, 09:00/);
  app.resetUI();app.render(app.Available);await app.flush();tree=app.render(app.Available);
  app.findAll(tree,node=>node.type==='select')[0].props.onChange({target:{value:offeringId}});
  app.render(app.Available);await app.flush();html=app.html(app.render(app.Available));
  assert.match(html,/Monday · 09:00/);assert.match(html,/Friday · 09:00/);assert.deepEqual(app.runtime.options.courses[0].slots,before);
});

test('existing groups alone are checked; alternatives are locked and only the missing lab is submitted',async t=>{
  const app=await setup(t);const base=course.slots[0];
  app.runtime.options.courses[0]={...course,assignedSlotIds:['lecture30','tutorial30'],slots:[
    {...base,slotId:'lecture10',groupNumber:10},{...base,slotId:'lecture30',groupNumber:30},
    {...base,slotId:'tutorial10',type:'TUTORIAL',groupNumber:10,day:2},{...base,slotId:'tutorial30',type:'TUTORIAL',groupNumber:30,day:2},
    {...base,slotId:'lab10',type:'LAB',groupNumber:10,day:5}]};
  app.render(app.Assign);await app.flush();let tree=app.render(app.Assign);
  app.findAll(tree,node=>node.type==='select')[0].props.onChange({target:{value:offeringId}});
  tree=app.render(app.Assign);let inputs=app.findAll(tree,node=>node.type==='input');
  assert.deepEqual(inputs.map(input=>[input.props.checked,input.props.disabled]),[[false,true],[true,true],[false,true],[true,true],[false,false]]);
  inputs[0].props.onChange({target:{checked:true}});tree=app.render(app.Assign);
  assert.equal(app.findAll(tree,node=>node.type==='input')[0].props.checked,false);
  assert.equal(app.findAll(tree,node=>node.props?.type==='submit')[0].props.disabled,true);
  app.findAll(tree,node=>node.type==='input')[4].props.onChange({target:{checked:true}});
  tree=app.render(app.Assign);assert.match(app.html(tree),/Selected — not yet saved/);assert.match(app.html(tree),/Already assigned — preserved/);
  const pending=app.findAll(tree,node=>node.type==='form')[0].props.onSubmit({preventDefault(){}});
  assert.deepEqual(app.runtime.calls[0].args[3].slotIds,['lab10']);app.runtime.calls[0].resolve({data:{}});await pending;assert.equal(app.runtime.assigned,1);
});
test('fully assigned, full and conflicting courses cannot submit accidental additions',async t=>{
  const app=await setup(t);app.runtime.options.courses[0].assignedSlotIds=[slotId];
  app.render(app.Assign);await app.flush();let tree=app.render(app.Assign);app.findAll(tree,node=>node.type==='select')[0].props.onChange({target:{value:offeringId}});
  tree=app.render(app.Assign);assert.match(app.html(tree),/All component types already have assignments/);
  assert.equal(app.findAll(tree,node=>node.props?.type==='submit')[0].props.disabled,true);
  await app.findAll(tree,node=>node.type==='form')[0].props.onSubmit({preventDefault(){}});assert.equal(app.runtime.calls.length,0);
  app.runtime.options.courses[0].assignedSlotIds=[];app.runtime.options.courses[0].slots[0].conflicts=true;
  tree=app.render(app.Assign);const input=app.findAll(tree,node=>node.type==='input')[0];assert.equal(input.props.disabled,true);
  input.props.onChange({target:{checked:true}});tree=app.render(app.Assign);assert.match(app.html(tree),/Timetable conflict — unavailable/);
  await app.findAll(tree,node=>node.type==='form')[0].props.onSubmit({preventDefault(){}});assert.equal(app.runtime.calls.length,0);
});
