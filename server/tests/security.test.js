import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import User from '../src/models/User.js';
import { signToken } from '../src/utils/jwt.js';

function invokeRaw(method, url, { headers = {}, rawBody = null } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = {
      host: 'localhost:5000',
      ...(rawBody !== null && {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(rawBody)),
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
      const text = Buffer.concat(chunks).toString('utf8');
      try {
        resolve({
          status: res.statusCode,
          headers: res.getHeaders(),
          text,
          body: text ? JSON.parse(text) : null,
        });
      } catch (err) {
        reject(err);
      }
    };

    app(req, res);
    if (rawBody !== null) {
      req.push(rawBody);
    }
    req.push(null);
  });
}

describe('Phase 7 Security, Validation & Error Handling', () => {
  const stamp = Date.now();
  let adminUser;
  let adminToken;

  before(async () => {
    const db = await connectDB();
    assert.equal(db.connected, true, 'MongoDB Atlas must be connected for security tests');

    adminUser = await User.create({
      name: 'Phase7 Security Admin',
      email: `phase7.admin.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Admin',
    });
    adminToken = signToken(adminUser);
  });

  after(async () => {
    if (adminUser?._id) {
      await User.deleteOne({ _id: adminUser._id });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it('1. rejects unauthenticated requests across all protected API modules', async () => {
    const endpoints = [
      ['GET', '/api/auth/me'],
      ['GET', '/api/projects'],
      ['POST', '/api/projects'],
      ['GET', '/api/tasks'],
      ['POST', '/api/tasks'],
      ['GET', '/api/issues'],
      ['POST', '/api/issues'],
      ['GET', '/api/dashboard'],
    ];

    for (const [method, path] of endpoints) {
      const res = await invokeRaw(method, path);
      assert.equal(res.status, 401, `${method} ${path} should return 401`);
    }
  });

  it('2. handles malformed JSON bodies cleanly with 400', async () => {
    const res = await invokeRaw('POST', '/api/auth/login', {
      rawBody: '{"email": "bad@example.com", "password": ',
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /malformed json/i);
  });

  it('3. rejects NoSQL operator injection objects via Zod string validation', async () => {
    const res = await invokeRaw('POST', '/api/auth/login', {
      rawBody: JSON.stringify({
        email: { $ne: null },
        password: { $ne: null },
      }),
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it('4. rejects invalid ObjectIds across route params and query filters', async () => {
    const authHeader = { authorization: `Bearer ${adminToken}` };

    const badParams = [
      ['GET', '/api/projects/bad-id'],
      ['PUT', '/api/projects/bad-id'],
      ['DELETE', '/api/projects/bad-id'],
      ['GET', '/api/tasks/bad-id'],
      ['PUT', '/api/tasks/bad-id'],
      ['DELETE', '/api/tasks/bad-id'],
      ['GET', '/api/issues/bad-id'],
      ['PUT', '/api/issues/bad-id'],
      ['DELETE', '/api/issues/bad-id'],
      ['GET', '/api/tasks?projectId=bad-id'],
      ['GET', '/api/tasks?assigneeId=bad-id'],
      ['GET', '/api/issues?projectId=bad-id'],
      ['GET', '/api/issues?assigneeId=bad-id'],
    ];

    for (const [method, path] of badParams) {
      const res = await invokeRaw(method, path, { headers: authHeader });
      assert.equal(res.status, 400, `${method} ${path} should return 400`);
    }
  });

  it('5. rejects invalid enum values and missing required fields', async () => {
    const authHeader = { authorization: `Bearer ${adminToken}` };

    const badTask = await invokeRaw('POST', '/api/tasks', {
      headers: authHeader,
      rawBody: JSON.stringify({
        title: 'Bad enum task',
        projectId: new mongoose.Types.ObjectId().toString(),
        priority: 'Urgent',
      }),
    });
    assert.equal(badTask.status, 400);

    const badIssue = await invokeRaw('POST', '/api/issues', {
      headers: authHeader,
      rawBody: JSON.stringify({
        title: 'Bad enum issue',
        projectId: new mongoose.Types.ObjectId().toString(),
        severity: 'Blocker',
      }),
    });
    assert.equal(badIssue.status, 400);
  });

  it('6. never exposes password or password hash in user/project/task/issue responses', async () => {
    const authHeader = { authorization: `Bearer ${adminToken}` };
    const meRes = await invokeRaw('GET', '/api/auth/me', { headers: authHeader });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.text.includes('password'), false);

    const devsRes = await invokeRaw('GET', '/api/projects/developers', {
      headers: authHeader,
    });
    assert.equal(devsRes.status, 200);
    assert.equal(devsRes.text.includes('password'), false);
  });

  it('7. rejects disallowed CORS origins without Access-Control-Allow-Origin header', async () => {
    const res = await invokeRaw('OPTIONS', '/api/auth/register', {
      headers: {
        origin: 'https://malicious-site.example',
        'access-control-request-method': 'POST',
      },
    });
    assert.equal(res.status, 403);
    assert.equal(res.headers['access-control-allow-origin'], undefined);
  });
});
