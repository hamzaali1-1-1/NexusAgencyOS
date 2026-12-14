import 'dotenv/config';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { startMongoChangeStream } from './services/realtime.js';
import { getJwtSecret } from './config/auth.js';

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  try {
    getJwtSecret();
    await connectDB();
    console.log('Connected to MongoDB');
    startMongoChangeStream();

    const app = createApp();
    app.listen(PORT, () => {
      console.log(`Nexus AgencyOS API listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    if (err.message.includes('ECONNREFUSED')) {
      console.error('MongoDB is not reachable at MONGODB_URI. Start MongoDB or run "npm run dev:memory" for the embedded in-memory DB.');
    }
    process.exit(1);
  }
}

start();
