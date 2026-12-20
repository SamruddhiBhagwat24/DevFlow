import Project, { calculateProjectProgress } from '../models/Project.js';
import Task from '../models/Task.js';
import User from '../models/User.js';

async function getTaskStatsMap(projectIds) {
  if (!projectIds || projectIds.length === 0) {
    return new Map();
  }

  const stats = await Task.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: '$project',
        totalTasks: { $sum: 1 },
        completedTasks: {
          $sum: { $cond: [{ $eq: ['$status', 'Done'] }, 1, 0] },
        },
      },
    },
  ]);

  const map = new Map();
  for (const row of stats) {
    map.set(row._id.toString(), {
      totalTasks: row.totalTasks,
      completedTasks: row.completedTasks,
    });
  }
  return map;
}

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

function formatProject(project, taskStats = { totalTasks: 0, completedTasks: 0 }) {
  const { totalTasks, completedTasks } = taskStats;

  return {
    id: project._id.toString(),
    name: project.name,
    description: project.description,
    createdBy: formatUserRef(project.createdBy),
    members: (project.members || []).map(formatUserRef),
    startDate: project.startDate,
    deadline: project.deadline,
    totalTasks,
    completedTasks,
    progress: calculateProjectProgress(completedTasks, totalTasks),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function populateProjectQuery(query) {
  return query
    .populate('createdBy', 'name email role')
    .populate('members', 'name email role');
}

function hasProjectAccess(project, user) {
  if (user.role === 'Admin') {
    return true;
  }
  const userId = user._id.toString();
  return (project.members || []).some((member) => {
    const memberId = member._id ? member._id.toString() : member.toString();
    return memberId === userId;
  });
}

/**
 * GET /api/projects/developers
 * Lists all Developer accounts so Admins can assign team members.
 */
export async function listDevelopers(req, res, next) {
  try {
    const developers = await User.find({ role: 'Developer' })
      .select('name email role')
      .sort({ name: 1 });

    return res.status(200).json({
      success: true,
      developers: developers.map(formatUserRef),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/projects
 * Creates a new project (Admin only).
 */
export async function createProject(req, res, next) {
  try {
    const { name, description, startDate, deadline } = req.body;

    const project = await Project.create({
      name,
      description,
      createdBy: req.user._id,
      startDate: startDate ?? null,
      deadline: deadline ?? null,
    });

    const populated = await populateProjectQuery(Project.findById(project._id));

    return res.status(201).json({
      success: true,
      message: 'Project created successfully',
      project: formatProject(populated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/projects
 * Lists all projects for Admins, or only assigned projects for Developers.
 */
export async function listProjects(req, res, next) {
  try {
    const filter = req.user.role === 'Admin' ? {} : { members: req.user._id };

    const projects = await populateProjectQuery(
      Project.find(filter).sort({ createdAt: -1 })
    );
    const statsMap = await getTaskStatsMap(projects.map((p) => p._id));

    return res.status(200).json({
      success: true,
      projects: projects.map((project) =>
        formatProject(project, statsMap.get(project._id.toString()))
      ),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/projects/:id
 * Returns project details if the user is an Admin or an assigned member.
 */
export async function getProjectById(req, res, next) {
  try {
    const project = await populateProjectQuery(Project.findById(req.params.id));

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    if (!hasProjectAccess(project, req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have access to this project',
      });
    }

    const statsMap = await getTaskStatsMap([project._id]);

    return res.status(200).json({
      success: true,
      project: formatProject(project, statsMap.get(project._id.toString())),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/projects/:id
 * Updates project details (Admin only).
 */
export async function updateProject(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    const nextStartDate =
      req.body.startDate !== undefined ? req.body.startDate : project.startDate;
    const nextDeadline =
      req.body.deadline !== undefined ? req.body.deadline : project.deadline;

    if (nextStartDate && nextDeadline && nextDeadline < nextStartDate) {
      return res.status(400).json({
        success: false,
        message: 'Deadline cannot be earlier than start date',
      });
    }

    if (req.body.name !== undefined) project.name = req.body.name;
    if (req.body.description !== undefined) project.description = req.body.description;
    if (req.body.startDate !== undefined) project.startDate = req.body.startDate;
    if (req.body.deadline !== undefined) project.deadline = req.body.deadline;

    await project.save();
    const populated = await populateProjectQuery(Project.findById(project._id));
    const statsMap = await getTaskStatsMap([project._id]);

    return res.status(200).json({
      success: true,
      message: 'Project updated successfully',
      project: formatProject(populated, statsMap.get(project._id.toString())),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/projects/:id
 * Deletes a project (Admin only).
 */
export async function deleteProject(req, res, next) {
  try {
    const project = await Project.findByIdAndDelete(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Project deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/projects/:id/members
 * Adds a valid Developer account to a project (Admin only).
 */
export async function addProjectMember(req, res, next) {
  try {
    const { userId } = req.body;

    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    const developer = await User.findById(userId);
    if (!developer) {
      return res.status(404).json({
        success: false,
        message: 'Developer account not found',
      });
    }

    if (developer.role !== 'Developer') {
      return res.status(400).json({
        success: false,
        message: 'Only Developer accounts can be added as project members',
      });
    }

    const alreadyMember = project.members.some(
      (memberId) => memberId.toString() === developer._id.toString()
    );
    if (alreadyMember) {
      return res.status(409).json({
        success: false,
        message: 'Developer is already a member of this project',
      });
    }

    project.members.push(developer._id);
    await project.save();

    const populated = await populateProjectQuery(Project.findById(project._id));

    return res.status(200).json({
      success: true,
      message: 'Developer added to project',
      project: formatProject(populated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/projects/:id/members/:userId
 * Removes a developer from a project (Admin only).
 */
export async function removeProjectMember(req, res, next) {
  try {
    const { id, userId } = req.params;

    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    const isMember = project.members.some(
      (memberId) => memberId.toString() === userId
    );
    if (!isMember) {
      return res.status(404).json({
        success: false,
        message: 'User is not a member of this project',
      });
    }

    project.members = project.members.filter(
      (memberId) => memberId.toString() !== userId
    );
    await project.save();

    const populated = await populateProjectQuery(Project.findById(project._id));

    return res.status(200).json({
      success: true,
      message: 'Developer removed from project',
      project: formatProject(populated),
    });
  } catch (error) {
    return next(error);
  }
}
