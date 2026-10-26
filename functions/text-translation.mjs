const targets={ko:'ko',en:'en',zh:'zh-CN',ja:'ja'};
export const translationInput=(texts,language)=>Array.isArray(texts)&&texts.length>0&&texts.length<=30&&Object.hasOwn(targets,language)&&texts.every(t=>typeof t==='string'&&t.trim()&&t.length<=5000)&&texts.reduce((n,t)=>n+t.length,0)<=8000;
// ADC stays on the server. Translation never overwrites project content or accepts a caller-supplied endpoint.
export async function translateTexts(texts,language,projectId,token,fetcher=fetch){
 if(!translationInput(texts,language)||!projectId||!token)throw Error('Translation configuration unavailable');
 const response=await fetcher(`https://translation.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/locations/global:translateText`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json','x-goog-user-project':projectId},body:JSON.stringify({contents:texts,targetLanguageCode:targets[language],mimeType:'text/plain'}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!response.ok)throw Error('Translation unavailable');
 const raw=await response.text();if(raw.length>262144)throw Error('Oversize translation');
 const data=JSON.parse(raw);if(!Array.isArray(data.translations)||data.translations.length!==texts.length||data.translations.some(t=>typeof t.translatedText!=='string'||t.translatedText.length>20000))throw Error('Invalid translation');
 return data.translations.map(t=>t.translatedText);
}
