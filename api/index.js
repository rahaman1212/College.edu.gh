// Vercel serverless entry point. The Express app is exported as the function handler,
// so every /api and /uploads request is served by the same application used in production.
import { createApp } from '../server/index.js';

export default createApp();
