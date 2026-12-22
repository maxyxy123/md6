import { Controller, Sse, Post, Body } from '@nestjs/common';
import { BehaviorSubject, interval, merge, map } from 'rxjs';
@Controller('dashboard')
export class DashboardController {
 private state=new BehaviorSubject({orders:0,revenue:0,stockAlert:false});
 @Sse('events') events(){return merge(this.state.pipe(map(data=>({type:'snapshot',data}))),interval(20000).pipe(map(()=>({type:'heartbeat',data:{alive:true}}))));}
 @Post('update') update(@Body() p:any){const old=this.state.value;const next={orders:Number.isFinite(p?.orders)?p.orders:old.orders,revenue:Number.isFinite(p?.revenue)?p.revenue:old.revenue,stockAlert:typeof p?.stockAlert==='boolean'?p.stockAlert:old.stockAlert};this.state.next(next);return next;}
}
