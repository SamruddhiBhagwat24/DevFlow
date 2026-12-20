import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import Project from '../src/models/Project.js';
import Task from '../src/models/Task.js';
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

describe('Phase 3 Task Management & Progress Integration', () => {
  const stamp = Date.now();
  let adminUser;
  let dev1User;
  let dev2User;
  let adminToken;
  let dev1Token;
  let dev2Token;
  let project;
  let task1Id;
  let task2Id;

  before(async () => {
    const db = await connectDB();
    assert.equal(db.connected, true, 'MongoDB Atlas must be connected for task tests');

    adminUser = await User.create({
      name: 'Phase3 Admin',
      email: `phase3.admin.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Admin',
    });
    dev1User = await User.create({
      name: 'Phase3 Dev One',
      email: `phase3.dev1.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Developer',
    });
    dev2User = await User.create({
      name: 'Phase3 Dev Two',
      email: `phase3.dev2.${stamp}@example.com`,
      password: 'Password123!',
      role: 'Developer',
    });

    project = await Project.create({
      name: 'Phase 3 Project',
      description: 'Project for task tests',
      createdBy: adminUser._id,
      members: [dev1User._id],
    });

    adminToken = signToken(adminUser);
    dev1Token = signToken(dev1User);
    dev2Token = signToken(dev2User);
  });

  after(async () => {
    if (project?._id) {
      await Task.deleteMany({ project: project._id });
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

  it('1. allows Admin to create tasks with priority, dueDate, and member assignee', async () => {
    const res1 = await invokeApp('POST', '/api/tasks', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Build Task Schema',
        description: 'Define Mongoose Task model',
        projectId: project._id.toString(),
        assigneeId: dev1User._id.toString(),
        priority: 'High',
        status: 'To Do',
        dueDate: '2027-02-01',
      },
    });

    assert.equal(res1.status, 201);
    assert.equal(res1.body.task.title, 'Build Task Schema');
    assert.equal(res1.body.task.priority, 'High');
    assert.equal(res1.body.task.status, 'To Do');
    assert.equal(res1.body.task.assignee.id, dev1User._id.toString());
    task1Id = res1.body.task.id;

    const res2 = await invokeApp('POST', '/api/tasks', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Write Task Docs',
        projectId: project._id.toString(),
        priority: 'Low',
      },
    });
    assert.equal(res2.status, 201);
    task2Id = res2.body.task.id;
  });

  it('2. rejects invalid assignees and blocks Developer from creating tasks', async () => {
    const nonMemberRes = await invokeApp('POST', '/api/tasks', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Invalid Assignee Task',
        projectId: project._id.toString(),
        assigneeId: dev2User._id.toString(),
      },
    });
    assert.equal(nonMemberRes.status, 400);

    const adminAssigneeRes = await invokeApp('POST', '/api/tasks', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Admin Assignee Task',
        projectId: project._id.toString(),
        assigneeId: adminUser._id.toString(),
      },
    });
    assert.equal(adminAssigneeRes.status, 400);

    const devCreateRes = await invokeApp('POST', '/api/tasks', {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: {
        title: 'Dev Created Task',
        projectId: project._id.toString(),
      },
    });
    assert.equal(devCreateRes.status, 403);
  });

  it('3. enforces project membership on task listing, details, and filtering', async () => {
    const dev1List = await invokeApp('GET', `/api/tasks?projectId=${project._id.toString()}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(dev1List.status, 200);
    assert.equal(dev1List.body.tasks.length, 2);

    const dev2BlockedList = await invokeApp(
      'GET',
      `/api/tasks?projectId=${project._id.toString()}`,
      { headers: { authorization: `Bearer ${dev2Token}` } }
    );
    assert.equal(dev2BlockedList.status, 403);

    const dev2BlockedDetail = await invokeApp('GET', `/api/tasks/${task1Id}`, {
      headers: { authorization: `Bearer ${dev2Token}` },
    });
    assert.equal(dev2BlockedDetail.status, 403);
  });

  it('4. filters tasks by priority, status, and search query', async () => {
    const highPriorityRes = await invokeApp('GET', '/api/tasks?priority=High', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(highPriorityRes.status, 200);
    assert.ok(highPriorityRes.body.tasks.some((t) => t.id === task1Id));
    assert.equal(highPriorityRes.body.tasks.some((t) => t.id === task2Id), false);

    const searchRes = await invokeApp('GET', '/api/tasks?search=Mongoose', {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.tasks.length, 1);
    assert.equal(searchRes.body.tasks[0].id, task1Id);
  });

  it('5. allows assigned Developer to update status only and updates project progress', async () => {
    const devBadUpdate = await invokeApp('PUT', `/api/tasks/${task1Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: { title: 'Changed By Dev' },
    });
    assert.equal(devBadUpdate.status, 403);

    const devStatusUpdate = await invokeApp('PUT', `/api/tasks/${task1Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: { status: 'Done' },
    });
    assert.equal(devStatusUpdate.status, 200);
    assert.equal(devStatusUpdate.body.task.status, 'Done');

    const projectRes = await invokeApp('GET', `/api/projects/${project._id.toString()}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(projectRes.status, 200);
    assert.equal(projectRes.body.project.totalTasks, 2);
    assert.equal(projectRes.body.project.completedTasks, 1);
    assert.equal(projectRes.body.project.progress, 50);
  });

  it('6. allows Admin to edit/delete a task and cascades remaining tasks on project delete', async () => {
    const adminUpdate = await invokeApp('PUT', `/api/tasks/${task2Id}`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { priority: 'Medium', status: 'In Progress' },
    });
    assert.equal(adminUpdate.status, 200);
    assert.equal(adminUpdate.body.task.priority, 'Medium');
    assert.equal(adminUpdate.body.task.status, 'In Progress');

    const devDelete = await invokeApp('DELETE', `/api/tasks/${task2Id}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(devDelete.status, 403);

    const adminDeleteTask = await invokeApp('DELETE', `/api/tasks/${task2Id}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminDeleteTask.status, 200);

    const deleteProjectRes = await invokeApp(
      'DELETE',
      `/api/projects/${project._id.toString()}`,
      { headers: { authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(deleteProjectRes.status, 200);

    const remainingTasks = await Task.countDocuments({ project: project._id });
    assert.equal(remainingTasks, 0);
    project = null;
  });
});
