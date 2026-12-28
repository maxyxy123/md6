import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CacheLayer,MemoryCache} from '../src/cache.ts';
import {Repository} from '../src/db.ts';
import {ProductService} from '../src/product.service.ts';
import {CatalogService,normalize} from '../src/catalog.ts';
import {LockedProducts,BusyError} from '../src/lock.ts';
import {InventoryService} from '../src/inventory.ts';
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
function fixture(){const repo=new Repository(),redis=new MemoryCache(),cache=new CacheLayer(redis);return {repo,redis,cache,products:new ProductService(cache,repo),catalog:new CatalogService(cache,repo)};}
test('B5: reproduce 3 defects before repair',async()=>{
  const {repo}=fixture();let now=0;const bad=new Map<string,{value:unknown,expiry:number}>();
  async function find(id:string){const entry=bad.get('product');if(entry&&entry.expiry>now)return entry.value;const p=repo.findById(id);bad.set('product',{value:p,expiry:Infinity});return p;}
  assert.equal((await find('A') as any).id,'A');assert.equal((await find('B') as any).id,'A');
  repo.update('A',{price:150000});assert.equal((await find('A') as any).price,100000);
  // Original implementation sets no TTL; advance virtual time by 24h on non-expiring fake store.
  now+=86400000;assert.equal((await find('A') as any).price,100000);assert.equal(repo.findById('A')?.price,150000);
  repo.close();
});
test('B5: separate identity, immediate price, TTL, offline and recovery',async()=>{
  const {repo,redis,cache,products}=fixture();
  assert.equal((await products.findOne('A'))?.price,100000);
  assert.equal((await products.findOne('B'))?.id,'B');
  await products.update('A',{price:150000});assert.equal((await products.findOne('A'))?.price,150000);
  redis.online=false;await products.update('A',{price:180000});assert.equal((await products.findOne('A'))?.price,180000);
  redis.online=true;assert.equal((await products.findOne('A'))?.price,180000);
  const key=cache.slot('product','A');redis.data.get(key)!.expiry=Date.now()-1;
  assert.equal(await redis.get(key),null);repo.close();
});
test('B6: 200 concurrent misses rebuild once; DB failure releases lock; bounded wait',async()=>{
  const redis=new MemoryCache();let reads=0;
  const service=new LockedProducts(redis,async()=>{reads++;await sleep(30);return {id:'A'};});
  const all=await Promise.all(Array.from({length:200},()=>service.getProductWithLock('A',1)));
  assert.equal(reads,1);assert.equal(all.length,200);
  let fail=true;const broken=new LockedProducts(redis,async()=>{if(fail)throw Error('DB failed');return 7;});
  await assert.rejects(broken.getProductWithLock('B',1),/DB failed/);fail=false;assert.equal(await broken.getProductWithLock('B',1),7);
  await redis.acquire('shopfast:lock-demo:product:C:v1:lock','other',1000);
  const bounded=new LockedProducts(redis,async()=>0,1000,1,3);
  await assert.rejects(bounded.getProductWithLock('C',1),BusyError);
  await redis.acquire('owner','old',1);await sleep(5);await redis.acquire('owner','new',1000);
  await redis.release('owner','old');assert.equal(await redis.get('owner'),'new');
  assert.equal(await redis.publish('owner','old','data','stale',10),false);
});
test('B7: canonical, price crosses filter, page4 bypass, invalid filters and fixed slots',async()=>{
  const {repo,redis,cache,catalog,products}=fixture();
  const a=new URLSearchParams('brand=nova&brand=acme&max=150000&category=phone');
  const b=new URLSearchParams('category=phone&max=150000&brand=acme,nova');
  assert.deepEqual(normalize(a),normalize(b));assert.equal((await catalog.list(a)).total,1);
  await catalog.list(b);assert.equal(cache.metrics.catalog.hit,1);
  await products.update('B',{price:120000});assert.equal((await catalog.list(a)).total,2);
  await products.update('A',{stock:2});assert.equal((await catalog.list(a)).items.find(x=>x.id==='A')?.stock,2);
  const page4=new URLSearchParams('page=4');await catalog.list(page4);await catalog.list(page4);assert.equal(cache.metrics.catalog.bypass,2);
  await assert.rejects(catalog.list(new URLSearchParams('brand=unknown')));
  await assert.rejects(catalog.list(new URLSearchParams('min=100&max=10')));
  for(let i=0;i<1500;i++)await catalog.list(new URLSearchParams('min='+i));
  assert.ok([...redis.data.keys()].filter(k=>k.startsWith('shopfast:catalog:')).length<=256);
  repo.close();
});
test('B8: 400 orders, no oversell, persistent restart and idempotent cancel',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'shopfast-'));const file=join(dir,'db.sqlite');
  try{
    let repo=new Repository(file);let inventory=new InventoryService(repo);
    const out=await Promise.all(Array.from({length:400},(_,i)=>inventory.reserve('O'+i,'A',1)));
    assert.equal(out.filter(r=>r.ok).length,300);assert.equal(repo.findById('A')?.stock,0);
    assert.ok(inventory.batchWrites<=2);repo.close();
    // Reopen durable DB with a fresh service and empty Redis.
    repo=new Repository(file);inventory=new InventoryService(repo);const redis=new MemoryCache();redis.online=false;
    assert.equal((await inventory.reserve('O0','A',1)).ok,true);assert.equal(repo.findById('A')?.stock,0);
    await Promise.all([inventory.cancel('O0'),inventory.cancel('O0')]);assert.equal(repo.findById('A')?.stock,1);
    assert.equal((await inventory.reserve('new','A',1)).ok,true);assert.equal(repo.findById('A')?.stock,0);
    assert.equal((await inventory.reserve('O0','A',1)).ok,false);repo.close();
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('B9: category/cart isolation and four reads survive Redis failure',async()=>{
  const {repo,redis,cache,catalog,products}=fixture();
  await catalog.updateCart('u1',[{id:'A',qty:1}]);await catalog.updateCart('u2',[{id:'B',qty:2}]);
  assert.notDeepEqual(await catalog.cart('u1'),await catalog.cart('u2'));
  for(let i=0;i<2;i++){await products.findOne('A');await catalog.list(new URLSearchParams());await catalog.categories();await catalog.cart('u1');}
  assert.ok(Object.values(cache.metrics).every(m=>m.hit>=1));
  redis.online=false;await products.update('A',{price:555});
  assert.equal((await products.findOne('A'))?.price,555);assert.equal((await catalog.list(new URLSearchParams())).items[0].price,555);
  assert.ok((await catalog.categories()).length);assert.ok((await catalog.cart('u1')).length);
  redis.online=true;assert.equal((await catalog.list(new URLSearchParams())).items[0].price,555);repo.close();
});
