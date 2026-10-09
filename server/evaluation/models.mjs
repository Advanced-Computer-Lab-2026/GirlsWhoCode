import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
// Folder must be copied to server/evaluation. EVAL_SERVER_ROOT supports audit tooling.
export const serverRoot=process.env.EVAL_SERVER_ROOT?path.resolve(process.env.EVAL_SERVER_ROOT):fileURLToPath(new URL('../',import.meta.url));
export async function loadModels(){
 const result={};
 const dir=path.join(serverRoot,'src/models');
 for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.js')).sort()){
  const exports=await import(pathToFileURL(path.join(dir,name)).href);
  for(const value of Object.values(exports))if(value?.modelName)result[value.modelName]=value;
 }
 return result;
}
export async function dependency(name){const require=createRequire(path.join(serverRoot,'package.json'));return (await import(pathToFileURL(require.resolve(name)).href)).default;}
