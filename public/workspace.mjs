import {watchAccount,callWorkspace} from './account.mjs';
import {PROJECT_TYPES,projectKind} from './project-types.mjs';

const errorText=error=>{
  const code=String(error?.code||'');
  if(['functions/invalid-argument','functions/failed-precondition','functions/permission-denied','functions/not-found','functions/resource-exhausted','functions/already-exists'].includes(code))return error.message;
  if(code==='functions/unauthenticated')return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
  return '서버에 연결하지 못했습니다. Functions 연결 상태를 확인하고 다시 시도해 주세요.';
};
export function profileFields(profile={},user={}) {
  return {name:profile.name||user.displayName||'',email:profile.email||user.email||'',github:profile.github||'',phone:profile.phone||''};
}
export function mountWorkspace({app,icon,esc,watch=watchAccount,call=callWorkspace}) {
  const params=new URLSearchParams(location.search),invitation=params.get('invite');
  const workspaceId=params.get('workspace');
  let state=null,profile=null,projects=[],project=null,members=[],opening=null,epoch=0,busy=false,editing=false,inviteResult=null,creation=null;
  const shell=body=>`<main class="project-home"><a class="home-brand" href="./">팀플은 계속되어야 한다</a>${body}</main>`;
  const info=text=>`<p class="workspace-info">${icon('info')}<span>${text}</span></p>`;
  function message(text,success=false) {const target=app.querySelector('dialog[open] [data-workspace-status]')||app.querySelector('[data-workspace-status]');if(target){target.textContent=text;target.hidden=false;target.classList.toggle('is-success',success);}}
  function formFields() {
    const p=profileFields(profile||{},state.user);
    return `<label>이름<input name="name" autocomplete="name" maxlength="60" value="${esc(p.name)}" required></label><label>팀 연락용 이메일<input name="email" type="email" autocomplete="email" maxlength="254" value="${esc(p.email)}" required></label><label>GitHub 핸들<div class="handle-input"><span aria-hidden="true">@</span><input name="github" autocomplete="off" maxlength="39" placeholder="octocat" value="${esc(p.github)}" required></div></label><label>전화번호 <span class="optional">선택</span><input name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="010-0000-0000" value="${esc(p.phone)}"></label>`;
  }
  function renderProfile() {
    app.innerHTML=shell(`<div class="onboarding-layout"><section><span class="home-eyebrow">${profile?'내 프로필':'처음 오셨네요'}</span><h1>팀원에게 알려줄<br>연락처를 확인해 주세요.</h1><p class="home-description">함께 프로젝트를 진행할 때 사용할 정보예요.</p><div class="profile-sharing"><h2>${icon('subject')} 팀원에게 공유되는 정보</h2><p>이름, 연락용 이메일, GitHub 핸들과<br>입력한 전화번호가 같은 프로젝트 팀원에게 표시됩니다.</p></div></section><form data-workspace-form="profile" class="workspace-form">${formFields()}<p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions">${profile?'<button type="button" data-workspace-action="profile-cancel">취소</button>':''}<button class="primary" type="submit">${profile?'변경 저장':'저장하고 계속'} ${icon('next')}</button></div></form></div>`);
  }
  function renderHome() {
    app.innerHTML=shell(`<header class="home-heading"><div><h1>내 프로젝트</h1><p class="home-description">${esc(profile.name)}님이 함께하는 프로젝트</p></div><div class="home-actions"><button data-workspace-action="join">${icon('subject')} 초대 코드로 참여</button><button class="primary" data-workspace-action="create">${icon('plus')} 새 프로젝트</button></div></header>${projects.length?`<div class="cloud-project-list">${projects.map(p=>`<a class="cloud-project" href="?workspace=${esc(p.id)}"><div class="project-file-icon">${icon('session')}</div><div><h2>${esc(p.name)}</h2>${projectKind(p.projectType)?`<p>${esc(projectKind(p.projectType).label)} 프로젝트</p>`:p.goal?`<p>${esc(p.goal)}</p>`:''}<span>${new Date(p.updatedAt).toLocaleDateString('ko-KR')} 수정</span></div>${icon('next')}</a>`).join('')}</div>`:`<section class="project-empty">${icon('session')}<h2>첫 프로젝트를 만들어 보세요.</h2><p>새로 시작하거나 팀원에게 받은 초대 코드로 참여할 수 있어요.</p><button class="primary" data-workspace-action="create">${icon('plus')} 새 프로젝트 만들기</button></section>`}<footer class="home-footer"><button class="text" data-workspace-action="profile">내 프로필 수정</button><a href="?demo=1">기존 목업 체험</a></footer><p class="workspace-status" data-workspace-status role="status" hidden></p><dialog id="workspace-dialog"></dialog>`);
  }
  function renderInvite(preview) {
    app.innerHTML=shell(`<section class="invite-preview"><span class="home-eyebrow">프로젝트 초대</span><h1>${esc(preview.project.name)}</h1><p>참여하면 팀원들과 프로필을 공유합니다.</p><dl class="shared-profile"><div><dt>이름</dt><dd>${esc(profile.name)}</dd></div><div><dt>이메일</dt><dd>${esc(profile.email)}</dd></div><div><dt>GitHub</dt><dd>@${esc(profile.github)}</dd></div>${profile.phone?`<div><dt>전화번호</dt><dd>${esc(profile.phone)}</dd></div>`:''}</dl><form data-workspace-form="accept"><button type="submit" class="primary full">프로젝트 참여하기 ${icon('next')}</button><p class="workspace-status" data-workspace-status role="status" hidden></p></form><div class="invite-secondary"><button class="text" data-workspace-action="profile">프로필 수정</button><a href="./">취소하고 메인으로</a></div></section>`);
  }
  function renderProject() {
    app.innerHTML=shell(`<a class="home-back" href="./">← 내 프로젝트</a><header class="home-heading"><div><h1>${esc(project.name)}</h1>${projectKind(project.projectType)?`<p class="home-description">${esc(projectKind(project.projectType).label)} 프로젝트</p>`:project.goal?`<p class="home-description">${esc(project.goal)}</p>`:''}</div>${project.ownerId===state.user.uid?`<button class="primary" data-workspace-action="invite">${icon('plus')} 팀원 초대</button>`:''}</header>${renderOpening()}<section class="team-directory"><header><h2>팀원</h2><button class="text" data-workspace-action="refresh">새로고침</button></header><div class="team-grid">${members.map(m=>`<article class="team-member"><div class="team-member-heading"><div class="member-initial" aria-hidden="true">${esc(m.name.slice(0,1))}</div><h3>${esc(m.name)}${m.uid===state.user.uid?'<span>나</span>':''}</h3>${m.role==='owner'?'<span class="member-role">소유자</span>':''}</div><a href="mailto:${esc(m.email)}">${esc(m.email)}</a><a href="https://github.com/${encodeURIComponent(m.github)}" target="_blank" rel="noopener noreferrer">GitHub · @${esc(m.github)}</a>${m.phone?`<a href="tel:${esc(m.phone)}">${esc(m.phone)}</a>`:''}</article>`).join('')}</div></section>${info('프로젝트와 팀원 정보는 서버에 저장됩니다. 세션·아이디어 맵의 서버 연결은 후속 작업입니다.')}<p class="workspace-status" data-workspace-status role="status" hidden></p><dialog id="workspace-dialog"></dialog>`);
  }
  function renderCreation() {
    const step=creation.step,kind=projectKind(creation.projectType),previousStep=creation.renderedStep??step;creation.renderedStep=step;
    const progress=['제목','목표','초대'].map((label,index)=>`<li class="${index<step?'passed':''}" ${index===step?'aria-current="step"':''}><span class="creation-step-index">0${index+1}</span><strong>${label}</strong>${index<step?`<small>${esc(index===0?creation.name:kind.label)}</small>`:''}</li>`).join('');
    const field=step===0?`<input name="name" aria-labelledby="creation-question" maxlength="100" placeholder="예: 공개SW 4조" autocomplete="off" value="${esc(creation.name)}" required>`:step===1?`<fieldset class="type-options" aria-labelledby="creation-question">${PROJECT_TYPES.map(type=>`<label class="type-choice"><input type="radio" name="projectType" value="${type.id}" ${kind?.id===type.id?'checked':''}><span>${icon(type.id==='game'?'game':'problem')}<strong>${type.label}</strong><small>${type.description}</small></span></label>`).join('')}</fieldset><div class="creation-first-question" ${kind?'':'hidden'}><span>첫 질문</span><p data-first-question>${esc(kind?.question||'')}</p></div>`:`<p class="creation-hint">초대 코드나 링크를 팀원에게 전달하세요. 나중에 초대해도 괜찮아요.</p>${creation.invite?inviteFields(creation.invite):'<button type="button" class="creation-invite-button" data-workspace-action="creation-invite">초대 코드·링크 만들기</button>'}`;
    app.innerHTML=shell(`<section class="project-creation"><header class="creation-header"><button class="text" data-workspace-action="creation-close">← 내 프로젝트</button><div class="creation-track" style="--creation-step:${step}"><span class="creation-pill" aria-hidden="true"></span><ol class="creation-progress" aria-label="프로젝트 만들기 진행">${progress}</ol></div></header><form data-workspace-form="create" data-request-id="${creation.requestId}" class="creation-panel"><h1 id="creation-question">${['프로젝트 제목을 정해 주세요.','어떤 소프트웨어를 만들 건가요?','함께할 팀원을 초대하세요.'][step]}</h1>${field}<p class="workspace-status" data-workspace-status role="status" hidden></p><footer class="creation-actions">${step===1?'<button type="button" class="text" data-workspace-action="creation-back">← 이전</button>':'<span></span>'}<button type="submit" class="primary">${step===0?'다음':step===1?'만들고 다음으로':'시작하기'} ${icon('next')}</button></footer></form></section>`);
    if(previousStep!==step&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)app.querySelector('.creation-pill').animate?.([{transform:`translateX(${previousStep*100}%)`},{transform:`translateX(${step*100}%)`}],{duration:360,easing:'cubic-bezier(.22,.68,0,1)'});
    app.querySelector(step===0?'[name="name"]':step===1?'input:checked, [name="projectType"]':'button[type="submit"]').focus();
  }
  function renderOpening(){
    if(!opening)return '';
    const own=opening.answers.find(answer=>answer.uid===state.user.uid);
    return `<section class="opening-panel"><span class="home-eyebrow">${esc(projectKind(project.projectType).label)} 프로젝트의 첫 질문</span><h2 id="opening-question">${esc(opening.question)}</h2><form data-workspace-form="opening" data-revision="${own?.revision||0}"><textarea name="answer" aria-labelledby="opening-question" maxlength="4000" placeholder="처음 떠오른 생각부터 적어 주세요." required>${esc(own?.content||'')}</textarea><p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions"><button type="submit" class="primary">${own?'수정 저장':'첫 생각 남기기'}</button></div></form>${opening.answers.filter(answer=>answer.uid!==state.user.uid).map(answer=>`<article class="opening-answer"><h3>${esc(members.find(member=>member.uid===answer.uid)?.name||'팀원')}</h3><p>${esc(answer.content)}</p></article>`).join('')}</section>`;
  }
  async function refresh() {
    const version=++epoch;
    profile=null;project=null;members=[];projects=[];opening=null;
    if(state.error){app.innerHTML=shell(`<h1>계정을 확인하지 못했습니다.</h1><p>${esc(state.error)}</p>`);return;}
    if(!state.ready){app.innerHTML=shell('<p class="workspace-pending" role="status">계정 확인 중…</p>');return;}
    if(!state.user){app.innerHTML=shell(`<section class="home-welcome"><h1>팀의 다음 질문을<br>함께 찾아보세요.</h1><p>프로젝트를 만들고 팀원을 초대해 시작하세요.</p><button class="primary" data-workspace-action="login" ${state.configured?'':'disabled'}>${state.emulators?'테스트 계정으로 시작하기':'Google로 시작하기'} ${icon('next')}</button>${!state.configured?'<p>Firebase 웹 설정 후 로그인할 수 있습니다.</p>':''}<a href="?demo=1">로그인 없이 목업 체험하기</a></section>`);return;}
    app.innerHTML=shell('<p class="workspace-pending" role="status">프로젝트를 불러오는 중…</p>');
    try {
      const account=await call('account');if(version!==epoch)return;
      profile=account.profile;projects=account.projects;
      if(!profile||editing){renderProfile();return;}
      if(invitation){const preview=await call('invites.preview',{code:invitation});if(version===epoch)renderInvite(preview);return;}
      if(workspaceId){const result=await call('projects.get',{projectId:workspaceId});if(version!==epoch)return;project=result.project;members=result.members;opening=result.opening||null;renderProject();return;}
      if(creation){renderCreation();return;}
      renderHome();
    } catch(error) {
      if(version!==epoch)return;
      app.innerHTML=shell(`<section class="workspace-load-error"><h1>화면을 불러오지 못했습니다.</h1><p>${esc(errorText(error))}</p><button data-workspace-action="refresh">다시 시도</button><a href="./">내 프로젝트</a><a href="?demo=1">기존 목업 체험</a></section>`);
    }
  }
  function modal() {
    const d=app.querySelector('#workspace-dialog');
    d.innerHTML=`<form data-workspace-form="join"><div class="workspace-modal-heading"><h2>초대 코드로 참여</h2><button type="button" class="icon-button" data-workspace-action="modal-close" aria-label="닫기">${icon('close')}</button></div><label>초대 코드<input name="code" autocomplete="off" spellcheck="false" required placeholder="팀원에게 받은 코드를 입력하세요"></label><p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions"><button type="button" data-workspace-action="modal-close">취소</button><button type="submit" class="primary">초대 확인</button></div></form>`;
    d.showModal();
  }
  function renderInviteTools() {
    const d=app.querySelector('#workspace-dialog');
    d.innerHTML=`<div class="workspace-modal-heading"><h2>팀원 초대</h2><button class="icon-button" data-workspace-action="modal-close" aria-label="닫기">${icon('close')}</button></div><p class="home-description">코드나 링크를 팀원에게 전달하세요.</p>${inviteFields(inviteResult)}<p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions"><button class="danger" data-workspace-action="revoke">이 초대 비활성화</button><button class="primary" data-workspace-action="modal-close">닫기</button></div>`;
    if(!d.open)d.showModal();
  }
  function inviteFields(result){
    const link=new URL(location.pathname,location.origin);link.searchParams.set('invite',result.code);
    return `<div class="invite-fields"><label>초대 코드<div class="copy-field"><input readonly value="${esc(result.code)}" aria-label="초대 코드"><button type="button" data-workspace-action="copy-code" data-value="${esc(result.code)}">복사</button></div></label><label>초대 링크<div class="copy-field"><input readonly value="${esc(link.href)}" aria-label="초대 링크"><button type="button" data-workspace-action="copy-link" data-value="${esc(link.href)}">복사</button></div></label><p class="workspace-info">${new Date(result.expiresAt).toLocaleDateString('ko-KR')}까지 · 최대 ${result.maxUses}명</p></div>`;
  }
  app.addEventListener('click',async event=>{
    const button=event.target.closest('[data-workspace-action]');if(!button||busy)return;
    const action=button.dataset.workspaceAction;
    if(action==='login'){document.querySelector('[data-account-login]').click();return;}
    if(action==='profile'){editing=true;renderProfile();return;}
    if(action==='profile-cancel'){editing=false;await refresh();return;}
    if(action==='create'){creation??={name:'',projectType:'',step:0,requestId:crypto.randomUUID()};renderCreation();return;}
    if(action==='creation-back'){creation.step=0;renderCreation();return;}
    if(action==='creation-close'){if(creation.project){creation=null;await refresh();}else renderHome();return;}
    if(action==='join'){modal();return;}
    if(action==='modal-close'){app.querySelector('#workspace-dialog').close();return;}
    if(action==='refresh'){await refresh();return;}
    busy=true;button.disabled=true;
    try {
      if(action==='creation-invite'){const draft=creation;const result=await call('invites.create',{projectId:draft.project.id});if(creation===draft){draft.invite=result;renderCreation();}}
      if(action==='invite'){const d=app.querySelector('#workspace-dialog');if(inviteResult)renderInviteTools();else{d.innerHTML=`<h2>팀원 초대</h2><p class="home-description">7일 동안 최대 20명이 참여할 수 있는 코드와 링크를 만듭니다. 새로 발급하면 이전 초대는 비활성화됩니다.</p><p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions"><button data-workspace-action="revoke">기존 초대 비활성화</button><button class="primary" data-workspace-action="issue-invite">초대 발급</button><button data-workspace-action="modal-close">닫기</button></div>`;d.showModal();}}
      if(action==='issue-invite'){inviteResult=await call('invites.create',{projectId:project.id});renderInviteTools();}
      if(action==='revoke'){await call('invites.revoke',{projectId:project.id});inviteResult=null;app.querySelector('#workspace-dialog').close();message('초대를 비활성화했습니다. 기존 코드와 링크로는 새로 참여할 수 없습니다.');}
      if(action==='copy-code'||action==='copy-link'){await navigator.clipboard.writeText(button.dataset.value);button.textContent='복사됨';}
    } catch(error){message(errorText(error));}finally{busy=false;button.disabled=false;}
  });
  app.addEventListener('input',event=>{
    if(creation&&event.target.closest('[data-workspace-form="create"]')&&['name','projectType'].includes(event.target.name)){
      creation[event.target.name]=event.target.value;
      if(event.target.name==='projectType'){const preview=app.querySelector('[data-first-question]');preview.textContent=projectKind(creation.projectType)?.question||'';preview.parentElement.hidden=false;}
    }
  });
  app.addEventListener('submit',async event=>{
    const form=event.target.closest('[data-workspace-form]');if(!form)return;event.preventDefault();if(busy)return;
    const kind=form.dataset.workspaceForm,data=Object.fromEntries(new FormData(form));
    if(kind==='create'){
      if(!creation||form.dataset.requestId!==creation.requestId)return;
      if(creation.step===2){location.assign(`?workspace=${creation.project.id}`);return;}
      const field=creation.step===0?'name':'projectType';creation[field]=data[field]||'';
      if(!creation.name.trim()){const status=form.querySelector('[data-workspace-status]');status.hidden=false;status.textContent='프로젝트 이름을 입력해 주세요.';return;}
      if(creation.step===0){creation.step=1;renderCreation();return;}
      if(!projectKind(creation.projectType)){const status=form.querySelector('[data-workspace-status]');status.hidden=false;status.textContent='게임 또는 문제 해결을 선택해 주세요.';return;}
    }
    const version=epoch,uid=state.user?.uid;
    busy=true;form.querySelectorAll('button,input,textarea').forEach(b=>b.disabled=true);
    const status=form.querySelector('[data-workspace-status]');status.textContent='저장 중…';status.hidden=false;
    try {
      if(kind==='profile'){await call('profile.save',data);if(version===epoch){editing=false;await refresh();}}
      if(kind==='create'){const draft=creation,{name,projectType,requestId}=draft;const result=await call('projects.create',{name,projectType,requestId});if(version===epoch&&creation===draft){draft.project=result.project;draft.step=2;renderCreation();}}
      if(kind==='opening'){await call('projects.answer',{projectId:project.id,answer:data.answer,expectedRevision:Number(form.dataset.revision)});if(version===epoch){await refresh();message('첫 답변을 저장했어요.',true);}}
      if(kind==='join')location.assign(`?invite=${encodeURIComponent(data.code.trim())}`);
      if(kind==='accept'){const result=await call('invites.accept',{code:invitation});if(state.user?.uid===uid)location.assign(`?workspace=${result.project.id}`);}
    } catch(error){if(version===epoch)status.textContent=errorText(error);}finally{busy=false;form.querySelectorAll('button,input,textarea').forEach(b=>b.disabled=false);}
  });
  return watch(next=>{if(next.user?.uid!==state?.user?.uid)creation=null;state=next;editing=false;void refresh();});
}
