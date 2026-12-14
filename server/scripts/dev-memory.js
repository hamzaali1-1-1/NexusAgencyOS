import 'dotenv/config';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';

const PORT = Number(process.env.PORT) || 5000;

async function startWithMemoryDb() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;

  await connectDB(uri);
  console.log('Started with an empty in-memory MongoDB database');

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`Nexus AgencyOS API (in-memory DB) listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWithMemoryDb().catch((err) => {
  console.error('Failed to start in-memory server:', err);
  process.exit(1);
});
