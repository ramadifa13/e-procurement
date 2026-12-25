import { createApp } from './bootstrap';

async function main() {
  const app = await createApp();
  await app.listen(Number(process.env.PORT ?? 3001));
}
void main();
