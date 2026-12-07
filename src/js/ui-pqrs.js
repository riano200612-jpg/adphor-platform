import {pqrsResumeStore,verifiedPqrsToResume} from './services/pqrs-resume.js';
import {uploadPrivateEvidence} from './services/private-evidence.js';
import {mountWeeklyPqrs} from './ui-pqrs-weekly.js';
import {mountPqrsRouteReadiness} from './ui-pqrs-route-readiness.js';
import {mountRecipientReviewRequest} from './ui-pqrs-recipient-review.js';
import { QA_EVIDENCE_MAX_BYTES, QA_EVIDENCE_MAX_FILES, QA_EVIDENCE_TYPES, validateQaEvidence } from './services/qa-evidence-policy.js';
import { verifyPqrsListScope } from './services/qa-pqrs-list-scope.js';
export function pqrsDraftGuidance(form) {
  if(form.elements.subject.value.trim().length<3) return 'Escribe un asunto de al menos tres caracteres.';
  if(form.elements.description.value.trim().length<3) return 'Describe qué sucedió y qué solución necesitas.';
  return 'Revisa la copropiedad, el tipo de solicitud y los adjuntos antes de enviar. Espera un radicado confirmado para comprobar el registro.';
}

// Uses the current ADPHOR shell/styles; all untrusted strings rendered as text.
export function mountPqrs(root,{repository,projectId,members=[],role,projectName=projectId,actorId,isCurrent=()=>true}) {
  root.innerHTML='<section class="panel pqrs-page"><div class="pqrs-header"><div><p class="pqrs-kicker">CENTRO DE ATENCIÓN · ADPHOR</p><h2>Peticiones, quejas, reclamos y sugerencias</h2><p class="pqrs-subtitle">Radica y consulta solicitudes de tu copropiedad en un solo lugar.</p></div><button type="button" class="pqrs-new" data-new>+ Nueva PQRS</button></div><p role="status" class="pqrs-message" aria-live="polite"></p><div class="pqrs-toolbar"><label>Filtrar por estado <select data-filter><option value="">Todos</option><option>open</option><option>assigned</option><option>in_progress</option><option>resolved</option><option>closed</option></select></label><button type="button" class="pqrs-refresh" data-refresh>Actualizar lista</button></div><form class="pqrs-form" id="pqrs-create-form"><div class="pqrs-form-title"><h3>Radicar nueva solicitud</h3><p>Completa los datos necesarios para identificar y gestionar el caso.</p></div><div class="pqrs-fields"><label>Tipo<select name="kind"><option value="peticion">Petición</option><option value="queja">Queja</option><option value="reclamo">Reclamo</option><option value="sugerencia">Sugerencia</option></select></label><label>Asunto<input name="subject" required minlength="3" maxlength="200"></label><label>Torre<input name="tower" maxlength="40" placeholder="Ej. Torre 1"></label><label>Apartamento<input name="apartment" maxlength="40" placeholder="Ej. 402"></label><label>Propietario o solicitante<input name="owner" maxlength="120" placeholder="Nombre autorizado"></label><label class="pqrs-wide">Descripción del caso<textarea name="description" required minlength="3" maxlength="6000" rows="4" placeholder="Describe qué sucedió y qué solución necesitas"></textarea></label></div><div class="pqrs-evidence"><label for="pqrs-evidence-files" class="pqrs-evidence-label">📎 Adjuntar evidencia: fotos, videos o documentos</label><input id="pqrs-evidence-files" name="evidence" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,application/pdf" multiple><p id="pqrs-upload-note" class="pqrs-upload-note"></p><p id="pqrs-evidence-error" role="alert"></p><ul class="pqrs-evidence-list" aria-live="polite"></ul><div class="pqrs-evidence-preview" role="group" aria-label="Vista previa local de evidencias"></div><button type="button" class="btn secondary pqrs-evidence-clear" data-clear-evidence hidden>Quitar adjuntos seleccionados</button><div data-pqrs-pending hidden><p>El radicado y los archivos confirmados se conservan. Si recargas, vuelve a seleccionar los archivos pendientes. El portal no guarda copias locales de los adjuntos.</p><button type="button" class="btn secondary" data-leave-pending>Dejar adjuntos pendientes y conservar radicado</button></div></div><div class="pqrs-actions"><button type="submit" class="pqrs-submit">Enviar solicitud PQRS</button></div></form><div class="pqrs-list-head"><h3>Solicitudes registradas</h3><p>Consulta su estado y seguimiento.</p></div><div data-cases class="pqrs-cases"></div></section>';
  const message=root.querySelector('[role=status]'),list=root.querySelector('[data-cases]'),filter=root.querySelector('[data-filter]');
  if(['admin','coordinator'].includes(role) && typeof repository.routeReadiness==='function') {
    const routeRoot=document.createElement('section');
    root.querySelector('.pqrs-toolbar').after(routeRoot);
    mountPqrsRouteReadiness(routeRoot,{repository,projectId});
    if(role==='admin'&&typeof repository.requestRouteReview==='function') {
      const reviewRoot=document.createElement('section');
      routeRoot.after(reviewRoot);
      mountRecipientReviewRequest(reviewRoot,{repository,projectId});
    }
  }
  if(['admin','coordinator'].includes(role)&&typeof repository.weeklySummary==='function'){
    const weeklyRoot=document.createElement('section');
    root.querySelector('.pqrs-toolbar').after(weeklyRoot);
    mountWeeklyPqrs(weeklyRoot,{repository,projectId});
  }
  const form=root.querySelector('form');
  // Keep the persisted payload and server checks unchanged. Show the three
  // optional identity/location details only when the user asks for them.
  form.classList.add('adphor-simple-form');
  const primary=form.querySelector('.pqrs-fields');
  const optional=document.createElement('details');
  optional.className='pqrs-optional-fields simple-form-extra';
  const optionalTitle=document.createElement('summary');
  optionalTitle.textContent='Agregar torre, apartamento o nombre (opcional)';
  const optionalBody=document.createElement('div');
  optionalBody.className='pqrs-optional-grid';
  for(const name of ['tower','apartment','owner']){
    const label=primary.querySelector('[name="'+name+'"]')?.closest('label');
    if(label)optionalBody.append(label);
  }
  optional.append(optionalTitle,optionalBody);
  primary.after(optional);
  const summaryHelp=document.createElement('p');
  summaryHelp.className='muted pqrs-form-short-help';
  summaryHelp.textContent='Solo necesitas elegir el tipo, escribir el asunto y explicar lo ocurrido. Los demás datos son opcionales.';
  primary.before(summaryHelp);
  const fieldError=document.createElement('p');
  fieldError.className='pqrs-form-error';
  fieldError.setAttribute('role','alert');
  fieldError.setAttribute('aria-live','assertive');
  fieldError.tabIndex=-1;
  optional.after(fieldError);
  form.addEventListener('invalid',event=>{
    const target=event.target;
    if(target!==form.querySelector(':invalid'))return; // Announce first missing field, not the last.
    if(target?.name==='subject')fieldError.textContent='Escribe un asunto de al menos tres caracteres.';
    else if(target?.name==='description')fieldError.textContent='Explica qué ocurrió y qué solución necesitas (mínimo tres caracteres).';
    else fieldError.textContent='Revisa el campo requerido señalado por el navegador.';
    if(target instanceof HTMLElement)target.setAttribute('aria-invalid','true');
  },true);
  form.addEventListener('input',event=>{
    if(event.target instanceof HTMLElement&&event.target.name!=='evidence')event.target.removeAttribute('aria-invalid');
    if(form.elements.subject.validity.valid&&form.elements.description.validity.valid)fieldError.textContent='';
  });
  const guide=document.createElement('details');
  guide.innerHTML='<summary>Miss ADPHOR · Guía de PQRS</summary><p>Filtra por estado para localizar pendientes. Abre «Ver historial» para revisar el radicado. Cuando tu rol lo permita, revisa la respuesta y los cambios antes de guardarlos.</p><p aria-live="polite"></p>';
  const draftGuide=guide.lastElementChild;
  const updateGuide=()=>{if(guide.open)draftGuide.textContent=pqrsDraftGuidance(form);};
  form.querySelector('.pqrs-form-title').after(guide);
  guide.addEventListener('toggle',updateGuide);
  form.addEventListener('input',updateGuide);
  form.addEventListener('reset',()=>queueMicrotask(updateGuide));
  const evidenceInput=root.querySelector('#pqrs-evidence-files');
  // The selector must not invite an upload that the QA repository cannot store.
  const evidenceLabel=root.querySelector('.pqrs-evidence-label');
  if(evidenceLabel)evidenceLabel.textContent='Adjuntar fotos, videos o documentos (opcional)';
  if(typeof repository.uploadEvidence!=='function'){
    evidenceInput.disabled=true;
    const note=root.querySelector('.pqrs-upload-note');
    if(note)note.textContent='Los adjuntos todavía no están disponibles en esta QA. Puedes enviar la PQRS sin archivos y consultar su radicado.';
  }
  const evidenceList=root.querySelector('.pqrs-evidence-list');
  const clearEvidence=root.querySelector('[data-clear-evidence]');
  const evidencePreview=root.querySelector('.pqrs-evidence-preview');
  let previewUrls=[];
  const evidenceError=root.querySelector('#pqrs-evidence-error');
  evidenceInput.setAttribute('aria-describedby','pqrs-upload-note pqrs-evidence-error');
  if(typeof repository.uploadEvidence==='function')root.querySelector('.pqrs-upload-note').textContent=
    `Hasta ${QA_EVIDENCE_MAX_FILES} archivos de ${QA_EVIDENCE_MAX_BYTES/1048576} MiB cada uno. Se confirmará que quedaron asociados al radicado.`;
  function showEvidenceError(text=''){
    evidenceError.textContent=text;
    if(text)evidenceInput.setAttribute('aria-invalid','true');
    else evidenceInput.removeAttribute('aria-invalid');
  }
  function clearPreviews(){for(const url of previewUrls)URL.revokeObjectURL(url);previewUrls=[];evidencePreview.replaceChildren();}
  function addPreview(file){
    if(!file.type.startsWith('image/')&&!file.type.startsWith('video/'))return;
    const url=URL.createObjectURL(file);previewUrls.push(url);
    const media=document.createElement(file.type.startsWith('image/')?'img':'video');
    media.src=url;media.setAttribute('aria-label',file.name);media.className='pqrs-local-preview';
    if(media.tagName==='VIDEO'){media.controls=true;media.preload='metadata';}
    evidencePreview.append(media);
  }
  clearEvidence.onclick=()=>{clearPreviews();evidenceInput.value='';evidenceList.replaceChildren();showEvidenceError();clearEvidence.hidden=true;message.textContent='Adjuntos retirados. Puedes radicar sin evidencia.';};
  function selectedEvidence(){
    return validateQaEvidence(evidenceInput.files);
  }
  evidenceInput.onchange=()=>{
    evidenceList.replaceChildren();clearPreviews();showEvidenceError();
    try{
      const files=selectedEvidence();
      for(const file of files){const li=document.createElement('li');li.textContent=file.name+' · '+(file.size/1048576).toFixed(1)+' MiB';evidenceList.append(li);addPreview(file);}
      clearEvidence.hidden=!files.length;
      message.textContent=files.length?(typeof repository.uploadEvidence==='function'?'Evidencias seleccionadas. Se confirmará su asociación antes de finalizar el envío.':'Evidencias seleccionadas. La subida privada todavía no está habilitada en este entorno.'):'';
    }catch(error){
      clearPreviews();
      const selection=Array.from(evidenceInput.files||[]);
      let reason=error.message;
      if(selection.length>QA_EVIDENCE_MAX_FILES){
        reason=`Seleccionaste ${selection.length} archivos. El máximo es ${QA_EVIDENCE_MAX_FILES}.`;
      }else{
        const invalid=selection.find(file=>file.size<1||file.size>QA_EVIDENCE_MAX_BYTES||!QA_EVIDENCE_TYPES.includes(file.type));
        if(invalid)reason=invalid.size<1?`El archivo «${invalid.name}» está vacío.`:
          invalid.size>QA_EVIDENCE_MAX_BYTES?`«${invalid.name}» supera el máximo de ${QA_EVIDENCE_MAX_BYTES/1048576} MiB.`:
          `El formato de «${invalid.name}» no está permitido. Usa JPG, PNG, WebP, MP4, WebM o PDF.`;
      }
      const correction=reason+' Selecciona otros archivos o pulsa «Quitar adjuntos seleccionados» para continuar sin ellos.';
      showEvidenceError(correction);
      message.textContent='';
      clearEvidence.hidden=false;
    }
  };

  const context=document.createElement('p');context.className='pqrs-context';context.textContent='Copropiedad: '+projectName;form.querySelector('.pqrs-form-title').after(context);
  const layout=document.createElement('div');layout.className='pqrs-layout';form.before(layout);layout.append(form);const feed=document.createElement('section');feed.append(root.querySelector('.pqrs-list-head'),list);layout.append(feed);
  let requestId=crypto.randomUUID();
  const run=async f=>{try{message.textContent='Procesando…';const result=await f();if(!root.isConnected)return;message.textContent=typeof result==='string'?result:(repository.localDemo?'Cambio guardado en este navegador (demo). No se modificó PostgreSQL.':'Operación confirmada por PostgreSQL.');}catch(e){message.textContent=e.message;}};
  const statusLabels={open:'Abierta',assigned:'Asignada',in_progress:'En atención',resolved:'Resuelta',closed:'Cerrada'};
  for(const o of filter.options)if(statusLabels[o.value])o.textContent=statusLabels[o.value];
  const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
  let listRevision=0;
  async function load(){
    const revision=++listRevision;
    let rows;
    try{
      const fetched=await repository.list(projectId,filter.value);
      if(!list.isConnected||revision!==listRevision)return;
      rows=verifyPqrsListScope(fetched,projectId,filter.value);
    }catch(_){
      if(!list.isConnected||revision!==listRevision)return;
      list.replaceChildren(el('p','No se pudo verificar el listado de esta copropiedad. Comprueba tu acceso y pulsa Actualizar lista.'));
      throw Error('No se pudo verificar el listado PQRS. No se muestran datos sin comprobar su copropiedad.');
    }
    list.replaceChildren();
    for(const row of rows){
      const card=el('article','');card.className='panel';card.append(el('h3',row.subject),el('p',[row.tower&&'Torre '+row.tower,row.apartment&&'Apto '+row.apartment,row.owner&&'Solicitante '+row.owner].filter(Boolean).join(' · ')),el('p',row.description),el('p',`${statusLabels[row.status]||row.status} · ${row.priority} · versión ${row.version}`),el('p',`Radicado: ${row.id}`));
      const history=el('button','Ver historial');
      history.type='button';
      let loadingTimeline=false;
      const showTimeline=async()=>{
        if(loadingTimeline)return;
        loadingTimeline=true;history.disabled=true;
        try{
          const events=await repository.history(projectId,row.id);
          const responses=typeof repository.responses==='function'
            ?await repository.responses(projectId,row.id):[];
          if(!card.isConnected)return;
          if(!Array.isArray(events)||!Array.isArray(responses)||
             events.some(e=>e.case_id&&e.case_id!==row.id)||
             responses.some(r=>r.case_id!==row.id))
            throw Error('Historial de PQRS no válido.');
          let timeline=card.querySelector('[data-pqrs-timeline]');
          if(!timeline){timeline=document.createElement('section');timeline.dataset.pqrsTimeline='';card.append(timeline);}
          timeline.replaceChildren();
          const lifecycle=el('h4','Cambios de estado');
          const lifecycleList=document.createElement('ol');
          for(const event of events){
            lifecycleList.append(el('li',`${event.occurred_at||'Sin fecha'} · ${event.old_status||'creado'} → ${event.new_status||'sin estado'}`));
          }
          if(!events.length)lifecycleList.append(el('li','No hay cambios de estado visibles.'));
          const answerTitle=el('h4','Respuestas registradas');
          const answerList=document.createElement('ol');
          answerList.dataset.pqrsResponses='';
          for(const answer of responses){
            const item=el('li','');
            const when=el('small',answer.created_at||'Sin fecha');
            const body=el('p',answer.body);
            item.append(when,body);answerList.append(item);
          }
          if(!responses.length)answerList.append(el('li','Todavía no hay respuestas registradas.'));
          timeline.append(lifecycle,lifecycleList,answerTitle,answerList);
        }finally{loadingTimeline=false;if(history.isConnected)history.disabled=false;}
      };
      history.onclick=()=>run(async()=>{await showTimeline();return 'Historial y respuestas consultados.';});
      card.append(history);
      if(typeof repository.listEvidence==='function'&&typeof repository.signedEvidence==='function'){
        const evidenceButton=el('button','Consultar evidencias privadas');
        evidenceButton.type='button';
        const evidencePanel=document.createElement('section');
        evidencePanel.dataset.pqrsStoredEvidence='';
        evidencePanel.setAttribute('aria-label','Archivos asociados al radicado');
        let viewing=false;
        evidenceButton.onclick=async()=>{
          if(viewing)return;
          viewing=true;evidenceButton.disabled=true;
          evidencePanel.replaceChildren(el('p','Verificando evidencias de la copropiedad…'));
          try{
            const entries=await repository.listEvidence(projectId,row.id);
            if(!card.isConnected)return;
            evidencePanel.replaceChildren(el('h4','Evidencias privadas registradas'));
            if(!entries.length)evidencePanel.append(el('p','Este radicado todavía no tiene archivos privados.'));
            const list=document.createElement('ol');
            for(const entry of entries){
              const item=document.createElement('li');
              item.append(el('span',entry.media_type+' · '+(Number(entry.file_bytes)/1048576).toFixed(2)+' MB · '+(entry.created_at||'sin fecha')));
              const fetchButton=el('button','Preparar enlace privado (90 segundos)');
              fetchButton.type='button';
              let generating=false;
              fetchButton.onclick=async()=>{
                if(generating)return;
                generating=true;fetchButton.disabled=true;
                try{
                  const url=await repository.signedEvidence(projectId,row.id,entry.id);
                  if(!item.isConnected)return;
                  const old=item.querySelector('a[data-private-url]');
                  if(old)old.remove();
                  for(const notice of item.querySelectorAll('[data-private-expired]'))notice.remove();
                  const anchor=el('a','Abrir archivo privado');
                  anchor.href=url;anchor.target='_blank';anchor.rel='noopener noreferrer';
                  anchor.dataset.privateUrl='';
                  // Server signs for 90 seconds. Retire the browser link earlier so
                  // network latency and a background tab do not offer a stale URL.
                  const expiresAt=Date.now()+80000;
                  const expire=()=>{
                    if(!anchor.isConnected)return;
                    anchor.removeAttribute('href');anchor.remove();
                    const notice=el('small','Enlace temporal retirado por seguridad. Prepara uno nuevo.');
                    notice.dataset.privateExpired='';
                    item.append(notice);
                  };
                  anchor.addEventListener('click',event=>{
                    if(Date.now()>=expiresAt){event.preventDefault();expire();}
                  });
                  item.append(anchor);
                  setTimeout(expire,80000);
                }catch{
                  if(item.isConnected)item.append(el('small','No se pudo generar el enlace. Solicita nuevamente el acceso.'));
                }finally{generating=false;if(fetchButton.isConnected)fetchButton.disabled=false;}
              };
              item.append(fetchButton);list.append(item);
            }
            evidencePanel.append(list);
          }catch{
            if(card.isConnected)evidencePanel.replaceChildren(el('p','No se pudieron consultar evidencias privadas. Verifica la sesión y el acceso.'));
          }finally{viewing=false;if(evidenceButton.isConnected)evidenceButton.disabled=false;}
        };
        card.append(evidenceButton,evidencePanel);
      }
      if(row.status!=='closed'){
        const response=el('textarea','');response.setAttribute('aria-label','Respuesta');const send=el('button','Guardar respuesta');send.type='button';
        let sending=false;
        send.onclick=async()=>{
          if(sending)return;
          sending=true;send.disabled=true;
          try{
            await run(async()=>{
              await repository.respond(projectId,row.id,response.value);
              response.value='';
              if(card.querySelector('[data-pqrs-timeline]')){
                try{await showTimeline();}
                catch{return 'Respuesta registrada. No se pudo actualizar el historial; pulsa «Ver historial».';}
              }
              return 'Respuesta registrada en el seguimiento de la PQRS.';
            });
          }finally{sending=false;if(send.isConnected)send.disabled=false;}
        };card.append(response,send);
        const status=el('select','');status.setAttribute('aria-label','Nuevo estado');for(const value of ['open','assigned','in_progress','resolved',...(role==='admin'?['closed']:[])]){const o=el('option',statusLabels[value]||value);o.value=value;o.selected=value===row.status;status.append(o);}
        const assignee=el('select','');assignee.setAttribute('aria-label','Responsable');assignee.append(el('option',''));for(const m of members){const o=el('option',m.name||m.user_id);o.value=m.user_id;o.selected=m.user_id===row.assignee;assignee.append(o);}assignee.disabled=!['admin','coordinator'].includes(role);
        const solution=el('textarea',row.solution||'');solution.setAttribute('aria-label','Solución');const save=el('button','Guardar seguimiento');save.onclick=()=>run(async()=>{const patch={status:status.value,solution:solution.value};if(!assignee.disabled)patch.assignee=assignee.value||null;await repository.update(projectId,row.id,row.version,patch);await load();});card.append(status,assignee,solution,save);
        const details=el('details',''),summary=el('summary','Responder y gestionar caso'),body=el('div','');details.append(summary,body);for(const control of [response,send,status,assignee,solution,save])body.append(control);card.append(details);
      }
      list.append(card);
    }
    if(rows.length===200)list.append(el('p','Se muestran los 200 casos más recientes. Aplica un filtro.'));
    if(!rows.length)list.append(el('p','Aún no hay solicitudes visibles. Radica una nueva PQRS o cambia el filtro.'));
    return `${rows.length} solicitudes consultadas · ${repository.localDemo?'Demostración local, no PostgreSQL':'Lectura del servicio PostgreSQL'}`;
  }
  let submitting=false, pendingCase=null, lockedControls=[], resumed=false;
  const pendingActions=form.querySelector('[data-pqrs-pending]');
  const leavePending=pendingActions.querySelector('[data-leave-pending]');
  const pickerAvailable=typeof repository.uploadEvidence==='function';
  const active=()=>form.isConnected&&isCurrent();
  let sessionStorageForResume;
  try{sessionStorageForResume=root.ownerDocument.defaultView.sessionStorage;}catch{/* not available */}
  const resumeEnabled=pickerAvailable&&typeof repository.readOwnPqrsCase==='function';
  const resumeStore=pqrsResumeStore({storage:resumeEnabled?sessionStorageForResume:null,actorId,projectId});
  const scope=caseId=>({caseId,projectId,actorId});
  const button=form.querySelector('[type="submit"]');
  function lockFields(){
    if(lockedControls.length)return;
    lockedControls=[...form.querySelectorAll('input:not([type=file]),select,textarea')].filter(control=>!control.disabled);
    for(const control of lockedControls)control.disabled=true;
  }
  const resumePanel=el('section','');
  resumePanel.hidden=true;
  resumePanel.dataset.pqrsResume='';
  resumePanel.setAttribute('aria-label','Recuperación de adjuntos PQRS');
  const notice=el('p','Hay un envío de adjuntos pendiente en esta sesión. Puedes retomarlo sin crear otro radicado.');
  notice.setAttribute('role','status');
  const resumeButton=el('button','Retomar adjuntos pendientes');
  const dismissButton=el('button','Dejar adjuntos pendientes y continuar');
  for(const control of [resumeButton,dismissButton]){
    control.type='button';control.className='btn secondary';
  }
  resumePanel.append(notice,resumeButton,dismissButton);
  form.querySelector('.pqrs-form-title').after(resumePanel);
  let resumeId=resumeStore.read();
  if(resumeId){resumePanel.hidden=false;button.disabled=true;}
  dismissButton.onclick=()=>{
    if(submitting)return;
    resumeStore.clear();resumeId=null;
    resumePanel.hidden=true;button.disabled=false;
    message.textContent='Se cerró la recuperación local. El radicado y sus archivos confirmados no se modificaron.';
    button.focus();
  };
  resumeButton.onclick=async()=>{
    if(!resumeId||submitting||!active())return;
    const requested=resumeId;
    submitting=true;resumeButton.disabled=true;dismissButton.disabled=true;
    notice.textContent='Verificando el radicado y tu acceso…';
    try{
      const row=await repository.readOwnPqrsCase(projectId,requested);
      if(!active()||resumeId!==requested)return;
      if(!verifiedPqrsToResume(row,scope(requested))){
        notice.textContent='No se puede retomar este radicado con la sesión actual. No se cargaron archivos.';
        return;
      }
      pendingCase=row;resumed=true;resumeId=null;
      resumePanel.hidden=true;
      lockFields();
      pendingActions.hidden=false;
      message.textContent=`Radicado: ${row.id}. Vuelve a seleccionar los archivos que falten. No se crearán solicitudes nuevas.`;
      button.textContent='Adjuntar al radicado existente';
      button.disabled=false;
      evidenceInput.focus();
    }catch{
      if(active())notice.textContent='No pudimos verificar el radicado. Reintenta sin enviar una solicitud nueva.';
    }finally{
      submitting=false;resumeButton.disabled=false;dismissButton.disabled=false;
    }
  };
  function resetDraft(){
    pendingCase=null;resumed=false;resumeId=null;
    resumeStore.clear();resumePanel.hidden=true;button.textContent='Enviar solicitud PQRS';
    requestId=crypto.randomUUID();
    form.reset();clearPreviews();evidenceList.replaceChildren();showEvidenceError();clearEvidence.hidden=true;
    pendingActions.hidden=true;
  }
  function unlockDraft(){
    for(const control of lockedControls)control.disabled=false;
    lockedControls=[];
    if(pickerAvailable)evidenceInput.disabled=false;
    clearEvidence.disabled=false;
  }
  leavePending.onclick=()=>{
    if(submitting||!pendingCase)return;
    const savedId=pendingCase.id;
    resetDraft();unlockDraft();
    run(async()=>{
      const confirmation=`Radicado ${savedId} conservado. Se detuvo el envío de adjuntos: los archivos confirmados siguen asociados; los demás quedan pendientes.`;
      try{await load();}catch{return confirmation+' Pulsa Actualizar lista para consultarlo.';}
      return confirmation;
    });
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(submitting||resumeId||!active())return;
    if(!pendingCase){
      const stored=resumeStore.read();
      if(stored){
        resumeId=stored;resumePanel.hidden=false;button.disabled=true;
        notice.textContent='Hay un envío de adjuntos pendiente. Retómalo o cierra la recuperación local.';
        resumeButton.focus();
        return;
      }
    }
    if(evidenceError.textContent){
      message.textContent='No se envió la PQRS. Corrige la selección de adjuntos antes de continuar.';
      evidenceInput.focus();
      return;
    }
    if(resumed&&!evidenceInput.files?.length){
      message.textContent='Selecciona los archivos pendientes o vuelve al listado sin adjuntar.';
      evidenceInput.focus();
      return;
    }
    submitting=true;
    pendingActions.hidden=true;
    if(pickerAvailable)evidenceInput.disabled=true;
    clearEvidence.disabled=true;
    button.disabled=true;
    run(async()=>{
      const files=selectedEvidence();
      if(files.length&&typeof repository.uploadEvidence!=='function')throw Error('No se puede radicar con adjuntos: el almacenamiento privado de evidencias PQRS no está habilitado todavía. Retira los archivos para continuar sin evidencia.');
      const payload=Object.fromEntries(new FormData(form));delete payload.evidence;
      lockFields();
      const saved=pendingCase||await repository.create(projectId,payload,requestId);
      if(!saved?.id)throw Error('El servicio no confirmó el radicado. Conserva los datos y vuelve a intentar.');
      pendingCase=saved;
      let confirmedFiles=0;
      if(files.length){
        if(resumeEnabled&&verifiedPqrsToResume(saved,scope(saved.id)))resumeStore.save(saved.id);
        if(!active())return;
        if(resumed){
          pendingActions.hidden=false;
          let row;
          try{row=await repository.readOwnPqrsCase(projectId,saved.id);}
          catch{throw Error('No se pudo volver a verificar el radicado. No se cargaron archivos.');}
          if(!active())return;
          if(!verifiedPqrsToResume(row,scope(saved.id)))throw Error('El radicado ya no está disponible para adjuntar. No se cargaron archivos.');
        }
        // Count only storage objects with confirmed private metadata.
        // A failed upload preserves the radicado and selected files for safe retry.
        try{
          await uploadPrivateEvidence({repository,projectId,caseId:saved.id,files,isCurrent:active,
            onProgress:({completed,total})=>{
              if(Number.isSafeInteger(completed)&&completed>=0&&completed<=files.length&&total===files.length){
                confirmedFiles=completed;
                if(active())message.textContent=`Radicado ${saved.id} guardado. Evidencias privadas confirmadas: ${completed} de ${total}.`;
              }
            }
          });
        }catch(error){
          pendingActions.hidden=false;
          throw Error(`Radicado: ${saved.id}. Evidencias incompletas. ${confirmedFiles} de ${files.length} archivos confirmados. Reintenta con los mismos adjuntos sin crear otro radicado. ${error.message}`);
        }
      }
      if(!active())return;
      resetDraft();
      const confirmation=`Radicado: ${saved.id} · ${statusLabels[saved.status]||saved.status}. ${files.length?(files.length===1?'1 evidencia privada confirmada. ':files.length+' evidencias privadas confirmadas. '):''}${repository.localDemo?'Guardado solo en este navegador. No se modificó PostgreSQL.':'Registro confirmado por PostgreSQL.'}`;
      try{await load();}catch{return confirmation+' No se pudo actualizar la lista. Pulsa Actualizar lista para consultar el radicado.';}
      return confirmation;
    }).finally(()=>{
      if(!pendingCase)unlockDraft();
      else if(resumed&&active()){evidenceInput.disabled=false;clearEvidence.disabled=false;}
      submitting=false;
      button.disabled=false;
    });
  };
  root.querySelector('[data-new]').onclick=()=>{root.querySelector('form').scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});root.querySelector('form [name=kind]').focus();};
  root.querySelector('[data-refresh]').onclick=()=>run(load);filter.onchange=()=>run(load);run(load);
}
