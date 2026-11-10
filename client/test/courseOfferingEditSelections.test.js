import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
const root=fileURLToPath(new URL('../',import.meta.url));
const instructors=[{_id:'1'.repeat(24),fullName:'First Instructor'},{_id:'2'.repeat(24),fullName:'Second Instructor'}];
const offering={_id:'3'.repeat(24),academicTermId:'4'.repeat(24),eligibleGroups:[{major:'MET',semester:1}],isPublished:false,
  slots:[{_id:'5'.repeat(24),type:'LECTURE',groupNumber:1,day:1,startTime:'09:00',endTime:'10:00',room:'C1',maximumCapacity:10,assignedStudentCount:0,remainingCapacity:10,instructorIds:[instructors[0]._id]}]};
async function setup(t) {
  let cursor=0;const state=[],refs=[];
  const runtime={instructors:{status:'success',values:instructors},calls:[],updated:[],
    useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value;}];},
    useRef(initial){const i=cursor++;return refs[i]??={current:initial};},
    save(kind,...args){return new Promise((resolve,reject)=>runtime.calls.push({kind,args,resolve,reject}));}};
  globalThis.__editOfferingTest=runtime;
  const cacheDir=await mkdtemp(join(tmpdir(),'acl-edit-ui-'));
  const vite=await createServer({root,cacheDir,configFile:`${root}vite.config.js`,logLevel:'error',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,ws:false,watch:null},plugins:[{name:'edit-test-boundaries',enforce:'pre',
    resolveId(id){if(id==='virtual:edit-hooks')return '\0'+id;},
    load(id){if(id==='\0virtual:edit-hooks')return `export const useState=(...args)=>globalThis.__editOfferingTest.useState(...args);export const useRef=(...args)=>globalThis.__editOfferingTest.useRef(...args);export const useEffect=()=>{};`;},
    transform(code,id){
      if(id.endsWith('/OfferingUpdateForm.jsx'))return code.replace("from 'react';","from 'virtual:edit-hooks';");
      if(id.endsWith('/useOfferingLookups.js'))return `export const useOfferingLookups=()=>({instructors:globalThis.__editOfferingTest.instructors,retry(){}});`;
      if(id.endsWith('/api/courseOfferingsApi.js'))return `export const updateSlot=(...args)=>globalThis.__editOfferingTest.save('slot',...args);export const updateOffering=(...args)=>globalThis.__editOfferingTest.save('offering',...args);`;
    }}]});
  t.after(async()=>{await vite.close();delete globalThis.__editOfferingTest;await rm(cacheDir,{recursive:true,force:true,maxRetries:10,retryDelay:100});});
  const {OfferingUpdateForm:Form}=await vite.ssrLoadModule('/src/features/course-offerings/OfferingUpdateForm.jsx');
  const props={offering:structuredClone(offering),onBusyChange(){},onUpdated:value=>runtime.updated.push(value)};
  function render(){cursor=0;return Form(props);}
  function all(node,predicate){if(!node||typeof node!=='object')return[];return[...(predicate(node)?[node]:[]),...[node.props?.children,node.props?.instructorControl].flat(Infinity).flatMap(child=>all(child,predicate))];}
  const control=()=>all(render(),node=>node.props?.field==='body.instructorIds')[0];
  return{runtime,props,render,all,control,html:()=>renderToStaticMarkup(h(FormWrapper)),reset(){state.length=0;refs.length=0;}};
  function FormWrapper(){return render();}
}
test('editing preselects real instructor names and preserves multiple IDs across field edits',async t=>{
  const app=await setup(t);assert.deepEqual(app.control().props.value,[instructors[0]._id]);
  assert.match(app.html(),/First Instructor/);assert.doesNotMatch(app.html(),/Instructor IDs|comma-separated/);
  app.control().props.onChange(instructors.map(item=>item._id));
  const fields=app.all(app.render(),node=>node.props?.slot&&node.props?.onChange);fields[0].props.onChange('room','C2');
  assert.deepEqual(app.control().props.value,instructors.map(item=>item._id));
  app.control().props.onChange([instructors[1]._id]);assert.deepEqual(app.control().props.value,[instructors[1]._id]);
  const pending=app.all(app.render(),node=>node.type==='form')[1].props.onSubmit({preventDefault(){}});
  assert.deepEqual(app.runtime.calls[0].args[3],{room:'C2',instructorIds:[instructors[1]._id]});
  const saved={...offering,slots:[{...offering.slots[0],room:'C2',instructorIds:[instructors[1]._id]}]};
  app.runtime.calls[0].resolve({data:saved});await pending;assert.deepEqual(app.runtime.updated,[saved]);
  app.props.offering=saved;app.reset();assert.match(app.html(),/Second Instructor/);assert.deepEqual(app.control().props.value,[instructors[1]._id]);
});
test('failed slot save preserves instructor edits and structured publication errors remain readable',async t=>{
  const app=await setup(t);app.control().props.onChange([instructors[1]._id]);
  const pending=app.all(app.render(),node=>node.type==='form')[1].props.onSubmit({preventDefault(){}});
  app.runtime.calls[0].reject({status:409,message:'Resolve instructor conflict before publication.',details:[{field:'body.isPublished',message:'First Instructor overlaps TEST202, Monday 09:00–10:00.'}]});await pending;
  assert.deepEqual(app.control().props.value,[instructors[1]._id]);assert.match(app.html(),/First Instructor overlaps TEST202/);assert.equal(app.runtime.updated.length,0);
});
test('loading, empty and failed instructor lookups disable slot save; invalid IDs never submit',async t=>{
  const app=await setup(t);
  for(const status of ['loading','error','success']){app.runtime.instructors={status,values:[],error:{message:'Lookup unavailable'}};assert.equal(app.control().props.status,status);assert.match(app.html(),status==='loading'?/Loading instructors/:status==='error'?/Lookup unavailable/:/No instructors are available/);}
  app.control().props.onChange(['not-an-instructor']);
  await app.all(app.render(),node=>node.type==='form')[1].props.onSubmit({preventDefault(){}});
  assert.equal(app.runtime.calls.length,0);assert.match(app.html(),/Select valid instructors/);
});
