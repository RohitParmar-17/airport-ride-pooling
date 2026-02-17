import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import path from 'path';

import { config } from './config';
import { connectRedis } from './config/redis';
import { pool } from './config/database';
import routes from './routes';
import { errorHandler } from './middlewares/errorHandler';
import { MatchingService } from './services';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

const limiter = rateLimit({
  windowMs: 1000,
  max: 100,
  message: { success: false, error: 'Too many requests, please try again later.' },
});
app.use(limiter);

app.use('/api', routes);

try {
  const swaggerDocument = YAML.load(path.join(__dirname, '../swagger.yaml'));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
} catch (err) {
  console.log('Swagger documentation not found, skipping...');
}

app.use(errorHandler);

const startServer = async () => {
  try {
    await pool.query('SELECT 1');
    console.log('Database connected');

    await connectRedis();

    MatchingService.start();

    app.listen(config.port, () => {
      console.log(`Server running on port ${config.port}`);
      console.log(`API docs: http://localhost:${config.port}/api-docs`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down...');
  MatchingService.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received. Shutting down...');
  MatchingService.stop();
  process.exit(0);
});

startServer();