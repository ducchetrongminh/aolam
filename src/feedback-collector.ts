// Runs on every logged-in page (Layout). Keeps, in this tab only (sessionStorage), the last error
// and the last 5 requests; nothing leaves the device until the person presses "Gửi báo lỗi" on
// /gop-y and has seen it (spec 008). No field contents, no response bodies, no query strings:
// requests are path, status and time only. Every step is wrapped: it must never break a page.
export const COLLECTOR = `(function(){try{
var S=sessionStorage,P=location.pathname;
var get=function(k,d){try{return JSON.parse(S.getItem(k))||d}catch(e){return d}};
var put=function(k,v){try{S.setItem(k,JSON.stringify(v))}catch(e){}};
var cut=function(s,n){return String(s==null?"":s).slice(0,n)};
var err=function(e,m,f,l,c){try{var o={ten:cut(e&&e.name,60),thong_bao:cut(m||(e&&e.message),300),tep:cut(f,2000),dong:l|0,cot:c|0,stack:cut(e&&e.stack,6000)};for(var k in o)if(o[k]===""||o[k]===0)delete o[k];put("aolam-err",o)}catch(x){}};
addEventListener("error",function(ev){err(ev.error,ev.message,ev.filename,ev.lineno,ev.colno)});
addEventListener("unhandledrejection",function(ev){var r=ev.reason;err(r instanceof Error?r:null,r instanceof Error?r.message:"Promise bị từ chối")});
var a=document.getElementById("feedback-link");
if(a&&P!=="/gop-y")a.href="/gop-y?tu="+encodeURIComponent(P);
if(P!=="/gop-y")addEventListener("load",function(){setTimeout(function(){try{
var old=get("aolam-req",[]),now=performance.getEntriesByType("navigation").concat(performance.getEntriesByType("resource")).filter(function(e){return e.name.indexOf(location.origin)===0}).map(function(e){return{duong_dan:cut(new URL(e.name).pathname,200),ma:e.responseStatus|0,ms:Math.round(e.duration)}});
put("aolam-req",old.concat(now).slice(-5))}catch(x){}},0)});
}catch(e){}})();`;
