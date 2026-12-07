import {mountAccessManagement} from './ui-access-management.js';
import {mountVerifiedAgenda} from './ui-verified-agenda.js';
import {mountQaTaskCatalog} from './ui-task-catalog.js';
import {createQaIdleGuard,expiredStoredSession} from './services/qa-idle-session.js';
import {renderEasyCaseForm} from './ui-easy-case-form.js';
import {locateFormError} from './services/easy-form-options.js';
import {renderOperationalAgenda} from './ui-operational-agenda.js';
import {renderSprintBoard} from './ui-sprint-board.js';
import {mountVisitPreparation} from './ui-visit-preparation.js';
import {renderMfaScreen} from './ui-mfa.js';
import {mountStaffDirectory} from './ui-staff-directory.js';
import {mountCorporateStaff} from './ui-corporate-staff.js';
import {mountQaPasswordRecovery} from './ui-password-recovery.js';
import {mountQaAccountAvatar} from './ui-qa-user-avatar.js';
import {createClient} from '@supabase/supabase-js';
import {loginAvatarMarkup} from './services/branding.js';
import {ADPHOR_DEPLOY_LABEL} from './services/deployment-version.js';
import {mountMissAdphorChat} from './ui-miss-adphor-chat.js';
import {missTaskPlan} from './services/miss-task-actions.js';
import {mountMissAdphorWelcome,shouldOfferMissWelcome} from './ui-miss-adphor-welcome.js';
import {MISS_ADPHOR_GUIDANCE} from './services/miss-adphor-guidance.js';
import {listDemoMeetings} from './services/demo-calendar.js';
import { createDemoPortoRepository, assessDemoMeeting } from './services/demo-porto.js';
import { mountProjectSelector, chooseProject, projectPreference } from './ui-project-selector.js';
import { mountMeetingAssessment } from './ui-meeting-assessment.js';
import { mountPqrs } from './ui-pqrs.js';
import { mountPqrsSourceStatus } from './ui-pqrs-source-status.js';
import { mountUnifiedPqrs } from './ui-pqrs-unified.js';
import { mountClientSourceReview } from './ui-client-source-review.js';
import { portoEnabled } from './services/porto.js';
import { monthlyReportView, monthlyCsvRows } from './ui-reports.js';
import { mountAgentHistory } from './ui-agent-history.js';
import {mountMissQaWeekly} from './ui-miss-qa-weekly.js';
import {mountQaDiagnosticAgents} from './ui-qa-agent-diagnostics.js';
import { mountTenantConsultation } from './ui-tenant-consultation.js';
import '@fortawesome/fontawesome-free/css/all.min.css';
import '../css/styles.css';
import '../css/qa-user-avatar.css';
import '../css/client-source-review.css';
import '../css/premium.css';
import '../css/miss-adphor-welcome.css';
import '../css/board-governance.css';
import '../css/visits.css';
import '../css/corporate-staff.css';
import '../css/operational-agenda.css';
import '../css/sprint-board.css';
import '../css/task-catalog.css';
import '../css/easy-forms.css';
import '../css/miss-qa-weekly.css';
import '../css/qa-agent-diagnostics.css';
import {mountPropertyCatalog, operationalChart} from './ui-premium.js';
import {mountUnifiedHub} from './ui-unified-hub.js';
import { STATES, PRIORITIES, ROLES, today, metrics, overdue, filterTickets, isManager, canWrite, allowedActions, validateInput, validateFiles, ACTION_LABELS } from './core/workflow.js';
import { createDemoRepository, DEMO_USERS } from './services/demo.js';
import { createCloudRepository } from './services/supabase.js';
import {applicationRepositoryMode} from './services/qa-auth-policy.js';
import {delegateAdminLabel,verifyGeneralAdmin,corporatePageAllowed,corporateAccessNotice} from './services/delegate-scope.js';
import {readWithinDeadline,qaMeetingReadFeedback} from './services/qa-readonly-deadline.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const incompleteConfig = Boolean(url) !== Boolean(key);
// Protected QA can inspect real historical data on a separate read-only page without allowing main-app writes.
const qaReadonly = import.meta.env.VITE_ADPHOR_QA_READONLY === 'true';
const repositoryMode=applicationRepositoryMode({url,key,readonly:qaReadonly,hostname:globalThis.location?.hostname});
const invalidConfig=incompleteConfig || repositoryMode==='blocked';
const repo = repositoryMode==='cloud' ? createCloudRepository(url,key) : repositoryMode==='demo' ? createDemoRepository() : {mode:'blocked'};
const demoPorto = repo.mode === 'demo' ? createDemoPortoRepository() : null;
const portoVisible = () => repo.mode === 'demo' || portoEnabled(url,import.meta.env.VITE_PORTO_QA_ENABLED,import.meta.env.VITE_PORTO_STAGING_REF);
const $ = id => document.getElementById(id);
const root = $('root');
const dialog = $('case-dialog');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = name => `<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;
const fmt = date => date && !Number.isNaN(new Date(date).getTime()) ? new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' }).format(new Date(date.length === 10 ? `${date}T12:00:00-05:00` : date)) : '—';
const stamp = date => new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' }).format(new Date(date));
let agendaReturnPage='dashboard';
const state = { user: null, projects: [], members: [], tickets: [], projectId: '', page: 'dashboard', view: 'board', filters: {}, reportMonth: '', lastSync: null, corporateAdmin: false, iamStatus: 'not-checked', sprintOffset: 0, sprintScope: 'mine' };
let disposeQaAccountAvatar=()=>{};
let busy = false;
let monthlyResult = null;
let monthlyKey = '';
// Only a fully authenticated QA session starts this clock. Demo/unauthenticated
// pages are unaffected, and every authenticated navigation keeps its timestamp.
const idleSession=createQaIdleGuard({
  storage:localStorage,
  onExpire:()=>{
    if(!state.user)return;
    state.user=null;state.corporateAdmin=false;state.projects=[];state.members=[];
    state.tickets=[];state.projectId='';monthlyResult=null;monthlyKey='';
    if(dialog.open)dialog.close();
    loginScreen();
    const note=$('login-error');
    if(note)note.textContent='Por seguridad, tu sesión terminó tras 10 minutos sin actividad. Ingresa nuevamente.';
    void repo.logout().catch(()=>{/* A persisted expired marker prevents automatic re-entry. */});
  }
});
for(const name of ['pointerdown','keydown','input','touchstart']){
  document.addEventListener(name,()=>{if(repo.mode==='cloud')idleSession.activity();},{passive:true});
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)idleSession.check();});
window.addEventListener('focus',()=>idleSession.check());

const currentReportKey = () => `${state.projectId}:${state.reportMonth}`;

let toastTimer;
let modalReturnFocus;
const project = () => state.projects.find(p => p.id === state.projectId);
const team = () => state.members.filter(m => m.project_id === state.projectId);
const role = () => team().find(m => m.user_id === state.user?.id)?.role || 'viewer';
const rows = () => state.tickets.filter(t => t.project_id === state.projectId);
const person = id => state.members.find(m => m.user_id === id)?.name || 'Sin asignar';
const initials = name => name.split(' ').slice(0, 2).map(s => s[0]).join('').toUpperCase();
const option = (value, label, selected) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
const badge = t => `<span class="badge status-${STATES.indexOf(t.status)}">${esc(t.status)}</span>`;
const priority = t => `<span class="priority p-${PRIORITIES.indexOf(t.priority)}">${icon('flag')} ${esc(t.priority)}</span>`;
function toast(message) { $('toast').textContent = message; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 6500); }
function reportError(error) { toast(error.message || 'No se pudo completar la operación.'); }
function loginScreen({skipCover=false}={}) {
  disposeQaAccountAvatar();disposeQaAccountAvatar=()=>{};
  const corporateAvatar=import.meta.env.VITE_ADPHOR_AVATAR_PATH || '/assets/branding/miss-adphor-qa-integral-bordado-oficial.webp';
  const welcomeCoverEnabled=shouldOfferMissWelcome({
    enabled:import.meta.env.VITE_MISS_ADPHOR_WELCOME_ENABLED!=='false',
    hostname:globalThis.location?.hostname
  });

  root.innerHTML = `<main id="main" class="login-shell${welcomeCoverEnabled ? ' miss-welcome-cover' : ''}"><section class="login-story"><div class="brand">${icon('building')} ADPHOR<span>S.A.S.</span></div><div><p class="eyebrow">LÍDERES EN GESTIÓN DE PROPIEDAD HORIZONTAL</p><div class="client-avatar-frame" role="group" aria-label="Asistente visual Miss ADPHOR">${loginAvatarMarkup(corporateAvatar)}<strong>Miss ADPHOR</strong><p class="miss-adphor-bubble" id="miss-adphor-bubble" role="status" aria-live="polite">${MISS_ADPHOR_GUIDANCE.idle}</p><button type="button" class="miss-adphor-hello" id="miss-adphor-hello" aria-expanded="false" aria-controls="miss-login-assistant">Conversar con Miss ADPHOR ${icon("comments")}</button><section id="miss-login-assistant" hidden aria-label="Orientación de acceso"><p class="muted">Orientación local de acceso. Para consultar casos o el enjambre debes iniciar sesión y verificar tu identidad.</p><form id="miss-login-form"><label for="miss-login-question">Tu pregunta</label><input id="miss-login-question" maxlength="200" placeholder="Ej. ¿Cómo consulto una PQRS?" required><button type="submit" class="btn secondary">Preguntar</button></form><p id="miss-login-answer" role="status" aria-live="polite"></p><div class="miss-chat-quick"><button type="button" data-login-help="pqrs">PQRS</button><button type="button" data-login-help="reuniones">Reuniones</button><button type="button" data-login-help="enjambre">Enjambre IA</button></div></section></div><h1>Portal Team<br>ADPHOR</h1><p>La operación, las decisiones y tu equipo.<br>Conectados en un solo lugar.</p><div class="login-steps"><span>01 · Conectar</span><span>02 · Gestionar</span><span>03 · Mejorar</span></div></div><small>Gestión operativa · Copropiedades y áreas de trabajo</small><small class="adphor-version" data-build-version aria-label="Versión del despliegue">${ADPHOR_DEPLOY_LABEL}</small></section><section class="login-form-wrap"><form id="login-form" class="adphor-simple-form"><span class="app-mark">${icon('building-shield')}</span><p class="eyebrow">BIENVENIDO A ADPHOR</p><h2>${welcomeCoverEnabled ? 'Acceso a ADPHOR' : 'Bienvenido al Portal Team ADPHOR'}</h2><p class="muted">${repo.mode === 'demo' ? 'Explora el flujo completo con un perfil de prueba.' : 'Ingresa con la cuenta asignada por tu administrador.'}</p>${invalidConfig ? '<p class="notice danger">Acceso bloqueado por configuración: QA requiere Supabase QA real y no permite sustituirlo por datos de demostración. Solicita revisar las variables del despliegue.</p>' : repo.mode === 'demo' ? `<div class="notice"><strong>Demostración local</strong><br>Los datos se guardan solo en este navegador. Usa información y fotografías de prueba.</div><label>Perfil de demostración<select name="profile">${DEMO_USERS.map(u => option(u.id, `${u.name} · ${ROLES[u.role]}`, '')).join('')}</select></label>` : '<label>Correo o usuario<input name="email" type="text" autocomplete="username" required></label><label>Contraseña<input id="login-password" name="password" type="password" autocomplete="current-password" required></label><button id="toggle-login-password" class="text-btn" type="button" aria-controls="login-password" aria-pressed="false">Mostrar contraseña</button>'}<p id="login-error" role="alert" class="error"></p><button class="btn primary full" ${invalidConfig ? 'disabled' : ''}>${repo.mode === 'demo' ? 'Explorar demostración' : 'Ingresar'} ${icon('arrow-right')}</button>${repo.mode === 'cloud' && !invalidConfig ? '<button id="request-password-recovery" class="text-btn" type="button">¿Olvidaste tu contraseña?</button><p id="password-recovery-status" role="status" aria-live="polite"></p>' : ''}<p class="login-foot">${repo.mode === 'demo' ? 'Puedes cambiar de perfil cerrando la sesión.' : '¿Necesitas una cuenta? Contacta al administrador de tu copropiedad.'}</p></form></section></main>`;
  if(welcomeCoverEnabled)mountMissAdphorWelcome(root,{initialView:skipCover?'login':'cover'});
  $('request-password-recovery')?.addEventListener('click', async () => {
    const email = root.querySelector('#login-form [name="email"]')?.value.trim();
    const status = $('password-recovery-status');
    const button = $('request-password-recovery');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      status.textContent = 'Escribe primero tu correo corporativo en el campo de acceso.';
      return;
    }
    button.disabled = true;
    status.textContent = 'Procesando solicitud…';
    try {
      const client = createClient(url, key, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
      const {error} = await client.auth.resetPasswordForEmail(email, {
        redirectTo: 'https://qa-integral-claude-reviewed.adphor-platform.pages.dev/'
      });
      if (error) throw error;
      status.textContent = 'Si la cuenta está habilitada, recibirás instrucciones en tu correo. Revisa también spam.';
    } catch {
      status.textContent = 'No fue posible procesar la solicitud. Intenta más tarde o contacta al administrador.';
    } finally { button.disabled = false; }
  });
  $('toggle-login-password')?.addEventListener('click', () => {
    const input = $('login-password');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    $('toggle-login-password').textContent = show ? 'Ocultar contraseña' : 'Mostrar contraseña';
    $('toggle-login-password').setAttribute('aria-pressed', String(show));
  });
  const helpPanel=$('miss-login-assistant');
  $('miss-adphor-hello')?.addEventListener('click',()=>{
    helpPanel.hidden=!helpPanel.hidden;
    $('miss-adphor-hello').setAttribute('aria-expanded',String(!helpPanel.hidden));
    $('miss-adphor-bubble').textContent=MISS_ADPHOR_GUIDANCE.wave;
    if(!helpPanel.hidden)$('miss-login-question')?.focus();
  });
  const explainLogin=(question)=>{
    const q=String(question||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const answer=/pqrs|peticion|queja|reclamo/.test(q)
      ? 'Después de ingresar, abre PQRS para consultar las opciones autorizadas. El envío y los adjuntos dependen de los servicios habilitados; no confirmo radicaciones desde este chat.'
      : /reunion|agenda|calendario/.test(q)
      ? 'Después de iniciar sesión, abre Reuniones. La confirmación en Google Calendar debe verificarse en el servicio autorizado.'
      : /enjambre|agente|inteligencia|ia|modelo/.test(q)
      ? 'El enjambre ML, DL y PLN ayuda a analizar casos y preparar borradores. Solo personal autorizado puede revisar sus ejecuciones; ninguna decisión se aprueba ni se envía automáticamente.'
      : /clave|contrasena|acceso|login|mfa|codigo/.test(q)
      ? 'Ingresa con tu cuenta asignada y completa la verificación MFA cuando se solicite. No compartas contraseñas ni códigos en el asistente.'
      : 'Puedo orientarte sobre PQRS, Reuniones, el enjambre IA y el acceso. Para datos de tu copropiedad, inicia sesión con tu cuenta autorizada.';
    $('miss-login-answer').textContent=answer;
  };
  $('miss-login-form')?.addEventListener('submit',event=>{event.preventDefault();explainLogin($('miss-login-question').value);});
  root.querySelectorAll('[data-login-help]').forEach(button=>button.addEventListener('click',()=>explainLogin(button.dataset.loginHelp)));

}
function mfaScreen(enrollmentRequired=false,enrollment=null){renderMfaScreen(root,enrollmentRequired,enrollment);}
async function refresh() {
  state.corporateAdmin = false;
  state.iamStatus = 'not-checked';
  const data = await repo.load();
  Object.assign(state, data);
  // Only the server-side AAL2 IAM gate can attest general administration.
  state.corporateAdmin = await verifyGeneralAdmin(repo.iam, {
    eligible: repo.mode === 'cloud' && state.members.some(m => m.user_id === state.user?.id && m.role === 'admin'),
    reportStatus:status=>{state.iamStatus=status;}
  });
  state.projectId = chooseProject(state.projects, state.projectId || projectPreference(sessionStorage,state.user?.id));
  projectPreference(sessionStorage,state.user?.id,state.projectId);
  state.lastSync = new Date();
}
function selectWorkspaceProject(id) {
  if (!state.projects.some(project=>project.id===id)) return;
  state.projectId=id; state.filters={}; state.sprintOffset=0; state.sprintScope='mine'; monthlyResult=null; monthlyKey='';
  projectPreference(sessionStorage,state.user?.id,id); shell();
}
function shell() {
  if(repo.mode==='cloud'&&state.user&&!idleSession.start(state.user.id))return;
  const nav = [['dashboard','chart-simple','Resumen'],['unified','grip','Centro integrado'],['properties','building','Copropiedades'],['tickets','clipboard-list','Bitácora'],['recorridos','route','Recorridos'],['mine','list-check','Mis tareas'],['areas','layer-group','Áreas'],['reports','file-lines','Informes'],['agent-history','clock-rotate-left','Historial del enjambre']];
  // Meeting assessment is read-only in cloud mode; expose it without enabling Porto transactions.
  nav.splice(1,0,['meetings','calendar','Reuniones'],['agenda','calendar-days','Agenda'],['visits','route','Visitas'],['pqrs','inbox','PQRS']);
  if(repo.staffDirectoryEnabled)nav.splice(3,0,['staff','users','Equipo administrativo'],['corporate-staff','people-group','Equipo corporativo']);
  if (repo.mode === 'cloud' && role()==='admin' && state.corporateAdmin) nav.push(['qa-source','users','Auditoría histórica']);
  if (repo.mode === 'cloud' && role()==='admin' && state.corporateAdmin) nav.push(['access-audit','user-shield','Usuarios y permisos']);
  if (import.meta.env.VITE_QA_CONSULTATION_ENABLED === 'true') nav.push(['consultation','database','Consulta de datos']);
  disposeQaAccountAvatar();disposeQaAccountAvatar=()=>{};
  root.innerHTML = `<div class="app-shell"><aside class="sidebar"><a class="brand" href="#" data-page="dashboard">${icon('building')} ADPHOR<span>S.A.S.</span></a><p class="sidebar-caption">CENTRO DE OPERACIONES</p><nav aria-label="Navegación principal">${nav.map(([id, i, label]) => `<button aria-label="${label}" data-page="${id}" ${state.page === id ? 'aria-current="page"' : ''}>${icon(i)}<span>${label}</span>${id === 'mine' ? `<span class="nav-count">${rows().filter(t => t.assignee === state.user.id && t.status !== 'Cerrada').length}</span>` : ''}</button>`).join('')}</nav><div class="sidebar-bottom"><div class="status-dot"></div><span>${repo.mode === 'demo' || project()?.id === 'demo-01' ? 'Entorno de prueba · origen histórico disponible' : 'Datos compartidos'}</span><small>Gestión con trazabilidad</small><small class="adphor-version" data-build-version aria-label="Versión del despliegue">${ADPHOR_DEPLOY_LABEL}</small></div></aside><div class="workspace"><header class="topbar"><div class="project-control" id="project-control"></div><div class="topbar-actions"><button class="icon-btn" data-action="refresh" aria-label="Actualizar datos" title="Actualizar datos">${icon('rotate')}</button><div class="user-chip"><span class="avatar">${esc(initials(state.user.name))}</span><div><strong>${esc(state.user.name)}</strong><small>${role()==='admin' ? delegateAdminLabel(state.corporateAdmin) : ROLES[role()]}</small></div></div><button class="icon-btn" data-action="logout" aria-label="Cerrar sesión" title="Cerrar sesión">${icon('arrow-right-from-bracket')}</button></div></header>${repo.mode === 'demo' ? '<div class="demo-banner">Modo demostración · Datos guardados en este navegador · Usa información de prueba</div>' : (project()?.is_demo || project()?.id === 'demo-01') ? '<div class="demo-banner">Entorno de demostración · Nombres reales de copropiedades · Casos, áreas y responsables de ejemplo. Los registros no corresponden a la operación real.</div>' : ''}<main id="main" tabindex="-1"><div id="page-content"></div></main><footer>ADPHOR · Seguimiento de mantenimiento <span>Última lectura: ${state.lastSync?.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) || '—'}</span></footer></div></div><div id="miss-adphor-chat-root"></div>`;
  disposeQaAccountAvatar=mountQaAccountAvatar(root.querySelector('.topbar .user-chip'),{
    store:repo.accountAvatar,userId:state.user?.id
  });
  mountProjectSelector($('project-control'), {projects:state.projects, selected:state.projectId, onChange(id) {
    selectWorkspaceProject(id);
  }});
  renderPage();
  mountMissAdphorChat($('miss-adphor-chat-root'),{
    context:()=>({
      project:project(),projectId:state.projectId,tickets:state.tickets,
      userId:state.user?.id,role:role(),mode:repo.mode,
      page:state.page,availablePages:nav.map(([id])=>id)
    }),
    loadMeetings:repo.mode==='cloud' && typeof repo.listVerifiedQaMeetings==='function'
      ? id=>repo.listVerifiedQaMeetings(id) : undefined,
    loadPqrs:repo.mode==='cloud' && repo.porto ? id=>repo.porto.listAttention(id) : undefined,
    loadVisits:repo.mode==='cloud' && typeof repo.visits?.list==='function'
      ? id=>repo.visits.list(id) : undefined,
    loadCalendarBusy:repo.mode==='cloud' && repo.calendarAvailabilityConfigured &&
      typeof repo.meetingAvailability==='function'
      ? (id,start,end)=>repo.meetingAvailability(id,start,end) : undefined,
    onNavigate(page,task,draft){
      if(!nav.some(([id])=>id===page))return;
      const routes={pqrs:'pqrs',visit:'visits',incident:'recorridos',
        meeting:'meetings',weekly:'reports'};
      if(task){
        if(routes[task]!==page)return;
        const authorized=missTaskPlan({
          mode:repo.mode,userId:state.user?.id,projectId:state.projectId,
          project:project(),role:role(),availablePages:nav.map(([id])=>id)
        },task);
        if(!authorized.ok)return;
      }
      state.page=page;state.filters={};shell();
      // Navigation is user-initiated. No submission, booking or approval.
      const content=$('page-content');
      if(task==='incident'){
        const button=content?.querySelector('button[data-action="new"]');
        if(button && canWrite(role()))button.click();
      }else if(task==='pqrs'){
        const field=content?.querySelector('#pqrs-create-form [name="subject"]');
        const desc=content?.querySelector('#pqrs-create-form [name="description"]');
        if(field && desc && draft?.projectId===state.projectId &&
           draft?.userId===state.user?.id && draft?.role===role() &&
           typeof draft.subject==='string' && typeof draft.description==='string'){
          field.value=draft.subject.slice(0,120);
          desc.value=draft.description.slice(0,240);
          field.dispatchEvent(new Event('input',{bubbles:true}));
          desc.dispatchEvent(new Event('input',{bubbles:true}));
        }
        field?.scrollIntoView?.({block:'nearest'});
        (field||$('main'))?.focus?.();
      }else{
        const focusTargets={visit:'.visit-editor [name="kind"]',
          meeting:'.meeting-page input, .meeting-page select',
          weekly:'.miss-qa-weekly button, .miss-qa-weekly [name]'};
        const field=focusTargets[task]?content?.querySelector(focusTargets[task]):null;
        field?.scrollIntoView?.({block:'nearest'});
        (field||$('main'))?.focus?.();
      }
    }
  });
}
function heading(title, subtitle, actions = '') { return `<div class="page-heading"><div><p class="eyebrow">${esc(project()?.name || 'ADPHOR')}</p><h1>${title}</h1><p class="muted">${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`; }
function newButton() { return canWrite(role()) ? `<button class="btn primary" data-action="new">${icon('plus')} Registrar novedad</button>` : ''; }
function empty(message, action = '') { return `<div class="empty">${icon('clipboard-check')}<h3>${message}</h3><p>Los registros de esta copropiedad aparecerán aquí.</p>${action}</div>`; }
function stats(list) {
  const m = metrics(list);
  return `<div class="stats">${[['pending','clock','Pendientes',m.pending,'Por atender o verificar'],['overdue','calendar-xmark','Fuera de plazo',m.overdue,'Requieren seguimiento'],['review','clipboard-check','Por verificar',m.review,'Esperando validación'],['closed','circle-check','Cerradas',m.closed,list.length ? `${m.rate}% de ${m.total} registros` : 'Sin registros']].map(([key, i, label, value, help]) => `<button class="stat" data-stat="${key}"><div><span>${label}</span>${icon(i)}</div><strong>${value}</strong><small>${help}</small></button>`).join('')}</div>`;
}
function card(t) {
  return `<button class="ticket-card" data-ticket="${esc(t.id)}"><div class="card-top">${priority(t)}<span class="ticket-id">${esc(t.id.slice(0,8))}</span></div><h3>${esc(t.title)}</h3><p class="card-area">${esc(t.area)}</p><p class="card-location">${icon('location-dot')} ${esc(t.location)}</p><div class="card-bottom"><span class="mini-user" title="${esc(person(t.assignee))}"><span class="avatar small">${esc(initials(person(t.assignee)))}</span>${esc(person(t.assignee).split(' ')[0])}</span><span class="due ${overdue(t) ? 'late' : ''}">${icon('calendar-day')} ${fmt(t.due_date)}</span></div></button>`;
}
function operationalAgenda(compact=false) { return renderOperationalAgenda(state.tickets,{members:team(),projectId:state.projectId,userId:state.user.id,role:role(),scope:!compact&&isManager(role())?state.sprintScope:'mine',compact}); }
function sprintBoard() { return renderSprintBoard(state.tickets,{projectId:state.projectId,userId:state.user.id,role:role(),offset:state.sprintOffset,scope:isManager(role())?state.sprintScope:'mine'}); }
function dashboard() {
  const list = rows();
  const urgent = list.filter(t => overdue(t) || (t.priority === 'Urgente' && t.status !== 'Cerrada')).sort((a,b) => a.due_date.localeCompare(b.due_date));
  return heading('Todo tu mantenimiento, en un lugar.', 'Tu centro de operaciones. Prioridades claras para tomar mejores decisiones.', newButton()) + `<div class="dashboard-intro"><div><p class="eyebrow">PANORAMA DE TU COPROPIEDAD</p><h2>${esc(project().name)}</h2><p>${repo.mode==='demo'?'Indicadores demostrativos · Información local de prueba':'Indicadores de la bitácora autorizada · Última lectura disponible'}</p></div><div class="quick-links"><button class="btn secondary" data-page="unified">Centro integrado</button><button class="btn secondary" data-page="properties">${state.projects.length} copropiedades autorizadas</button><button class="btn secondary" data-page="reports">Ver informe ${icon('arrow-right')}</button></div></div>` + stats(list) + operationalAgenda(true) + `<div class="module-grid">${([['pqrs','inbox','Atención a la comunidad','Radica y consulta solicitudes con seguimiento']]).concat([['meetings','calendar','Reuniones y acompañamientos','Consulta verificada y preparación de solicitudes']]).concat([['agent-history','wand-magic-sparkles','Centro de inteligencia','Borradores sujetos a revisión humana']]).map(([id,i,title,sub])=>`<button class="module-card" data-page="${id}">${icon(i)}<span><strong>${title}</strong><small>${sub}</small></span></button>`).join('')}</div>` + `<div class="dashboard-grid"><section class="panel"><div class="section-heading"><div><h2>Necesitan tu atención</h2><p>Casos urgentes o fuera del plazo acordado.</p></div><span class="counter">${urgent.length}</span></div>${urgent.length ? `<div class="attention-list">${urgent.slice(0,5).map(t => `<button data-ticket="${esc(t.id)}"><span class="attention-icon">${icon('triangle-exclamation')}</span><span><strong>${esc(t.title)}</strong><small>${esc(person(t.assignee))} · ${fmt(t.due_date)}</small></span>${badge(t)}${icon('chevron-right')}</button>`).join('')}</div>` : '<div class="calm"><span>✓</span><h3>Sin alertas urgentes</h3><p>No hay novedades urgentes ni vencidas en esta copropiedad. Otras tareas pueden seguir pendientes.</p></div>'}</section><section class="panel progress-panel"><p class="eyebrow">TRAZABILIDAD OPERATIVA</p><h2>Distribución de la operación</h2>${operationalChart(list)}<p class="muted">Cada cierre requiere la verificación de un coordinador.</p></section></div><section class="panel"><div class="section-heading"><div><h2>Últimas novedades</h2><p>El pulso de ${esc(project().name)}.</p></div><button class="text-btn" data-page="tickets">Ver bitácora ${icon('arrow-right')}</button></div>${list.length ? `<div class="recent-grid">${list.slice(0,3).map(card).join('')}</div>` : empty('Aún no hay novedades', newButton())}</section>`;
}
function filters() {
  const f = state.filters;
  return `<div class="filters"><label class="search-field">${icon('magnifying-glass')}<input id="search" aria-label="Buscar novedades" placeholder="Buscar por título, ubicación o ID…" value="${esc(f.search || '')}"></label><label><span class="sr-only">Área</span><select id="filter-area">${option('','Todas las áreas',f.area)}${project().areas.map(a => option(a,a,f.area)).join('')}</select></label><label><span class="sr-only">Estado</span><select id="filter-status">${option('','Todos los estados',f.status)}${STATES.map(s => option(s,s,f.status)).join('')}</select></label><label><span class="sr-only">Prioridad</span><select id="filter-priority">${option('','Todas las prioridades',f.priority)}${PRIORITIES.map(p => option(p,p,f.priority)).join('')}</select></label><button class="text-btn" data-action="clear">Limpiar</button></div>${f.overdue ? '<p class="filter-note">Mostrando únicamente casos fuera de plazo.</p>' : ''}`;
}
function ticketResults() {
  const filtered = filterTickets(rows(), { ...state.filters, mine: state.page === 'mine' }, state.user.id);
  const count = `<p class="result-count">${filtered.length} ${filtered.length === 1 ? 'novedad' : 'novedades'} · ${state.page === 'mine' ? 'Asignadas a ti' : 'Copropiedad seleccionada'}</p>`;
  if (!filtered.length) return count + empty('No hay novedades que coincidan', '<button class="btn secondary" data-action="clear">Limpiar filtros</button>');
  if (state.view === 'list') return count + `<div tabindex="0" role="region" aria-label="Tabla de novedades" class="table-wrap panel"><table><thead><tr><th>Novedad</th><th>Responsable</th><th>Prioridad</th><th>Estado</th><th>Plazo</th></tr></thead><tbody>${filtered.map(t => `<tr><td><button class="table-title" data-ticket="${esc(t.id)}">${esc(t.title)}</button><small>${esc(t.area)}</small></td><td>${esc(person(t.assignee))}</td><td>${priority(t)}</td><td>${badge(t)}</td><td class="${overdue(t) ? 'late' : ''}">${fmt(t.due_date)}</td></tr>`).join('')}</tbody></table></div>`;
  return count + `<div class="kanban">${STATES.map((s,i) => { const items = filtered.filter(t => t.status === s); return `<section class="kanban-column"><h2><span class="state-dot dot-${i}"></span>${s}<span>${items.length}</span></h2><div class="kanban-cards">${items.map(card).join('') || '<p class="column-empty">Sin novedades</p>'}</div></section>`; }).join('')}</div>`;
}
function ticketsPage() { return heading(state.page === 'mine' ? 'Mis tareas' : 'Bitácora de mantenimiento', state.page === 'mine' ? 'Tu trabajo asignado, sus plazos y próximos pasos.' : 'Cada caso con responsable, evidencia y seguimiento.', newButton() + (state.page === 'mine' && repo.qaTaskCatalogEnabled && isManager(role()) ? '<button type="button" class="btn secondary" data-page="task-catalog">Propuestas recurrentes</button>' : '')) + (state.page === 'mine' ? operationalAgenda(false) + sprintBoard() : '') + `<section class="qa-guided-workflow" aria-label="Cómo funciona una novedad"><h2>De la novedad a la solución</h2><p>Un proceso claro, con responsable y evidencia en cada etapa.</p><ol><li><strong>1. Registra</strong><span>Describe el problema y añade una fotografía.</span></li><li><strong>2. Asigna</strong><span>Selecciona el área y el responsable.</span></li><li><strong>3. Haz seguimiento</strong><span>Consulta plazos, comentarios y evidencias.</span></li><li><strong>4. Verifica</strong><span>El coordinador confirma y cierra el caso.</span></li></ol></section><div class="toolbar"><p>Selecciona una novedad para ver su detalle y avanzar.</p><div class="segmented"><button data-view="board" aria-pressed="${state.view === 'board'}">${icon('table-columns')} Tablero</button><button data-view="list" aria-pressed="${state.view === 'list'}">${icon('list')} Lista</button></div></div>` + filters() + `<div id="ticket-results">${ticketResults()}</div>`; }
function areasPage() { return heading('Áreas de trabajo', 'Prioriza el mantenimiento según los pendientes de cada área.') + `<div class="areas-grid">${project().areas.map((area,i) => { const m = metrics(rows().filter(t => t.area === area)); return `<button class="area-card" data-area="${esc(area)}"><span class="area-number">${String(i+1).padStart(2,'0')}</span><h2>${esc(area)}</h2><div><span><strong>${m.pending}</strong> pendientes</span><span class="${m.overdue ? 'late' : ''}"><strong>${m.overdue}</strong> fuera de plazo</span></div><p>Consultar bitácora ${icon('arrow-right')}</p></button>`; }).join('')}</div>`; }
function reportPage() {
  if(repo.mode === 'cloud') {
    if(!state.reportMonth) state.reportMonth=today().slice(0,7);
    const r=monthlyKey===currentReportKey()?monthlyResult:null;
    return heading('Informe mensual para la junta', 'Movimientos del período y pendientes al corte, calculados en la base de datos.', `${r?'<button class="btn secondary" data-action="csv">Descargar CSV</button><button class="btn primary" data-action="print">Imprimir / PDF</button>':''}`)
      + `<div class="report-period no-print"><label>Mes del informe<input id="report-month" type="month" max="${today().slice(0,7)}" value="${esc(state.reportMonth)}"></label><button class="btn primary" data-action="monthly-load">Generar / consultar informe</button></div>`
      + (r?monthlyReportView(r):'<section class="panel"><h2>Consulta el período</h2><p>Genera el informe para leer las cifras completas del servidor. Si falta la actualización SQL, se mostrará un aviso; no se usarán cifras parciales como informe oficial.</p></section>')
      + (r && !r.frozen && !r.is_demo && isManager(role()) && state.reportMonth<today().slice(0,7)?'<section class="panel no-print"><h3>Conservar cierre mensual</h3><p>Guarda una versión fija de las cifras y gráficas. Revisa el informe antes de cerrar: la aplicación no permite reemplazarlo.</p><button class="btn secondary" data-action="monthly-finalize">Conservar cierre de este mes</button></section>':'');
  }

  const list = rows().filter(t => !state.reportMonth || t.created_at.slice(0,7) === state.reportMonth);
  const m = metrics(list);
  return heading('Informe de seguimiento', 'Estado actual de los casos registrados en el período elegido.', `<button class="btn secondary" data-action="csv">${icon('download')} Descargar CSV</button><button class="btn primary" data-action="print">${icon('print')} Imprimir / PDF</button>`) + `<label class="report-period no-print">Mes de registro <input id="report-month" type="month" value="${esc(state.reportMonth)}"><span class="muted">Déjalo vacío para incluir todo el historial.</span></label><article class="panel printable"><div class="report-title"><div><p class="eyebrow">ADPHOR · INFORME OPERATIVO</p><h2>${esc(project().name)}</h2><p>${state.reportMonth ? `Casos registrados en ${esc(state.reportMonth)}` : 'Todos los registros'} · Generado: ${stamp(new Date())}</p></div><span class="badge">${repo.mode === 'demo' ? 'Datos de demostración' : 'Resumen de bitácora'}</span></div><div class="report-numbers"><span><strong>${m.total}</strong>Total</span><span><strong>${m.pending}</strong>Pendientes</span><span><strong>${m.closed}</strong>Cerrados</span><span><strong>${m.overdue}</strong>Fuera de plazo</span></div><div tabindex="0" role="region" aria-label="Tabla de registros" class="table-wrap"><table><thead><tr><th>Área de trabajo</th><th>Pendientes</th><th>Por verificar</th><th>Cerradas</th></tr></thead><tbody>${project().areas.map(a => { const k = metrics(list.filter(t => t.area === a)); return `<tr><td>${esc(a)}</td><td>${k.pending}</td><td>${k.review}</td><td>${k.closed}</td></tr>`; }).join('')}</tbody></table></div><p class="muted report-note">Los valores corresponden al estado actual de la bitácora. Este informe no certifica auditorías legales, financieras ni condiciones técnicas de las instalaciones.</p></article>`;
}
function renderPage() {
  if(!corporatePageAllowed(state.page, state.corporateAdmin)) state.page = 'dashboard';
  if(state.page==='access-audit' && repo.mode==='cloud' && role()==='admin' && state.corporateAdmin) { mountAccessManagement($('page-content'),{members:state.members,projects:state.projects,iam:repo.iam});return; }
  if(state.page==='staff' && repo.staffDirectoryEnabled){mountStaffDirectory($('page-content'),{repo,projectId:state.projectId,projectName:project()?.name});return;}
  if(state.page==='corporate-staff' && repo.staffDirectoryEnabled){mountCorporateStaff($('page-content'),{repo});return;}
  if(state.page==='qa-source' && repo.mode === 'cloud' && role()==='admin' && state.corporateAdmin) { mountClientSourceReview($('page-content'));return; }
  if(state.page==='unified') { mountUnifiedHub($('page-content'), {project:project(),tickets:state.tickets,members:team(),mode:repo.mode,portoEnabled:portoVisible(),role:role()});return; }
  if(state.page==='properties'){mountPropertyCatalog($('page-content'),{projects:state.projects,tickets:state.tickets,members:state.members,photoUrlForProject:repo.mode==='cloud'?(id,filename)=>repo.propertyPhotoUrl(id,filename):undefined,onSelect(id){if(!state.projects.some(p=>p.id===id))return;state.projectId=id;state.page='dashboard';state.filters={};state.sprintOffset=0;state.sprintScope='mine';monthlyResult=null;monthlyKey='';projectPreference(sessionStorage,state.user?.id,id);shell();}});return;}
  if (!project()) { $('page-content').innerHTML = empty('No tienes copropiedades asignadas. Contacta al administrador.'); return; }
  if(state.page==='task-catalog'){
    if(!repo.qaTaskCatalogEnabled||!isManager(role())){state.page='mine';renderPage();return;}
    mountQaTaskCatalog($('page-content'),{repo,projectId:state.projectId,projectName:project().name,userId:state.user.id});return;
  }
  if (state.page === 'agenda') {
    mountVerifiedAgenda($('page-content'),{repo,projectId:state.projectId,projectName:project().name,onClose:()=>{state.page=agendaReturnPage==='agenda'?'dashboard':agendaReturnPage;shell();}});return;
  }
  if (state.page === 'visits') {
    mountVisitPreparation($('page-content'),{projectId:state.projectId,projectName:project().name,members:team(),projects:state.projects,onProjectChange:selectWorkspaceProject,visitRepository:repo.mode==='cloud'?repo.visits:null,canCreate:repo.visits?.writesEnabled===true&&['admin','coordinator'].includes(role())});return;
  }
  if (state.page === 'meetings') {
    const meetingProjectId=state.projectId;
    mountMeetingAssessment($('page-content'),{projectName:project().name,sector:project().sector||project().location||'',role:role(),repo:repo.mode==='demo'?{mode:'demo-calendar',assessMeeting:assessDemoMeeting}:repo,projectId:meetingProjectId,isProjectCurrent:()=>state.projectId===meetingProjectId,members:team()});return;
  }
  if (state.page === 'pqrs') {
    if(portoVisible()) {
      const root=$('page-content');
      root.replaceChildren();
      const modern=document.createElement('div');
      const original=document.createElement('div');
      original.id='pqrs-original-access';
      original.style.minWidth='0';
      original.style.maxWidth='100%';
      original.style.overflowX='auto';
      root.append(modern,original);
      const selectedPqrsProperty=state.projectId, openedPqrsUser=state.user;
      mountPqrs(modern,{projectName:project().name,repository:repo.mode==='demo'?demoPorto:repo.porto,projectId:state.projectId,members:team(),role:role(),
        actorId:openedPqrsUser?.id,isCurrent:()=>state.page==='pqrs'&&state.projectId===selectedPqrsProperty&&state.user?.id===openedPqrsUser?.id});
      mountUnifiedPqrs(original,{repo,projectId:state.projectId,role:role(),hasInternalForm:true,environment:import.meta.env.VITE_ADPHOR_PORTAL_EXEC_URL||''});
    } else mountUnifiedPqrs($('page-content'),{repo,projectId:state.projectId,role:role(),environment:import.meta.env.VITE_ADPHOR_PORTAL_EXEC_URL||''});
    return;
  }
  if (state.page === 'consultation' && import.meta.env.VITE_QA_CONSULTATION_ENABLED === 'true') {
    $('page-content').innerHTML = '<div id="tenant-consultation"></div>';
    mountTenantConsultation($('tenant-consultation'), {repo, projectId: state.projectId});
    return;
  }
  if (state.page === 'recorridos') {
    const people=team();
    const assigned=rows();
    $('page-content').innerHTML = heading('Recorridos y novedades','Registra hallazgos por área y asigna seguimiento hasta la verificación y cierre.',newButton())
      + '<section class="qa-recorrido-journey" aria-label="Pasos del recorrido"><div class="qa-recorrido-journey-header"><h2>Un recorrido, una trazabilidad</h2><p>Registra una novedad una sola vez y continúa su atención hasta la verificación.</p></div><ol><li><strong>01 · Registra</strong><span>Describe el hallazgo y su ubicación.</span></li><li><strong>02 · Asigna</strong><span>Elige el área y un responsable autorizado.</span></li><li><strong>03 · Atiende</strong><span>Consulta avances y evidencias.</span></li><li><strong>04 · Verifica</strong><span>Un responsable autorizado valida el cierre.</span></li></ol><div class="qa-recorrido-journey-actions">' + (canWrite(role()) ? '<button class="btn primary" data-action="new">Registrar nueva novedad</button>' : '<span class="muted">Para radicar, solicita permisos a tu administrador.</span>') + '<button class="btn secondary" data-page="mine">Consultar mis tareas</button></div></section>'
      + '<div class="qa-recorrido-actions"><button type="button" class="btn secondary" data-page="tickets">Ver mantenimientos</button><button type="button" class="btn secondary" data-page="mine">Mis tareas</button><button type="button" class="btn secondary" data-page="agent-history">Historial del enjambre</button><button type="button" class="btn secondary" data-page="reports">Informes</button></div>'
      + '<section class="panel"><p class="eyebrow">EQUIPO RESPONSABLE</p><h2>Responsables de atención</h2><p>Selecciona una novedad para consultar o asignar seguimiento según tu rol.</p><div class="qa-staff-carousel" aria-label="Equipo disponible">'
      + people.map(p=>'<div class="qa-staff-card"><span class="qa-staff-avatar" aria-hidden="true">'+esc(initials(p.name||'Equipo'))+'</span><strong>'+esc(p.name||'Equipo')+'</strong><small>'+esc(p.role||'Personal autorizado')+'</small></div>').join('')
      + '</div></section>'
      + '<section class="panel"><h2>Novedades para seguimiento</h2><p class="muted">Se muestran registros de la copropiedad seleccionada. Los cierres requieren verificación humana.</p>'
      + (assigned.length?'<div class="attention-list">'+assigned.slice(0,20).map(t=>'<button data-ticket="'+esc(t.id)+'"><strong>'+esc(t.title)+'</strong><small>'+esc(person(t.assignee))+'</small>'+badge(t)+'</button>').join('')+'</div>':empty('Todavía no hay novedades registradas.',newButton()))
      + '<p class="notice">Audio y video: pendientes de almacenamiento privado y control de permisos. Utiliza las evidencias admitidas por la bitácora actual.</p></section>';
    return;
  }
  if (state.page === 'agent-history') {
    $('page-content').innerHTML = '<div class="page-heading"><div><p class="eyebrow">INTELIGENCIA CON TRAZABILIDAD</p><h1>Del dato a la decisión</h1><p class="muted">Cada recomendación conserva sus fuentes y requiere revisión humana.</p></div></div><details class="qa-module-disclosure"><summary>Cómo se revisan las recomendaciones</summary><div class="agent-layout"><div class="agent-step"><strong>01 · Operaciones</strong><small>Casos y vencimientos. Consulta en cada ejecución si se usaron reglas o un modelo.</small></div><div class="agent-step"><strong>02 · Análisis</strong><small>Hallazgos y evidencias autorizadas. La inferencia visual real sigue pendiente de validación.</small></div><div class="agent-step"><strong>03 · Informes</strong><small>Borradores ejecutivos. Ningún agente aprueba, cierra casos ni envía informes.</small></div></div></details><div id="agent-history"></div>';
    if(repo.mode==='cloud'&&['admin','coordinator'].includes(role())){
      const diagnostics=document.createElement('div');
      diagnostics.id='qa-agent-diagnostics';
      $('agent-history').before(diagnostics);
      const selectedAgentProject=state.projectId;
      const signedInAgentUser=state.user;
      const agentPages=()=>Array.from(document.querySelectorAll('.sidebar [data-page]')).map(b=>b.dataset.page);
      mountQaDiagnosticAgents(diagnostics,{
        onNavigate:page=>{
          if(busy||state.page!=='agent-history'||state.projectId!==selectedAgentProject||state.user!==signedInAgentUser||!agentPages().includes(page))return;
          Array.from(document.querySelectorAll('.sidebar [data-page]')).find(item=>item.dataset.page===page)?.click();
        },
        repo,hostname:globalThis.location?.hostname,mode:repo.mode,role:role(),
        userId:state.user?.id,projectId:state.projectId,
        authorizedProjects:state.projects.map(p=>p.id),
        corporateAdmin:state.corporateAdmin,
        tickets:rows(),availablePages:agentPages(),includeIntegratedSources:true,
        missReady:Boolean(document.getElementById('miss-adphor-chat-root'))
      });
    }
    mountAgentHistory($('agent-history'), {repo, projectId: state.projectId, role: role()});
    return;
  }
  $('page-content').innerHTML = ({ dashboard, tickets: ticketsPage, mine: ticketsPage, areas: areasPage, reports: reportPage }[state.page] || dashboard)();
  if(state.page==='reports'&&repo.mode==='cloud'){
    const weeklyHost=document.createElement('div');
    weeklyHost.id='miss-qa-weekly-report';
    $('page-content').prepend(weeklyHost);
    mountMissQaWeekly(weeklyHost,{repo,mode:repo.mode,role:role(),
      projects:state.projects,projectId:state.projectId,corporateAdmin:state.corporateAdmin});
  }
  if(state.page==='dashboard') {
    const pqrsCard=$('page-content').querySelector('.module-card[data-page=pqrs] small');
    const meetingCard=$('page-content').querySelector('.module-card[data-page=meetings] small');
    if(meetingCard)meetingCard.textContent=repo.mode==='demo'?`${listDemoMeetings(state.projectId).filter(m=>m.status==='scheduled'&&new Date(m.start)>new Date()).length} próximas · calendario local de prueba`:'Agenda pendiente de conexión QA';
    if (meetingCard && repo.mode === 'cloud' && typeof repo.listVerifiedQaMeetings === 'function') {
      const projectId = state.projectId;
      const section = document.createElement('section');
      section.className = 'panel';
      const heading = document.createElement('h2');
      heading.textContent = 'Reuniones verificadas';
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      // The Reuniones module is always the authoritative navigation route;
      // this optional dashboard read must never leave the card unusable.
      status.textContent = 'Puedes abrir Reuniones para consultar la agenda. Actualizando este resumen…';
      meetingCard.textContent = 'Abrir Reuniones para consultar';
      section.append(heading, status);
      meetingCard.closest('.module-grid').after(section);
      readWithinDeadline(()=>repo.listVerifiedQaMeetings(projectId)).then(rows => {
        if (!meetingCard.isConnected || state.projectId !== projectId) return;
        const meetings = rows.filter(row => row.project_id === projectId);
        status.textContent = meetings.length ? 'Horarios de Colombia' : 'Sin reuniones verificadas para esta copropiedad.';
        meetingCard.textContent = meetings.length ? `${meetings.length} reuniones verificadas` : status.textContent;
        if (!meetings.length) return;
        const formatter = new Intl.DateTimeFormat('es-CO', {
          dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota'
        });
        const list = document.createElement('ul');
        for (const meeting of meetings) {
          const item = document.createElement('li');
          item.textContent = [meeting.title, meeting.kind, meeting.source_status,
            formatter.formatRange(new Date(meeting.start_at), new Date(meeting.end_at))].join(' · ');
          list.append(item);
        }
        section.append(list);
      }).catch(error => {
        if (!meetingCard.isConnected || state.projectId !== projectId) return;
        status.textContent = qaMeetingReadFeedback(error);
        meetingCard.textContent = status.textContent;
      });
    }
    if(state.iamStatus!=='verified' && role()==='admin'){
      const message=corporateAccessNotice(state.iamStatus);
      if(message){
        const note=document.createElement('p');note.className='qa-iam-readiness';
        note.setAttribute('role','status');note.textContent=message;
        $('page-content').prepend(note);
      }
    }
    if(pqrsCard){pqrsCard.textContent='Consultando solicitudes…';const id=state.projectId;(repo.mode==='demo'?demoPorto:repo.porto).list(id).then(items=>{if(!pqrsCard.isConnected||state.projectId!==id)return;pqrsCard.textContent=`${items.length===200?'Al menos ':''}${items.filter(i=>i.status!=='closed').length} sin cerrar · ${repo.mode==='demo'?'datos locales de prueba':'consulta autorizada'}`;}).catch(()=>{if(pqrsCard.isConnected)pqrsCard.textContent='Consulta no disponible. Abre PQRS para revisar.';});}
  }

}
function openModal(html) { modalReturnFocus = document.activeElement; dialog.innerHTML = html; dialog.showModal(); dialog.querySelector('input,select,textarea,button')?.focus(); }
function modalHeader(title, subtitle = '') { return `<header class="dialog-header"><div><p class="eyebrow">${esc(subtitle)}</p><h2 id="dialog-title">${esc(title)}</h2></div><button type="button" class="icon-btn" data-action="close-dialog" aria-label="Cerrar detalle">${icon('xmark')}</button></header>`; }
function photoInput(required = false) { return `<label>Fotografías ${required ? '(obligatorias)' : '(opcionales)'}<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple ${required ? 'required' : ''}><small>Hasta 3 imágenes JPG, PNG o WebP de 2 MB cada una. Evita rostros, documentos y datos privados.</small></label><div class="photo-previews"></div>`; }
function memberOptions(selected) { return team().filter(m => canWrite(m.role)).map(m => option(m.user_id,m.name,selected)).join(''); }
function newCase() {
  openModal(modalHeader('Registrar novedad',project().name)+renderEasyCaseForm({
    project:project(),members:team(),user:state.user,role:role(),
    date:today(),priorities:PRIORITIES,requestId:crypto.randomUUID(),
    photoMarkup:photoInput()
  }));
}
async function openCase(id) {
  const t = state.tickets.find(t => t.id === id && t.project_id === state.projectId);
  if (!t) return;
  const actions = allowedActions(t, role(), state.user.id);
  const names = { assign: 'Asignar / cambiar plazo', start: 'Iniciar atención', submit: 'Enviar a verificación', close: 'Verificar y cerrar', reopen: 'Devolver a atención', comment: 'Añadir observación' };
  openModal(modalHeader(t.title, `${project().name} · ${t.id.slice(0,8)}`) + `<div class="dialog-body"><div class="detail-badges">${badge(t)}${priority(t)}${overdue(t) ? '<span class="badge danger">Fuera de plazo</span>' : ''}</div><p class="description">${esc(t.description)}</p><dl class="detail-grid"><div><dt>Área</dt><dd>${esc(t.area)}</dd></div><div><dt>Ubicación</dt><dd>${esc(t.location)}</dd></div><div><dt>Responsable</dt><dd>${esc(person(t.assignee))}</dd></div><div><dt>Plazo</dt><dd>${fmt(t.due_date)}</dd></div></dl>${actions.length ? `<section class="action-panel"><h3>Siguiente paso</h3><form id="case-action" class="adphor-simple-form" data-id="${esc(t.id)}" data-version="${t.version}"><label>Acción<select name="action">${actions.map(a => option(a,names[a],actions[0])).join('')}</select></label><div id="action-fields"></div><p class="error" role="alert"></p><button class="btn primary">Guardar actualización</button></form></section>` : '<p class="notice">Este perfil puede consultar el caso. Las acciones disponibles dependen del responsable y del estado.</p>'}<h3 class="timeline-heading">Historial y evidencias <span>${t.history.length}</span></h3><ol class="timeline">${[...t.history].reverse().map(h => `<li><span class="timeline-dot"></span><div><strong>${esc(ACTION_LABELS[h.action] || h.action)}</strong><small>${esc(h.actor)} · ${stamp(h.at)}</small><p>${esc(h.note)}</p>${h.action === 'assign' ? `<p>Responsable: ${esc(person(h.assignee))} · Plazo: ${fmt(h.due_date)}</p>` : ''}<div class="evidence-grid">${(h.evidence || []).map(e => `<a data-evidence="${esc(e.path)}" target="_blank" rel="noopener" aria-label="Abrir fotografía ${esc(e.name)}"><span>Cargando evidencia…</span></a>`).join('')}</div></div></li>`).join('')}</ol></div>`);
  if (actions.length) actionFields(actions[0], t);
  for (const el of dialog.querySelectorAll('[data-evidence]')) {
    try { const imageUrl = await repo.imageUrl(el.dataset.evidence); if (!el.isConnected) continue; if (!imageUrl) throw new Error(); el.href = imageUrl; el.innerHTML = `<img src="${esc(imageUrl)}" alt="Evidencia de mantenimiento" loading="lazy">`; }
    catch { el.textContent = 'No se pudo cargar la foto. Cierra y vuelve a abrir el caso.'; }
  }
}
function actionFields(action, t) {
  $('action-fields').innerHTML = (action === 'assign' ? `<div class="form-grid"><label>Responsable<select name="assignee">${memberOptions(t.assignee)}</select></label><label>Plazo<input name="due_date" type="date" min="${today()}" value="${t.due_date < today() ? today() : t.due_date}" required></label></div>` : '') + `<label>${action === 'close' ? '¿Cómo verificaste que quedó solucionado?' : action === 'submit' ? 'Intervención realizada y resultado' : 'Observación'}<textarea name="note" maxlength="2000" rows="3" ${['submit','close','reopen','comment'].includes(action) ? 'required' : ''}></textarea></label>${action === 'submit' ? photoInput(true) : ''}${action === 'close' ? '<p class="notice">Confirma el resultado y revisa las evidencias antes de cerrar. La verificación quedará registrada con tu nombre.</p>' : ''}`;
}
function csvReport() {
  const list = rows().filter(t => !state.reportMonth || t.created_at.slice(0,7) === state.reportMonth);
  const cell = value => { let s = String(value ?? ''); if (/^[\s]*[=+@-]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g,'""')}"`; };
  const data = repo.mode === 'cloud' && monthlyKey === currentReportKey() && monthlyResult ? monthlyCsvRows(monthlyResult) : [['ID','Título','Área','Ubicación','Responsable','Prioridad','Estado','Plazo','Registro'], ...list.map(t => [t.id,t.title,t.area,t.location,person(t.assignee),t.priority,t.status,t.due_date,t.created_at])];
  const blob = new Blob(['\ufeff' + data.map(r => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `adphor-${state.projectId}-${state.reportMonth || 'historial'}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
async function submit(event) {
  event.preventDefault();
  if (busy) return;
  const form = event.target;
  if (!['login-form','mfa-form','new-case','case-action'].includes(form.id)) return;
  if(form.id==='new-case')form.querySelectorAll('[aria-invalid]').forEach(node=>node.removeAttribute('aria-invalid'));
  const errorBox = form.querySelector('.error'); errorBox.textContent = '';
  const submitBtn = form.querySelector('button:not([type="button"])');
  busy = true; submitBtn.disabled = true; const label = submitBtn.innerHTML; submitBtn.textContent = ['login-form','mfa-form'].includes(form.id) ? 'Verificando acceso…' : 'Guardando…';
  try {
    const input = Object.fromEntries(new FormData(form));
    if (form.id === 'login-form') {
      if ($('login-password')) $('login-password').type = 'password';
      if ($('toggle-login-password')) { $('toggle-login-password').textContent = 'Mostrar contraseña'; $('toggle-login-password').setAttribute('aria-pressed', 'false'); }
      const result = await repo.login(input);
      if(result.mfaRequired) {mfaScreen(result.enrollmentRequired);return;}
      state.user = result;
      if(repo.mode==='cloud')idleSession.start(state.user.id,{fresh:true});
      await refresh(); state.page = 'dashboard'; state.filters = {}; state.sprintOffset=0;state.sprintScope='mine'; shell();
    } else if(form.id === 'mfa-form') {
      state.user=await repo.completeMfa(input.code);form.reset();
      if(repo.mode==='cloud')idleSession.start(state.user.id,{fresh:true});
      await refresh();state.page='dashboard';state.filters={};state.sprintOffset=0;state.sprintScope='mine';shell();
    } else {
      const files = [...(form.elements.photos?.files || [])]; validateFiles(files);
      const action = form.id === 'new-case' ? 'create' : input.action;
      let payload;
      if (action === 'create') {
        payload = { id: form.dataset.requestId, project_id: state.projectId, title: input.title, description: input.description, location: input.location, area: input.area, priority: input.priority, due_date: input.due_date, assignee: isManager(role()) ? input.assignee : state.user.id };
        validateInput(payload, project(), team());
      } else { payload = { id: form.dataset.id, version: Number(form.dataset.version), note: input.note || '', assignee: input.assignee, due_date: input.due_date }; }
      payload.evidence = await repo.upload(files, state.projectId, payload.id);
      const saved = await repo.save(action, payload);
      state.tickets = [saved, ...state.tickets.filter(t => t.id !== saved.id)].sort((a,b) => b.created_at.localeCompare(a.created_at));
      dialog.close(); shell(); toast(action === 'create' ? 'Novedad guardada y asignada.' : 'Actualización guardada en el historial.');
    }
  } catch(error) {
    errorBox.textContent = error.message || 'No se pudo guardar. Revisa los campos e intenta nuevamente.';
    if(form.id==='new-case'){
      const field=locateFormError(error.message);
      const target=field?form.elements.namedItem(field):null;
      if(target instanceof HTMLElement){
        target.setAttribute('aria-invalid','true');
        if(field==='photos')form.querySelector('.simple-form-extra')?.setAttribute('open','');
        target.focus();
      }else errorBox.focus();
    }
  }
  finally { busy = false; if (submitBtn.isConnected) { submitBtn.disabled = false; submitBtn.innerHTML = label; } }
}
document.addEventListener('submit', submit);
document.addEventListener('click', async event => {
  const el = event.target.closest('button,a[data-page]'); if (!el || busy) return;
  try {
    if(el.dataset.action==='enroll-mfa'){el.disabled=true;try{mfaScreen(true,await repo.enrollMfa());}catch(error){el.disabled=false;reportError(error);}return;}
    if(el.dataset.action==='cancel-mfa'){await repo.logout();state.user=null;state.corporateAdmin=false;loginScreen();return;}
    if (el.dataset.page) { event.preventDefault(); if(el.dataset.page==='agenda'&&state.page!=='agenda')agendaReturnPage=state.page; state.page = el.dataset.page; state.filters = {}; shell(); return; }
    if (el.dataset.ticket) { await openCase(el.dataset.ticket); return; }
    if (el.dataset.sprintShift) { const shift=Number(el.dataset.sprintShift); if(state.page==='mine' && Number.isInteger(shift) && [-1,1].includes(shift) && Math.abs(state.sprintOffset+shift)<=26){state.sprintOffset+=shift;renderPage();}return; }
    if (el.dataset.sprintScope) { const next=el.dataset.sprintScope; if(state.page==='mine' && ['mine','team'].includes(next) && (next==='mine'||isManager(role()))){state.sprintScope=next;renderPage();}return; }
    if (el.dataset.view) { state.view = el.dataset.view; renderPage(); return; }
    if (el.dataset.area) { state.page = 'tickets'; state.filters = { area: el.dataset.area }; shell(); return; }
    if (el.dataset.status) { state.page = 'tickets'; state.filters = { status: el.dataset.status }; shell(); return; }
    if (el.dataset.stat) { state.page = 'tickets'; state.filters = el.dataset.stat === 'overdue' ? { overdue: true } : el.dataset.stat === 'review' ? { status: 'Por verificar' } : el.dataset.stat === 'closed' ? { status: 'Cerrada' } : { active: true }; shell(); return; }
    switch(el.dataset.action) {
      case 'new': newCase(); break;
      case 'close-dialog': dialog.close(); break;
      case 'clear': state.filters = {}; renderPage(); break;
      case 'refresh': el.disabled = true; try { await refresh(); shell(); toast('Datos actualizados.'); } finally { el.disabled = false; } break;
      case 'logout': idleSession.stop({clearStorage:true}); monthlyResult=null; monthlyKey=''; state.sprintOffset=0;state.sprintScope='mine'; await repo.logout(); state.user = null; state.corporateAdmin = false; state.projects = []; state.tickets = []; state.members = []; state.projectId = ''; loginScreen(); break;
      case 'monthly-load':
      case 'monthly-finalize': {
        const projectId=state.projectId, month=state.reportMonth, requestKey=currentReportKey();
        if(!/^\d{4}-\d{2}$/.test(month)) { toast('Selecciona el mes del informe.'); return; }
        const finalize=el.dataset.action==='monthly-finalize';
        if(finalize && !window.confirm(`¿Conservar el cierre de ${project().name} para ${month}?\n\nLas cifras quedarán fijas y no podrán reemplazarse desde la plataforma. Revisa el informe antes de continuar.`)) return;
        const originalLabel=el.textContent;
        busy=true; el.disabled=true; el.textContent=finalize?'Conservando cierre…':'Generando informe…';
        el.setAttribute('aria-busy','true');
        try {
          const result=await repo.monthlyReport(projectId,month,finalize);
          if(requestKey===currentReportKey()) { monthlyResult=result; monthlyKey=requestKey; renderPage(); }
        } catch(error) {
          monthlyResult=null; monthlyKey=''; renderPage();
          throw new Error(/function|schema cache|PGRST202/.test(error.message) ? 'Falta aplicar la actualización SQL de informes mensuales en Supabase. Los casos existentes siguen guardados.' : error.message);
        } finally { busy=false; if(el.isConnected) { el.disabled=false; el.textContent=originalLabel; el.removeAttribute('aria-busy'); } }
        break;
      }
      case 'csv': csvReport(); break;
      case 'print': {
        const originalTitle=document.title;
        document.title=`ADPHOR - Informe ${state.reportMonth || 'general'} - ${project().name}`;
        const restore=()=>{ document.title=originalTitle; window.removeEventListener('afterprint',restore); };
        window.addEventListener('afterprint',restore);
        try { window.print(); } catch(error) { restore(); throw error; }
        break;
      }
    }
  } catch(error) { reportError(error); }
});
document.addEventListener('change', event => {
  const el = event.target;
  if (el.id.startsWith('filter-')) { state.filters[el.id.replace('filter-','')] = el.value; $('ticket-results').innerHTML = ticketResults(); }
  if (el.id === 'report-month') { state.reportMonth = el.value; renderPage(); }
  if (el.name === 'action') actionFields(el.value, state.tickets.find(t => t.id === el.form.dataset.id));
  if (el.name === 'photos') {
    const previews = el.closest('label').nextElementSibling;
    previews.querySelectorAll('img').forEach(img => URL.revokeObjectURL(img.src)); previews.innerHTML = '';
    try { validateFiles([...el.files]); [...el.files].forEach(file => { const img = document.createElement('img'); img.src = URL.createObjectURL(file); img.alt = file.name; img.onload = () => URL.revokeObjectURL(img.src); previews.append(img); }); }
    catch(error) { el.value = ''; toast(error.message); }
  }
});
document.addEventListener('input', event => { if(event.target.id === 'search') { state.filters.search = event.target.value; $('ticket-results').innerHTML = ticketResults(); } });
dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
dialog.addEventListener('close', () => { modalReturnFocus?.focus(); });
window.addEventListener('offline', () => toast('Sin conexión. Conserva el formulario; podrás volver a intentar el guardado.'));
window.addEventListener('storage', event => { if(event.key === 'adphor.workflow.demo.v3' && state.user) toast('La bitácora cambió en otra pestaña. Pulsa Actualizar para consultar los cambios.'); });
async function startPortal() {
  let recoveryHandled=false;
  try {
    recoveryHandled=await mountQaPasswordRecovery(root,{url,key,onLogin:()=>loginScreen({skipCover:true})});
  }catch {
    loginScreen();
    $('login-error').textContent='No se pudo abrir la recuperación. Solicita un enlace nuevo.';
    return;
  }
  if(recoveryHandled)return;
  if(repo.mode==='cloud'&&expiredStoredSession(localStorage)){
    try{await repo.logout();}catch{/* Do not restore an expired token. */}
    loginScreen();
    const note=$('login-error');
    if(note)note.textContent='La sesión anterior terminó por inactividad. Ingresa nuevamente.';
    return;
  }
  try {
    // Do not render a protected page until remote identity, AAL2 and RLS
    // have all been revalidated by the QA-only repository.
    const resumed=typeof repo.restoreSession==='function'?await repo.restoreSession():null;
    if(resumed){
      state.user=resumed;
      await refresh();
      state.page='dashboard';state.filters={};state.sprintOffset=0;state.sprintScope='mine';
      shell();
      return;
    }
  }catch{
    state.user=null;state.corporateAdmin=false;
    state.projects=[];state.members=[];state.tickets=[];
  }
  loginScreen();
}
void startPortal();
