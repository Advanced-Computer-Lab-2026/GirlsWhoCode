import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
let vite, Page;
test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envFile: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{ name: 'swap-view-test', enforce: 'pre',
      resolveId(id) { if (id === 'virtual:swap-hooks') return '\0'+id; },
      load(id) { if (id === '\0virtual:swap-hooks') return ['useState', 'useEffect'].map(name => `export const ${name}=(...args)=>globalThis.__swapViewTest.${name}(...args);`).join('\n'); },
      transform(code, id) {
        if (id.endsWith('/pages/StudentSwapRequestsPage.jsx')) return code.replace("from 'react'", "from 'virtual:swap-hooks'");
        if (id.endsWith('/features/student-scheduling/useAcademicTerms.js')) return "export const useAcademicTerms=()=>({status:'success',terms:[{_id:'term',academicYear:'2026/2027',season:'WINTER'}],error:''});";
        if (id.endsWith('/api/studentFeatures.js')) return `export const getEligibleSwapRequests=async()=>({requests:globalThis.__swapViewTest.eligible});export const getMySwapRequests=async()=>({requests:globalThis.__swapViewTest.history});export const completeSwapRequest=()=>{throw Error('No mutations in rendering tests')};export const withdrawSwapRequest=completeSwapRequest;`;
      },
    }],
  });
  ({ default: Page } = await vite.ssrLoadModule('/src/pages/StudentSwapRequestsPage.jsx'));
});
test.after(async () => { await vite?.close(); delete globalThis.__swapViewTest; });

async function html({ eligible = [], history = [] } = {}) {
  let cursor=0; const states=[], effects=[];
  globalThis.__swapViewTest = { eligible, history,
    useState(initial) { const i=cursor++; if (!(i in states)) states[i]=initial; return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}]; },
    useEffect(fn) { cursor++; effects.push(fn); },
  };
  Page(); const cleanups=effects.map(fn=>fn());
  await new Promise(resolve=>setImmediate(resolve));
  cursor=0; const result=renderToStaticMarkup(Page());
  cleanups.forEach(cleanup=>cleanup?.()); return result.replace(/<!--.*?-->/g,'');
}
const group = number => ({ studyGroupNumber:number,major:'DMET',semester:7 });
const request = { id:'req',status:'OPEN',submittedAt:'2026-11-13T12:00:00Z',requesterCurrentGroup:group(24),yourCurrentGroup:group(10),requesterSchedule:{courses:[],daysOff:[]}};
for (const destinations of [[10,30],[10]]) {
  test(`available card renders all requested destinations ${destinations} and matching group`,async()=>{
    const page=await html({eligible:[{...request,desiredGroups:destinations.map(group)}]});
    assert.match(page,/Group 24 → Your Group 10/);
    assert.ok(page.includes('Requested destinations: '+destinations.map(n=>`Group ${n}`).join(', ')));
    assert.match(page,/anonymous Normal Student/);
  });
}
for(const [role,from,to] of [['REQUESTER',24,10],['COMPLETER',10,24]]){
  test(`${role} history displays own movement separately from original requested groups`,async()=>{
    const page=await html({history:[{id:'req',status:'COMPLETED',participantRole:role,sourceGroup:group(from),completedGroup:group(to),desiredGroups:[group(10),group(30)],submittedAt:'2026-11-13T12:00:00Z',completedAt:'2026-11-13T13:00:00Z'}]});
    assert.ok(page.includes(`Group ${from} → Group ${to}`));
    assert.ok(page.includes('Group 10, Group 30'));
    assert.ok(page.includes('original desired group(s)'));
    assert.ok(page.includes('Your completed destination'));
    assert.ok(page.includes(role==='COMPLETER'?'You completed this request.':'You submitted this request.'));
    assert.ok(!page.includes('No swap request history'));
  });
}
test('empty history wording covers submission and completion',async()=>{
  const page=await html();
  assert.match(page,/You have not submitted or completed a\s+whole-schedule swap request/);
});
