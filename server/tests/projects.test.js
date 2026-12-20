import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import Project from '../src/models/Project.js';
import User from '../src/models/User.js';
import { provisionAdmin } from '../src/scripts/seedAdmin.js';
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

describe('Phase 2 Project Management & Admin Provisioning', () => {
  const stamp = Date.now();
  const adminEmail = `phase2.admin.${stamp}@example.com`;
  const dev1Email = `phase2.dev1.${stamp}@example.com`;
  const dev2Email = `phase2.dev2.${stamp}@example.com`;

  let adminUser;
  let dev1User;
  let dev2User;
  let adminToken;
  let dev1Token;
  let dev2Token;
  let createdProjectId;
  let secondProjectId;

  before(async () => {
    const db = await connectDB();
    assert.equal(db.connected, true, 'MongoDB Atlas must be connected for project tests');

    const seeded = await provisionAdmin({
      name: 'Phase2 Test Admin',
      email: adminEmail,
      password: 'AdminPassword123!',
    });
    assert.equal(seeded.created, true);

    adminUser = await User.findById(seeded.user.id);
    dev1User = await User.create({
      name: 'Phase2 Dev One',
      email: dev1Email,
      password: 'DevPassword123!',
      role: 'Developer',
    });
    dev2User = await User.create({
      name: 'Phase2 Dev Two',
      email: dev2Email,
      password: 'DevPassword123!',
      role: 'Developer',
    });

    adminToken = signToken(adminUser);
    dev1Token = signToken(dev1User);
    dev2Token = signToken(dev2User);
  });

  after(async () => {
    const projectIds = [createdProjectId, secondProjectId].filter(Boolean);
    if (projectIds.length > 0) {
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

  it('1. prevents duplicate Admin creation on repeated provisioning and protects existing Developer accounts', async () => {
    const repeat = await provisionAdmin({
      name: 'Phase2 Test Admin',
      email: adminEmail,
      password: 'AdminPassword123!',
    });
    assert.equal(repeat.created, false);
    assert.equal(repeat.user.role, 'Admin');
    assert.equal(repeat.user.password, undefined);

    const existingDevConflict = await provisionAdmin({
      name: 'Should Not Overwrite Dev',
      email: dev1Email,
      password: 'AdminPassword123!',
    });
    assert.equal(existingDevConflict.created, false);
    assert.match(existingDevConflict.reason, /non-Admin role/i);
    assert.equal(existingDevConflict.user.role, 'Developer');

    const devInDb = await User.findById(dev1User._id);
    assert.equal(devInDb.role, 'Developer');
  });

  it('2. allows Admin to create a project and reports 0% progress without tasks', async () => {
    const res = await invokeApp('POST', '/api/projects', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Phase 2 Core Platform',
        description: 'Build project management APIs',
        startDate: '2026-12-20',
        deadline: '2027-01-15',
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.project.name, 'Phase 2 Core Platform');
    assert.equal(res.body.project.progress, 0);
    assert.equal(res.body.project.totalTasks, 0);
    assert.equal(res.body.project.completedTasks, 0);
    createdProjectId = res.body.project.id;

    const secondRes = await invokeApp('POST', '/api/projects', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        name: 'Unassigned Internal Project',
        description: 'Admin only visibility test',
      },
    });
    assert.equal(secondRes.status, 201);
    secondProjectId = secondRes.body.project.id;
  });

  it('3. prevents Developer from creating a project', async () => {
    const res = await invokeApp('POST', '/api/projects', {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: { name: 'Unauthorized Project' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  it('4. allows Admin to add a valid Developer and rejects duplicate or invalid members', async () => {
    const addRes = await invokeApp('POST', `/api/projects/${createdProjectId}/members`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { userId: dev1User._id.toString() },
    });
    assert.equal(addRes.status, 200);
    assert.equal(addRes.body.project.members.length, 1);
    assert.equal(addRes.body.project.members[0].id, dev1User._id.toString());

    const dupRes = await invokeApp('POST', `/api/projects/${createdProjectId}/members`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { userId: dev1User._id.toString() },
    });
    assert.equal(dupRes.status, 409);

    const adminAsMemberRes = await invokeApp(
      'POST',
      `/api/projects/${createdProjectId}/members`,
      {
        headers: { authorization: `Bearer ${adminToken}` },
        body: { userId: adminUser._id.toString() },
      }
    );
    assert.equal(adminAsMemberRes.status, 400);

    const invalidUserRes = await invokeApp(
      'POST',
      `/api/projects/${createdProjectId}/members`,
      {
        headers: { authorization: `Bearer ${adminToken}` },
        body: { userId: 'not-a-valid-objectid' },
      }
    );
    assert.equal(invalidUserRes.status, 400);
  });

  it('5. allows Admin to list all projects, while Developer sees only assigned projects', async () => {
    const adminList = await invokeApp('GET', '/api/projects', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminList.status, 200);
    const adminIds = adminList.body.projects.map((p) => p.id);
    assert.ok(adminIds.includes(createdProjectId));
    assert.ok(adminIds.includes(secondProjectId));

    const dev1List = await invokeApp('GET', '/api/projects', {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(dev1List.status, 200);
    const dev1Ids = dev1List.body.projects.map((p) => p.id);
    assert.ok(dev1Ids.includes(createdProjectId));
    assert.equal(dev1Ids.includes(secondProjectId), false);
  });

  it('6. allows assigned Developer to view project details and rejects unassigned Developer', async () => {
    const assignedRes = await invokeApp('GET', `/api/projects/${createdProjectId}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(assignedRes.status, 200);
    assert.equal(assignedRes.body.project.id, createdProjectId);

    const unassignedRes = await invokeApp('GET', `/api/projects/${createdProjectId}`, {
      headers: { authorization: `Bearer ${dev2Token}` },
    });
    assert.equal(unassignedRes.status, 403);
  });

  it('7. handles invalid and missing project IDs cleanly', async () => {
    const invalidIdRes = await invokeApp('GET', '/api/projects/invalid-id-123', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(invalidIdRes.status, 400);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingRes = await invokeApp('GET', `/api/projects/${missingId}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(missingRes.status, 404);
  });

  it('8. allows Admin to update a project and remove a member, and blocks Developer from updating/deleting', async () => {
    const devUpdate = await invokeApp('PUT', `/api/projects/${createdProjectId}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
      body: { name: 'Hacked Name' },
    });
    assert.equal(devUpdate.status, 403);

    const adminUpdate = await invokeApp('PUT', `/api/projects/${createdProjectId}`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { name: 'Phase 2 Core Platform Updated' },
    });
    assert.equal(adminUpdate.status, 200);
    assert.equal(adminUpdate.body.project.name, 'Phase 2 Core Platform Updated');

    const removeMemberRes = await invokeApp(
      'DELETE',
      `/api/projects/${createdProjectId}/members/${dev1User._id.toString()}`,
      {
        headers: { authorization: `Bearer ${adminToken}` },
      }
    );
    assert.equal(removeMemberRes.status, 200);
    assert.equal(removeMemberRes.body.project.members.length, 0);
  });

  it('9. allows Admin to delete a project (triggering Task cascade when registered) and blocks Developer from deleting', async () => {
    const devDelete = await invokeApp('DELETE', `/api/projects/${createdProjectId}`, {
      headers: { authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(devDelete.status, 403);

    const cascadeCalls = [];
    const hadTaskModel = Object.prototype.hasOwnProperty.call(mongoose.models, 'Task');
    const originalTaskModel = mongoose.models.Task;
    mongoose.models.Task = {
      async deleteMany(filter) {
        cascadeCalls.push(filter);
        return { deletedCount: 0 };
      },
    };

    try {
      const adminDelete = await invokeApp('DELETE', `/api/projects/${createdProjectId}`, {
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(adminDelete.status, 200);
      assert.equal(cascadeCalls.length, 1);
      assert.equal(cascadeCalls[0].project.toString(), createdProjectId);
      createdProjectId = null;
    } finally {
      if (hadTaskModel) {
        mongoose.models.Task = originalTaskModel;
      } else {
        delete mongoose.models.Task;
      }
    }
  });
});
