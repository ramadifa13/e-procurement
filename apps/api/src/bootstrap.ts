import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

export async function createApp() {
  const production = process.env.NODE_ENV === 'production';
  const origins = process.env.WEB_ORIGIN?.split(',').map(value => value.trim()).filter(Boolean);
  const app = await NestFactory.create(AppModule, {
    abortOnError: false,
    cors: origins?.length ? { origin: origins } : !production,
  });
  const server = app.getHttpAdapter().getInstance();
  server.disable('x-powered-by');
  server.use((_req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.setGlobalPrefix('api');
  if (!production) {
    const config = new DocumentBuilder().setTitle('E-Procurement API').setVersion('1.0').addBearerAuth().build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }
  await app.init();
  return app;
}
