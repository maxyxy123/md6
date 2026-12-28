import {createConnection} from 'node:net';
import {createHash} from 'node:crypto';

export interface Cache {
  get(k:string):Promise<string|null>;
  set(k:string,v:string,ttl:number):Promise<void>; // seconds
  del(k:string):Promise<void>;
  acquire(k:string,token:string,ms:number):Promise<boolean>;
  release(k:string,token:string):Promise<void>;
  publish(k:string,token:string,key:string,value:string,ttl:number):Promise<boolean>;
}
export class MemoryCache implements Cache {
  data = new Map<string,{value:string,expiry:number}>();
  online=true;
  check(){if(!this.online) throw Error('Redis unavailable');}
  read(k:string){this.check();const x=this.data.get(k);if(!x)return null;
    if(x.expiry<=Date.now()){this.data.delete(k);return null;}return x.value;}
  async get(k:string){return this.read(k);}
  async set(k:string,v:string,ttl:number){this.check();this.data.set(k,{value:v,expiry:Date.now()+ttl*1000});}
  async del(k:string){this.check();this.data.delete(k);}
  async acquire(k:string,token:string,ms:number){if(this.read(k)!==null)return false;
    this.data.set(k,{value:token,expiry:Date.now()+ms});return true;}
  async release(k:string,token:string){if(this.read(k)===token)this.data.delete(k);}
  async publish(k:string,token:string,key:string,value:string,ttl:number){
    if(this.read(k)!==token)return false;await this.set(key,value,ttl);return true;
  }
}
// Minimal RESP2 adapter: one bounded command/connection, localhost Redis only.
// Production: use pooled authenticated/TLS Redis client.
export class RedisCache implements Cache {
  host:string;port:number;
  constructor(host='127.0.0.1',port=6379){this.host=host;this.port=port;}
  command(...args:string[]):Promise<string|number|null>{
    return new Promise((resolve,reject)=>{
      const s=createConnection({host:this.host,port:this.port});let buf=Buffer.alloc(0);
      const done=(err:Error|null,value?:string|number|null)=>{s.destroy();err?reject(err):resolve(value??null);};
      s.setTimeout(250,()=>done(Error('Redis timeout')));
      s.on('error',err=>done(err));s.on('end',()=>done(Error('Redis closed')));
      s.on('connect',()=>s.write(Buffer.concat([Buffer.from('*'+args.length+'\r\n'),...args.flatMap(a=>{
        const b=Buffer.from(a);return [Buffer.from('$'+b.length+'\r\n'),b,Buffer.from('\r\n')];
      })])));
      s.on('data',chunk=>{buf=Buffer.concat([buf,chunk]);const e=buf.indexOf('\r\n');if(e<0)return;
        const t=String.fromCharCode(buf[0]),v=buf.subarray(1,e).toString();
        if(t==='-')return done(Error(v));if(t==='+')return done(null,v);
        if(t===':')return done(null,Number(v));if(t==='$'){
          const n=Number(v);if(n===-1)return done(null,null);
          if(buf.length>=e+2+n+2)return done(null,buf.subarray(e+2,e+2+n).toString());
        }else done(Error('Unexpected RESP type'));
      });
    });
  }
  async get(k:string){return await this.command('GET',k) as string|null;}
  async set(k:string,v:string,ttl:number){await this.command('SET',k,v,'EX',String(ttl));}
  async del(k:string){await this.command('DEL',k);}
  async acquire(k:string,t:string,ms:number){return await this.command('SET',k,t,'NX','PX',String(ms))==='OK';}
  async release(k:string,t:string){await this.command('EVAL',"if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",'1',k,t);}
  async publish(k:string,t:string,key:string,v:string,ttl:number){
    return await this.command('EVAL',"if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('SET',KEYS[2],ARGV[2],'EX',ARGV[3]); return 1 else return 0 end",'2',k,key,t,v,String(ttl))===1;
  }
}
export const policies={product:{ttl:300,slots:512},catalog:{ttl:60,slots:256},category:{ttl:86400,slots:32},cart:{ttl:120,slots:256}} as const;
export type Kind=keyof typeof policies;
export class CacheLayer {
  cache:Cache;
  metrics=Object.fromEntries(Object.keys(policies).map(k=>[k,{hit:0,miss:0,error:0,bypass:0}])) as Record<Kind,{hit:number,miss:number,error:number,bypass:number}>;
  constructor(cache:Cache){this.cache=cache;}
  slot(kind:Kind,identity:string){const h=createHash('sha256').update(identity).digest().readUInt32BE(0);
    return 'shopfast:'+kind+':slot:'+h%policies[kind].slots;}
  async read<T>(kind:Kind,identity:string,version:number,load:()=>T|Promise<T>):Promise<T>{
    const key=this.slot(kind,identity),m=this.metrics[kind];
    try{const raw=await this.cache.get(key);if(raw){const x=JSON.parse(raw);
      if(x.identity===identity&&x.version===version){m.hit++;return x.value as T;}}}
    catch{m.error++;}m.miss++;
    const value=await load();
    try{const payload=JSON.stringify({identity,version,value});
      if(Buffer.byteLength(payload)<=65536)await this.cache.set(key,payload,policies[kind].ttl);
      else m.bypass++;
    }catch{m.error++;}
    return value;
  }
  async invalidate(kind:Kind,id:string){try{await this.cache.del(this.slot(kind,id));}catch{this.metrics[kind].error++;}}
  report(){return Object.fromEntries(Object.entries(this.metrics).map(([k,v])=>[k,{...v,hitRate:v.hit+v.miss?+(100*v.hit/(v.hit+v.miss)).toFixed(2):0}]));}
}
