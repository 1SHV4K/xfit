const encoder = new TextEncoder();
const encode = (data: Uint8Array) => btoa(String.fromCharCode(...data))
  .replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
function decode(value: string) {
  if (!/^[A-Za-z0-9_-]{1,1024}$/.test(value)) throw Error();
  const bytes = Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")), c=>c.charCodeAt(0));
  if (encode(bytes)!==value) throw Error();
  return bytes;
}
export function recoveryKey() {
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  try { return encode(bytes); } finally { bytes.fill(0); }
}
async function key(value: string) {
  if(value.length!==43) throw Error();
  const bytes=decode(value);
  if (bytes.length!==32) throw Error();
  try {
    return await crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["encrypt","decrypt"]);
  } finally { bytes.fill(0); }
}

// No input for bookmarks, library IDs, URLs or arbitrary payloads.
function sample(revision: 1|2) {
  return JSON.stringify({revision,categories:["Demo","Example"],bookmarks:[
    {postId:"1",category:revision===1?"Demo":"Example"},
  ]});
}
function params(iv:Uint8Array<ArrayBuffer>, subject:string, run:string) {
  return {name:"AES-GCM",iv,additionalData:encoder.encode(JSON.stringify(["xbm-lab",1,subject,run])),tagLength:128};
}
export async function seal(secret:string,subject:string,run:string,revision:1|2) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const body=await crypto.subtle.encrypt(params(iv,subject,run),await key(secret),encoder.encode(sample(revision)));
  return JSON.stringify({v:1,iv:encode(iv),body:encode(new Uint8Array(body))});
}
export async function restore(secret:string,subject:string,run:string,serialized:string) {
  if(serialized.length>2048) throw Error();
  const envelope=JSON.parse(serialized);
  if(envelope?.v!==1 || Object.keys(envelope).length!==3 ||
     typeof envelope.iv!=="string" || typeof envelope.body!=="string") throw Error();
  const iv=decode(envelope.iv);
  if(iv.length!==12) throw Error();
  const bytes=await crypto.subtle.decrypt(params(iv,subject,run),await key(secret),decode(envelope.body));
  const value=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  for(const revision of [1,2] as const) if(value===sample(revision)) return revision;
  throw Error();
}
