import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { getOfferingCourses, getOfferingTerms, getOfferingInstructors } from '../src/api/courseOfferingsApi.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const course = { _id:'1'.repeat(24), courseCode:'TEST101', name:'Test catalogue course' };
const term = { _id:'2'.repeat(24), season:'WINTER', academicYear:'2026/2027' };
const instructors = [{_id:'3'.repeat(24),fullName:'Test Instructor'}, {_id:'4'.repeat(24),fullName:'Second Instructor'}];

test('course and instructor lookups fetch every page with credentials and cancellation', async t => {
  const calls = [], signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({url, options});
    const page = new URL(url, 'http://local.test').searchParams.get('page');
    return {ok:true,status:200,json:async () => ({data:[{_id:page}],meta:{totalPages:2}})};
  });
  for (const load of [getOfferingCourses, getOfferingInstructors]) assert.equal((await load({signal})).length, 2);
  assert.equal(calls.length,4);
  calls.forEach(({options}) => { assert.equal(options.credentials,'include'); assert.equal(options.signal,signal); });
  assert.match(calls[0].url,/\/api\/courses\?page=1&pageSize=100/);
  assert.match(calls[2].url,/\/lookups\/instructors/);
});

test('term lookup reads the existing data envelope', async t => {
  t.mock.method(globalThis,'fetch',async () => ({ok:true,status:200,json:async () => ({data:[term]})}));
  assert.deepEqual(await getOfferingTerms(),[term]);
});

async function setup(t) {
  let cursor=0;
  const states=[], refs=[];
  const runtime={
    lookups:Object.fromEntries(Object.entries({courses:[course],terms:[term],instructors}).map(([key,values]) => [key,{status:'success',values}])),
    navigations:[], calls:[],
    useState(initial) {const i=cursor++; if (!(i in states)) states[i]=typeof initial==='function'?initial():initial;
      return [states[i],value => {states[i]=typeof value==='function'?value(states[i]):value;}];},
    useRef(initial) {const i=cursor++; return refs[i] ??= {current:initial};},
    create(body,options) {return new Promise((resolve,reject) => runtime.calls.push({body,options,resolve,reject}));},
  };
  runtime.lookups.retry=() => {};
  globalThis.__createSelectionsTest=runtime;
  const vite=await createServer({root,configFile:`${root}vite.config.js`,logLevel:'error',server:{middlewareMode:true,hmr:false,ws:false,watch:null},
    plugins:[{name:'create-selection-boundaries',enforce:'pre',
      resolveId(id){if(id.startsWith('virtual:create-')) return `\0${id}`;},
      load(id){
        if(id==='\0virtual:create-hooks') return `export const useState=(...args)=>globalThis.__createSelectionsTest.useState(...args); export const useRef=(...args)=>globalThis.__createSelectionsTest.useRef(...args); export const useEffect=()=>{}; export const useId=()=> 'test-search';`;
        if(id==='\0virtual:create-router') return `export const useNavigate=()=> (...args)=>globalThis.__createSelectionsTest.navigations.push(args);`;
      },
      transform(code,id){
        if(id.endsWith('/CreateCourseOfferingForm.jsx') || id.endsWith('/OfferingLookupSelect.jsx')) return code.replace("from 'react';","from 'virtual:create-hooks';").replace("from 'react-router-dom';","from 'virtual:create-router';");
        if(id.endsWith('/useOfferingLookups.js')) return `export const useOfferingLookups=()=>globalThis.__createSelectionsTest.lookups;`;
        if(id.endsWith('/api/courseOfferingsApi.js')) return `export const createOffering=(...args)=>globalThis.__createSelectionsTest.create(...args);`;
      },
    }]});
  t.after(async()=>{await vite.close(); delete globalThis.__createSelectionsTest;});
  const {CreateCourseOfferingForm:Form}=await vite.ssrLoadModule('/src/features/course-offerings/CreateCourseOfferingForm.jsx');
  const {OfferingLookupSelect:Select}=await vite.ssrLoadModule('/src/features/course-offerings/OfferingLookupSelect.jsx');
  function render(Component=Form,props){cursor=0;return Component(props);}
  function find(node,predicate){if(!node||typeof node!=='object') return; if(predicate(node)) return node;
    for(const child of [node.props?.children,node.props?.instructorControl].flat(Infinity)){const found=find(child,predicate);if(found)return found;}}
  function choose(){let tree=render();find(tree,n=>n.props?.field==='body.courseId').props.onChange(course._id);
    tree=render();find(tree,n=>n.props?.field==='body.termId').props.onChange(term._id);
    tree=render();find(tree,n=>n.props?.field==='body.slots.0.instructorIds').props.onChange(instructors.map(i=>i._id));}
  return {runtime,render,find,choose,Select,html:tree=>renderToStaticMarkup(h(MemoryRouter,null,tree))};
}

test('readable selections submit real IDs and redirect only after success; duplicate pending submits are prevented',async t=>{
  const app=await setup(t); app.choose();
  const submit=app.find(app.render(),n=>n.type==='form').props.onSubmit;
  const pending=submit({preventDefault(){}});
  await submit({preventDefault(){}});
  assert.equal(app.runtime.calls.length,1);
  const request=app.runtime.calls[0];
  assert.equal(request.body.courseId,course._id); assert.equal(request.body.termId,term._id);
  assert.deepEqual(request.body.slots[0].instructorIds,instructors.map(i=>i._id));
  assert.equal(app.runtime.navigations.length,0);
  assert.match(app.html(app.render()),/Creating course offering/);
  request.resolve({data:{_id:'5'.repeat(24),academicTermId:term._id}});await pending;
  assert.match(app.runtime.navigations[0][0],new RegExp(`/admin/course-offerings/view\\?termId=${term._id}&offeringId=`));
  assert.equal(app.runtime.navigations[0][1].state.courseOfferingCreated,true);
});

test('failed creation preserves selections and displays the structured error without redirect',async t=>{
  const app=await setup(t);app.choose();
  const pending=app.find(app.render(),n=>n.type==='form').props.onSubmit({preventDefault(){}});
  app.runtime.calls[0].reject({status:409,code:'COURSE_OFFERING_EXISTS',message:'Already exists'});await pending;
  assert.equal(app.runtime.navigations.length,0);assert.match(app.html(app.render()),/Already exists/);
  assert.equal(app.find(app.render(),n=>n.props?.field==='body.courseId').props.value,course._id);
});

test('instructor dropdown adds distinct IDs, preserves name chips and permits removal without a search field',async t=>{
  const app=await setup(t);
  const props={label:'Instructors',field:'body.instructorIds',options:instructors.map(i=>({value:i._id,label:i.fullName})),value:[],multiple:true,status:'success',onChange:value=>{props.value=value;}};
  const select=()=>app.find(app.render(app.Select,props),n=>n.props?.field==='body.instructorIds').props.children({});
  select().props.onChange({target:{value:instructors[0]._id}});
  select().props.onChange({target:{value:instructors[1]._id}});
  select().props.onChange({target:{value:instructors[0]._id}});
  assert.deepEqual(props.value,instructors.map(i=>i._id));
  let tree=app.render(app.Select,props);
  assert.match(app.html(tree),/aria-label="Selected instructors"/);
  assert.match(app.html(tree),/Test Instructor/);
  assert.match(app.html(tree),/Second Instructor/);
  assert.doesNotMatch(app.html(tree),/type="search"|Search instructors/);
  app.find(tree,n=>n.props?.['aria-label']==='Remove Test Instructor').props.onClick();
  assert.deepEqual(props.value,[instructors[1]._id]);
  tree=app.render(app.Select,props);
  assert.match(app.html(tree),/Add another instructor/);
});

test('catalogue selection exposes real codes/names and terms expose their season/year',async t=>{
  const app=await setup(t);
  const tree=app.render();
  const courseControl=app.find(tree,n=>n.props?.field==='body.courseId');
  const termControl=app.find(tree,n=>n.props?.field==='body.termId');
  assert.deepEqual(courseControl.props.options,[{value:course._id,label:'TEST101 — Test catalogue course'}]);
  assert.deepEqual(termControl.props.options,[{value:term._id,label:'Winter 2026/2027'}]);
  const html=app.html(tree);
  assert.doesNotMatch(html,/Catalogue Course ID|Academic Term ID|Instructor IDs|type="search"|Search catalogue|Search academic/);
  assert.match(html,/TEST101 — Test catalogue course/);
  assert.match(html,/Winter 2026\/2027/);
});

for(const status of ['loading','error','success']) test(`lookup ${status} state provides accessible feedback`,async t=>{
  const app=await setup(t);
  const html=app.html(app.render(app.Select,{label:'Catalogue course',field:'body.courseId',options:[],value:'',onChange(){},status,failure:{message:'Lookup failed'},retry(){}}));
  assert.match(html,status==='loading'?/Loading catalogue course/:status==='error'?/Lookup failed/:/No catalogue course are available/);
  assert.match(html,/disabled/);
});
