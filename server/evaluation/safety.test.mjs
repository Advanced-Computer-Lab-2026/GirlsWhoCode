import test from 'node:test';
import assert from 'node:assert/strict';
import {requireSafeUri} from './safety.mjs';
const env=uri=>({EVAL_MONGO_URI:uri,EVAL_DB_CONFIRM:'acl_eval_sprint1'});
test('only explicit local evaluation database accepted',()=>{for(const host of ['localhost','127.0.0.1'])assert.equal(requireSafeUri(env(`mongodb://${host}:27028/acl_eval_sprint1?replicaSet=aclEval`)),`mongodb://${host}:27028/acl_eval_sprint1?replicaSet=aclEval`);});
test('reject Atlas, shared names, remote hosts, credentials, extra hosts and options',()=>{for(const uri of ['mongodb+srv://a.mongodb.net/acl_eval_sprint1','mongodb://a.mongodb.net:27017/acl_eval_sprint1','mongodb://127.0.0.1:27017/shared','mongodb://user:pw@127.0.0.1:27017/acl_eval_sprint1','mongodb://127.0.0.1:27017,localhost:27017/acl_eval_sprint1','mongodb://127.0.0.1:27017/acl_eval_sprint1?tls=false','mongodb://127.0.0.1:99999/acl_eval_sprint1','mongodb://127.0.0.1:27017/acl_eval_sprint1#suffix','mongodb://127.0.0.1:27017/acl_eval_sprint1?replicaSet=production'])assert.throws(()=>requireSafeUri(env(uri)));});
test('never falls back to application MONGO_URI',()=>{assert.throws(()=>requireSafeUri({MONGO_URI:'mongodb+srv://shared.mongodb.net/app',EVAL_DB_CONFIRM:'acl_eval_sprint1'}));});
test('explicit confirmation mandatory',()=>{assert.throws(()=>requireSafeUri({EVAL_MONGO_URI:'mongodb://127.0.0.1:27028/acl_eval_sprint1'}));});
