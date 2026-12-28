import {CacheLayer} from './cache.ts';
import {Repository} from './db.ts';
export class ProductService {
  cache:CacheLayer;repo:Repository;
  constructor(cache:CacheLayer,repo:Repository){this.cache=cache;this.repo=repo;}
  async findOne(id:string){
    const version=this.repo.version(id);if(version===undefined)return null;
    return this.cache.read('product',id,version,()=>this.repo.findById(id));
  }
  async update(id:string,dto:{price?:number,stock?:number}){
    const result=this.repo.update(id,dto); // commit before invalidation
    await this.cache.invalidate('product',id);
    // catalog epoch already incremented inside same DB transaction
    return result;
  }
}
