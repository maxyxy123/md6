import { WebSocketGateway, WebSocketServer, SubscribeMessage, ConnectedSocket, MessageBody } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { secure, identity } from './auth';
import { DispatchService } from './dispatch.service';
import { Events, Order } from './dispatch.events';
@WebSocketGateway({namespace:'/dispatch',pingInterval:15000,pingTimeout:10000})
export class DispatchGateway {
 @WebSocketServer() server!:Namespace;
 constructor(private service:DispatchService){}
 afterInit(s:Namespace){secure(s);}
 async handleConnection(s:Socket){const u=identity(s);await s.join('user:'+u.id);if(u.role==='dispatcher')await s.join('operators');if(u.role==='driver'){if(!this.service.available.has(u.id))this.service.available.set(u.id,false);this.presence(u.id,true);}s.emit(Events.snapshot,{orders:this.service.orders.filter(o=>u.role==='dispatcher'||o.customer===u.id||o.driver===u.id),...(u.role==='dispatcher'?{drivers:[...this.service.available]}:{})});}
 private presence(id:string,online:boolean){this.server.to('operators').emit(Events.presence,{id,online,available:this.service.available.get(id)??false});}
 private publish(o:Order){this.server.to('operators').to('user:'+o.customer).to('user:'+o.driver).emit(Events.order,o);}
 @SubscribeMessage(Events.assign) assign(@ConnectedSocket() s:Socket,@MessageBody() p:any){if(identity(s).role!=='dispatcher')return {ok:false,error:'Forbidden'};const o=this.service.assign(p?.orderId,p?.driverId);if(!o)return {ok:false,error:'Không thể phân công'};this.publish(o);return {ok:true};}
 @SubscribeMessage(Events.status) status(@ConnectedSocket() s:Socket,@MessageBody() p:any){const u=identity(s);if(u.role!=='driver')return {ok:false,error:'Forbidden'};const o=this.service.status(p?.orderId,u.id,p?.status);if(!o)return {ok:false,error:'Trạng thái không hợp lệ'};this.publish(o);return {ok:true};}
 @SubscribeMessage(Events.availability) availability(@ConnectedSocket() s:Socket,@MessageBody() p:any){const u=identity(s);if(u.role!=='driver'||typeof p!=='boolean')return {ok:false};this.service.available.set(u.id,p);this.presence(u.id,true);return {ok:true};}
 async handleDisconnect(s:Socket){const u=identity(s);if(u?.role==='driver'&&(await this.server.in('user:'+u.id).fetchSockets()).length===0){this.service.available.delete(u.id);this.presence(u.id,false);}}
}
