import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCat,chooseTarget,nearestSurface,planPath} from '../src/components/winter/companionEngine.js';
const floor={id:'floor',left:50,right:950,y:700}, ledge={id:'ledge',left:100,right:700,y:200}, world=[floor,ledge];
test('chooses remote destination for displacement',()=>assert.deepEqual(chooseTarget(world,{x:50,y:700},()=>0,true),{x:950,y:700,surface:'floor'}));
test('walk cycles through several frames, lands exactly on target',()=>{const e=makeCat(()=>.5);e.place({x:50,y:700,surface:'floor'},0);e.move({x:400,y:700,surface:'floor'},0);const frames=new Set();for(let t=25;t<7000;t+=25){e.step(t,.025,world);frames.add(e.c.frame);if(e.c.state==='rest')break;}assert.equal(e.c.x,400);assert.equal(e.c.state,'rest');assert.ok(frames.size>=8);});
test('jump uses aerial pose and settles on ledge',()=>{const e=makeCat();e.place({x:100,y:700,surface:'floor'},0);e.move({x:300,y:200,surface:'ledge'},0);e.step(700,.025,world);assert.equal(e.c.frame,5);e.step(1500,.025,world);assert.equal(e.c.y,200);assert.equal(e.c.surface,'ledge');});
test('autonomous wake and stretch',()=>{const e=makeCat(()=>0);e.place({x:100,y:700,surface:'floor'},0);e.step(9001,.025,world);assert.equal(e.c.state,'wake');e.step(9600,.025,world);assert.equal(e.c.state,'stretch');e.step(10500,.025,world);assert.ok(['walk','jump'].includes(e.c.state));});
test('pet wakes sleeping cat; double click supersedes pet',()=>{const e=makeCat();e.place({x:100,y:700,surface:'floor'},0);e.react(1,'pet',world);assert.equal(e.c.state,'wake');e.react(2,'away',world);assert.ok(['walk','jump'].includes(e.c.state));});
test('drag suspends autonomy and release finds nearest surface',()=>{const e=makeCat();e.place({x:100,y:700,surface:'floor'},0);e.react(1,'drag',world);e.c.x=450;e.c.y=220;e.step(99999,.025,world);assert.equal(e.c.state,'drag');e.react(100000,'drop',world);assert.equal(e.c.target.surface,'ledge');});
test('reduced motion suppresses autonomous movement',()=>{const e=makeCat();e.place({x:100,y:700,surface:'floor'},0);e.react(1,'away',world);e.step(2000,.05,world,true);assert.equal(e.c.state,'sleep');assert.equal(e.c.x,100);});
test('nearest surface clips off-ledge positions',()=>assert.deepEqual(nearestSurface([ledge],{x:900,y:200}),{x:700,y:200,surface:'ledge'}));

test('autonomy takes intermediate ledges rather than leaping across the viewport',()=>{const lower={id:'lower',left:100,right:500,y:570},middle={id:'middle',left:180,right:700,y:425},upper={id:'upper',left:200,right:800,y:280};const route=planPath([floor,lower,middle,upper],{x:50,y:700,surface:'floor',width:100},{x:750,y:280,surface:'upper'});assert.deepEqual(route.filter((p,i)=>i===0||p.surface!==route[i-1].surface).map(p=>p.surface),['floor','lower','middle','upper']);});
test('cannot autonomously jump straight to an inaccessible high ledge',()=>{assert.deepEqual(planPath(world,{x:50,y:700,surface:'floor',width:100},{x:400,y:200,surface:'ledge'}),[]);});

test('repeated petting prompts the cat to relocate',()=>{const e=makeCat(()=>.5);e.place({x:100,y:700,surface:'floor'},0);e.react(100,'pet',world);e.react(800,'pet',world);e.react(1500,'pet',world);assert.equal(e.c.state,'walk');assert.ok(e.c.target.x>100);});
