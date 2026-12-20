import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Returns the current Mongoose connection state as a human-readable label.
 */
export function getDatabaseStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown';
}

/**
 * Connects to MongoDB using Mongoose when MONGO_URI is configured.
 * Skips connection without crashing when MONGO_URI is not yet set.
 */
export async function connectDB() {
  const mongoUri = process.env.MONGO_URI?.trim();

  if (!mongoUri) {
    console.warn('[DB] MONGO_URI is not set. Skipping MongoDB connection.');
    return { connected: false, status: getDatabaseStatus() };
  }

  try {
    const conn = await mongoose.connect(mongoUri);
    console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
    return { connected: true, status: getDatabaseStatus() };
  } catch (error) {
    console.error(`[DB] MongoDB connection error: ${error.message}`);
    return { connected: false, status: getDatabaseStatus(), error: error.message };
  }
}
