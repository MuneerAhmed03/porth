#!/usr/bin/env node
import { versionCommand } from './commands/version.js';
import { Command } from 'commander';
import { buildCommand } from './commands/build.js';
import { devCommand } from './commands/dev.js';
import { devBuildCommand } from './commands/dev-build.js';
import { doctorCommand } from './commands/doctor.js';
import { drizzleBundleCommand } from './commands/drizzle.js';

const program = new Command();

program
  .name('porth')
  .description('Turn your web app into an Android app')
  .version('0.1.2');

program
  .command('version [part]')
  .description('Show app version or bump major, minor or patch')
  .action(versionCommand);

program
  .command('build')
  .description('Build a production APK')
  .option('--verbose', 'Show full error stack traces')
  .option('--builder-image <image>', 'Builder container image to use')
  .option('--no-cache', 'Skip the Docker Gradle task cache for this build')
  .option('--no-pull', 'Skip docker pull and use the local builder image cache')
  .option('--webview-debug', 'Enable WebView remote debugging in the built APK')
  .action(buildCommand);

program
  .command('dev')
  .description('Start Vite dev server with browser fallbacks')
  .action(devCommand);

program
  .command('dev-build')
  .description('Build a dev APK that loads from your local dev server')
  .option('--verbose', 'Show full error stack traces')
  .option('--builder-image <image>', 'Builder container image to use')
  .option('--no-cache', 'Skip the Docker Gradle task cache for this build')
  .option('--no-pull', 'Skip docker pull and use the local builder image cache')
  .option('--no-webview-debug', 'Disable WebView remote debugging in the dev APK')
  .action(devBuildCommand);

program
  .command('doctor')
  .description('Diagnose your Porth environment (run when porth build fails)')
  .action(doctorCommand);

// npm can link either package's porth executable when dependencies are hoisted.
program
  .command('skill [args...]')
  .description('Install or print the coding agent skill bundled with porth-core')
  .allowUnknownOption()
  .helpOption(false)
  .action(async () => {
    const entry = 'porth-core/skill';
    const { runSkill } = await import(entry).catch(error => {
      if (['ERR_MODULE_NOT_FOUND', 'ERR_PACKAGE_PATH_NOT_EXPORTED'].includes(error.code)) {
        throw new Error('Install porth-core 0.1.2 or later in this project to use the Porth skill.');
      }
      throw error;
    });
    runSkill(process.argv.slice(3));
  });

const drizzle = program.command('drizzle').description('Drizzle integration utilities');

drizzle
  .command('bundle')
  .description('Bundle Drizzle Kit migrations into a Porth runtime module')
  .option('--migrations <dir>', 'Drizzle migrations directory', 'drizzle')
  .option('--out <file>', 'Generated migrations module', 'src/data/db/migrations.generated.ts')
  .option('--check', 'Fail if the generated migrations module is stale')
  .action(drizzleBundleCommand);

program.parseAsync().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
