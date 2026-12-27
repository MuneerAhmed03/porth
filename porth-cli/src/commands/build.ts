import { stageIdentity, type Identity } from '../utils/identity.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import chalk from 'chalk';
import { execa } from 'execa';
import fs from 'fs-extra';
import ora, { type Ora } from 'ora';
import {
  BUILDER_INPUT_CONTAINER_DIR,
  BUILDER_METADATA_FILE,
  BUILDER_OUTPUT_CONTAINER_DIR,
  DEFAULT_BUILDER_IMAGE,
} from '../utils/builderConfig.js';
import { bundleDrizzleMigrations } from '../utils/drizzleMigrations.js';
import { resolveSigning, type Signing } from '../utils/keystore.js';
import { loadOrCreateConfig, saveConfig } from '../utils/porthConfig.js';
import { getVersionInfo } from '../utils/versioning.js';

interface CliOptions {
  verbose?: boolean;
  builderImage?: string;
  cache?: boolean;
  pull?: boolean;
  webviewDebug?: boolean;
}

export interface ProjectPackageJson {
  name?: string;
  version?: string;
  scripts?: {
    build?: string;
  };
}

interface BuilderMetadata {
  identity: Awaited<ReturnType<typeof stageIdentity>>;
  packageName: string;
  appLabel: string;
  versionCode: number;
  versionName: string;
  webViewDebug: boolean;
  devUrl?: string;
  keystore: {
    path: string;
    alias: string;
  };
}

export interface BuilderIO {
  inputDir: string;
  outputDir: string;
  signing: Signing;
}

const TASK_CACHE_VOLUME = 'porth-build-cache-v1';
const CONTAINER_BUILD_DIR = path.join('.porth', 'container-build');

export async function buildCommand(options: CliOptions): Promise<void> {
  const cwd = process.cwd();
  let spinner: Ora | null = null;

  try {
    const packageJsonPath = path.join(cwd, 'package.json');
    if (!(await fs.pathExists(packageJsonPath))) {
      throw new Error('Run porth from your project root.');
    }

    const packageJson = (await fs.readJSON(packageJsonPath)) as ProjectPackageJson;
    const config = await loadOrCreateConfig(cwd);
    const builderImage = options.builderImage?.trim() || DEFAULT_BUILDER_IMAGE;

    spinner = ora('Checking Docker...').start();
    await ensureDockerReady();
    spinner.succeed('Docker is available');

    spinner = ora('Bundling Drizzle migrations...').start();
    const drizzleBundle = await bundleDrizzleMigrations(cwd);
    if (drizzleBundle.status === 'skipped') {
      spinner.succeed('No Drizzle migrations to bundle');
    } else {
      spinner.succeed(`Drizzle migrations ${drizzleBundle.status}`);
    }

    spinner = ora('Building web app...').start();
    await runWebBuild(cwd, packageJson);
    spinner.succeed('Web app build complete');

    const webDistDir = path.join(cwd, 'dist');
    await fs.remove(path.join(webDistDir, 'app.apk'));
    await fs.remove(path.join(webDistDir, 'app-dev.apk'));

    const versionInfo = getVersionInfo(packageJson, config);
    const io = await prepareBuilderInput({
      cwd,
      webDistDir,
      packageName: config.packageName,
      identity: config,
      appLabel: config.appName ?? packageJson.name ?? 'porth-app',
      versionCode: versionInfo.versionCode,
      versionName: versionInfo.versionName,
      webViewDebug: options.webviewDebug === true,
      signing: await resolveSigning(cwd, config),
    });

    if (options.pull !== false) {
      spinner = ora(`Pulling builder image (${builderImage})...`).start();
      await pullBuilderImage(builderImage);
      spinner.succeed('Builder image ready');
    }

    spinner = null;
    await runBuilderContainer(builderImage, io, options.cache);

    const builtApkPath = path.join(io.outputDir, 'app.apk');
    if (!(await fs.pathExists(builtApkPath))) {
      throw new Error('Builder container did not produce app.apk');
    }

    await fs.copyFile(builtApkPath, path.join(webDistDir, 'app.apk'));

    config.versionCode += 1;
    await saveConfig(cwd, config);

    console.log(
      chalk.green(
        `✅ Build complete → ./dist/app.apk  (v${versionInfo.versionName}, build ${versionInfo.versionCode})`,
      ),
    );
    console.log('');
    console.log('First install:');
    console.log('  adb install ./dist/app.apk');
    console.log('');
    console.log('Update (preserves all app data):');
    console.log('  adb install -r ./dist/app.apk');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (spinner) {
      spinner.fail(message);
    }

    if (options.verbose && error instanceof Error) {
      console.error(chalk.red(error.stack ?? error.message));
    } else {
      console.error(chalk.red(message));
    }
    process.exitCode = 1;
  }
}

export async function ensureDockerReady(): Promise<void> {
  try {
    await execa('docker', ['--version'], { stdio: 'pipe' });
  } catch {
    throw new Error(
      'Docker is required for porth build. Install Docker Desktop/Engine and ensure "docker" is available in PATH.',
    );
  }

  try {
    await execa('docker', ['info'], { stdio: 'pipe' });
  } catch {
    throw new Error('Docker daemon is not reachable. Start Docker and try again.');
  }
}

export async function pullBuilderImage(image: string): Promise<void> {
  try {
    await execa('docker', ['pull', '--platform', 'linux/amd64', image], { stdio: 'pipe' });
  } catch (error) {
    if (isExecaError(error)) {
      if (error.stdout) {
        console.error(error.stdout);
      }
      if (error.stderr) {
        console.error(error.stderr);
      }
    }
    throw new Error(`Failed to pull builder image: ${image}`);
  }
}

export async function runBuilderContainer(image: string, io: BuilderIO, cache = true): Promise<void> {
  const dockerArgs = [
    'run',
    '--rm',
    '--interactive',
    '--platform',
    'linux/amd64',
    // /work is owned by the unprivileged builder in existing images. The two
    // nested bind mounts keep staged inputs and signed outputs off the volume.
    ...(cache ? [
      '--volume', `${TASK_CACHE_VOLUME}:/work`,
      '--env', 'PORTH_BUILD_CACHE_DIR=/work/gradle-build-cache',
    ] : []),
    '--volume',
    `${io.inputDir}:${BUILDER_INPUT_CONTAINER_DIR}:ro`,
    '--volume',
    `${io.outputDir}:${BUILDER_OUTPUT_CONTAINER_DIR}`,
  ];

  const template = fileURLToPath(new URL('../shell', import.meta.url));
  dockerArgs.push('--volume', template + ':/opt/porth/porth-shell:ro', image,
    'bash', '/opt/porth/porth-shell/builder/build-apk.sh');

  console.log(`Building APK in Docker (Gradle task cache: ${cache ? TASK_CACHE_VOLUME : 'disabled'})`);
  // Gradle configuration and individual DEX tasks can be silent for minutes.
  const started = Date.now();
  const progress = setInterval(() => {
    const minutes = Math.floor((Date.now() - started) / 60_000);
    console.log(`Docker build still running (${minutes} min elapsed)`);
  }, 60_000);
  try {
    await execa('docker', dockerArgs, {
      input: JSON.stringify(io.signing) + '\n',
      stdout: 'inherit',
      stderr: 'inherit',
    });
  } catch {
    throw new Error('Container APK build failed. See logs above.');
  } finally {
    clearInterval(progress);
  }
}

export async function prepareBuilderInput(params: {
  identity?: Identity;
  cwd: string;
  webDistDir: string;
  packageName: string;
  appLabel: string;
  versionCode: number;
  versionName: string;
  webViewDebug: boolean;
  devUrl?: string;
  signing: Signing;
}): Promise<BuilderIO> {
  const rootDir = path.join(params.cwd, CONTAINER_BUILD_DIR);
  const inputDir = path.join(rootDir, 'input');
  const outputDir = path.join(rootDir, 'output');
  const inputDistDir = path.join(inputDir, 'dist');

  await fs.remove(rootDir);
  await fs.ensureDir(inputDistDir);
  await fs.ensureDir(outputDir);

  await fs.copy(params.webDistDir, inputDistDir);

  const metadata: BuilderMetadata = {
    identity: await stageIdentity(params.cwd, inputDir, params.identity ?? {}),
    packageName: params.packageName,
    appLabel: params.appLabel,
    versionCode: params.versionCode,
    versionName: params.versionName,
    webViewDebug: params.webViewDebug,
    devUrl: params.devUrl,
    keystore: {
      path: params.signing.filename,
      alias: params.signing.alias,
    },
  };

  const metadataPath = path.join(inputDir, BUILDER_METADATA_FILE);
  await fs.writeJSON(metadataPath, metadata, { spaces: 2 });

  if (process.platform !== 'win32') {
    await fs.chmod(outputDir, 0o777).catch(() => undefined);
  }

  return { inputDir, outputDir, signing: params.signing };
}

async function runWebBuild(cwd: string, packageJson: ProjectPackageJson): Promise<void> {
  const env = { ...process.env };
  delete env.PORTH_STORE_PASSWORD;
  delete env.PORTH_KEY_PASSWORD;
  try {
    if (packageJson.scripts?.build) {
      await execa('npm', ['run', 'build'], { cwd, env, extendEnv: false, stdio: 'pipe' });
      return;
    }

    const vitePath = path.join(cwd, 'node_modules', '.bin', 'vite');
    await execa(vitePath, ['build'], { cwd, env, extendEnv: false, stdio: 'pipe' });
  } catch (error) {
    if (isExecaError(error)) {
      if (error.stdout) {
        console.error(error.stdout);
      }
      if (error.stderr) {
        console.error(error.stderr);
      }
    }
    throw new Error('Web build failed. Fix the errors above and try again.');
  }
}

function isExecaError(error: unknown): error is { stdout?: string; stderr?: string } {
  return typeof error === 'object' && error !== null;
}
