import { execSync } from 'node:child_process';
import { GAME_DISPLAY_NAME } from '@crab-game/config';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Fills `%GAME_DISPLAY_NAME%` in index.html, so the name lives only in the config package. */
function gameName(): Plugin {
  return {
    name: 'game-display-name',
    transformIndexHtml: (html) => html.replaceAll('%GAME_DISPLAY_NAME%', GAME_DISPLAY_NAME),
  };
}

function gitOutput(args: string): string | undefined {
  try {
    return execSync(`git ${args}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * Emits `version.json` (commit, branch, build time) next to index.html, so anyone can open
 * `<site>/version.json` and see which commit is live (docs/hosting.md). Cloudflare Workers Builds
 * sets WORKERS_CI_COMMIT_SHA / WORKERS_CI_BRANCH; local builds fall back to git.
 */
function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      const env = process.env;
      const version = {
        commit: env.WORKERS_CI_COMMIT_SHA ?? gitOutput('rev-parse HEAD') ?? 'unknown',
        branch: env.WORKERS_CI_BRANCH ?? gitOutput('rev-parse --abbrev-ref HEAD') ?? 'unknown',
        builtAt: new Date().toISOString(),
      };
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify(version, null, 2)}\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), gameName(), versionFile()],
});
