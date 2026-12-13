import crypto from 'node:crypto';
import { CaseModel } from '../models/case.model.ts';
import { FileModel } from '../models/file.model.ts';
import { ForensicResultModel } from '../models/forensicResult.model.ts';
import { ReportModel, type IReportDocument } from '../models/report.model.ts';
import { AuditService } from './audit.service.ts';
import { NotificationService } from './notification.service.ts';
import { UserModel } from '../models/user.model.ts';
import { buildCaseReportPdf } from '../utils/reportPdf.ts';
import { readStoredBytes, uploadBuffer } from './cloudinary.service.ts';
import { logger } from '../utils/logger.ts';

export class ReportService {
  /**
   * Compile case forensic report summary data (FR-5.1 - FR-5.4)
   */
  static async generateCaseReportSummary(
    caseId: string,
    userId: string,
    userEmail?: string,
    /** Report on this one image only; omit for the whole case. */
    fileId?: string
  ): Promise<{ reportId: string; reportPath: string; reportData: Record<string, unknown> }> {
    const caseData = await CaseModel.findOne({ caseId, isDeleted: false }).lean();
    if (!caseData) {
      const err = new Error('Case not found.');
      (err as any).status = 404;
      (err as any).code = 'CASE_NOT_FOUND';
      throw err;
    }

    const caseFiles = await FileModel.find({ caseId, isDeleted: false }).lean();
    const files = fileId ? caseFiles.filter((f) => f.fileId === fileId && f.fileCategory === 'image') : caseFiles;
    if (fileId && files.length === 0) {
      const err = new Error('The selected image was not found in this case.');
      (err as any).status = 404;
      (err as any).code = 'FILE_NOT_FOUND';
      throw err;
    }
    const exhibitName = fileId ? files[0]!.originalName : undefined;
    const forensicResults = await ForensicResultModel.find({ caseId }).sort({ analyzedAt: -1 }).lean();

    // Map files with their latest forensic results
    const imageReports = files
      .filter((f) => f.fileCategory === 'image')
      .map((imgFile) => {
        const forensic = forensicResults.find((r) => r.fileId === imgFile.fileId);
        return {
          fileId: imgFile.fileId,
          filename: imgFile.originalName,
          sizeBytes: imgFile.sizeBytes,
          sha256Hash: imgFile.sha256Hash,
          uploadedAt: imgFile.uploadedAt,
          fusionScore: forensic ? forensic.fusionScore : null,
          authenticityLabel: forensic ? forensic.authenticityLabel : 'Pending Analysis',
          modules: forensic ? forensic.modules : null,
          weightsApplied: forensic ? forensic.weightsApplied : null
        };
      });

    const reportId = crypto.randomUUID();
    const summaryData = {
      reportId,
      caseMetadata: {
        caseId: caseData.caseId,
        caseName: caseData.caseName,
        clientName: caseData.clientName,
        matterType: caseData.matterType,
        status: caseData.status,
        description: caseData.description,
        createdAt: caseData.createdAt,
        lastActivityAt: caseData.lastActivityAt
      },
      totalFiles: files.length,
      analyzedImagesCount: imageReports.filter((r) => r.fusionScore !== null).length,
      images: imageReports,
      documents: files
        .filter((f) => f.fileCategory === 'document')
        .map((doc) => ({
          fileId: doc.fileId,
          filename: doc.originalName,
          sizeBytes: doc.sizeBytes,
          sha256Hash: doc.sha256Hash,
          uploadedAt: doc.uploadedAt
        })),
      generatedAt: new Date(),
      generatedBy: userId
    };

    // Original image bytes for the report; a file that cannot be read gets a placeholder in the PDF.
    const imageFiles = files.filter((f) => f.fileCategory === 'image');
    const imageBytes = await Promise.all(
      imageFiles.map(async (f) => {
        try {
          return await readStoredBytes(f.storagePath);
        } catch (error) {
          logger.warn(`Report: could not read image ${f.fileId} for the PDF: ${(error as Error).message}`);
          return null;
        }
      })
    );
    const author = await UserModel.findOne({ userId }).select('name email').lean();

    const pdf = await buildCaseReportPdf({
      reportId,
      generatedAt: summaryData.generatedAt,
      generatedBy: { name: author?.name, email: author?.email ?? userEmail },
      exhibitName,
      caseInfo: {
        caseId: caseData.caseId,
        caseName: caseData.caseName,
        clientName: caseData.clientName,
        matterType: caseData.matterType,
        status: caseData.status,
        description: caseData.description
      },
      images: imageFiles.map((f, i) => {
        const forensic = forensicResults.find((r) => r.fileId === f.fileId);
        return {
          filename: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          sha256Hash: f.sha256Hash,
          uploadedAt: f.uploadedAt,
          analyzedAt: forensic?.analyzedAt ?? null,
          fusionScore: forensic ? forensic.fusionScore : null,
          authenticityLabel: forensic?.authenticityLabel || 'Pending Analysis',
          modules: (forensic?.modules as any) ?? null,
          weightsApplied: forensic?.weightsApplied ?? null,
          imageBytes: imageBytes[i]
        };
      }),
      documents: summaryData.documents.map((d) => ({
        filename: d.filename,
        sizeBytes: d.sizeBytes,
        sha256Hash: d.sha256Hash,
        uploadedAt: d.uploadedAt
      }))
    });
    const uploaded = await uploadBuffer({
      buffer: pdf,
      folder: 'legallens/reports',
      publicId: reportId,
      resourceType: 'raw',
      mimeType: 'application/pdf',
      format: 'pdf'
    });
    const reportPath = uploaded.secure_url;

    // Retain report metadata under the case (FR-5.4)
    await ReportModel.create({
      reportId,
      caseId,
      generatedBy: userId,
      title: exhibitName
        ? `Forensic Report - ${caseData.caseName} - ${exhibitName}`
        : `Forensic Report - ${caseData.caseName}`,
      summary: summaryData,
      reportPath
    });

    await NotificationService.sendNotification({
      userId,
      caseId,
      type: 'REPORT_READY',
      title: 'Case report ready',
      message: exhibitName
        ? `A report for '${exhibitName}' in '${caseData.caseName}' is ready to download.`
        : `A report for '${caseData.caseName}' is ready to download.`
    });

    // Audit report export (FR-7.1)
    await AuditService.logAction({
      userId,
      userEmail,
      action: 'REPORT_EXPORT',
      targetType: 'REPORT',
      targetId: reportId,
      caseId,
      details: {
        caseName: caseData.caseName,
        ...(fileId ? { fileId, fileName: exhibitName } : {}),
        totalImagesAnalyzed: summaryData.analyzedImagesCount
      }
    });

    return {
      reportId,
      reportPath,
      reportData: summaryData
    };
  }

  static async getReportFile(reportId: string, caseId: string) {
    const report = await ReportModel.findOne({ reportId, caseId }).lean();
    if (!report?.reportPath) {
      const err = new Error('Report file was not found.');
      (err as any).status = 404;
      (err as any).code = 'REPORT_NOT_FOUND';
      throw err;
    }
    return report;
  }

  /**
   * List reports generated for a case
   */
  static async listReportsForCase(caseId: string) {
    return ReportModel.find({ caseId }).sort({ createdAt: -1 }).lean();
  }
}
