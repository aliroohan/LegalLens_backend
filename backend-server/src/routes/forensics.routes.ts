import { Router } from 'express';
import { ForensicsController } from '../controllers/forensics.controller.ts';
import {
  requireAuth,
  requireVerifiedBarId,
  restrictSuperAdminFromCases
} from '../middleware/auth.middleware.ts';
import { validateBody } from '../middleware/validate.middleware.ts';
import { retriggerAnalysisSchema } from '../validators/forensic.validator.ts';

const router = Router();

// Do not apply Super Admin isolation with router.use() — this router is mounted at `/`.
router.use(requireAuth, requireVerifiedBarId);

// Manually trigger or re-trigger forensic analysis for a specific file (FR-4.11, FR-9.7 - FR-9.9)
router.post('/files/:fileId/analyze', restrictSuperAdminFromCases, validateBody(retriggerAnalysisSchema), ForensicsController.analyzeFile);

// Get forensic result for a single file (FR-4.10)
router.get('/files/:fileId/forensics', restrictSuperAdminFromCases, ForensicsController.getResultByFileId);

// Get all forensic results for a case
router.get('/cases/:caseId/forensics', restrictSuperAdminFromCases, ForensicsController.getResultsForCase);

// Reverse Image Search endpoints (FR-4.12, FR-4.13)
router.post('/files/:fileId/reverse-search', restrictSuperAdminFromCases, ForensicsController.reverseImageSearch);
router.get('/files/:fileId/reverse-search', restrictSuperAdminFromCases, ForensicsController.getReverseSearchResults);

export default router;
