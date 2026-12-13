"use strict";
const $=id=>document.getElementById(id);
const inputs=["original","comparison"].map($);
const maxBytes=20*1024*1024, maxPixels=16000000;
let epoch=0, busy=false, output=null, record=null;
const say=s=>{$("status").textContent=s;};
function sync(){
 const allowed=$("consent").checked && !!inputs[0].files[0] && !busy;
 $("hash").disabled=!allowed; $("clean").disabled=!allowed;
 $("save").disabled=!allowed||!output; $("receipt").disabled=!allowed||!record;
}
function invalidate(){epoch++;output=null;record=null;sync();say("Session results cleared.");}
for(const el of [$("consent"),...inputs])el.addEventListener("change",invalidate);
function file(el){const f=el.files[0];if(!f)return null;if(!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size===0||f.size>maxBytes)throw Error("Select a JPEG, PNG or WebP up to 20 MiB.");return f;}
async function digest(f){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");}
async function run(work){
 if(busy||!$("consent").checked)return;
 const token=epoch;busy=true;sync();
 try{const f=file(inputs[0]);if(!f)throw Error("Select an original file.");await work(f,()=>token===epoch&&$("consent").checked);}
 catch(e){if(token===epoch)say("Error: "+e.message);}
 finally{busy=false;sync();}
}
$("hash").addEventListener("click",()=>run(async(f,current)=>{
 const second=file(inputs[1]);const firstHash=await digest(f);const secondHash=second?await digest(second):null;
 if(!current())return;
 record={schema:"ghost54.local-record.v1",createdAt:new Date().toISOString(),operation:"exact-file-hash",sha256:firstHash,comparisonSha256:secondHash,exactMatch:secondHash===null?null:firstHash===secondHash,attested:false};
 say(JSON.stringify(record,null,2));
}));
$("clean").addEventListener("click",()=>run(async(f,current)=>{
 const bitmap=await createImageBitmap(f);
 try{if(bitmap.width*bitmap.height>maxPixels)throw Error("Image exceeds 16 megapixels.");
 const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");ctx.drawImage(bitmap,0,0);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));canvas.width=0;canvas.height=0;
 if(!blob)throw Error("Image encoding failed.");
 if(!current())return;output=blob;say("PNG ready. Original metadata is not copied by this re-encoding path; no forensic metadata verification is performed. Visible details remain.");
 }finally{bitmap.close();}
}));
function download(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$("save").addEventListener("click",()=>{if($("consent").checked&&output&&!busy)download(output,"ghost54-reencoded.png");});
$("receipt").addEventListener("click",()=>{if(!$("consent").checked||!record||busy)return;const checks=[...document.querySelectorAll(".check:checked")].map(e=>e.value);download(new Blob([JSON.stringify({...record,selfReportedChecks:checks},null,2)],{type:"application/json"}),"ghost54-local-record.json");});
$("reset").addEventListener("click",()=>{for(const el of inputs)el.value="";$("consent").checked=false;for(const el of document.querySelectorAll(".check"))el.checked=false;invalidate();});
sync();
