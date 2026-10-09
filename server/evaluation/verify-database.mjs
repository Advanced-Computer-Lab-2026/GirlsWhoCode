import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadModels,dependency} from './models.mjs';
import {requireSafeUri} from './safety.mjs';
import {buildFixtures,root} from './build-fixtures.mjs';
import {validateFixtures} from './validate.mjs';
export async function verifyDatabase(){
 const uri=requireSafeUri(),mongoose=await dependency('mongoose'),models=await loadModels();const {data,manifest}=buildFixtures();
 try{await mongoose.connect(uri,{autoIndex:false,serverSelectionTimeoutMS:5000});const persisted={};for(const [name,docs] of Object.entries(data)){const values=await models[name].find({_id:{$in:docs.map(d=>d._id)}}).lean();assert.equal(values.length,docs.length,`Missing ${name} fixtures`);persisted[name]=JSON.parse(JSON.stringify(values)).map(d=>{delete d.__v;if(name==='User')delete d.passwordHash;return d;});}
 const result=await validateFixtures(persisted);result.fixturePasswordCheck=null;if(process.env.EVAL_PASSWORD){const bcrypt=await dependency('bcrypt');for(const account of data.User){const doc=await models.User.findById(account._id).lean();assert(await bcrypt.compare(process.env.EVAL_PASSWORD,doc.passwordHash),`Password mismatch for ${account.gucEmail}`);}result.fixturePasswordCheck='All 52 bcrypt hashes match provided evaluation password.';}
 fs.writeFileSync(root+'database-verification.json',JSON.stringify(result,null,2)+'\n');return result;
 }finally{await mongoose.disconnect();}
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify(await verifyDatabase(),null,2));
