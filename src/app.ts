import express from 'express';
import { errorHandler } from './exception/error-handler.js';
import { apiRouter } from './routes/index.js';

export const app = express();

app.use(express.json());
app.use('/api/v1', apiRouter);
app.use(errorHandler);
