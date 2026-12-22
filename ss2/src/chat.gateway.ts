import { WebSocketGateway, WebSocketServer, SubscribeMessage, ConnectedSocket, MessageBody } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { secure, identity } from './auth';
type Message={id:string;sender:string;text:string};
type Session={id:string;customer:string;agent?:string;messages:Message[];closed:boolean};
@WebSocketGateway({namespace:'/chat'})
export class ChatGateway {
 @WebSocketServer() server!:Namespace;
 private sessions=new Map<string,Session>();
 private timers=new Map<string,ReturnType<typeof setTimeout>>();
 afterInit(s:Namespace){secure(s);}
 private allowed(s:Socket,id:string){const x=this.sessions.get(id),u=identity(s);return x&&!x.closed&&(x.customer===u.id||x.agent===u.id)&&s.rooms.has(id)?x:undefined;}
 @SubscribeMessage('chat:open') async open(@ConnectedSocket() s:Socket,@MessageBody() customer:string){const u=identity(s);if(u.role==='driver')return {ok:false};const id='chat:'+(u.role==='customer'?u.id:customer);let x=this.sessions.get(id);if(u.role==='customer'&&(!x||x.closed)){x={id,customer:u.id,messages:[],closed:false};this.sessions.set(id,x);}if(!x||x.closed)return {ok:false};if(u.role==='dispatcher'){if(x.agent&&x.agent!==u.id)return {ok:false};x.agent=u.id;}await s.join(id);this.server.to(id).emit('chat:state',{id,agent:x.agent});return {ok:true,session:x};}
 @SubscribeMessage('chat:send') send(@ConnectedSocket() s:Socket,@MessageBody() p:any){const x=this.allowed(s,p?.sessionId);if(!x)return {ok:false,error:'Không có quyền'};if(typeof p.text!=='string'||!p.text.trim()||p.text.length>2000)return {ok:false,error:'Tin nhắn phải từ 1 đến 2000 ký tự'};if(typeof p.id!=='string'||!p.id||p.id.length>100)return {ok:false,error:'ID không hợp lệ'};const sender=identity(s).id;const old=x.messages.find(m=>m.id===p.id&&m.sender===sender);if(old)return {ok:true,message:old};const message={id:p.id,sender,text:p.text.trim()};x.messages.push(message);this.server.to(x.id).emit('chat:message',message);return {ok:true,message};}
 @SubscribeMessage('chat:typing') typing(@ConnectedSocket() s:Socket,@MessageBody() id:string){if(!this.allowed(s,id))return {ok:false};const sender=identity(s).id,key=s.id+'|'+id;clearTimeout(this.timers.get(key));s.to(id).emit('chat:typing',{sender,active:true});this.timers.set(key,setTimeout(()=>{this.server.to(id).emit('chat:typing',{sender,active:false});this.timers.delete(key);},3000));return {ok:true};}
 @SubscribeMessage('chat:seen') seen(@ConnectedSocket() s:Socket,@MessageBody() p:any){const x=this.allowed(s,p?.sessionId);if(!x||!x.messages.some(m=>m.id===p.id))return {ok:false};s.to(x.id).emit('chat:seen',{id:p.id,by:identity(s).id});return {ok:true};}
 @SubscribeMessage('chat:leave') async leave(@ConnectedSocket() s:Socket,@MessageBody() id:string){const x=this.allowed(s,id);if(!x)return {ok:false};await s.leave(id);if(x.agent===identity(s).id)await this.release(x);return {ok:true};}
 @SubscribeMessage('chat:close') close(@ConnectedSocket() s:Socket,@MessageBody() id:string){const x=this.allowed(s,id);if(!x)return {ok:false};x.closed=true;this.server.to(id).emit('chat:closed',{id});this.server.in(id).socketsLeave(id);return {ok:true};}
 private async release(x:Session){const sockets=await this.server.in(x.id).fetchSockets();if(!sockets.some(s=>s.data.user.id===x.agent)){x.agent=undefined;this.server.to(x.id).emit('chat:waiting',{id:x.id});}}
 async handleDisconnect(s:Socket){for(const [k,t] of this.timers)if(k.startsWith(s.id+'|')){clearTimeout(t);this.timers.delete(k);this.server.to(k.split('|')[1]).emit('chat:typing',{sender:identity(s).id,active:false});}for(const x of this.sessions.values())if(!x.closed&&x.agent===identity(s).id)await this.release(x);}
}
