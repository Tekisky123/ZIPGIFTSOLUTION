import type { Express } from 'express';
import { createApp } from '../dist/app.js';

const app: Express = createApp();

export default app;
