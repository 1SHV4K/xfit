import { GoogleSession, LabError } from "./auth";
import { restore, seal } from "./crypto";

const marker="xbm-drive-lab-v1";
const files="/drive/v3/files";
const fields="id,name,appProperties,size";
const mimeType="application/json";
type Item={id:string;run:string};

function parse(file:{id?:unknown; name?:unknown; size?:unknown; appProperties?:{lab?:unknown; run?:unknown}}): Item {
  const run=file?.appProperties?.run;
  if(file?.appProperties?.lab!==marker || typeof run!=="string" ||
     !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(run) ||
     file.name!==marker+"-"+run || typeof file.id!=="string" ||
     !/^[\w-]{1,256}$/.test(file.id) || !(Number(file.size)>0 && Number(file.size)<=2048))
    throw new LabError("Invalid test file metadata.");
  return {id:file.id,run};
}

export class DriveLab {
  constructor(private session:GoogleSession) {}
  private get subject() {
    if(!this.session.profile) throw new LabError("Sign in first.");
    return this.session.profile.sub;
  }

  async create(secret:string) {
    const run=crypto.randomUUID();
    const subject=this.subject;
    const encrypted=await seal(secret,subject,run,1);
    if(subject!==this.subject) throw new LabError("Google account changed.");
    const metadata={name:marker+"-"+run,mimeType,parents:["appDataFolder"],appProperties:{lab:marker,run}};
    const boundary=crypto.randomUUID();
    const part=(body:string)=>"--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+body+"\r\n";
    const result=await this.session.drive("/upload"+files+"?uploadType=multipart&fields="+fields,{
      method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},
      body:part(JSON.stringify(metadata))+part(encrypted)+"--"+boundary+"--\r\n",
    });
    const item=parse(await result.json());
    if(item.run!==run) throw Error();
    return item;
  }

  async list() {
    const query=new URLSearchParams({spaces:"appDataFolder",
      q:"trashed = false and appProperties has { key='lab' and value='"+marker+"' }",
      fields:"nextPageToken,files("+fields+")",pageSize:"100"});
    const items:Item[]=[];
    for(let page=0;page<10;page++){
      const result=await (await this.session.drive(files+"?"+query)).json();
      items.push(...result.files.map(parse));
      if(!result.nextPageToken) return items;
      query.set("pageToken",result.nextPageToken);
    }
    throw new LabError("Unexpected test collection size.");
  }

  private async verified(run:string,secret:string) {
    const subject=this.subject;
    const matches=(await this.list()).filter(item=>item.run===run);
    const item=matches[0];
    if(!item || matches.length!==1) throw new LabError("Test missing or ambiguous for this account.");
    const response=await this.session.drive(files+"/"+item.id+"?alt=media");
    const revision=await restore(secret,subject,run,await response.text());
    if(subject!==this.subject) throw new LabError("Google account changed.");
    return {...item,revision,subject};
  }

  async download(run:string,secret:string) {
    return (await this.verified(run,secret)).revision;
  }

  async update(run:string,secret:string) {
    const item=await this.verified(run,secret);
    if(item.revision!==1) throw new LabError("Test already updated.");
    const body=await seal(secret,item.subject,run,2);
    if(item.subject!==this.subject) throw new LabError("Google account changed.");
    await this.session.drive("/upload"+files+"/"+item.id+"?uploadType=media",{
      method:"PATCH",headers:{"Content-Type":mimeType},body,
    });
    if(await this.download(run,secret)!==2) throw Error();
  }

  async remove(run:string,secret:string) {
    const item=await this.verified(run,secret);
    if(item.subject!==this.subject) throw new LabError("Google account changed.");
    await this.session.drive(files+"/"+item.id,{method:"DELETE"});
    if((await this.list()).some(row=>row.run===run)) throw Error();
  }
}
