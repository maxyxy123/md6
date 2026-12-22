import { Namespace, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
export type Identity = { id: string; role: 'customer' | 'driver' | 'dispatcher' };
export const identities: Identity[] = [{id:'c1',role:'customer'},{id:'c2',role:'customer'},{id:'d1',role:'driver'},{id:'d2',role:'driver'},{id:'op',role:'dispatcher'}];
const secret = process.env.JWT_SECRET || 'local-demo-only-secret-change-before-deploy';
export const tokenFor = (u: Identity) => jwt.sign(u,secret,{expiresIn:'1h'});
export const identity = (s: Socket): Identity => s.data.user;
export function secure(server: Namespace) {
 server.use((s,next)=>{try {const p=jwt.verify(s.handshake.auth.token,secret) as Identity; const u=identities.find(x=>x.id===p.id && x.role===p.role); if(!u) throw Error(); s.data.user=u; next();} catch {next(new Error('Unauthorized'));}});
}
