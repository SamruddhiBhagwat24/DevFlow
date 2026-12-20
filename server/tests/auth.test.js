import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { authorizeRoles } from '../src/middleware/authMiddleware.js';
import User from '../src/models/User.js';

function invokeApp(method, url, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;

    const payloadString = body !== null ? JSON.stringify(body) : null;
    req.headers = {
      host: 'localhost:5000',
      ...(payloadString !== null && {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(payloadString)),
      }),
      ...headers,
    };

    const res = new http.ServerResponse(req);
    const chunks = [];
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    const origEnd = res.end.bind(res);
    res.end = (chunk) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      origEnd();
      const rawBody = Buffer.concat(chunks).toString('utf8');
      try {
        resolve({
          status: res.statusCode,
          headers: res.getHeaders(),
          body: rawBody ? JSON.parse(rawBody) : null,
        });
      } catch (err) {
        reject(err);
      }
    };

    app(req, res);
    if (payloadString !== null) {
      req.push(payloadString);
    }
    req.push(null);
  });
}

describe('Phase 1 Authentication & Authorization', () => {
  const testEmail = `phase1.test.${Date.now()}@example.com`;
  const testPassword = 'StrongPass123!';
  let createdUserId;
  let validToken;

  before(async () => {
    const db = await connectDB();
    assert.equal(db.connected, true, 'MongoDB Atlas must be connected for auth tests');
  });

  after(async () => {
    if (createdUserId) {
      await User.deleteOne({ _id: createdUserId });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it('1. registers a new user with Developer role (ignoring Admin escalation)', async () => {
    const res = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Phase One Tester',
        email: testEmail.toUpperCase(),
        password: testPassword,
        role: 'Admin',
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, testEmail);
    assert.equal(res.body.user.role, 'Developer');
    assert.equal(res.body.user.password, undefined);

    createdUserId = res.body.user.id;
    validToken = res.body.token;
  });

  it('2. rejects duplicate email registration', async () => {
    const res = await invokeApp('POST', '/api/auth/register', {
      body: {
        name: 'Duplicate User',
        email: testEmail,
        password: testPassword,
      },
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
  });

  it('3. stores password as a bcrypt hash and excludes it from normal queries', async () => {
    const normalUser = await User.findById(createdUserId);
    assert.equal(normalUser.password, undefined);

    const userWithPassword = await User.findById(createdUserId).select('+password');
    assert.ok(userWithPassword.password.startsWith('$2'));
    assert.notEqual(userWithPassword.password, testPassword);
  });

  it('4. logs in a valid user and returns a JWT', async () => {
    const res = await invokeApp('POST', '/api/auth/login', {
      body: {
        email: testEmail,
        password: testPassword,
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, testEmail);
    assert.equal(res.body.user.password, undefined);
    validToken = res.body.token;
  });

  it('5. rejects invalid password without leaking email existence', async () => {
    const badPasswordRes = await invokeApp('POST', '/api/auth/login', {
      body: {
        email: testEmail,
        password: 'WrongPassword999!',
      },
    });
    const unknownEmailRes = await invokeApp('POST', '/api/auth/login', {
      body: {
        email: 'nonexistent.user@example.com',
        password: 'WrongPassword999!',
      },
    });

    assert.equal(badPasswordRes.status, 401);
    assert.equal(unknownEmailRes.status, 401);
    assert.equal(badPasswordRes.body.message, unknownEmailRes.body.message);
  });

  it('6. rejects /api/auth/me when token is missing', async () => {
    const res = await invokeApp('GET', '/api/auth/me');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('7. rejects /api/auth/me when token is invalid', async () => {
    const res = await invokeApp('GET', '/api/auth/me', {
      headers: { authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('8. rejects /api/auth/me when token is expired', async () => {
    const expiredToken = jwt.sign(
      { id: createdUserId, role: 'Developer' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' }
    );

    const res = await invokeApp('GET', '/api/auth/me', {
      headers: { authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(res.status, 401);
    assert.match(res.body.message, /expired/i);
  });

  it('9. returns authenticated user profile on /api/auth/me with valid token', async () => {
    const res = await invokeApp('GET', '/api/auth/me', {
      headers: { authorization: `Bearer ${validToken}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.user.id, createdUserId);
    assert.equal(res.body.user.email, testEmail);
    assert.equal(res.body.user.password, undefined);
  });

  it('10. enforces role-based authorization middleware', () => {
    const adminOnly = authorizeRoles('Admin');

    let devStatus = null;
    let devNextCalled = false;
    adminOnly(
      { user: { role: 'Developer' } },
      {
        status(code) {
          devStatus = code;
          return this;
        },
        json() {},
      },
      () => {
        devNextCalled = true;
      }
    );
    assert.equal(devStatus, 403);
    assert.equal(devNextCalled, false);

    let adminNextCalled = false;
    adminOnly(
      { user: { role: 'Admin' } },
      {
        status() {
          return this;
        },
        json() {},
      },
      () => {
        adminNextCalled = true;
      }
    );
    assert.equal(adminNextCalled, true);
  });

  it('11. returns stateless logout confirmation on POST /api/auth/logout', async () => {
    const res = await invokeApp('POST', '/api/auth/logout');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('12. handles OPTIONS preflight for /api/auth/register with expected CORS headers', async () => {
    const res = await invokeApp('OPTIONS', '/api/auth/register', {
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'Content-Type, Authorization',
      },
    });

    assert.equal(res.status, 204);
    assert.equal(res.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.equal(res.headers['access-control-allow-credentials'], 'true');
    assert.match(res.headers['access-control-allow-methods'], /POST/);
    assert.match(res.headers['access-control-allow-methods'], /OPTIONS/);
    assert.match(res.headers['access-control-allow-headers'], /Content-Type/i);
    assert.match(res.headers['access-control-allow-headers'], /Authorization/i);
  });
});
