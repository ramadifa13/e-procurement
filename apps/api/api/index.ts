import type { Request, Response } from 'express';
import { createApp } from '../src/bootstrap';

const appPromise = createApp();
export default async function handler(request: Request, response: Response) {
  const app = await appPromise;
  app.getHttpAdapter().getInstance()(request, response);
}
