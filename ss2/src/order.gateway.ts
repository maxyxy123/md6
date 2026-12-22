import { WebSocketGateway, WebSocketServer, SubscribeMessage, MessageBody, ConnectedSocket } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { secure, identity } from './auth';
@WebSocketGateway({namespace:'/orders'})
export class OrderGateway {
 @WebSocketServer() server!: Namespace;
 private tracked = new Map<string,string>();
 afterInit(server: Namespace){secure(server);}
 @SubscribeMessage('order:track')
 async handleTrack(@MessageBody() orderId:string,@ConnectedSocket() client:Socket){
 if(({A:'c1',B:'c2'} as Record<string,string>)[orderId]!==identity(client).id)return {ok:false,error:'Không có quyền theo dõi'};
 const old=this.tracked.get(client.id); if(old) await client.leave('order:'+old);
 await client.join('order:'+orderId); this.tracked.set(client.id,orderId); return {ok:true};
 }
 notifyStatusChanged(orderId:string,status:string){this.server.to('order:'+orderId).emit('order:updated',{orderId,status});}
 handleDisconnect(client:Socket){this.tracked.delete(client.id); console.log('tracked size',this.tracked.size);}
}
