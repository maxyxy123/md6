import { WebSocketGateway, SubscribeMessage, ConnectedSocket, WebSocketServer } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { secure, identity } from './auth';
@WebSocketGateway({namespace:'/drivers',pingInterval:15000,pingTimeout:10000})
export class DriverGateway {
 @WebSocketServer() server!:Namespace;
 afterInit(s:Namespace){secure(s);}
 @SubscribeMessage('driver:join') async join(@ConnectedSocket() s:Socket){const u=identity(s);if(u.role!=='driver')return {ok:false};await s.join('driver:'+u.id);return {ok:true};}
 handleDisconnect(s:Socket){console.log('driver disconnected',s.id);}
}
