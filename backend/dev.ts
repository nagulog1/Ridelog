import 'dotenv/config';
import { serve } from '@hono/node-server';

const { default: app } = await import('./app');
const port = Number(process.env.API_PORT ?? 8787);
serve({ fetch: app.fetch, port });
console.log(`RideLog API on http://localhost:${port}/api`);
