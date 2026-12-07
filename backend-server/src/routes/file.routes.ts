import { Router } from 'express';
import { FileController } from '../controllers/file.controller.ts';
import {
  requireAuth,
  requireVerifiedBarId,
  restrictSuperAdminFromCases
} from '../middleware/auth.middleware.ts';
import { upload } from '../middleware/upload.middleware.ts';

const router = Router();

// Do not apply Super Admin isolation with router.use() — this router is mounted at `/`.
router.use(requireAuth, requireVerifiedBarId);

// Upload batch of files to a specific case (FR-3.1 - FR-3.6)
router.post('/cases/:caseId/files', restrictSuperAdminFromCases, upload.array('files', 20), FileController.uploadFiles);

// List files for a case (FR-3.9)
router.get('/cases/:caseId/files', restrictSuperAdminFromCases, FileController.listFiles);

// In-browser evidence preview stream (images, video, documents) (FR-3.8)
router.get('/files/:fileId/preview', restrictSuperAdminFromCases, FileController.previewFile);

// Get single file record
router.get('/files/:fileId', restrictSuperAdminFromCases, FileController.getFileById);

// Soft delete file (FR-3.7)
router.delete('/files/:fileId', restrictSuperAdminFromCases, FileController.deleteFile);

export default router;
