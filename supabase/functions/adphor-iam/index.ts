import {createClient} from 'npm:@supabase/supabase-js@2.118.0';
import {createIamEdgeAdapter} from './iam-edge-adapter.js';

// Solo este proyecto Supabase QA; las credenciales de servicio se leen del entorno privado.
const handler=createIamEdgeAdapter(createClient);
const executionId=Deno.env.get('SB_EXECUTION_ID');
const hasExecutionId=executionId?.length===36 &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(executionId);
Deno.serve((request)=>{
  if(request.method==='GET' && hasExecutionId){
    const {pathname}=new URL(request.url);
    // Unknown paths can contain caller data. Only emit known IAM paths.
    console.info(JSON.stringify({
      pathname:pathname==='/adphor-iam'||pathname==='/functions/v1/adphor-iam'?pathname:null,
      execution_id:executionId
    }));
  }
  return handler(request,{
    QA_REF:Deno.env.get('SUPABASE_PROJECT_REF') || 'qfctnnnnltghepwujpdm',
    SUPABASE_SERVICE_ROLE_KEY:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  });
});
