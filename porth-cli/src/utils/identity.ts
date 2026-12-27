import fs from 'fs-extra';
import path from 'node:path';

export interface Identity {
  appName?: string;
  icon?: string;
  splash?: { image?: string; backgroundColor?: string };
  orientation?: 'portrait' | 'landscape' | 'auto';
  permissions?: string[];
  deepLinks?: string[];
}

function validateList(name: string, entries: unknown, pattern: RegExp) {
  if (entries === undefined) return;
  if (!Array.isArray(entries) || entries.some(item => typeof item !== 'string' || !pattern.test(item))) {
    throw new Error('Invalid ' + name + ' in .porth/config.json');
  }
}

export function validateIdentity(config: Identity) {
  if (config.orientation !== undefined && !['portrait', 'landscape', 'auto'].includes(config.orientation)) {
    throw new Error('orientation must be portrait, landscape or auto');
  }
  if (config.splash !== undefined && (!config.splash || typeof config.splash !== 'object' || Array.isArray(config.splash))) {
    throw new Error('Expected a splash configuration object');
  }
  if (!/^#[a-f0-9]{6}$/i.test(config.splash?.backgroundColor ?? '#FFFFFF')) {
    throw new Error('Expected a #RRGGBB splash backgroundColor');
  }
  validateList('permissions', config.permissions, /^[A-Z][A-Z0-9_]*$/);
  validateList('deepLinks', config.deepLinks, /^(?:https:\/\/[a-z0-9.-]+|(?!(?:http|https|file|content|intent|data|javascript|blob|about):)[a-z][a-z0-9+.-]*:\/\/[a-z0-9.-]*)$/);
}

export async function stageIdentity(cwd: string, input: string, config: Identity) {
  validateIdentity(config);
  for (const [name, source] of [['icon', config.icon], ['splash', config.splash?.image]] as const) {
    if (source === undefined) continue;
    const png = await fs.readFile(path.resolve(cwd, source));
    if (png.length < 24 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
      throw new Error(name + ' must be a PNG file');
    }
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    if (!width || !height || width > 4096 || height > 4096 || (name === 'icon' && width !== height)) {
      throw new Error('Use PNGs up to 4096px and a square icon');
    }
    await fs.writeFile(path.join(input, name + '.png'), png);
  }
  return {
    orientation: config.orientation,
    permissions: config.permissions,
    deepLinks: config.deepLinks,
    backgroundColor: config.splash?.backgroundColor,
  };
}
