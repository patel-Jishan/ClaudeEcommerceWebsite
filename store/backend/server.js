import http from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { initRealtime } from './services/realtime.js';
import { expireUnpaidOrders } from './services/orders.js';

await connectDb();
const server = http.createServer(app);
initRealtime(server);
setInterval(() => expireUnpaidOrders().catch(console.error), 60e3).unref();
server.listen(env.port, () => console.log(`API ready on http://localhost:${env.port}`));
