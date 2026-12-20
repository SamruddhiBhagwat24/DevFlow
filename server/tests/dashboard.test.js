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
import Task from '../src/models/Task.js';
import User from '../src/models/User.js';
import { signToken } from '../src/utils/jwt.js';

function invokeApp(method, url, { headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:5000', ...headers };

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
    req.push(null);
  });
}

describe('Phase 5 Dashboard & Analytics', () => {
  const stamp = Date.now();
  let adminUser;
  let dev1User;
  let dev2User;
  let adminToken;
  let dev1Token;
  let dev2Token;
  let project1;
  let project2;

  before(async () => {
    const db = await connectDB();
    assert.equal(db.connected, true, 'MongoDB Atlas must be connected for dashboard tests');

    adminUser = await User.create({
      name: 'Phase5 Admin',
      email: `phase5.admin.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Admin',
    });
    dev1User = await User.create({
      name: 'Phase5 Dev One',
      email: `phase5.dev1.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Developer',
    });
    dev2User = await User.create({
      name: 'Phase5 Dev Two',
      email: `phase5.dev2.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Developer',
    });

    project1 = await Project.create({
      name: `Phase5 Assigned Project ${stamp}`,
      createdBy: adminUser._id,
      members: [dev1User._id],
    });
    project2 = await Project.create({
      name: `Phase5 Unassigned Project ${stamp}`,
      createdBy: adminUser._id,
      members: [],
    });

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 2);

    await Task.create([
      {
        title: 'Completed Task',
        project: project1._id,
        createdBy: adminUser._id,
        status: 'Done',
      },
      {
        title: 'Overdue Task',
        project: project1._id,
        createdBy: adminUser._id,
        status: 'To Do',
        dueDate: yesterday,
      },
      {
        title: 'Other Project Task',
        project: project2._id,
        createdBy: adminUser._id,
        status: 'In Progress',
      },
    ]);

    await Issue.create([
      {
        title: 'Open Bug P1',
        project: project1._id,
        reportedBy: dev1User._id,
        status: 'Open',
        severity: 'High',
      },
      {
        title: 'Resolved Bug P1',
        project: project1._id,
        reportedBy: dev1User._id,
        status: 'Resolved',
        severity: 'Low',
      },
      {
        title: 'Open Bug P2',
        project: project2._id,
        reportedBy: adminUser._id,
        status: 'Open',
        severity: 'Critical',
      },
    ]);

    adminToken = signToken(adminUser);
    dev1Token = signToken(dev1User);
    dev2Token = signToken(dev2User);
  });

  after(async () => {
    const projectIds = [project1?._id, project2?._id].filter(Boolean);
    if (projectIds.length > 0) {
      await Task.deleteMany({ project: { $in: projectIds } });
      await Issue.deleteMany({ project: { $in: projectIds } });
      await Project.deleteMany({ _id: { $in: projectIds } });
    }
    const userIds = [adminUser?._id, dev1User?._id, dev2User?._id].filter(Boolean);
    if (userIds.length > 0) {
      await User.deleteMany({ _id: { $in: userIds } });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it('1. rejects unauthenticated requests to /api/dashboard', async () => {
    const res = await invokeApp('GET', '/api/dashboard');
    assert.equal(res.status, 401);
  });

  it('2. returns workspace-wide database metrics and completion chart for Admin', async () => {
    const res = await invokeApp('GET', '/api/dashboard', {
      headers: { authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.summary.totalProjects >= 2);
    assert.ok(res.body.summary.totalTasks >= 3);
    assert.ok(res.body.summary.completedTasks >= 1);
    assert.ok(res.body.summary.pendingTasks >= 2);
    assert.ok(res.body.summary.overdueTasks >= 1);
    assert.ok(res.body.summary.openBugs >= 2);

    const p1 = res.body.projectCompletion.find((p) => p.id === project1._id.toString());
    const p2 = res.body.projectCompletion.find((p) => p.id === project2._id.toString());
    assert.equal(p1.progress, 50);
    assert.equal(p2.progress, 0);
    assert.ok(res.body.recentActivities.length > 0);
  });

  it('3. scopes dashboard metrics and recent activity strictly to assigned projects for Developer', async () => {
    const res = await invokeApp('GET', '/api/dashboard', {
      headers: { authorization: `Bearer ${dev1Token}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.summary.totalProjects, 1);
    assert.equal(res.body.summary.totalTasks, 2);
    assert.equal(res.body.summary.completedTasks, 1);
    assert.equal(res.body.summary.pendingTasks, 1);
    assert.equal(res.body.summary.overdueTasks, 1);
    assert.equal(res.body.summary.openBugs, 1);

    assert.equal(res.body.projectCompletion.length, 1);
    assert.equal(res.body.projectCompletion[0].id, project1._id.toString());
    assert.equal(res.body.projectCompletion[0].progress, 50);

    const leakedUnassigned = res.body.recentActivities.some(
      (a) => a.projectName === project2.name
    );
    assert.equal(leakedUnassigned, false);
  });

  it('4. returns zeroed metrics for Developer with no assigned projects', async () => {
    const res = await invokeApp('GET', '/api/dashboard', {
      headers: { authorization: `Bearer ${dev2Token}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.summary.totalProjects, 0);
    assert.equal(res.body.summary.totalTasks, 0);
    assert.equal(res.body.summary.openBugs, 0);
    assert.equal(res.body.projectCompletion.length, 0);
    assert.equal(res.body.recentActivities.length, 0);
  });
});
