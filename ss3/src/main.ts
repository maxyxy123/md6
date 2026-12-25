import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
async function main(){ const app=await NestFactory.create(AppModule); await app.listen(3000,'127.0.0.1'); }
void main();
