
import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let connectionPromise = null;

export function getDatabaseStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown';
}

export async function connectDB() {
  const mongoUri = process.env.MONGO_URI?.trim();

  if (!mongoUri) {
    console.warn('[DB] MONGO_URI is not set.');
    return { connected: false, status: getDatabaseStatus() };
  }

  if (mongoose.connection.readyState === 1) {
    return { connected: true, status: getDatabaseStatus() };
  }

  if (!connectionPromise) {
    connectionPromise = mongoose.connect(mongoUri)
      .then((conn) => {
        console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
        return {
          connected: true,
          status: getDatabaseStatus(),
        };
      })
      .catch((error) => {
        connectionPromise = null;
        console.error(`[DB] MongoDB connection error: ${error.message}`);
        return {
          connected: false,
          status: getDatabaseStatus(),
          error: error.message,
        };
      });
  }

  return connectionPromise;
}
