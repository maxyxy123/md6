import type Redis from 'ioredis';
// Atomic global rolling log. Redis clock is authoritative; one shared key for all workers.
const script=`local t=redis.call('TIME')
local now=tonumber(t[1])*1000000+tonumber(t[2])
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-1000000)
if redis.call('ZCARD',KEYS[1])>=3000 then return 0 end
local seq=redis.call('INCR',KEYS[2])
redis.call('ZADD',KEYS[1],now,tostring(seq))
redis.call('PEXPIRE',KEYS[1],2000)
return 1`;
export class PaymentLimiter {
 constructor(private redis:Redis){}
 async allow(){try{return Number(await this.redis.eval(script,2,'{bank}:log','{bank}:seq'))===1;}catch{return false;}}
}
// Deterministic reference for tests, not distributed storage.
export class ReferencePaymentLimiter {
 private times:number[]=[];
 allow(now:number){this.times=this.times.filter(t=>t>now-1000);if(this.times.length>=3000)return false;this.times.push(now);return true;}
}
