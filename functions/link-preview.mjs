import {lookup as dnsLookup} from 'node:dns';
import {isIP,BlockList} from 'node:net';
import http from 'node:http';
import https from 'node:https';

// A public link may never lead the server to loopback, private, link-local (cloud metadata), shared, multicast or
// reserved addresses, including IPv6 forms that embed an IPv4 address.
// Two lists: a single BlockList would also match every IPv4 address against the IPv4-mapped IPv6 rule.
const blocked4=new BlockList(),blocked6=new BlockList();
for(const [net,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]])blocked4.addSubnet(net,bits,'ipv4');
for(const [net,bits] of [['::',127],['::ffff:0:0',96],['64:ff9b::',96],['64:ff9b:1::',48],['100::',64],['2001::',32],['2001:db8::',32],['2002::',16],['fc00::',7],['fe80::',10],['ff00::',8]])blocked6.addSubnet(net,bits,'ipv6');
export const publicAddress=address=>{const family=isIP(address);return family===4?!blocked4.check(address,'ipv4'):family===6&&!blocked6.check(address,'ipv6');};

// Only plain http(s) on the default ports, without credentials, to a dotted public name or a public address.
export function previewUrl(value){
  let url;try{url=new URL(value);}catch{return null;}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port&&!['80','443'].includes(url.port))return null;
  const host=url.hostname.replace(/^\[|\]$/g,'').replace(/\.$/,'');
  if(isIP(host)?!publicAddress(host):!host.includes('.')||/(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa)$/i.test(host))return null;
  url.hash='';return url;
}

// Every connection resolves through this check, so a name that later resolves to an internal address (rebinding)
// is refused at the moment of connecting, not only when the URL was first read.
export function safeLookup(hostname,options,callback){
  dnsLookup(hostname,{all:true,verbatim:true},(err,addresses)=>{
    if(err)return callback(err);
    if(!addresses.length||addresses.some(a=>!publicAddress(a.address)))return callback(Object.assign(new Error('blocked address'),{code:'EBLOCKED'}));
    if(options?.all)return callback(null,addresses);
    callback(null,addresses[0].address,addresses[0].family);
  });
}

const MAX_BYTES=262144,TIMEOUT=5000,MAX_REDIRECTS=3,HTML=/^\s*(text\/html|application\/xhtml\+xml)/i;
export class LinkPreviewError extends Error{constructor(reason){super(reason);this.reason=reason;}}

function request(url,{deadline}){
  return new Promise((resolve,reject)=>{
    let done=false;const end=(fn,value)=>{if(!done){done=true;clearTimeout(timer);fn(value);}};
    const req=(url.protocol==='https:'?https:http).request(url,{method:'GET',lookup:safeLookup,agent:false,headers:{'user-agent':'TeamProjectMustGoOn-LinkPreview/1.0','accept':'text/html,application/xhtml+xml','accept-language':'ko,en;q=0.8'}},res=>{
      const head={status:res.statusCode,location:res.headers.location,type:String(res.headers['content-type']||'')};
      if(head.status!==200||!HTML.test(head.type)){res.destroy();return end(resolve,{...head,body:Buffer.alloc(0)});}
      const chunks=[];let size=0;const finish=()=>end(resolve,{...head,body:Buffer.concat(chunks).subarray(0,MAX_BYTES)});
      res.on('data',chunk=>{chunks.push(chunk);size+=chunk.length;if(size>=MAX_BYTES){finish();res.destroy();}});res.on('end',finish);res.on('error',err=>end(reject,err));
    });
    const timer=setTimeout(()=>{req.destroy();end(reject,new Error('timeout'));},Math.max(1,deadline-Date.now()));
    req.on('error',err=>end(reject,err));req.end();
  });
}

function charsetOf(type,body){
  const from=type.match(/charset=["']?([\w-]+)/i)||body.subarray(0,2048).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i);
  try{return new TextDecoder(from?.[1]||'utf-8');}catch{return new TextDecoder('utf-8');}
}
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
const clean=(value,max)=>String(value||'').replace(/<[^>]*>/g,' ').replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(all,code)=>code[0]==='#'?(()=>{const n=code[1].toLowerCase()==='x'?parseInt(code.slice(2),16):+code.slice(1);return n>0&&n<0x110000?String.fromCodePoint(n):'';})():entities[code.toLowerCase()]??all).replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
// Reads only the page's own title, description and site name; the page is data and never followed further.
export function parsePreview(body,type=''){
  const html=charsetOf(type,body).decode(body),meta={};
  for(const tag of html.match(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)||[]){
    const attr=name=>{const m=tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,'i'));return m?m[1]??m[2]??m[3]:undefined;};
    const key=(attr('property')||attr('name')||'').toLowerCase(),content=attr('content');if(key&&content!==undefined&&!(key in meta))meta[key]=content;
  }
  const title=clean(meta['og:title']||meta['twitter:title']||html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1],200),description=clean(meta['og:description']||meta.description||meta['twitter:description'],500),site=clean(meta['og:site_name'],100);
  return title||description?{...(title?{title}:{}),...(description?{description}:{}),...(site?{site}:{})}:null;
}

// Returns the preview, or null when the page is not an HTML page or says nothing; refuses non-public targets.
export async function fetchLinkPreview(value,{send=request}={}){
  let url=previewUrl(value);if(!url)throw new LinkPreviewError('blocked');
  const deadline=Date.now()+TIMEOUT;
  for(let hop=0;;hop++){
    let res;try{res=await send(url,{deadline});}catch(err){throw new LinkPreviewError(err.code==='EBLOCKED'?'blocked':'unavailable');}
    if([301,302,303,307,308].includes(res.status)){
      if(hop>=MAX_REDIRECTS||!res.location)throw new LinkPreviewError('unavailable');
      let next;try{next=previewUrl(new URL(res.location,url).href);}catch{next=null;}if(!next)throw new LinkPreviewError('blocked');url=next;continue;
    }
    if(res.status!==200)throw new LinkPreviewError('unavailable');
    return HTML.test(res.type)?parsePreview(res.body,res.type):null;
  }
}
