import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
const proxy = Object.fromEntries(['/api', '/demo', '/socket.io'].map((p) => [p, { target: 'http://localhost:5000', ws: p === '/socket.io' }]));
export default defineConfig({ plugins: [react(), tailwindcss()], server: { port: 5173, proxy }, preview: { port: 4173, proxy } });
