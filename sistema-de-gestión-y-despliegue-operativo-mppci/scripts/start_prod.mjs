process.env.NODE_ENV = 'production';

// Carga el servidor compilado por esbuild (dist/server.cjs).
await import('../dist/server.cjs');
