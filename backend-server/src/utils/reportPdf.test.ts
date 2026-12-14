import assert from 'node:assert/strict';
import test from 'node:test';
import { registerSchema } from '../validators/auth.validator.ts';
import { buildCaseReportPdf } from './reportPdf.ts';

test('public registration cannot request a super admin role', () => {
  const parsed = registerSchema.safeParse({
    email: 'person@example.com',
    password: 'secret1',
    name: 'Person',
    role: 'super_admin'
  });
  assert.equal(parsed.success, false);
});

test('case report PDF is a real multi-page PDF document', async () => {
  const pdf = await buildCaseReportPdf({
    reportId: 'r-1',
    generatedAt: new Date('2026-12-14T10:00:00Z'),
    generatedBy: { name: 'Demo Admin' },
    caseInfo: { caseId: 'case-1', caseName: 'Demo → case', clientName: 'Client', matterType: 'Litigation', status: 'Open' },
    images: [
      {
        filename: 'photo.jpg',
        fusionScore: 0.62,
        authenticityLabel: 'Suspicious',
        modules: {
          ela: { status: 'success', subScore: 0.8, details: { findings: ['High variance σ=3.2'] } },
          exif: { status: 'success', subScore: 0.25, details: { flags: ['No EXIF'], data: { Format: 'JPEG', GPS: { lat: 1 } } } }
        },
        weightsApplied: { ela: 0.5, exif: 0.5 },
        imageBytes: Buffer.from('not an image')
      }
    ],
    documents: [{ filename: 'contract.pdf', sizeBytes: 2048, sha256Hash: 'abc' }]
  });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.includes(Buffer.from('%%EOF')));
  // cover + summary + exhibit + documents + methodology
  assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length >= 5);
});

test('single-image report skips the case-wide summary', async () => {
  const base = {
    reportId: 'r-2',
    generatedAt: new Date('2026-12-14T10:00:00Z'),
    generatedBy: { name: 'Demo Admin' },
    caseInfo: { caseId: 'case-1', caseName: 'Demo case' },
    images: [{ filename: 'photo.jpg', fusionScore: 0.2, authenticityLabel: 'Authentic', modules: null }],
    documents: []
  };
  const pages = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;
  const whole = await buildCaseReportPdf(base);
  const single = await buildCaseReportPdf({ ...base, exhibitName: 'photo.jpg' });
  assert.equal(pages(single), pages(whole) - 1);
});
