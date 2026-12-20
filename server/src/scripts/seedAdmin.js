import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';

/**
 * Provisions an initial Admin user from provided credentials.
 * Prevents duplicate creation if an account with the same email already exists.
 * Never logs passwords or secrets.
 */
export async function provisionAdmin({ name, email, password }) {
  const trimmedName = name?.trim();
  const normalizedEmail = email?.trim().toLowerCase();

  if (!trimmedName || !normalizedEmail || !password) {
    throw new Error(
      'Missing required admin credentials: ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be set.'
    );
  }

  if (password.length < 6) {
    throw new Error('ADMIN_PASSWORD must be at least 6 characters.');
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return {
      created: false,
      reason:
        existingUser.role === 'Admin'
          ? 'Admin account already exists'
          : 'An account with ADMIN_EMAIL already exists with a non-Admin role',
      user: {
        id: existingUser._id.toString(),
        name: existingUser.name,
        email: existingUser.email,
        role: existingUser.role,
      },
    };
  }

  const adminUser = await User.create({
    name: trimmedName,
    email: normalizedEmail,
    password,
    role: 'Admin',
  });

  return {
    created: true,
    user: {
      id: adminUser._id.toString(),
      name: adminUser.name,
      email: adminUser.email,
      role: adminUser.role,
    },
  };
}

async function runCli() {
  const db = await connectDB();
  if (!db.connected) {
    console.error('[Seed] Cannot provision Admin: MongoDB is not connected.');
    process.exit(1);
  }

  try {
    const result = await provisionAdmin({
      name: process.env.ADMIN_NAME,
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });

    if (result.created) {
      console.log(`[Seed] Admin account created for ${result.user.email} (${result.user.role}).`);
    } else {
      console.log(`[Seed] Skipped: ${result.reason} (${result.user.email}).`);
    }
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  runCli().catch((error) => {
    console.error('[Seed] Failed to provision Admin:', error.message);
    process.exit(1);
  });
}
