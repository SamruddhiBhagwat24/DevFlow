import { Router } from 'express';
import {
  createTask,
  deleteTask,
  getTaskById,
  listTasks,
  updateTask,
} from '../controllers/taskController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { validateBody } from '../validators/authValidator.js';
import { validateObjectId } from '../validators/projectValidator.js';
import { createTaskSchema, updateTaskSchema } from '../validators/taskValidator.js';

const router = Router();

router.use(protect);

router.post(
  '/',
  authorizeRoles('Admin'),
  validateBody(createTaskSchema),
  createTask
);
router.get('/', listTasks);
router.get('/:id', validateObjectId('id'), getTaskById);
router.put(
  '/:id',
  validateObjectId('id'),
  validateBody(updateTaskSchema),
  updateTask
);
router.delete(
  '/:id',
  validateObjectId('id'),
  authorizeRoles('Admin'),
  deleteTask
);

export default router;
