import 'reflect-metadata';
import { Module, Controller, Get, Post, Body } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { OrderGateway } from './order.gateway';
import { DriverGateway } from './driver.gateway';
import { ChatGateway } from './chat.gateway';
import { DashboardController } from './dashboard.controller';
import { DispatchGateway } from './dispatch.gateway';
import { DispatchService } from './dispatch.service';
import { identities,tokenFor } from './auth';
@Controller('demo')
class DemoController {
 constructor(private orders:OrderGateway,private drivers:DriverGateway){}
 @Get('tokens') tokens(){return identities.map(u=>({...u,token:tokenFor(u)}));}
 @Post('order') order(@Body() p:any){this.orders.notifyStatusChanged(p.orderId,p.status);return {ok:true};}
 @Post('driver') driver(@Body() p:any){this.drivers.server.to('driver:'+p.id).emit('driver:new',p);return {ok:true};}
}
@Module({controllers:[DemoController,DashboardController],providers:[OrderGateway,DriverGateway,ChatGateway,DispatchGateway,DispatchService]})
class AppModule{}
async function bootstrap(){const app=await NestFactory.create<NestExpressApplication>(AppModule);app.useStaticAssets(join(process.cwd(),'public'));await app.listen(3000,'127.0.0.1');}
bootstrap();
