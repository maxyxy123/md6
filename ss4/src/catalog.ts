import {CacheLayer} from './cache.ts';
import {Repository} from './db.ts';
import type {Filter} from './db.ts';
const categories=new Set(['all','phone','laptop']),brands=new Set(['acme','nova']);
export function normalize(q:URLSearchParams):Filter{
  if(q.toString().length>512)throw Error('Filter too long');
  const allowed=new Set(['category','brand','min','max','sort','page']);
  for(const k of q.keys())if(!allowed.has(k)|| (k!=='brand'&&q.getAll(k).length>1))throw Error('Invalid parameter');
  const category=(q.get('category')??'all').trim().toLowerCase();
  const list=q.getAll('brand').flatMap(x=>x.split(',')).map(x=>x.trim().toLowerCase());
  if(list.length>8||list.some(x=>!brands.has(x))||!categories.has(category))throw Error('Invalid filter');
  const integer=(name:string,d:number,max:number)=>{const s=q.get(name);if(s===null)return d;if(!/^\d+$/.test(s))throw Error('Invalid '+name);
    const n=Number(s);if(!Number.isSafeInteger(n)||n>max)throw Error('Invalid '+name);return n;};
  const min=integer('min',0,1000000000),max=integer('max',1000000000,1000000000),page=integer('page',1,1000);
  const sort=q.get('sort')??'price-asc';
  if(min>max||page<1||!['price-asc','price-desc','name'].includes(sort))throw Error('Invalid filter');
  return {category,brands:[...new Set(list)].sort(),min,max,sort:sort as Filter['sort'],page};
}
export class CatalogService {
  cache:CacheLayer;repo:Repository;
  constructor(cache:CacheLayer,repo:Repository){this.cache=cache;this.repo=repo;}
  async list(q:URLSearchParams){
    const f=normalize(q);if(f.page>3){this.cache.metrics.catalog.bypass++;return this.repo.list(f);}
    const version=this.repo.epoch('catalog');return this.cache.read('catalog',JSON.stringify(f),version,()=>this.repo.list(f));
  }
  async categories(){return this.cache.read('category','all',this.repo.epoch('category'),()=>this.repo.categories());}
  async cart(user:string){return this.cache.read('cart',user,this.repo.cartVersion(user),()=>this.repo.cart(user));}
  async updateCart(user:string,items:unknown[]){this.repo.setCart(user,items);await this.cache.invalidate('cart',user);}
}
