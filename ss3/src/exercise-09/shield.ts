import {MemoryStore,Store,Rule} from '../exercise-07/limiter';
export type Policy={ip:number;account:number;otp:number};
export type Request={id:string;ip:string;account?:string;action:'order'|'otp'|'browse';now:number};
export class PolicyStore {
 private policy:Policy={ip:120,account:3,otp:3};
 get(){return {...this.policy};}
 update(p:Partial<Policy>){const next={...this.policy,...p};if(Object.values(next).some(n=>!Number.isSafeInteger(n)||n<1))throw new Error('Invalid threshold');this.policy=next;}
}
export class Shield {
 readonly logs:object[]=[];private labeled=0;private falseBlocks=0;
 constructor(public policies=new PolicyStore(),private store:Store=new MemoryStore()){}
 check(r:Request){try{const p=this.policies.get();const rules:Rule[]=[{key:`ip:${r.ip}`,limit:p.ip,ms:60000}];
 if(r.action==='order'&&!r.account)return this.block(r,'authentication',401);
 if(r.action==='order')rules.push({key:`order:${r.account}`,limit:p.account,ms:60000});
 if(r.action==='otp')rules.push({key:`otp:${r.account??r.ip}`,limit:p.otp,ms:300000});
 const result=this.store.consume(rules,r.now);if(!result.allowed)return this.block(r,rules.filter((_,i)=>result.remaining[i]===0).map(x=>x.key.split(':')[0]).join(','),429);
 return {status:200,reason:'allowed'};}catch{return this.block(r,'storage-error',503);}}
 private block(r:Request,reason:string,status:number){this.logs.push({requestId:r.id,ip:r.ip,account:r.account,action:r.action,time:r.now,reason,status,policy:this.policies.get()});return {status,reason};}
 // Labels must come from verified review, not client input.
 recordReviewedLegitimate(blocked:boolean){this.labeled++;if(blocked)this.falseBlocks++;}
 metrics(){return {reviewedLegitimate:this.labeled,falseBlocks:this.falseBlocks,falsePositiveRate:this.labeled?this.falseBlocks/this.labeled:null};}
}
