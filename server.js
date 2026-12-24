'use strict';
const { createPortal } = require('./src/portal');

const PORT = Number(process.env.PORT) || 4100;
const HOST = process.env.HOST || '127.0.0.1';

const server = createPortal().listen(PORT, HOST, () => {
  console.log(`\n  Recruitment portal is running.\n\n  Open:  http://localhost:${PORT}\n\n  Press Ctrl+C to stop.`);
});

server.on('error', (err) => {
  if (err.code !== 'EADDRINUSE') throw err;
  console.error(`Port ${PORT} is already in use. Stop the other program, or run: PORT=4101 npm start`);
  process.exit(1);
});
