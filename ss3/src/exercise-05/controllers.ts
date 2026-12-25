import { Controller, Post, Req, UnauthorizedException, Injectable, ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
@Injectable()
export class AccountThrottleGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    // Demo credentials only. Production: verified JWT/session identity.
    const token = req.headers.authorization;
    const account = token === 'Bearer demo-a' ? 'a' : token === 'Bearer demo-b' ? 'b' : undefined;
    if (req.path === '/orders/flash-sale' && !account) throw new UnauthorizedException();
    return account ? `account:${account}` : `ip:${req.ip}`;
  }
}
@Controller('orders')
export class OrderController {
  @Post('flash-sale')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  create() { return { ok: true, demo: true }; }
}
@Controller('auth')
export class AuthController {
  @Post('send-otp')
  @Throttle({ default: { limit: 3, ttl: 300000 } })
  send() { return { ok: true, simulatedSms: true }; }
}
