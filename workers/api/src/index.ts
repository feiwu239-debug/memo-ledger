import { Hono } from 'hono';
import { cors } from 'hono/cors';

type Bindings = { DB: D1Database; RECEIPTS: R2Bucket; APP_ENV: string };
const app = new Hono<{ Bindings: Bindings }>();
app.use('/api/*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'], allowHeaders: ['Content-Type', 'Authorization'] }));
app.get('/api/health', (c) => c.json({ ok: true, service: 'memo-ledger-api', environment: c.env.APP_ENV }));
app.notFound((c) => c.json({ code: 'NOT_FOUND', message: '接口不存在' }, 404));
app.onError((error, c) => { console.error(error); return c.json({ code: 'INTERNAL_ERROR', message: '服务器暂时不可用' }, 500); });
export default app;
