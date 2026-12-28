import {Repository} from './db.ts';
type Operation={kind:'reserve'|'cancel',order:string,product:string,qty:number};
type Result={ok:boolean,status:string};
type Pending={op:Operation,resolve:(r:Result)=>void,reject:(e:unknown)=>void};
export class InventoryService {
  repo:Repository; queue:Pending[]=[];timer:ReturnType<typeof setTimeout>|null=null;batchWrites=0;
  constructor(repo:Repository){this.repo=repo;}
  reserve(order:string,product:string,qty:number){return this.enqueue({kind:'reserve',order,product,qty});}
  cancel(order:string){return this.enqueue({kind:'cancel',order,product:'',qty:0});}
  enqueue(op:Operation):Promise<Result>{
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(op.order)||(op.kind==='reserve'&&(!Number.isSafeInteger(op.qty)||op.qty<=0||op.qty>10000)))return Promise.reject(Error('Invalid order'));
    if(this.queue.length>=2000)return Promise.reject(Error('Queue full'));
    return new Promise((resolve,reject)=>{this.queue.push({op,resolve,reject});
      if(!this.timer)this.timer=setTimeout(()=>this.flush(),20);});
  }
  flush(){
    this.timer=null;const batch=this.queue.splice(0,200);if(!batch.length)return;
    try{
      const results=this.repo.tx(()=>{
        const stocks=new Map<string,number>(),changed=new Set<string>();
        const getStock=(id:string)=>{if(!stocks.has(id)){const row=this.repo.db.prepare('SELECT stock FROM products WHERE id=?').get(id);
          if(!row)return undefined;stocks.set(id,Number(row.stock));}return stocks.get(id);};
        const out:Result[]=[];
        for(const {op} of batch){
          const old=this.repo.db.prepare('SELECT * FROM orders WHERE id=?').get(op.order);
          if(op.kind==='cancel'){
            if(!old){out.push({ok:false,status:'NOT_FOUND'});continue;}
            if(old.status==='CANCELLED'){out.push({ok:true,status:'CANCELLED'});continue;}
            const id=String(old.product),stock=getStock(id);if(stock===undefined)throw Error('Missing product');
            stocks.set(id,stock+Number(old.qty));changed.add(id);
            this.repo.db.prepare("UPDATE orders SET status='CANCELLED' WHERE id=?").run(op.order);
            out.push({ok:true,status:'CANCELLED'});continue;
          }
          if(old){out.push(old.product===op.product&&old.qty===op.qty?{ok:old.status==='RESERVED',status:String(old.status)}:{ok:false,status:'CONFLICT'});continue;}
          const stock=getStock(op.product);
          if(stock===undefined||stock<op.qty){out.push({ok:false,status:'OUT_OF_STOCK'});continue;}
          stocks.set(op.product,stock-op.qty);changed.add(op.product);
          this.repo.db.prepare("INSERT INTO orders VALUES(?,?,?,'RESERVED')").run(op.order,op.product,op.qty);
          out.push({ok:true,status:'RESERVED'});
        }
        for(const id of changed)this.repo.db.prepare('UPDATE products SET stock=?,version=version+1 WHERE id=?').run(stocks.get(id)!,id);
        if(changed.size)this.repo.bump('catalog');
        return {out,writes:changed.size};
      });
      this.batchWrites+=results.writes;batch.forEach((p,i)=>p.resolve(results.out[i]));
    }catch(e){batch.forEach(p=>p.reject(e));}
    if(this.queue.length&&!this.timer)this.timer=setTimeout(()=>this.flush(),20);
  }
}
