import { createApp } from '../server/src/app.js';
import { ensureDemoSeededIfEmpty } from '../server/src/scripts/seedDemo.js';

const app = createApp();
let seedPromise = null;

export default async function handler(req, res) {
  if (!seedPromise) {
    seedPromise = ensureDemoSeededIfEmpty().catch(() => {});
  }
  await seedPromise;
  return app(req, res);
}
