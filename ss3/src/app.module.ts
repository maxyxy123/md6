import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccountThrottleGuard, OrderController, AuthController } from './exercise-05/controllers';
@Module({ imports: [ThrottlerModule.forRoot([{ttl:60000,limit:3}])], controllers:[OrderController,AuthController], providers:[{provide:APP_GUARD,useClass:AccountThrottleGuard}] })
export class AppModule {}
