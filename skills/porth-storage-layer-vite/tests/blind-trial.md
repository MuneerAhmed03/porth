# Blind Vite-to-APK trial

This file is for the evaluator. Give the author only SKILL.md and a product
brief. Keep the project empty of examples and dependencies. The CLI package
contains the shell template, so install it only in the execution workspace.

## Preparation

1. Build matching Core and CLI distributions with the intended Shell revision.
   Run `yalc publish --no-scripts` from each package directory in a dedicated
   yalc store. Verify both staged signatures against the consumer's yalc.lock.
   A version string alone cannot distinguish two local builds.
2. Confirm the Docker daemon and local image are ready. Use a fresh app folder
   under a Docker-shared path. Record tool versions and whether caches are warm.
3. Use a fresh session with terminal, Docker, emulator, third-party npm
   packages and third-party docs. Keep Porth source checkouts and earlier
   trials outside the workspace. If this is only a project boundary, disclose
   that and audit tool use. Let the author debug without evaluator help.

## Author prompt

> Using only the supplied SKILL.md for Porth guidance, create a Vite app
> to track items lent to friends. Support borrower, due date, overdue and
> upcoming groups, return, history and undo. Use the staged local yalc
> packages. Build, install and test the APK yourself. Verify saved data
> after a force-stop and relaunch. Record the first build result, any
> retries, and what you verified. Do not inspect Porth source or past trials.

For repeat trials change the product and use a new context.

## Scoring

Record the first build command and exit code separately from eventual
success after independent retries. Any evaluator fix, package refresh
or coaching starts an assisted follow-up. Distinguish infrastructure
failures from errors in the skill or generated implementation.

- Verify local package provenance, generation of real SQLite migration SQL,
  bundle freshness, strict type checking and a production Vite build.
- Verify APK signature, package ID and installation. Stop Vite, launch the app,
  exercise a write, wait for confirmation, force-stop, reopen, then repeat with
  an update. Check a second launch for duplicate migration effects.
- Check the corresponding UI flows in a fresh mobile browser context. Record
  browser-only failures separately. Never count a browser pass as Android.
- Count a one-shot pass only when the unchanged submission meets all required
  gates. Report cold or warm cache state, elapsed time, fixes and remaining
  gaps. A corrected replay does not count as a fresh blind trial.
