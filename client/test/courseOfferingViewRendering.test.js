import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root=fileURLToPath(new URL('../',import.meta.url));
const termId='2'.repeat(24), offeringId='5'.repeat(24);
const term={_id:termId,academicYear:'2026/2027',season:'WINTER'};
const offering={_id:offeringId,courseId:'1'.repeat(24),academicTermId:termId,
  academicTerm:term,course:{courseCode:'TEST101',name:'Created test course'},isPublished:false,
  eligibleGroups:[{major:'TEST',semester:1}],slots:[{_id:'6'.repeat(24),type:'LECTURE',day:1,
    groupNumber:1,instructorIds:['3'.repeat(24)],instructors:[{fullName:'Test instructor'}],
    startTime:'09:00',endTime:'10:00',room:'Test room',maximumCapacity:30,assignedStudentCount:0,remainingCapacity:30}]};

async function setup(t,{search='',created=false}={}) {
  let cursor=0;
  const states=[],refs=[],slots=[],pending=[];
  const runtime={calls:[],jobs:[],location:{state:created?{courseOfferingCreated:true}:null},
    useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;
      return[states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];},
    useRef(initial){const i=cursor++;return refs[i]??={current:initial};},
    useEffect(fn,deps){const i=cursor++;if(!slots[i]||deps.some((value,j)=>value!==slots[i].deps[j])){
      slots[i]?.cleanup?.();slots[i]={deps};pending.push(()=>{slots[i].cleanup=fn();});}},
    response:{data:[offering],meta:{page:1,pageSize:20,total:1,totalPages:1}},
    list(criteria){runtime.calls.push(['list',criteria]);return Promise.resolve(runtime.response);},
    detail(id,term){runtime.calls.push(['detail',id,term]);return Promise.resolve({data:offering});},
  };
  runtime.request={pending:false,error:null,cancel(){},run(operation,accept,reject){
    const job=operation(new AbortController().signal).then(accept).catch(error=>{runtime.request.error=error;reject?.(error);});
    runtime.jobs.push(job);return job;}};
  globalThis.__offeringViewTest=runtime;
  const vite=await createServer({root,configFile:`${root}vite.config.js`,logLevel:'error',server:{middlewareMode:true,hmr:false,ws:false,watch:null},
    plugins:[{name:'loaded-offering-view',enforce:'pre',
      resolveId(id){if(id.startsWith('virtual:view-'))return `\0${id}`;},
      load(id){if(id==='\0virtual:view-hooks')return `export const useState=(...args)=>globalThis.__offeringViewTest.useState(...args);export const useRef=(...args)=>globalThis.__offeringViewTest.useRef(...args);export const useEffect=(...args)=>globalThis.__offeringViewTest.useEffect(...args);`;
        if(id==='\0virtual:view-router')return `export {Link} from 'react-router-dom';export const useLocation=()=>globalThis.__offeringViewTest.location;export const useSearchParams=()=>[new URLSearchParams(${JSON.stringify(search)})];`;},
      transform(code,id){
        if(id.endsWith('/pages/CourseOfferingsPage.jsx'))return code.replace('from "react"','from "virtual:view-hooks"').replace('from "react-router-dom"','from "virtual:view-router"');
        if(id.endsWith('/useAcademicTerms.js'))return `export const useAcademicTerms=()=>({status:'success',terms:${JSON.stringify([term])}});`;
        if(id.endsWith('/useOfferingRequest.js'))return `export const useOfferingRequest=()=>globalThis.__offeringViewTest.request;`;
        if(id.endsWith('/api/courseOfferingsApi.js'))return `export const listOfferings=(...args)=>globalThis.__offeringViewTest.list(...args);export const getOffering=(...args)=>globalThis.__offeringViewTest.detail(...args);export const updateOffering=()=>{};export const updateSlot=()=>{};export const deleteOffering=()=>{};export const deleteSlot=()=>{};`;
      },
    }]});
  t.after(async()=>{slots.forEach(slot=>slot?.cleanup?.());await vite.close();delete globalThis.__offeringViewTest;});
  const {CourseOfferingsPage:Page}=await vite.ssrLoadModule('/src/pages/CourseOfferingsPage.jsx');
  function tree(){cursor=0;return Page();}
  function find(node,predicate){if(!node||typeof node!=='object')return;if(predicate(node))return node;
    for(const child of [node.props?.children].flat(Infinity)){const found=find(child,predicate);if(found)return found;}}
  async function flush(){pending.splice(0).forEach(fn=>fn());await Promise.all(runtime.jobs);}
  return {runtime,tree,find,flush,html:()=>renderToStaticMarkup(h(MemoryRouter,null,tree()))};
}

test('direct/dashboard View route renders with real loaded term controls and can load its list',async t=>{
  const app=await setup(t);
  assert.match(app.html(),/Course Offerings/);assert.match(app.html(),/2026\/2027/);
  app.find(app.tree(),node=>node.type==='form').props.onSubmit({preventDefault(){}});
  await app.flush();
  assert.deepEqual(app.runtime.calls[0],['list',{termId,page:1}]);
  assert.match(app.html(),/TEST101/);assert.match(app.html(),/View Details/);
  const html = app.html();
  assert.match(html, /aria-label="Course offerings table"/);
  assert.match(html, /Test instructor/);
  assert.match(html, /TEST .* Semester 1/);
  assert.match(html, /Teaching groups/);
  assert.match(html, /Unpublished/);
  assert.match(html, /1 offerings/);
});

for(const created of [false,true])test(`View query parameters load exact offering and term; created=${created}`,async t=>{
  const app=await setup(t,{search:`?termId=${termId}&offeringId=${offeringId}`,created});
  app.tree();await app.flush();
  assert.deepEqual(app.runtime.calls,[['list',{termId}],['detail',offeringId,termId]]);
  const html=app.html();
  assert.match(html,/Created test course/);assert.match(html,/Selected course offering/);
  assert.match(html,/Update offering/);assert.match(html,/Delete offering/i);
  if(created){assert.match(html,/Course offering created successfully/);assert.match(html,/Newly created offering/);assert.match(html,/aria-label="Offering list"/);}
});

test('course summary uses server total, distinguishes zero, and hides unloaded, pending and failed totals', async t => {
  const app = await setup(t);
  assert.doesNotMatch(app.html(), /Courses offered/);
  app.runtime.response = {data:[offering],meta:{page:1,pageSize:20,total:47,totalPages:3}};
  app.find(app.tree(), node => node.type === 'form').props.onSubmit({preventDefault(){}});
  await app.flush();
  assert.equal(app.find(app.tree(), node => node.props?.className === 'co-course-total').props.children[0].props.children, 47);
  app.runtime.request.pending = true;
  assert.doesNotMatch(app.html(), /Courses offered/);
  app.runtime.request.pending = false;
  app.runtime.request.error = {message:'Cannot reach the server.'};
  assert.doesNotMatch(app.html(), /Courses offered/);
  app.runtime.request.error = null;
  app.find(app.tree(), node => typeof node.props?.onValueChange === 'function').props.onValueChange('another-term');
  assert.doesNotMatch(app.html(), /Courses offered/);
  app.find(app.tree(), node => typeof node.props?.onValueChange === 'function').props.onValueChange(termId);
  app.runtime.response = {data:[],meta:{page:1,pageSize:20,total:0,totalPages:0}};
  app.find(app.tree(), node => node.type === 'form').props.onSubmit({preventDefault(){}});
  await app.flush();
  assert.equal(app.find(app.tree(), node => node.props?.className === 'co-course-total').props.children[0].props.children, 0);
  assert.match(app.html(), /No offerings for the selected term/);
});
