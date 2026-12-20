import mongoose from 'mongoose';
import Project from '../models/Project.js';
import Task, { TASK_PRIORITIES, TASK_STATUSES } from '../models/Task.js';
import User from '../models/User.js';

function formatUserRef(user) {
  if (!user) return null;
  if (typeof user === 'object' && user._id) {
    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };
  }
  return { id: user.toString() };
}

function formatProjectRef(project) {
  if (!project) return null;
  if (typeof project === 'object' && project._id) {
    return {
      id: project._id.toString(),
      name: project.name,
    };
  }
  return { id: project.toString() };
}

function formatTask(task) {
  return {
    id: task._id.toString(),
    title: task.title,
    description: task.description,
    project: formatProjectRef(task.project),
    assignee: formatUserRef(task.assignee),
    createdBy: formatUserRef(task.createdBy),
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

function populateTaskQuery(query) {
  return query
    .populate('project', 'name members')
    .populate('assignee', 'name email role')
    .populate('createdBy', 'name email role');
}

function isProjectMember(project, userId) {
  const targetId = userId.toString();
  return (project.members || []).some((member) => {
    const memberId = member._id ? member._id.toString() : member.toString();
    return memberId === targetId;
  });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function validateAssigneeForProject(assigneeId, project) {
  if (!assigneeId) {
    return null;
  }

  const developer = await User.findById(assigneeId);
  if (!developer) {
    const err = new Error('Assigned developer account not found');
    err.statusCode = 404;
    throw err;
  }

  if (developer.role !== 'Developer') {
    const err = new Error('Tasks can only be assigned to Developer accounts');
    err.statusCode = 400;
    throw err;
  }

  if (!isProjectMember(project, developer._id)) {
    const err = new Error('Assigned developer must be a member of the project');
    err.statusCode = 400;
    throw err;
  }

  return developer._id;
}

/**
 * POST /api/tasks
 * Creates a task inside a project (Admin only).
 */
export async function createTask(req, res, next) {
  try {
    const { title, description, projectId, assigneeId, priority, status, dueDate } = req.body;

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    const validAssigneeId = await validateAssigneeForProject(assigneeId, project);

    const task = await Task.create({
      title,
      description,
      project: project._id,
      assignee: validAssigneeId,
      createdBy: req.user._id,
      priority,
      status,
      dueDate: dueDate ?? null,
    });

    const populated = await populateTaskQuery(Task.findById(task._id));

    return res.status(201).json({
      success: true,
      message: 'Task created successfully',
      task: formatTask(populated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/tasks
 * Lists tasks with optional filters (projectId, status, priority, assigneeId, search).
 * Admins see tasks across all projects; Developers see tasks only in assigned projects.
 */
export async function listTasks(req, res, next) {
  try {
    const { projectId, status, priority, assigneeId, search } = req.query;
    const filter = {};

    if (status) {
      if (!TASK_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid status filter',
        });
      }
      filter.status = status;
    }

    if (priority) {
      if (!TASK_PRIORITIES.includes(priority)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid priority filter',
        });
      }
      filter.priority = priority;
    }

    if (assigneeId) {
      if (!mongoose.Types.ObjectId.isValid(assigneeId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid assigneeId filter',
        });
      }
      filter.assignee = assigneeId;
    }

    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid projectId filter',
        });
      }

      if (req.user.role !== 'Admin') {
        const project = await Project.findById(projectId);
        if (!project) {
          return res.status(404).json({
            success: false,
            message: 'Project not found',
          });
        }
        if (!isProjectMember(project, req.user._id)) {
          return res.status(403).json({
            success: false,
            message: 'Forbidden: you do not have access to tasks in this project',
          });
        }
      }
      filter.project = projectId;
    } else if (req.user.role !== 'Admin') {
      const assignedProjects = await Project.find({ members: req.user._id }).select('_id');
      const assignedProjectIds = assignedProjects.map((p) => p._id);
      filter.project = { $in: assignedProjectIds };
    }

    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ title: regex }, { description: regex }];
    }

    const tasks = await populateTaskQuery(
      Task.find(filter).sort({ createdAt: -1 })
    );

    return res.status(200).json({
      success: true,
      tasks: tasks.map(formatTask),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/tasks/:id
 * Returns task details if the user is an Admin or a member of the task's project.
 */
export async function getTaskById(req, res, next) {
  try {
    const task = await populateTaskQuery(Task.findById(req.params.id));

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    if (req.user.role !== 'Admin' && !isProjectMember(task.project, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have access to this task',
      });
    }

    return res.status(200).json({
      success: true,
      task: formatTask(task),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/tasks/:id
 * Admins can update all task fields.
 * Assigned project Developers can update only task status.
 */
export async function updateTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    const project = await Project.findById(task.project);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Parent project not found',
      });
    }

    if (req.user.role !== 'Admin') {
      if (!isProjectMember(project, req.user._id)) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: you do not have access to this task',
        });
      }

      const disallowedKeys = Object.keys(req.body).filter(
        (key) => key !== 'status' && req.body[key] !== undefined
      );
      if (disallowedKeys.length > 0) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: developers can only update task status',
        });
      }
    }

    if (req.body.title !== undefined) task.title = req.body.title;
    if (req.body.description !== undefined) task.description = req.body.description;
    if (req.body.priority !== undefined) task.priority = req.body.priority;
    if (req.body.status !== undefined) task.status = req.body.status;
    if (req.body.dueDate !== undefined) task.dueDate = req.body.dueDate;

    if (req.body.assigneeId !== undefined) {
      task.assignee = await validateAssigneeForProject(req.body.assigneeId, project);
    }

    await task.save();
    const populated = await populateTaskQuery(Task.findById(task._id));

    return res.status(200).json({
      success: true,
      message: 'Task updated successfully',
      task: formatTask(populated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/tasks/:id
 * Deletes a task (Admin only).
 */
export async function deleteTask(req, res, next) {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Task deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
}
