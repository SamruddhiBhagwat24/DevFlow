import Issue from '../models/Issue.js';
import Project, { calculateProjectProgress } from '../models/Project.js';
import Task from '../models/Task.js';

/**
 * GET /api/dashboard
 * Returns database-backed summary KPIs, project completion analytics,
 * and recent activity scoped by role (Admin: all; Developer: assigned projects).
 */
export async function getDashboardStats(req, res, next) {
  try {
    const projectFilter =
      req.user.role === 'Admin' ? {} : { members: req.user._id };

    const projects = await Project.find(projectFilter)
      .select('name createdAt updatedAt')
      .sort({ updatedAt: -1 });

    const projectIds = projects.map((p) => p._id);
    const totalProjects = projects.length;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let totalTasks = 0;
    let completedTasks = 0;
    let pendingTasks = 0;
    let overdueTasks = 0;
    const perProjectTaskMap = new Map();

    let openBugs = 0;
    let totalBugs = 0;

    if (projectIds.length > 0) {
      const [taskAgg, bugAgg] = await Promise.all([
        Task.aggregate([
          { $match: { project: { $in: projectIds } } },
          {
            $group: {
              _id: '$project',
              totalTasks: { $sum: 1 },
              completedTasks: {
                $sum: { $cond: [{ $eq: ['$status', 'Done'] }, 1, 0] },
              },
              pendingTasks: {
                $sum: { $cond: [{ $ne: ['$status', 'Done'] }, 1, 0] },
              },
              overdueTasks: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ['$dueDate', null] },
                        { $lt: ['$dueDate', todayStart] },
                        { $ne: ['$status', 'Done'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]),
        Issue.aggregate([
          { $match: { project: { $in: projectIds } } },
          {
            $group: {
              _id: null,
              totalBugs: { $sum: 1 },
              openBugs: {
                $sum: { $cond: [{ $ne: ['$status', 'Resolved'] }, 1, 0] },
              },
            },
          },
        ]),
      ]);

      for (const row of taskAgg) {
        totalTasks += row.totalTasks;
        completedTasks += row.completedTasks;
        pendingTasks += row.pendingTasks;
        overdueTasks += row.overdueTasks;
        perProjectTaskMap.set(row._id.toString(), {
          totalTasks: row.totalTasks,
          completedTasks: row.completedTasks,
        });
      }

      if (bugAgg.length > 0) {
        totalBugs = bugAgg[0].totalBugs;
        openBugs = bugAgg[0].openBugs;
      }
    }

    const projectCompletion = projects.map((project) => {
      const stats = perProjectTaskMap.get(project._id.toString()) || {
        totalTasks: 0,
        completedTasks: 0,
      };
      return {
        id: project._id.toString(),
        name: project.name,
        totalTasks: stats.totalTasks,
        completedTasks: stats.completedTasks,
        progress: calculateProjectProgress(stats.completedTasks, stats.totalTasks),
      };
    });

    const [recentTasks, recentIssues] =
      projectIds.length > 0
        ? await Promise.all([
            Task.find({ project: { $in: projectIds } })
              .populate('project', 'name')
              .sort({ updatedAt: -1 })
              .limit(5),
            Issue.find({ project: { $in: projectIds } })
              .populate('project', 'name')
              .sort({ updatedAt: -1 })
              .limit(5),
          ])
        : [[], []];

    const projectEvents = projects.slice(0, 5).map((p) => ({
      id: `project-${p._id.toString()}`,
      type: 'project',
      action:
        p.updatedAt.getTime() === p.createdAt.getTime()
          ? 'Project created'
          : 'Project updated',
      title: p.name,
      projectName: p.name,
      timestamp: p.updatedAt,
    }));

    const taskEvents = recentTasks.map((t) => ({
      id: `task-${t._id.toString()}`,
      type: 'task',
      action: `Task ${t.status}`,
      title: t.title,
      projectName: t.project?.name || 'Project',
      timestamp: t.updatedAt,
    }));

    const issueEvents = recentIssues.map((i) => ({
      id: `issue-${i._id.toString()}`,
      type: 'issue',
      action: i.status === 'Resolved' ? 'Bug resolved' : `Bug ${i.status}`,
      title: i.title,
      projectName: i.project?.name || 'Project',
      timestamp: i.updatedAt,
    }));

    const recentActivities = [...projectEvents, ...taskEvents, ...issueEvents]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 8);

    return res.status(200).json({
      success: true,
      summary: {
        totalProjects,
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        openBugs,
        totalBugs,
      },
      projectCompletion,
      recentActivities,
    });
  } catch (error) {
    return next(error);
  }
}
