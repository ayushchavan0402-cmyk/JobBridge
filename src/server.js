const fs = require('fs');
const env = require('./config/env');
const { initDb } = require('./config/db');
const { createApp } = require('./app');

// Ensure private uploads directory exists outside public/
fs.mkdirSync(env.uploadDir, { recursive: true });

const db = initDb();
const app = createApp(db);

app.listen(env.port, () => {
  console.log(`JobBridge server listening at http://localhost:${env.port}`);
});
