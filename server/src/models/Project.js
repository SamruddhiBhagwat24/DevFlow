import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [120, 'Project name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project creator is required'],
      index: true,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    startDate: {
      type: Date,
      default: null,
    },
    deadline: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

projectSchema.index({ members: 1 });
projectSchema.index({ deadline: 1 });

/**
 * Cascade-ready cleanup hook: when Task (Phase 3) or Issue (Phase 4) models
 * are registered on Mongoose, deleting a project removes its dependent records
 * so no orphaned tasks or issues remain.
 */
projectSchema.post('findOneAndDelete', async function cleanupDependents(doc) {
  if (!doc) return;

  if (mongoose.models.Task) {
    await mongoose.models.Task.deleteMany({ project: doc._id });
  }
  if (mongoose.models.Issue) {
    await mongoose.models.Issue.deleteMany({ project: doc._id });
  }
});

/**
 * Computes project progress from task counts.
 * Returns 0% when totalTasks is 0 (including Phase 2 before Tasks exist).
 */
export function calculateProjectProgress(completedTasks = 0, totalTasks = 0) {
  if (!totalTasks || totalTasks <= 0) {
    return 0;
  }
  return Math.round((completedTasks / totalTasks) * 100);
}

const Project = mongoose.model('Project', projectSchema);

export default Project;
