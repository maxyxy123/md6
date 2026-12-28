import {randomUUID} from 'node:crypto';
import type {Cache} from './cache.ts';
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
export class BusyError extends Error {}
export class LockedProducts<T> {
  cache:Cache;load:(id:string)=>Promise<T>;leaseMs:number;waitMs:number;attempts:number;
  constructor(cache:Cache,load:(id:string)=>Promise<T>,leaseMs=2000,waitMs=25,attempts=100){
    this.cache=cache;this.load=load;this.leaseMs=leaseMs;this.waitMs=waitMs;this.attempts=attempts;
  }
  async getProductWithLock(id:string,version:number){
    const key='shopfast:lock-demo:product:'+encodeURIComponent(id)+':v'+version;
    const lock=key+':lock';
    for(let i=0;i<this.attempts;i++){
      const cached=await this.cache.get(key);if(cached!==null)return JSON.parse(cached) as T;
      const token=randomUUID();
      if(!await this.cache.acquire(lock,token,this.leaseMs)){await sleep(this.waitMs+Math.floor(Math.random()*10));continue;}
      try{
        const again=await this.cache.get(key);if(again!==null)return JSON.parse(again) as T;
        const product=await this.load(id);
        const ttl=300+Math.floor(Math.random()*61);
        // Atomic ownership check + cache publication: expired owner cannot overwrite.
        if(!await this.cache.publish(lock,token,key,JSON.stringify(product),ttl))throw new BusyError('Lease expired; retry request');
        return product;
      }finally{await this.cache.release(lock,token).catch(()=>{});}
    }
    throw new BusyError('Cache rebuild timeout; retry later');
  }
}
