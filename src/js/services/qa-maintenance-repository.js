const QA_HOST='qa-integral-claude-reviewed.adphor-platform.pages.dev';
const QA_URL='https://qfctnnnnltghepwujpdm.supabase.co';
const qualified=/^[a-z0-9][a-z0-9-]{0,99}$/;
const blocked=()=>new Error('Cronograma sin verificar.');
export function createQaMaintenanceReader(client,{url,hostname,flag,getUser}={}){
 if(url!==QA_URL||hostname!==QA_HOST||flag!=='true'||typeof getUser!=='function')return null;
 return {
  async readCutoff(projectId,{signal}={}){
   const user=getUser()?.id;
   if(!user||!qualified.test(projectId||''))throw blocked();
   signal?.throwIfAborted();
   const query=client.from('qa_maintenance_snapshot').select('project_id,captured_at').eq('project_id',projectId);
   const result=await (signal&&typeof query.abortSignal==='function'?query.abortSignal(signal):query).maybeSingle();
   signal?.throwIfAborted();
   const row=result?.data;
   const stamp=Date.parse(row?.captured_at);
   if(getUser()?.id!==user||result?.error||row?.project_id!==projectId||!Number.isFinite(stamp)||stamp>Date.now()+60_000)throw blocked();
   return Object.freeze({projectId,capturedAt:new Date(stamp).toISOString()});
  },
  async read(projectId,{signal}={}){
   const user=getUser()?.id;
   if(!user||!qualified.test(projectId||''))throw blocked();
   signal?.throwIfAborted();
   const query=client.from('qa_maintenance_snapshot').select('project_id,captured_at,dataset').eq('project_id',projectId);
   const result=await (signal&&typeof query.abortSignal==='function'?query.abortSignal(signal):query).maybeSingle();
   signal?.throwIfAborted();
   const row=result?.data;
   const stamp=Date.parse(row?.captured_at);
   if(getUser()?.id!==user||result?.error||row?.project_id!==projectId||row?.dataset?.projectId!==projectId||
      !Number.isFinite(stamp)||stamp>Date.now()+60_000)throw blocked();
   return {...row.dataset,capturedAt:new Date(stamp).toISOString()};
  }
 };
}
