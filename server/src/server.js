const http = require('http');
const env = require('./config/env');
const connectDB = require('./config/db');
const { initSockets } = require('./sockets');
const app = require('./app');

async function start() {
  await connectDB();

  // A plain HTTP server (not app.listen) so Socket.IO can attach to it later
  const server = http.createServer(app);
    initSockets(server);
  server.listen(env.port, () => {
    console.log(`KOLEKT API listening on port ${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start the server:', err);
  process.exit(1);
});
