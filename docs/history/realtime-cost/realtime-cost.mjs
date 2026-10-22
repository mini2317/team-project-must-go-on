// 2026-10-19 공식 요금/한도 스냅샷을 이용한 계산. 클라우드 실측이나 청구서가 아니다.
import {pathToFileURL} from 'node:url';

export const sampleCursor={visible:true,scope:'33333333-3333-4333-8333-333333333333',revision:17,x:123.45,y:678.9,
  clientId:'11111111-1111-4111-8111-111111111111',userId:'22222222-2222-4222-8222-222222222222'};
export const payloadBytes=Buffer.byteLength(JSON.stringify(sampleCursor),'utf8');
export const sources={
  checked:'2026-10-19',
  supabasePricing:'https://supabase.com/pricing',
  supabaseMessages:'https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages',
  supabaseLimits:'https://supabase.com/docs/guides/realtime/limits',
  firebasePricing:'https://firebase.google.com/pricing',
  firebaseBilling:'https://firebase.google.com/docs/database/usage/billing',
  firebaseLimits:'https://firebase.google.com/docs/database/usage/limits'
};
function number(value,name,min,max=1e9,integer=false){
  if(!Number.isFinite(value)||value<min||value>max||integer&&!Number.isInteger(value))throw new Error(`${name}: 유효하지 않은 값`);
  return value;
}
export function messageOverageUSD(messages){
  number(messages,'messages',0,1e15);
  return Math.ceil(Math.max(0,messages-5_000_000)/1_000_000)*2.5;
}
export function estimate({members=5,hz=20,movingFraction=.2,teamHours=20,activeDays=20,concurrentTeams=1,downloadMultiplier=1}={}){
  number(members,'members',2,100,true);number(hz,'hz',0,60);number(movingFraction,'movingFraction',0,1);
  number(teamHours,'teamHours',0,1e6);number(activeDays,'activeDays',1,31,true);
  number(concurrentTeams,'concurrentTeams',1,1000,true);number(downloadMultiplier,'downloadMultiplier',1,100);
  const sends=members*hz*movingFraction*teamHours*3600,receives=sends*(members-1),messages=sends+receives;
  const payloadDownloadBytes=receives*payloadBytes,downloadBytes=payloadDownloadBytes*downloadMultiplier;
  const connections=members*concurrentTeams,peakWrites=members*hz*concurrentTeams,peakEvents=peakWrites*members;
  return {
    kind:'estimated_cursor_usage_not_cloud_measurement',
    assumptions:{members,hz,movingFraction,teamHours,activeDays,concurrentTeams,downloadMultiplier,payloadBytes,
      note:'teamHours는 모든 팀의 회의 시간을 합한 값. 이동 외 heartbeat/Presence/재접속/초기 동기화는 제외. 일별 사용량은 균등하다고 가정.'},
    traffic:{sends,receives,messages,payloadDownloadBytes,downloadBytes,connections,allMovingPeakWritesPerSecond:peakWrites,allMovingPeakEventsPerSecond:peakEvents},
    supabase:{freeMessagesWithinQuota:messages<=2_000_000,freeConnectionsWithinLimit:connections<=200,
      freeAllMovingRateWithinLimit:peakEvents<=100,proAllMovingRateWithinDefaultLimit:peakEvents<=500,
      proMessageOverageUSD:messageOverageUSD(messages),
      proPlanPlusMessagesUSD:25+messageOverageUSD(messages),
      note:'단일 Micro 프로젝트/compute credit 가정. 연결 초과·추가 egress·다른 프로젝트/기능·세금 제외. 초과 과금은 spend cap 해제 필요.'},
    firebase:{sparkPayloadLowerBoundWithinMonthlyQuota:payloadDownloadBytes<=10e9,sparkConnectionsWithinLimit:connections<=100,
      allMovingWritesWithinDocumentedLimit:peakWrites<=1000,
      blazeDownloadUSD:Math.max(0,downloadBytes-activeDays*360e6)/1e9,
      note:'GB=10^9로 계산. Blaze 무료량은 일별 360MB, 다운로드 $1/GB. 실제 protocol/TLS/재접속 바이트와 DB storage·다른 제품·세금 제외.'}
  };
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  console.log(JSON.stringify({sources,cloudMeasurement:{status:'not_run',reason:'양쪽 테스트 프로젝트 미준비. 지연/누락률 수치 없음.'},
    scenarios:[10,20,100].flatMap(teamHours=>[1,2,3].map(downloadMultiplier=>estimate({teamHours,downloadMultiplier})))},null,2));
}
