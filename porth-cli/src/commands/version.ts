import fs from 'fs-extra';
import path from 'node:path';
import { loadOrCreateConfig } from '../utils/porthConfig.js';

export function bump(version: string, part: string) {
  const index = ['major', 'minor', 'patch'].indexOf(part);
  if (index < 0 || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error('Use major, minor or patch with an x.y.z version');
  }
  return version.split('.').map((value, i) => {
    if (i === index) return BigInt(value) + 1n;
    return i > index ? 0 : value;
  }).join('.');
}

export async function versionCommand(part?: string) {
  const cwd = process.cwd();
  const file = path.join(cwd, 'package.json');
  const pkg = await fs.readJSON(file);
  const config = await loadOrCreateConfig(cwd);
  if (part) {
    pkg.version = bump(pkg.version ?? '1.0.0', part);
    await fs.writeJSON(file, pkg, { spaces: 2 });
    const lockfile = path.join(cwd, 'package-lock.json');
    if (await fs.pathExists(lockfile)) {
      const lock = await fs.readJSON(lockfile);
      lock.version = pkg.version;
      if (lock.packages?.['']) lock.packages[''].version = pkg.version;
      await fs.writeJSON(lockfile, lock, { spaces: 2 });
    }
  }
  console.log(`${pkg.version ?? '1.0.0'} (next Android build ${config.versionCode})`);
}
