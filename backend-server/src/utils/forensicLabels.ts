/** Display names and plain-language wording shared by the API and the PDF report. */

// Same order and names as the frontend's MODULE_KEYS / MODULE_TITLES.
export const MODULE_ORDER = ['exif', 'ela', 'copyMove', 'noise', 'lighting', 'deepfake', 'lightingShadow'] as const;

export const MODULE_TITLES: Record<string, string> = {
  exif: 'Metadata',
  ela: 'Error-level analysis',
  copyMove: 'Copy-move',
  noise: 'Noise',
  lighting: 'Image splicing',
  splicing: 'Splicing',
  deepfake: 'Compression artifacts',
  lightingShadow: 'Lighting & shadow'
};

export const LABEL_MEANING: Record<string, string> = {
  Authentic: 'The checks did not find strong signs of manipulation.',
  Suspicious: 'Some checks disagree. Review the technique details before relying on this file.',
  'Highly Manipulated': 'Several checks found strong signs the image was altered.'
};

/** One-line verdict for a technique; thresholds match the frontend's green / amber / red score colours. */
export function moduleVerdict(score: number | null, failed = false, inconclusive = false): string {
  if (failed) return 'This check could not be completed.';
  if (inconclusive || score === null) return 'Inconclusive: not enough evidence either way.';
  if (score < 0.35) return 'No strong signs of manipulation.';
  if (score < 0.7) return 'Some signs of possible manipulation.';
  return 'Strong signs of manipulation.';
}
