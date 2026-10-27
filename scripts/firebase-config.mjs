import {readFile} from 'node:fs/promises';

// 브라우저 설정만 허용한다. 서버 키가 섞인 파일은 빌드하지 않는다.
export function browserConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('firebase.config.json에 웹 앱의 firebaseConfig 객체를 넣어 주세요.');
  const fields=['apiKey','authDomain','projectId','appId'];
  const allowed=[...fields,'storageBucket','messagingSenderId','measurementId','databaseURL'];
  if (Object.keys(value).some(key=>!allowed.includes(key))) throw new Error('firebase.config.json에는 Firebase 웹 앱 설정만 넣어 주세요. 서버 키나 다른 환경변수는 허용하지 않습니다.');
  if (fields.some(key=>typeof value[key]!=='string'||!value[key].trim())) throw new Error('firebase.config.json의 apiKey·authDomain·projectId·appId를 모두 입력해 주세요.');
  if (!/^[a-z0-9.-]+$/i.test(value.authDomain)) throw new Error('authDomain은 https://나 경로 없이 도메인만 입력해 주세요.');
  // databaseURL is public too; it lets members read the live slides copy (database.rules.json decides who).
  if (value.databaseURL!==undefined&&!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebasedatabase\.app|firebaseio\.com)\/?$/i.test(value.databaseURL)) throw new Error('databaseURL은 Firebase Realtime Database 주소여야 합니다.');
  return Object.fromEntries([...fields,...(value.databaseURL?['databaseURL']:[])].map(key=>[key,value[key]]));
}

export async function loadFirebaseConfig(path='firebase.config.json') {
  let source;
  try { source=await readFile(path,'utf8'); }
  catch (error) { if(error.code==='ENOENT')return null;throw error; }
  let value;
  try { value=JSON.parse(source); }
  catch { throw new Error('firebase.config.json은 JSON 객체여야 합니다. const 선언이나 주석을 빼 주세요.'); }
  return browserConfig(value);
}
