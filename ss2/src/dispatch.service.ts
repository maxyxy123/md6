import { Injectable } from '@nestjs/common';
import { Order } from './dispatch.events';
@Injectable()
export class DispatchService {
 orders:Order[]=[{id:'A',customer:'c1',driver:null,status:'WAITING'},{id:'B',customer:'c2',driver:null,status:'WAITING'}];
 available=new Map<string,boolean>();
 assign(id:string,driver:string){const o=this.orders.find(x=>x.id===id);if(!o||o.status!=='WAITING'||!this.available.get(driver)||this.orders.some(x=>x.driver===driver&&x.status!=='DONE'))return; o.driver=driver;o.status='ASSIGNED';return o;}
 status(id:string,driver:string,status:Order['status']){const o=this.orders.find(x=>x.id===id&&x.driver===driver);if(!o)return;const transitions:Record<string,string[]>={ASSIGNED:['DELIVERING','BLOCKED'],DELIVERING:['BLOCKED','DONE'],BLOCKED:['DELIVERING']};if(!transitions[o.status]?.includes(status))return;o.status=status;return o;}
}
