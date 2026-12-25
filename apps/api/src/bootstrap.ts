import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

export async function createApp() {
  const app = await NestFactory.create(AppModule, { cors: { origin: process.env.WEB_ORIGIN?.split(',') ?? true } });
  app.setGlobalPrefix('api');
  const config = new DocumentBuilder().setTitle('E-Procurement API').setVersion('1.0').addBearerAuth().build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  await app.init();
  return app;
}
