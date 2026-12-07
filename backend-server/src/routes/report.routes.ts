import { Router } from 'express';
import { ReportController } from '../controllers/report.controller.ts';
import {
  requireAuth,
  requireVerifiedBarId,
  restrictSuperAdminFromCases
} from '../middleware/auth.middleware.ts';

const router = Router();

// Do not apply Super Admin isolation with router.use() — this router is mounted at `/`.
router.use(requireAuth, requireVerifiedBarId);

// Export single PDF case report summary (FR-6.1 - FR-6.5)
router.post('/cases/:caseId/export', restrictSuperAdminFromCases, ReportController.exportCaseReport);

// List generated reports for case (FR-6.4)
router.get('/cases/:caseId/reports', restrictSuperAdminFromCases, ReportController.listCaseReports);
router.get('/cases/:caseId/reports/:reportId/download', restrictSuperAdminFromCases, ReportController.downloadReport);

export default router;
