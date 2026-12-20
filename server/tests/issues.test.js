import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import Issue from '../src/models/Issue.js';
import Project from '../src/models/Project.js';
import User from '../src/models/User.js';
import { signToken } from '../src/utils/jwt.js';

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
        resolve({ status: res.statusCode, body: rawBody ? JSON.parse(rawBody) : null });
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

describe('Phase 4 Bug Tracking', () => {
  const stamp = Date.now();
  let adminUser;
  let dev1User;
  let dev2User;
  let adminToken;
  let dev1Token;
  let dev2Token;
  let project;
  let issue1Id;
  let issue2Id;

  before(async () => {
    const db = await connectDB();
    assert.equal(db.connected, true, 'MongoDB Atlas must be connected for issue tests');

    adminUser = await User.create({
      name: 'Phase4 Admin',
      email: `phase4.admin.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Admin',
    });
    dev1User = await User.create({
      name: 'Phase4 Dev One',
      email: `phase4.dev1.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Developer',
    });
    dev2User = await User.create({
      name: 'Phase4 Dev Two',
      email: `phase4.dev2.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Developer',
    });

    project = await Project.create({
      name: 'Phase 4 Bug Project',
      description: 'Project for bug tracking tests',
      createdBy: adminUser._id,
      members: [dev1User._id],
    });

    adminToken = signToken(adminUser);
    dev1Token = signToken(dev1User);
    dev2Token = signToken(dev2User);
  });

  after(async () => {
    if (project?._id) {
      await Issue.deleteMany({ project: project._id });
      await Project.deleteOne({ _id: project._id });
    }
    const userIds = [adminUser?._id, dev1User?._id, dev2User?._id].filter(Boolean);
    if (userIds.length > 0) {
      await User.deleteMany({ _id: { $in: userIds } });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it('1. allows Admin to report a Critical bug and assign a project Developer', async () => {
    const res = await invokeApp('POST', '/api/issues', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Token refresh race condition',
        description: 'Concurrent requests trigger duplicate 401 redirects',
        projectId: project._id.toString(),
        assigneeId: dev1User._id.toString(),
        severity: 'Critical',
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.issue.severity, 'Critical');
    assert.equal(res.body.issue.status, 'Open');
    assert.equal(res.body.issue.assignee.id, dev1User._id.toString());
    issue1Id = res.body.issue.id;

    const getRes = await invokeApp('GET', `/api/issues/${issue1Id}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.issue.assignee.id, dev1User._id.toString());
  });

  it('2. allows assigned Developer to report a bug without assignee, and blocks unassigned Developer', async () => {
    const devReport = await invokeApp('POST', '/api/issues', {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: {
        title: 'Table overflow on narrow viewport',
        projectId: project._id.toString(),
        severity: 'Low',
      },
    });
    assert.equal(devReport.status, 201);
    issue2Id = devReport.body.issue.id;

    const devAssignAttempt = await invokeApp('POST', '/api/issues', {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: {
        title: 'Dev assign attempt',
        projectId: project._id.toString(),
        assigneeId: dev1User._id.toString(),
      },
    });
    assert.equal(devAssignAttempt.status, 403);

    const unassignedReport = await invokeApp('POST', '/api/issues', {
      headers: { authorization: `Bearer ${dev2Token}` },
      body: {
        title: 'Unassigned project bug',
        projectId: project._id.toString(),
      },
    });
    assert.equal(unassignedReport.status, 403);
  });

  it('3. rejects invalid assignees and enforces project membership on reads', async () => {
    const nonMemberAssign = await invokeApp('POST', '/api/issues', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Bad assignee',
        projectId: project._id.toString(),
        assigneeId: dev2User._id.toString(),
      },
    });
    assert.equal(nonMemberAssign.status, 400);

    const unassignedDetail = await invokeApp('GET', `/api/issues/${issue1Id}`, {
      headers: { authorization: `Bearer ${dev2Token}` },
    });
    assert.equal(unassignedDetail.status, 403);

    const dev1List = await invokeApp('GET', `/api/issues?severity=Critical`, {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(dev1List.status, 200);
    assert.equal(dev1List.body.issues.length, 1);
    assert.equal(dev1List.body.issues[0].id, issue1Id);
  });

  it('4. allows assigned Developer to resolve bug with resolutionNotes, while blocking severity/title edits', async () => {
    const forbiddenEdit = await invokeApp('PUT', `/api/issues/${issue1Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: { severity: 'Low' },
    });
    assert.equal(forbiddenEdit.status, 403);

    const inProgressRes = await invokeApp('PUT', `/api/issues/${issue1Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: { status: 'In Progress' },
    });
    assert.equal(inProgressRes.status, 200);
    assert.equal(inProgressRes.body.issue.status, 'In Progress');

    const resolvedRes = await invokeApp('PUT', `/api/issues/${issue1Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: {
        status: 'Resolved',
        resolutionNotes: 'Added single-flight refresh lock in Axios interceptor.',
      },
    });
    assert.equal(resolvedRes.status, 200);
    assert.equal(resolvedRes.body.issue.status, 'Resolved');
    assert.equal(
      resolvedRes.body.issue.resolutionNotes,
      'Added single-flight refresh lock in Axios interceptor.'
    );
    assert.ok(resolvedRes.body.issue.resolvedAt);
  });

  it('5. prevents Developer from changing issue title (HTTP 403 expected)', async () => {
    const res = await invokeApp('PUT', `/api/issues/${issue1Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: { title: 'Changed title' },
    });
    assert.equal(res.status, 403);
  });

  it('6. allows Admin to edit/delete bugs and cascades remaining bugs on project delete', async () => {
    const devDelete = await invokeApp('DELETE', `/api/issues/${issue2Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(devDelete.status, 403);

    const adminDelete = await invokeApp('DELETE', `/api/issues/${issue2Id}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminDelete.status, 200);

    const deleteProjectRes = await invokeApp(
      'DELETE',
      `/api/projects/${project._id.toString()}`,
      { headers: { authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(deleteProjectRes.status, 200);

    const remainingIssues = await Issue.countDocuments({ project: project._id });
    assert.equal(remainingIssues, 0);
    project = null;
  });
});
