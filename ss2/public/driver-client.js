function connectDriver(token, log) {
 const socket=io('/drivers',{auth:{token},reconnection:true,reconnectionAttempts:10,reconnectionDelay:1000,reconnectionDelayMax:15000,randomizationFactor:0.5});
 socket.on('connect',()=>{log('Đã kết nối '+socket.id);socket.emit('driver:join',null,r=>log('Đăng ký lại room '+JSON.stringify(r)));});
 socket.on('disconnect',r=>log('Mất kết nối: '+r));
 socket.io.on('reconnect_attempt',n=>log('Thử kết nối '+n));
 socket.io.on('reconnect_failed',()=>log('Hết lượt thử; cần kết nối lại'));
 socket.on('driver:new',d=>log(JSON.stringify(d)));
 return socket;
}
