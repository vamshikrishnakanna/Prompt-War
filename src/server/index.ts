import { createApp } from './app.js';
import { loadDotEnvIfExists, loadEnv } from './config/env.js';

loadDotEnvIfExists();
const env = loadEnv();
const app = createApp(env);

app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`ReliefSwarm listening on port ${env.PORT} (${env.NODE_ENV})`);
});
