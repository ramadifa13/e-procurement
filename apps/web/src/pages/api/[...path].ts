import type { NextApiRequest, NextApiResponse } from 'next';
import { createApp } from '@eproc/api';

export const config = { api: { bodyParser: false, externalResolver: true } };

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  const app = await (appPromise ??= createApp().catch(error => {
    appPromise = undefined;
    throw error;
  }));
  return app.getHttpAdapter().getInstance()(request, response);
}
