// Read only first-party static GET responses from a user-supplied Daily Dive capture.
// Never copy request headers, cookies, request bodies, API responses or third-party files.
export function readDailyCapture(har,allowedFile){
 const assets=new Map();
 for(const entry of har?.log?.entries??[]){
  const request=entry.request,response=entry.response,body=response?.content;
  let url;try{url=new URL(request?.url);}catch{continue;}
  if(url.origin!=="https://krillion.io"||request.method!=="GET"||response?.status!==200||typeof body?.text!=="string")continue;
  const path=url.pathname==="/"?"index.html":url.pathname.slice(1);
  if(path!=="index.html"&&!allowedFile(path))continue;
  if(path.split("/").some(s=>!s||s==="."||s===".."||s.includes("\\")||s.includes(":")))continue;
  const bytes=Buffer.from(body.text,body.encoding==="base64"?"base64":"utf8");
  if(bytes.length)assets.set(path,bytes);
 }
 const html=assets.get("index.html")?.toString("utf8");
 if(!html||!html.toLowerCase().includes("daily dive"))throw Error("Capture does not contain the Daily Dive start page.");
 const required=new Set();
 for(const match of html.matchAll(/<(script|link)\b[^>]*>/gi)){
  const tag=match[0];if(/\bnomodule\b/i.test(tag))continue;
  const ref=tag.match(/\b(?:src|href)\s*=\s*"([^"\s]+)"/i)?.[1];
  if(!ref||!ref.startsWith("/_next/static/"))continue;
  required.add(new URL(ref,"https://krillion.io").pathname.slice(1));
 }
 const absent=[...required].filter(p=>!assets.has(p));
 if(absent.length)throw Error("Capture is missing required modern frontend assets: "+absent.join(", "));
 return {assets,html,required:[...required]};
}
