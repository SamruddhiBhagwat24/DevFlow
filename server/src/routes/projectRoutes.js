import { Router } from 'express';
import {
  addProjectMember,
  createProject,
  deleteProject,
  getProjectById,
  listDevelopers,
  listProjects,
  removeProjectMember,
  updateProject,
} from '../controllers/projectController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { validateBody } from '../validators/authValidator.js';
import {
  addMemberSchema,
  createProjectSchema,
  updateProjectSchema,
  validateObjectId,
} from '../validators/projectValidator.js';

const router = Router();

router.use(protect);

router.get('/developers', authorizeRoles('Admin'), listDevelopers);

router.post(
  '/',
  authorizeRoles('Admin'),
  validateBody(createProjectSchema),
  createProject
);
router.get('/', listProjects);

router.get('/:id', validateObjectId('id'), getProjectById);
router.put(
  '/:id',
  validateObjectId('id'),
  authorizeRoles('Admin'),
  validateBody(updateProjectSchema),
  updateProject
);
router.delete(
  '/:id',
  validateObjectId('id'),
  authorizeRoles('Admin'),
  deleteProject
);

router.post(
  '/:id/members',
  validateObjectId('id'),
  authorizeRoles('Admin'),
  validateBody(addMemberSchema),
  addProjectMember
);
router.delete(
  '/:id/members/:userId',
  validateObjectId('id'),
  validateObjectId('userId'),
  authorizeRoles('Admin'),
  removeProjectMember
);

export default router;
