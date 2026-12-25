export type Plan='Free'|'Pro'|'Enterprise';
export type Rule={key:string;limit:number;ms:number};
export interface Store { consume(rules:Rule[],now:number): {allowed:boolean;remaining:number[];retryMs:number}; }
export class MemoryStore implements Store {
 private data=new Map<string,{start:number;count:number}>();
 consume(rules:Rule[],now:number){
  const rows=rules.map(r=>{const start=Math.floor(now/r.ms)*r.ms;const old=this.data.get(r.key);return old?.start===start?old:{start,count:0};});
  const blocked=rules.map((r,i)=>rows[i].count>=r.limit);
  const allowed=!blocked.some(Boolean);
  if(allowed)rules.forEach((r,i)=>{rows[i].count++;this.data.set(r.key,rows[i]);});
  return {allowed,remaining:rules.map((r,i)=>Math.max(0,r.limit-rows[i].count)),retryMs:Math.max(0,...rules.map((r,i)=>blocked[i]?rows[i].start+r.ms-now:0))};
 }
}
export class TierLimiter {
 constructor(private store:Store,public keys=new Map<string,{seller:string;plan:Plan;revoked?:boolean}>()){}
 check(apiKey:string|undefined,ip:string,report:boolean,now:number){
  const account=apiKey?this.keys.get(apiKey):undefined;
  const valid=account&&!account.revoked;
  const plan=valid?account.plan:'Free';const id=valid?`seller:${account.seller}`:`invalid:${ip}`;
  const [minute,day]=({Free:[60,5000],Pro:[600,200000],Enterprise:[6000,Infinity]})[plan];
  const rules:Rule[]=[{key:id+':minute',limit:minute,ms:60000},{key:id+':day',limit:day,ms:86400000}];
  if(report)rules.push({key:id+':report',limit:10,ms:3600000});
  const result=this.store.consume(rules,now);
  const headers:Record<string,string>={};rules.forEach((r,i)=>{const name=r.key.split(':').pop();headers[`X-RateLimit-${name}-Remaining`]=Number.isFinite(result.remaining[i])?String(result.remaining[i]):'unlimited';headers[`X-RateLimit-${name}-Limit`]=Number.isFinite(r.limit)?String(r.limit):'unlimited';});
  if(!result.allowed)headers['Retry-After']=String(Math.ceil(result.retryMs/1000));
  return {status:!result.allowed?429:valid?200:401,headers,message:!result.allowed?'Quota exceeded':valid?'OK':'Missing, invalid or revoked API key'};
 }
}
