import {createServer} from 'node:http';
import {CacheLayer,MemoryCache,RedisCache} from './cache.ts';
import {Repository} from './db.ts';
import {ProductService} from './product.service.ts';
import {CatalogService} from './catalog.ts';
import {InventoryService} from './inventory.ts';
import {LockedProducts,BusyError} from './lock.ts';
const repo=new Repository(process.env.DB_FILE??'shopfast.sqlite');
const backend=process.env.CACHE_MODE==='memory'?new MemoryCache():new RedisCache();
const cache=new CacheLayer(backend);
const products=new ProductService(cache,repo),catalog=new CatalogService(cache,repo),inventory=new InventoryService(repo);
const locked=new LockedProducts(backend,async id=>repo.findById(id));
const server=createServer(async(req,res)=>{
  const send=(status:number,data:unknown)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  try{
    const u=new URL(req.url??'/','http://localhost');const p=u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const method=req.method;
    const body=async()=>{let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>65536)throw Error('Body too large');}
      const v=JSON.parse(raw||'{}');if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid body');return v;};
    if(method==='GET'&&u.pathname==='/metrics')return send(200,cache.report());
    if(method==='GET'&&u.pathname==='/categories')return send(200,await catalog.categories());
    if(method==='GET'&&u.pathname==='/catalog')return send(200,await catalog.list(u.searchParams));
    if(p[0]==='products'&&p.length===2){
      if(method==='GET'){const v=await products.findOne(p[1]);return send(v?200:404,v);}
      if(method==='PATCH')return send(200,await products.update(p[1],await body()));
    }
    if(method==='GET'&&p[0]==='lock-demo'&&p.length===2){
      const v=repo.version(p[1]);if(v===undefined)return send(404,null);
      try{return send(200,await locked.getProductWithLock(p[1],v));}catch(e){if(e instanceof BusyError)throw e; return send(200,await products.findOne(p[1]));}
    }
    // Demo only: x-user-id stands in for authenticated identity; do not expose publicly.
    if(p[0]==='cart'&&p.length===1){
      const user=req.headers['x-user-id'];if(typeof user!=='string'||!/^[\w-]{1,80}$/.test(user))return send(401,{error:'User required'});
      if(method==='GET')return send(200,await catalog.cart(user));
      if(method==='PUT'){const b=await body();if(!Array.isArray(b.items)||b.items.length>100||b.items.some((x:any)=>!x||typeof x.id!=='string'||!repo.version(x.id)||!Number.isSafeInteger(x.qty)||x.qty<1||x.qty>10000))throw Error('Invalid items');await catalog.updateCart(user,b.items.map((x:any)=>({id:x.id,qty:x.qty})));return send(200,{ok:true});}
    }
    if(method==='POST'&&u.pathname==='/orders'){const b=await body();if(typeof b.order!=='string'||typeof b.product!=='string')throw Error('Invalid order');const r=await inventory.reserve(b.order,b.product,b.qty);return send(r.ok?200:409,r);}
    if(method==='POST'&&p[0]==='orders'&&p[2]==='cancel'&&p.length===3){const r=await inventory.cancel(p[1]);return send(r.ok?200:409,r);}
    return send(404,{error:'Not found'});
  }catch(e){const msg=e instanceof Error?e.message:'Unknown error';return send(e instanceof BusyError||/Redis|ECONNREFUSED|Queue full/.test(msg)?503:400,{error:msg});}
});
server.listen(Number(process.env.PORT??3000),'127.0.0.1',()=>console.log('ShopFast API: http://127.0.0.1:'+ (process.env.PORT??3000)));
