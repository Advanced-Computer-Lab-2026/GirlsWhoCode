import test from 'node:test';import assert from 'node:assert/strict';import {roomProject,roomUnproject,roomFootprint,roomArtRect} from './paintedProjection.js';
test('painted grid projection is invertible at every cell centre and boundary',()=>{for(let x=1;x<=9;x+=.5)for(let y=1;y<=7;y+=.5){const p=roomProject(x,y),q=roomUnproject(p.x,p.y);assert.ok(Math.abs(q.fx-x)<1e-9);assert.ok(Math.abs(q.fy-y)<1e-9);assert.ok(p.x>=0&&p.x<=10&&p.y>=0&&p.y<=20/3);}});
test('projected room footprints are ordered, nondegenerate quadrilaterals',()=>{const [a,b,c,d]=roomFootprint(2,3,2,2);assert.ok(a.x<b.x&&d.x<c.x&&a.y<d.y&&b.y<c.y);});

test('furniture visual scale preserves floor anchor',()=>{const item={id:"chair-cushion",footprint:{w:1,h:1},layer:"object"};const p={x:4,y:3,rotation:0};const rect=roomArtRect(item,p,{naturalWidth:128,naturalHeight:128});const a=roomProject(4,4),b=roomProject(5,4);assert.ok(rect.w>b.x-a.x);assert.ok(Math.abs(rect.x+rect.w/2-(a.x+b.x)/2)<1e-9);assert.ok(Math.abs(rect.y+rect.h-a.y)<1e-9);});

import { roomArtKey, roomCatScale, roomCatHit, roomViewRows } from './paintedProjection.js';
test('wide painted room keeps all projected floor corners within its canvas',()=>{
  assert.equal(roomViewRows({id:'student-room',width:10,height:8},0),6.25);
  for(const p of roomFootprint(1,1,8,6)) assert.ok(p.x>=0&&p.x<=10&&p.y>=0&&p.y<=6.25);
});
test('painted furniture selects high resolution artwork and rug keeps its visible aspect',()=>{
  const item={id:'rug-round',footprint:{w:2,h:2},layer:'floor'};
  const p={x:4,y:4,rotation:90};
  assert.equal(roomArtKey(item,p),'painted-furniture-rug-round');
  const rect=roomArtRect(item,p,{naturalWidth:548,naturalHeight:254});
  assert.ok(Math.abs(rect.h/rect.w-254/548)<1e-9);
});
test('larger companion hit area follows projected anchor',()=>{
  const cat={x:4,y:4};const at=roomProject(4.5,4.92);
  assert.ok(roomCatScale(4)>.7);
  assert.equal(roomCatHit(cat,at.x,at.y-.8),true);
  assert.equal(roomCatHit(cat,at.x+2,at.y),false);
});
