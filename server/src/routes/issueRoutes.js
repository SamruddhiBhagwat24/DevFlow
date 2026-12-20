import { Router } from 'express';
import {
  createIssue,
  deleteIssue,
  getIssueById,
  listIssues,
  updateIssue,
} from '../controllers/issueController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { validateBody } from '../validators/authValidator.js';
import { createIssueSchema, updateIssueSchema } from '../validators/issueValidator.js';
import { validateObjectId } from '../validators/projectValidator.js';

const router = Router();

router.use(protect);

router.post('/', validateBody(createIssueSchema), createIssue);
router.get('/', listIssues);
router.get('/:id', validateObjectId('id'), getIssueById);
router.put(
  '/:id',
  validateObjectId('id'),
  validateBody(updateIssueSchema),
  updateIssue
);
router.delete(
  '/:id',
  validateObjectId('id'),
  authorizeRoles('Admin'),
  deleteIssue
);

export default router;
