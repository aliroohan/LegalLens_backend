import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const forensicsRoot = path.resolve(serverRoot, '../Image-forensics');
const requirements = path.join(forensicsRoot, 'requirements.txt');
const ultralyticsRequirements = path.join(forensicsRoot, 'requirements-ultralytics.txt');
const venvDir = path.join(serverRoot, '.venv');
const venvPython =
  process.platform === 'win32'
    ? path.join(venvDir, 'Scripts', 'python.exe')
    : path.join(venvDir, 'bin', 'python');

const PYTHON_CANDIDATES =
  process.platform === 'win32'
    ? [process.env.PYTHON, 'python3.13', 'python3.12', 'python3.11', 'python3', 'python'].filter(
        (v): v is string => Boolean(v)
      )
    : [
        process.env.PYTHON,
        'python3.13',
        'python3.12',
        'python3.11',
        '/usr/local/bin/python3.13',
        '/usr/local/bin/python3.12',
        '/usr/local/bin/python3.11',
        '/opt/homebrew/bin/python3.13',
        '/opt/homebrew/bin/python3.12',
        '/opt/homebrew/bin/python3.11',
        'python3',
      ].filter((v): v is string => Boolean(v));

function pythonVersion(python: string): { major: number; minor: number } | null {
  const result = spawnSync(python, ['-c', 'import sys; print(sys.version_info.major, sys.version_info.minor)'], {
    encoding: 'utf-8',
  });
  if (result.status !== 0 || !result.stdout?.trim()) return null;
  const [major, minor] = result.stdout.trim().split(/\s+/).map(Number);
  if (!Number.isFinite(major) || !Number.isFinite(minor)) return null;
  return { major, minor };
}

function isSupportedMlPython(version: { major: number; minor: number }): boolean {
  return version.major === 3 && version.minor >= 11 && version.minor <= 13;
}

function resolveSystemPython(): { python: string; installUltralytics: boolean } {
  for (const candidate of PYTHON_CANDIDATES) {
    const version = pythonVersion(candidate);
    if (version && isSupportedMlPython(version)) {
      return { python: candidate, installUltralytics: true };
    }
  }

  for (const candidate of ['python3', 'python']) {
    const version = pythonVersion(candidate);
    if (version && version.major === 3 && version.minor >= 11) {
      if (version.minor >= 14) {
        console.warn(
          'Python 3.14+ detected: core forensics packages will install, but ultralytics/PyTorch are skipped (no wheels yet). Use Python 3.12 for YOLO: brew install python@3.12'
        );
      }
      return { python: candidate, installUltralytics: version.minor <= 13 };
    }
  }

  console.error(
    'Could not find Python 3.11+. Install Python 3.12 (e.g. brew install python@3.12) and try again.'
  );
  process.exit(1);
}

function run(python: string, args: string[], label: string): void {
  const result = spawnSync(python, args, { stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`${label} failed.`);
    process.exit(result.status ?? 1);
  }
}

function removeVenvIfIncompatible(preferredPython: string): void {
  if (!fs.existsSync(venvPython)) return;
  const venvVer = pythonVersion(venvPython);
  const prefVer = pythonVersion(preferredPython);
  if (!venvVer || !prefVer) return;
  if (venvVer.major === prefVer.major && venvVer.minor === prefVer.minor) return;
  console.log(
    `Recreating virtualenv at ${venvDir} (was Python ${venvVer.major}.${venvVer.minor}, using ${prefVer.major}.${prefVer.minor})`
  );
  fs.rmSync(venvDir, { recursive: true, force: true });
}

if (!fs.existsSync(requirements)) {
  console.error(`Python requirements not found at ${requirements}`);
  process.exit(1);
}

const { python: systemPython, installUltralytics } = resolveSystemPython();
const sysVersion = pythonVersion(systemPython)!;
console.log(`Using ${systemPython} (Python ${sysVersion.major}.${sysVersion.minor})`);

removeVenvIfIncompatible(systemPython);

if (!fs.existsSync(venvPython)) {
  console.log(`Creating Python environment at ${venvDir}`);
  run(systemPython, ['-m', 'venv', venvDir], 'Virtualenv creation');
}

console.log('Installing Image-forensics Python packages...');
run(venvPython, ['-m', 'pip', 'install', '--upgrade', 'pip'], 'pip upgrade');
// Pre-install a NumPy wheel so pip does not backtrack into a source build on older releases.
run(venvPython, ['-m', 'pip', 'install', 'numpy>=2.4.0'], 'NumPy install');
run(venvPython, ['-m', 'pip', 'install', '-r', requirements], 'Core requirements install');

if (installUltralytics && fs.existsSync(ultralyticsRequirements)) {
  console.log('Installing ultralytics (optional YOLO dependency)...');
  const ulo = spawnSync(venvPython, ['-m', 'pip', 'install', '-r', ultralyticsRequirements], { stdio: 'inherit' });
  if (ulo.status !== 0) {
    console.warn(
      'ultralytics install skipped or failed; lighting analysis will use the grid fallback instead of YOLO.'
    );
  }
}

process.exit(0);