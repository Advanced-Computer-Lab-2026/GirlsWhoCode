import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const record = { id:'record-1', student:{name:'Test Student',studentNumber:'TEST42'},
  occurredAt:'2026-01-02T10:00:00Z', amount:800, recordType:'PAYMENT', status:'SUCCEEDED',
  settlementOption:'WALLET', extraHoursRequestId:'request-123456789', requestNumber:7, settlementCode:'WALLET-012', transactionReference:'transaction-complete-reference' };

async function setup(t, path='/admin/extra-hours-financial-records', search='', details=false) {
  let cursor=0, nextTimer=0;
  const states=[], effects=[], pending=[], timers=new Map();
  const runtime={states, location:{pathname:path,search}, calls:[], exports:[], navigations:[], writes:[], jobs:[],
    response:{records:[record],pagination:{page:1,pageSize:10,total:21,totalPages:3}},
    useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;
      return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];},
    useEffect(fn,deps){const i=cursor++;if(!effects[i]||deps.some((v,j)=>v!==effects[i].deps[j])){
      effects[i]?.cleanup?.();effects[i]={deps};pending.push(()=>{effects[i].cleanup=fn();});}},
    setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;}, clearTimeout(id){timers.delete(id);},
    setParams(params,options){runtime.writes.push(options);runtime.location.search='?'+params.toString();},
    list(filters,options){runtime.calls.push({filters,options});const job=runtime.failure?Promise.reject(runtime.failure):Promise.resolve(runtime.response);
      runtime.jobs.push(job.catch(()=>{}));return job;},
    export(filters){runtime.exports.push(filters);return runtime.exportResult??Promise.resolve();},
  };
  globalThis.__financialPresentation=runtime;
  const root=fileURLToPath(new URL('../',import.meta.url));
  const vite=await createServer({root,configFile:`${root}vite.config.js`,envDir:false,logLevel:'error',
    server:{middlewareMode:true,hmr:false,ws:false,watch:null},plugins:[{name:'isolated-financial-presentation',enforce:'pre',
      resolveId(id){if(id.startsWith('virtual:financial-'))return '\0'+id;},
      load(id){
        if(id==='\0virtual:financial-hooks')return `export const useState=(...a)=>globalThis.__financialPresentation.useState(...a);export const useEffect=(...a)=>globalThis.__financialPresentation.useEffect(...a);`;
        if(id==='\0virtual:financial-router')return `export { Link } from 'react-router-dom';export const useParams=()=>({recordId:'record-1'});export const useLocation=()=>globalThis.__financialPresentation.location;export const useNavigate=()=>target=>globalThis.__financialPresentation.navigations.push(target);export const useSearchParams=()=>[new URLSearchParams(globalThis.__financialPresentation.location.search),(p,o)=>globalThis.__financialPresentation.setParams(p,o)];`;
      },
      transform(code,id){
        if(id.endsWith('/pages/ExtraHoursFinancialRecordsPage.jsx') || id.endsWith('/pages/ExtraHoursFinancialRecordDetailsPage.jsx'))return code.replace('from "react"','from "virtual:financial-hooks"').replace('from "react-router-dom"','from "virtual:financial-router"').replaceAll('window.setTimeout','globalThis.__financialPresentation.setTimeout').replaceAll('window.clearTimeout','globalThis.__financialPresentation.clearTimeout');
        if(id.endsWith('/api/extraHours.js'))return `export const getExtraHoursFinancialRecordDetails=()=>globalThis.__financialPresentation.list();export const reverseExtraHoursFinancialRecord=()=>{throw new Error("Financial mutations forbidden in presentation tests");};export const getAllExtraHoursFinancialRecords=(...a)=>globalThis.__financialPresentation.list(...a);export const exportExtraHoursFinancialRecords=(...a)=>globalThis.__financialPresentation.export(...a);`;
      },
    }]});
  t.after(async()=>{effects.forEach(e=>e?.cleanup?.());await vite.close();delete globalThis.__financialPresentation;});
  const {default:Page}=await vite.ssrLoadModule(details ? '/src/pages/ExtraHoursFinancialRecordDetailsPage.jsx' : '/src/pages/ExtraHoursFinancialRecordsPage.jsx');
  function tree(){cursor=0;const page=Page();return page;}
  function find(node,predicate){if(!node||typeof node!=='object')return;if(predicate(node))return node;
    for(const child of [node.props?.children,node.props?.action].flat(Infinity)){const found=find(child,predicate);if(found)return found;}}
  async function flush(){tree();pending.splice(0).forEach(fn=>fn());const jobs=[...timers.values()];timers.clear();jobs.forEach(fn=>fn());await Promise.all(runtime.jobs);await Promise.resolve();}
  return {runtime,tree,find,flush,html:()=>renderToStaticMarkup(h(MemoryRouter,{initialEntries:[path+runtime.location.search]},tree()))};
}

test('Administrator listing retains nine columns, exact data, badges and query-preserving row navigation',async t=>{
  const query='?search=TEST42&status=SUCCEEDED&page=2&context=keep';
  const app=await setup(t,undefined,query);
  assert.match(app.html(),/Loading financial records/);
  assert.equal(app.find(app.tree(),n=>n.props?.children==='Export filtered CSV').props.disabled,true);
  await app.flush();
  const html=app.html();
  assert.match(html,/eh-financial-records admin-financial-records/);
  assert.match(html,/ADMINISTRATOR PORTAL/);
  assert.doesNotMatch(html,/admin-financial-records-scroll/);
  assert.equal(app.runtime.calls[0].filters.pageSize,10);
  assert.equal((html.match(/scope="col"/g)??[]).length,9);
  for(const text of ['TEST42','800 EGP','Request No.'])assert.ok(html.includes(text),text);
  assert.match(html,/data-column="requestNumber">7<\/td>/);
  assert.match(html,/WALLET-012/);
  assert.match(html,/<button[^>]+aria-label="WALLET-012 · Original settlement reference"/);
  assert.doesNotMatch(html,/Show original/);
  assert.doesNotMatch(html,/transaction-complete-reference|Copy transaction reference|<summary/);
  assert.doesNotMatch(html,/request-123456789/);
  assert.match(html,/acl-status-tone--success[^>]*>Succeeded<\//);
  assert.equal(app.runtime.calls[0].filters.page,2);
  assert.equal(app.runtime.calls[0].filters.search,'TEST42');
  app.find(app.tree(),n=>Array.isArray(n.props?.rows)).props.onRowClick(record);
  assert.deepEqual(app.runtime.navigations,[{pathname:'/admin/extra-hours-financial-records/record-1',search:query}]);
  const table=app.find(app.tree(),n=>Array.isArray(n.props?.rows));
  const status=table.props.columns.find(c=>c.key==='status');
  for(const [value,tone] of [['PENDING','warning'],['SUCCEEDED','success'],['FAILED','danger'],['CANCELLED','danger']]){
    assert.ok(renderToStaticMarkup(status.render({...record,status:value})).includes(`acl-status-tone--${tone}`));
  }
});

test('Coordinator listing shares the financial status badges',async t=>{
  const app=await setup(t,'/coordinator/extra-hours-financial-records');await app.flush();
  const html=app.html();
  assert.doesNotMatch(html,/admin-financial-records|ADMINISTRATOR PORTAL|data-financial-status/);
  assert.match(html,/coordinator-financial-records/);
  assert.equal(app.runtime.calls[0].filters.pageSize,10);
  assert.equal((html.match(/scope="col"/g)??[]).length,9);
  const table=app.find(app.tree(),n=>Array.isArray(n.props?.rows));
  assert.match(html,/acl-status-tone--success[^>]*>Succeeded<\//);
  table.props.onRowClick(record);
  assert.equal(app.runtime.navigations[0].pathname,'/coordinator/extra-hours-financial-records/record-1');
});

test('search, filters, pagination and server export preserve current query semantics',async t=>{
  const app=await setup(t,undefined,'?page=2&context=keep');await app.flush();
  app.find(app.tree(),n=>n.props?.ariaLabel==='Search financial records').props.dispatch({type:'searchEdited',value:' TEST42 '});
  await app.flush();
  app.find(app.tree(),n=>Array.isArray(n.props?.fields)).props.dispatch({type:'filtersApplied',filters:{dateFrom:'2026-01-01',dateTo:'2026-01-31',settlementOption:'WALLET',status:'SUCCEEDED'}});
  await app.flush();
  assert.equal(new URLSearchParams(app.runtime.location.search).get('page'),null);
  assert.equal(new URLSearchParams(app.runtime.location.search).get('context'),'keep');
  assert.ok(app.runtime.writes.every(w=>w.replace===true));
  const filters=app.find(app.tree(),n=>Array.isArray(n.props?.fields));
  assert.deepEqual(filters.props.fields.map(f=>f[0]),['dateFrom','dateTo','settlementOption','status']);
  assert.equal(filters.props.restrictDateRange,false);
  const button=app.find(app.tree(),n=>n.props?.children==='Export filtered CSV');
  let complete;app.runtime.exportResult=new Promise(resolve=>{complete=resolve;});
  const job=button.props.onClick();
  assert.equal(app.find(app.tree(),n=>n.props?.children?.startsWith?.('Exporting')).props.disabled,true);
  complete();await job;
  assert.deepEqual(app.runtime.exports,[{search:'TEST42',fromDate:'2026-01-01',toDate:'2026-01-31',settlementOption:'WALLET',status:'SUCCEEDED'}]);
  app.find(app.tree(),n=>n.props?.ariaLabel==='Financial record pages').props.onPageChange(2);
  await app.flush();assert.equal(app.runtime.calls.at(-1).filters.page,2);
});

test('empty, read failure, retry and export failure remain distinct',async t=>{
  const app=await setup(t);app.runtime.response={records:[],pagination:{page:1,pageSize:10,total:0,totalPages:0}};
  await app.flush();assert.match(app.html(),/No extra-hours financial records found/);
  app.runtime.failure=new Error('Records unavailable');
  app.find(app.tree(),n=>n.props?.ariaLabel==='Search financial records').props.dispatch({type:'searchEdited',value:'retry'});
  await app.flush();assert.match(app.html(),/Records unavailable/);
  assert.equal(app.find(app.tree(),n=>n.props?.children==='Export filtered CSV').props.disabled,true);
  app.runtime.failure=null;app.runtime.response={records:[record],pagination:{page:1,totalPages:1,total:1}};
  app.find(app.tree(),n=>n.props?.children==='Try again').props.onClick();
  await app.flush();assert.match(app.html(),/TEST42/);
  app.runtime.exportResult=Promise.reject(new Error('Export unavailable'));
  await app.find(app.tree(),n=>n.props?.children==='Export filtered CSV').props.onClick();
  assert.match(app.html(),/Export unavailable/);assert.match(app.html(),/TEST42/);
});

const detailRecord={...record,student:{...record.student,email:'complete.student.email@student.guc.edu.eg'},requestStatus:'APPROVED',balanceAfter:1200,deferredChargeReference:'deferred-reference',installmentReference:'installment-reference',installmentDueDate:'2026-02-01T12:00:00Z'};
async function details(t, portal='admin') {
  const app=await setup(t,'/'+portal+'/extra-hours-financial-records/record-1','?page=2&search=TEST42',true);
  app.runtime.response={...detailRecord};return app;
}
test('Administrator details preserve header, breadcrumb query, fields and exact financial badges',async t=>{
  const app=await details(t);assert.match(app.html(),/Loading financial record/);await app.flush();
  const html=app.html();
  for(const text of ['admin-financial-record-detail','ADMINISTRATOR PORTAL','Financial Record Details','Extra-hours settlement','TEST42',detailRecord.student.email,'Request status','Approved','Balance after','Transaction reference','deferred-reference','installment-reference','Installment due date'])assert.ok(html.includes(text),text);
  assert.match(html,/href="\/admin\/extra-hours-financial-records\?page=2&amp;search=TEST42"/);
  for(const status of ['PENDING','SUCCEEDED','FAILED','CANCELLED']){app.runtime.states[0]={...detailRecord,status};assert.ok(app.html().includes('data-financial-status="'+status+'"'));}
});
test('Coordinator details retain original header and share Administrator financial status badge',async t=>{
  const app=await details(t,'coordinator');await app.flush();const html=app.html();
  assert.doesNotMatch(html,/admin-financial-record-detail|ADMINISTRATOR PORTAL/);
  assert.match(html,/data-financial-status="SUCCEEDED"/);
  assert.match(html,/Extra-hours request number/);
  assert.doesNotMatch(html,/request-123456789/);
  assert.match(html,/Succeeded/);assert.match(html,/\/coordinator\/extra-hours-financial-records\?page=2/);
});
test('details preserve server reversal eligibility and dialog validation/pending guards without mutations',async t=>{
  const app=await details(t);app.runtime.response={...detailRecord,reversalBlockedReason:'Server restriction'};await app.flush();
  assert.match(app.html(),/Server restriction/);
  for(const [action,label] of [['REFUND','Refund to wallet'],['CANCEL_DEFERRED','Cancel deferred charge']]){
    app.runtime.states[4]="";app.runtime.states[0]={...detailRecord,reversalAction:action};
    assert.ok(app.find(app.tree(),n=>n.props?.children===label));
    let input=app.find(app.tree(),n=>n.type==='textarea');assert.equal(input.props.minLength,3);assert.equal(input.props.maxLength,500);assert.equal(input.props.required,true);
    assert.equal(app.find(app.tree(),n=>n.props?.type==='submit').props.disabled,true);
    input.props.onChange({target:{value:'Valid reason'}});assert.equal(app.find(app.tree(),n=>n.props?.type==='submit').props.disabled,false);
    app.runtime.states[6]=true;input=app.find(app.tree(),n=>n.type==='textarea');assert.equal(input.props.disabled,true);
    assert.equal(app.find(app.tree(),n=>n.props?.type==='submit').props.disabled,true);
    assert.equal(app.find(app.tree(),n=>n.props?.children==='Keep record').props.disabled,true);app.runtime.states[6]=false;
  }
  app.runtime.states[7]=true;app.runtime.states[8]='Check the record before trying again.';
  assert.match(app.html(),/Check the record to verify the last reversal attempt/);assert.match(app.html(),/Check record/);
  assert.equal(app.find(app.tree(),n=>n.type==='textarea'),undefined);
});
test('details read error, retry and reversal history recovery retain rendering and query links',async t=>{
  const app=await details(t);app.runtime.failure=new Error('Record unavailable');await app.flush();
  assert.match(app.html(),/Record unavailable/);app.runtime.failure=null;
  app.runtime.response={...detailRecord,isReversed:true,reversalRecordId:'reversal-2',reversalType:'REFUND',reversedAt:'2026-01-03T10:00:00Z',reversalReason:'Approved correction'};
  app.find(app.tree(),n=>n.props?.children==='Check record').props.onClick();await app.flush();
  assert.match(app.html(),/Reversal history/);assert.match(app.html(),/Approved correction/);
  assert.match(app.html(),/reversal-2\?page=2&amp;search=TEST42/);
});
