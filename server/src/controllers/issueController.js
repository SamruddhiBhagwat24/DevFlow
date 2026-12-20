import mongoose from 'mongoose';
import Issue, { ISSUE_SEVERITIES, ISSUE_STATUSES } from '../models/Issue.js';
import Project from '../models/Project.js';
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

function formatIssue(issue) {
  return {
    id: issue._id.toString(),
    title: issue.title,
    description: issue.description,
    project: formatProjectRef(issue.project),
    reportedBy: formatUserRef(issue.reportedBy),
    assignee: formatUserRef(issue.assignee),
    severity: issue.severity,
    status: issue.status,
    resolutionNotes: issue.resolutionNotes,
    resolvedAt: issue.resolvedAt,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
  };
}

function populateIssueQuery(query) {
  return query
    .populate('project', 'name members')
    .populate('reportedBy', 'name email role')
    .populate('assignee', 'name email role');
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
    const err = new Error('Bugs can only be assigned to Developer accounts');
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
 * POST /api/issues
 * Reports a new bug in a project (Admin or assigned Developer).
 * Only Admins may assign a developer during bug creation.
 */
export async function createIssue(req, res, next) {
  try {
    const {
      title,
      description,
      projectId,
      assigneeId,
      severity,
      status,
      resolutionNotes,
    } = req.body;

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    if (req.user.role !== 'Admin' && !isProjectMember(project, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have access to report bugs in this project',
      });
    }

    if (req.user.role !== 'Admin' && assigneeId) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only Admins can assign bugs to developers',
      });
    }

    const validAssigneeId = await validateAssigneeForProject(assigneeId, project);

    const issue = await Issue.create({
      title,
      description,
      project: project._id,
      reportedBy: req.user._id,
      assignee: validAssigneeId,
      severity,
      status,
      resolutionNotes,
      resolvedAt: status === 'Resolved' ? new Date() : null,
    });

    const populated = await populateIssueQuery(Issue.findById(issue._id));

    return res.status(201).json({
      success: true,
      message: 'Bug reported successfully',
      issue: formatIssue(populated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/issues
 * Lists bugs with optional filters (projectId, severity, status, assigneeId, search).
 */
export async function listIssues(req, res, next) {
  try {
    const { projectId, severity, status, assigneeId, search } = req.query;
    const filter = {};

    if (severity) {
      if (!ISSUE_SEVERITIES.includes(severity)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid severity filter',
        });
      }
      filter.severity = severity;
    }

    if (status) {
      if (!ISSUE_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid status filter',
        });
      }
      filter.status = status;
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
            message: 'Forbidden: you do not have access to bugs in this project',
          });
        }
      }
      filter.project = projectId;
    } else if (req.user.role !== 'Admin') {
      const assignedProjects = await Project.find({ members: req.user._id }).select('_id');
      filter.project = { $in: assignedProjects.map((p) => p._id) };
    }

    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { title: regex },
        { description: regex },
        { resolutionNotes: regex },
      ];
    }

    const issues = await populateIssueQuery(
      Issue.find(filter).sort({ createdAt: -1 })
    );

    return res.status(200).json({
      success: true,
      issues: issues.map(formatIssue),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/issues/:id
 * Returns bug details (Admin or project member only).
 */
export async function getIssueById(req, res, next) {
  try {
    const issue = await populateIssueQuery(Issue.findById(req.params.id));

    if (!issue) {
      return res.status(404).json({
        success: false,
        message: 'Bug not found',
      });
    }

    if (req.user.role !== 'Admin' && !isProjectMember(issue.project, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have access to this bug',
      });
    }

    return res.status(200).json({
      success: true,
      issue: formatIssue(issue),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/issues/:id
 * Admins can update all fields.
 * Assigned project Developers can update status and resolutionNotes only.
 */
export async function updateIssue(req, res, next) {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) {
      return res.status(404).json({
        success: false,
        message: 'Bug not found',
      });
    }

    const project = await Project.findById(issue.project);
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
          message: 'Forbidden: you do not have access to this bug',
        });
      }

      const allowedDevFields = new Set(['status', 'resolutionNotes']);
      const disallowedKeys = Object.keys(req.body).filter(
        (key) => !allowedDevFields.has(key) && req.body[key] !== undefined
      );
      if (disallowedKeys.length > 0) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: developers can only update bug status and resolution notes',
        });
      }
    }

    if (req.body.title !== undefined) issue.title = req.body.title;
    if (req.body.description !== undefined) issue.description = req.body.description;
    if (req.body.severity !== undefined) issue.severity = req.body.severity;
    if (req.body.resolutionNotes !== undefined) {
      issue.resolutionNotes = req.body.resolutionNotes;
    }
    if (req.body.status !== undefined) {
      issue.status = req.body.status;
      issue.resolvedAt = req.body.status === 'Resolved' ? new Date() : null;
    }
    if (req.body.assigneeId !== undefined) {
      issue.assignee = await validateAssigneeForProject(req.body.assigneeId, project);
    }

    await issue.save();
    const populated = await populateIssueQuery(Issue.findById(issue._id));

    return res.status(200).json({
      success: true,
      message: 'Bug updated successfully',
      issue: formatIssue(populated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/issues/:id
 * Deletes a bug (Admin only).
 */
export async function deleteIssue(req, res, next) {
  try {
    const issue = await Issue.findByIdAndDelete(req.params.id);

    if (!issue) {
      return res.status(404).json({
        success: false,
        message: 'Bug not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Bug deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
}
