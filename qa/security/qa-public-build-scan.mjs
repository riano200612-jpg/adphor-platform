import {readdir,readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';

const publicText=new Set(['.html','.js','.mjs','.cjs','.json','.css','.svg','.txt','.map','.webmanifest']);
const jwt=/\b(?:ey|ew)[A-Za-z0-9_-]{2,400}\.([\w-]{8,3000})\.[\w-]{8,2000}\b/g;
export function containsPrivilegedSupabaseKey(value){
 if(typeof value!=='string')return false;
 if(/\bsb_secret_[A-Za-z0-9_-]{12,}/.test(value))return true;
 for(const match of value.matchAll(jwt)){
  let payload;
  try{payload=JSON.parse(Buffer.from(match[1],'base64url').toString('utf8'));}catch{continue;}
  if(['service_role','supabase_admin','postgres'].includes(payload?.role))return true;
 }
 return false;
}
export function assertQaBrowserEnvironment(env){
 for(const [key,value] of Object.entries(env)){
  if(key.startsWith('VITE_')&&containsPrivilegedSupabaseKey(value)){
   // Never include values, whether in CI stdout, error messages, or error causes.
   throw Error('QA_AUTH_CONFIG_BLOCKED: privileged key in browser configuration.');
  }
 }
}
export async function inspectQaBrowserArtifacts(root){
 const result={textFiles:0,sourceMaps:0,embeddedSourceMaps:0,privilegedFiles:0};
 async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
   const target=resolve(dir,entry.name);
   if(entry.isSymbolicLink())throw Error('QA_ARTIFACT_BLOCKED: symbolic link in QA output.');
   if(entry.isDirectory()){await walk(target);continue;}
   if(!entry.isFile())continue;
   const extension=extname(entry.name).toLowerCase();
   if(!publicText.has(extension))continue;
   result.textFiles++;
   if(extension==='.map')result.sourceMaps++;
   const contents=await readFile(target,'utf8');
   if(/(?:^|\n)\s*(?:\/\/[#@]|\/\*[#@])\s*sourceMappingURL\s*=\s*data:/m.test(contents))result.embeddedSourceMaps++;
   if(containsPrivilegedSupabaseKey(contents))result.privilegedFiles++;
  }
 }
 await walk(resolve(root));
 if(!result.textFiles)throw Error('QA_ARTIFACT_BLOCKED: no browser content to verify.');
 return Object.freeze(result);
}
export async function assertQaBrowserArtifacts(root){
 const summary=await inspectQaBrowserArtifacts(root);
 if(summary.sourceMaps||summary.embeddedSourceMaps||summary.privilegedFiles)
  throw Error('QA_ARTIFACT_BLOCKED: unexpected source maps or privileged credential in browser output.');
 return summary;
}
