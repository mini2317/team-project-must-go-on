import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {loadFirebaseConfig} from './firebase-config.mjs';

export function releaseMetadata(source){
  const version=source.match(/^export const RUNNER_VERSION=['"](\d{1,4})['"];$/m)?.[1];
  if(!version||!source.includes('export async function runDocumentQueue'))throw Error('연결 프로그램의 버전을 확인해 주세요.');
  return {version,sha256:createHash('sha256').update(source).digest('hex')};
}

export async function verifyHostedRunner(origin,release,{get=fetch,wait=delay}={}){
  // Hosting propagation can briefly return the preceding release. Never publish a mismatching digest.
  for(let attempt=0;attempt<5;attempt++){
    if(attempt)await wait(3000);
    try{
      const response=await get(origin+'/tmgo-document-runner.mjs',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
      if(response.ok&&createHash('sha256').update(await response.text()).digest('hex')===release.sha256)return;
    }catch{}
  }
  throw Error('사이트의 연결 프로그램이 배포 파일과 달라 업데이트 신호를 보내지 않았어요.');
}

// Hosting must serve these exact bytes before any computer is told to replace its running file.
export async function publishRunnerRelease(){
  const config=await loadFirebaseConfig(),origin=process.env.TMGO_ORIGIN||'https://team-project-must-go-on.web.app';
  if(!config?.databaseURL||process.env.GCLOUD_PROJECT&&process.env.GCLOUD_PROJECT!==config.projectId)throw Error('배포 프로젝트와 Realtime Database 설정을 확인해 주세요.');
  if(!/^https:\/\/[\w.-]+$/.test(origin))throw Error('배포 사이트 주소를 확인해 주세요.');
  const source=await readFile('dist/tmgo-document-runner.mjs','utf8'),release=releaseMetadata(source);
  await verifyHostedRunner(origin,release);
  const instance=new URL(config.databaseURL).hostname.split('.')[0];
  execFileSync(process.platform==='win32'?'npx.cmd':'npx',['--yes','firebase-tools@15.17.0','database:set','/runnerRelease','--data',JSON.stringify(release),'--project',config.projectId,'--instance',instance,'--force'],{stdio:'inherit'});
  console.log(`연결 프로그램 v${release.version} 업데이트 신호를 보냈어요.`);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await publishRunnerRelease();
