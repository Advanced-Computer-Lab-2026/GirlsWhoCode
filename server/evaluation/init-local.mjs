import {requireSafeUri} from './safety.mjs';
import {dependency} from './models.mjs';
const uri=requireSafeUri().split('?')[0];const mongoose=await dependency('mongoose');
try{
 await mongoose.connect(uri,{directConnection:true,serverSelectionTimeoutMS:5000});
 const admin=mongoose.connection.db.admin();const hello=await admin.command({hello:1});
 if(hello.setName&&hello.setName!=='aclEval')throw new Error('Not an aclEval replica set.');
 try{await admin.command({replSetGetStatus:1});console.log('Dedicated local replica set already initialized.');}
 catch(e){if(e.code!==94)throw e;const host=new URL(uri).host;await admin.command({replSetInitiate:{_id:'aclEval',members:[{_id:0,host}]}});console.log('Replica set initiated. Allow a few seconds for primary election before seeding.');}
}finally{await mongoose.disconnect();}
