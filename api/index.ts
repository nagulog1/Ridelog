// Vercel serverless entry: every /api/* request is rewritten here (see vercel.json).
import { handle } from 'hono/vercel';
import app from '../backend/app.js';

const h = handle(app);
export const GET = h, POST = h, PUT = h, PATCH = h, DELETE = h, OPTIONS = h;
