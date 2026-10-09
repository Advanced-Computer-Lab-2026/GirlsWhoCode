import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {requireSafeUri} from './safety.mjs';
import {dependency,loadModels} from './models.mjs';
import {buildFixtures,root} from './build-fixtures.mjs';
import {validateFixtures} from './validate.mjs';
const canonical=value=>JSON.stringify(sort(value));
function sort(v){if(Array.isArray(v))return v.map(sort);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])]));return v;}
// Raw Mongo documents and fixture casts compared without credentials/version metadata.
export function content(doc){const d=JSON.parse(JSON.stringify(doc));delete d.passwordHash;delete d.__v;return canonical(d);}
const uri=requireSafeUri();
const password=process.env.EVAL_PASSWORD;
if(typeof password!=='string'||password.length<12)throw new Error('Set EVAL_PASSWORD to at least 12 characters. Existing passwords are never overwritten.');
const mongoose=await dependency('mongoose'),bcrypt=await dependency('bcrypt');
const {data,manifest}=buildFixtures();await validateFixtures(data);
const models=await loadModels();
const hash=await bcrypt.hash(password,10);
let session;
try{
 await mongoose.connect(uri,{serverSelectionTimeoutMS:5000,autoIndex:false});
 assert.equal(mongoose.connection.name,'acl_eval_sprint1');
 const hello=await mongoose.connection.db.admin().command({hello:1});
 assert.equal(hello.setName,'aclEval','Use the dedicated aclEval replica set; no database writes on standalone MongoDB.');
 const collections=Object.keys(data);
 // Initialize indexes before transaction. Does not update any existing application document.
 for(const name of collections)await models[name].init();
 for(const name of collections)await models[name].createIndexes();
 session=await mongoose.startSession();
 const prepared={};
 for(const [name,docs] of Object.entries(data))prepared[name]=docs.map(raw=>new models[name](name==='User'?{...raw,passwordHash:hash}:raw,null,{strict:'throw'}).toObject());
 const inserted={},existing={};
 await session.withTransaction(async()=>{
  // Complete preflight before any fixture write; natural-key collisions abort the transaction.
  for(const [name,docs] of Object.entries(prepared)){
   inserted[name]=0;existing[name]=0;
   const model=models[name];
   for(const doc of docs){
    const current=await model.collection.findOne({_id:doc._id},{session});
    if(current){assert.equal(content(current),content(doc),`Fixture drift in ${name} ${doc._id}. Preserve the changed record; rerun on a fresh disposable evaluation database.`);existing[name]++;continue;}
    for(const [fields,options] of model.schema.indexes()){
     if(!options.unique)continue;
     if(options.partialFilterExpression&&!(doc.status==='SUCCEEDED'&&['REFUND','DEFERRED_CHARGE_CANCELLATION'].includes(doc.recordType)&&doc.reversesRecordId))continue;
     const filter=Object.fromEntries(Object.keys(fields).map(k=>[k,doc[k]??null]));
     assert.equal(await model.collection.findOne(filter,{session}),null,`Natural key collision in ${name}. No record will be overwritten.`);
    }
   }
  }
  for(const [name,docs] of Object.entries(prepared)){
   for(const doc of docs){if(await models[name].collection.findOne({_id:doc._id},{session}))continue;await models[name].collection.insertOne(doc,{session});inserted[name]++;}
  }
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});
 const actual={},checks=[];
 for(const [name,docs] of Object.entries(prepared)){
  actual[name]=await models[name].countDocuments({_id:{$in:docs.map(d=>d._id)}});
  assert.equal(actual[name],docs.length,`Post-seed count mismatch ${name}`);
 }
 const primary=await models.User.findById(manifest.keys.adminUserId).lean();
 const passwordMatches=await bcrypt.compare(password,primary.passwordHash);
 checks.push(passwordMatches?'Administrator password authenticates.':'Existing administrator password preserved; supplied password differs. Use the previous evaluation password.');
 const report={fixtureDigest:createHash('sha256').update(canonical(data)).digest('hex'),inserted,existing,counts:actual,passwordMatches,checks};
 fs.writeFileSync(root+'last-seed-results.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}finally{await session?.endSession();await mongoose.disconnect();}
