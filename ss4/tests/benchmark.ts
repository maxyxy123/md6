import {performance} from 'node:perf_hooks';
import {MemoryCache,CacheLayer} from '../src/cache.ts';
import {LockedProducts} from '../src/lock.ts';
import {Repository} from '../src/db.ts';
import {InventoryService} from '../src/inventory.ts';
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
const repo=new Repository(),redis=new MemoryCache(),cache=new CacheLayer(redis);
let reads=0;const load=async()=>{reads++;await sleep(40);return {id:'A'};};
let t=performance.now();await Promise.all(Array.from({length:200},()=>load()));
console.log('B6 before:',JSON.stringify({requests:200,dbQueries:reads,wallMs:+(performance.now()-t).toFixed(2)}));
reads=0;const locked=new LockedProducts(redis,load);t=performance.now();
await Promise.all(Array.from({length:200},()=>locked.getProductWithLock('A',1)));
console.log('B6 after:',JSON.stringify({requests:200,dbQueries:reads,wallMs:+(performance.now()-t).toFixed(2)}));
const inv=new InventoryService(repo);
t=performance.now();const orders=await Promise.all(Array.from({length:400},(_,i)=>inv.reserve('O'+i,'A',1)));
console.log('B8 burst:',JSON.stringify({requests:400,accepted:orders.filter(x=>x.ok).length,rejected:orders.filter(x=>!x.ok).length,stock:repo.findById('A')?.stock,stockRowWrites:inv.batchWrites,wallMs:+(performance.now()-t).toFixed(2)}));
console.log('B9 synthetic DB latency, 30 sequential reads/type; in-memory Redis substitute');
for(const kind of ['product','catalog','category','cart'] as const){
  const delay={product:25,catalog:80,category:20,cart:15}[kind];let queries=0;
  const origin=async()=>{queries++;await sleep(delay);return {kind,value:123};};
  t=performance.now();for(let i=0;i<30;i++)await origin();const before=(performance.now()-t)/30;
  queries=0;t=performance.now();const timings:number[]=[];
  for(let i=0;i<30;i++){const start=performance.now();await cache.read(kind,'bench',1,origin);timings.push(performance.now()-start);}
  const after=(performance.now()-t)/30;const hitAvg=timings.slice(1).reduce((a,b)=>a+b,0)/29;
  console.log(JSON.stringify({kind,requests:30,beforeAvgMs:+before.toFixed(3),afterAvgMs:+after.toFixed(3),warmHitAvgMs:+hitAvg.toFixed(3),dbBefore:30,dbAfter:queries,...cache.report()[kind]}));
}
repo.close();
