// A local pointer never grants access. Always revalidate the case through the QA repository.
const segment=/^[a-z0-9_-]{1,120}$/i;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ttl=24*60*60*1000;

export function pqrsResumeStore({storage,actorId,projectId,clock=Date.now}={}){
  const key=segment.test(actorId||'')&&segment.test(projectId||'')
    ? `adphor.qa.pqrs.resume.v1:${actorId}:${projectId}` : null;
  const clear=()=>{if(key)try{storage?.removeItem(key);}catch{/* local storage is optional */}};
  return {
    read(){
      if(!key)return null;
      try{
        const serialized=storage?.getItem(key);
        if(!serialized)return null;
        if(serialized.length>160){clear();return null;}
        const value=JSON.parse(serialized);
        const now=clock();
        if(typeof value?.caseId==='string'&&uuid.test(value.caseId)&&Number.isSafeInteger(value.at)&&
          Number.isSafeInteger(now)&&value.at<=now&&value.at>now-ttl)return value.caseId;
        clear();
      }catch{clear();}
      return null;
    },
    save(caseId){
      if(!key||!uuid.test(caseId||''))return false;
      try{
        if(!storage)return false;
        storage.setItem(key,JSON.stringify({caseId,at:clock()}));
        return true;
      }catch{return false;}
    },
    clear,
  };
}

export function verifiedPqrsToResume(row,{caseId,actorId,projectId}){
  return !!row&&row.id===caseId&&row.project_id===projectId&&row.created_by===actorId&&
    ['open','assigned','in_progress','resolved'].includes(row.status);
}
