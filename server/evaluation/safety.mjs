// No dotenv, no MONGO_URI fallback, no DNS names or remote hosts allowed.
export function requireSafeUri(env=process.env){
 const uri=env.EVAL_MONGO_URI;
 if(env.EVAL_DB_CONFIRM!=='acl_eval_sprint1')throw new Error('Set EVAL_DB_CONFIRM=acl_eval_sprint1.');
 if(typeof uri!=='string'||!/^mongodb:\/\/(?:127\.0\.0\.1|localhost):(?:[1-9]\d{0,4})\/acl_eval_sprint1(?:\?replicaSet=aclEval)?$/.test(uri))throw new Error('Only explicit loopback mongodb://127.0.0.1:PORT/acl_eval_sprint1 is allowed. Atlas, credentials, multiple hosts, other names and options are rejected.');
 const port=Number(uri.match(/:(\d+)\//)[1]);if(port>65535)throw new Error('Invalid port.');
 return uri;
}
