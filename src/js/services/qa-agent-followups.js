// Recommendations only: no persistence, impersonation, external calls or writes.
const followup = Object.freeze({
  acceso: Object.freeze({role:'Administración',task:'Verificar acceso y doble factor'}),
  operaciones: Object.freeze({role:'Coordinación',task:'Revisar novedades y responsables',page:'tickets',button:'Abrir Bitácora'}),
  pqrs: Object.freeze({role:'Coordinación',task:'Revisar solicitudes PQRS',page:'pqrs',button:'Abrir PQRS'}),
  cronograma: Object.freeze({role:'Administración',task:'Revisar el corte disponible',page:'maintenance-agenda',button:'Abrir Cronograma'}),
  equipo: Object.freeze({role:'Administración corporativa',task:'Revisar directorio autorizado',page:'corporate-staff',button:'Abrir equipo corporativo'}),
  modulos: Object.freeze({role:'Administración',task:'Revisar módulos permitidos',page:'access-audit',button:'Abrir usuarios y permisos'}),
  miss: Object.freeze({role:'Soporte técnico',task:'Revisar Miss ADPHOR'}),
  motor: Object.freeze({role:'Soporte técnico',task:'Completar la validación antes de activar'})
});

export function planQaAgentFollowups(steps, {role,corporateAdmin=false,availablePages=[]}={}) {
  if(!['admin','coordinator'].includes(role)||!Array.isArray(steps))return [];
  const pages=new Set(Array.isArray(availablePages)?availablePages:[]);
  const byAgent=new Map();
  for(const step of steps){
    if(!step||!Object.hasOwn(followup,step.id)||!['attention','blocked'].includes(step.status))continue;
    const existing=byAgent.get(step.id);
    if(!existing||step.status==='blocked')byAgent.set(step.id,step.status);
  }
  const verified=steps.filter(s=>s?.id==='acceso');
  const allowActions=verified.length===1&&verified[0].status==='ok';
  return [...byAgent].map(([id,status])=>{
    const item=followup[id];
    const corporateRoute=id==='equipo'||id==='modulos';
    const canNavigate=allowActions&&item.page&&pages.has(item.page)&&(!corporateRoute||(role==='admin'&&corporateAdmin===true));
    return Object.freeze({id,status,role:item.role,task:item.task,...(canNavigate?{page:item.page,button:item.button}:{})});
  });
}
