import { Router } from 'express';
import { AuditController } from '../controllers/audit.controller.ts';
import { requireAuth, requireRoles, restrictSuperAdminFromCases } from '../middleware/auth.middleware.ts';
import { USER_ROLES } from '../config/constants.ts';

const router = Router();

router.use(requireAuth);

// Get case history (FR-7.2) — case contents stay isolated from Super Admin
router.get('/cases/:caseId/history', restrictSuperAdminFromCases, AuditController.getCaseHistory);

// Get all audit logs
router.get('/audit-logs', requireRoles(USER_ROLES.SUPER_ADMIN), AuditController.getAuditLogs);

export default router;
