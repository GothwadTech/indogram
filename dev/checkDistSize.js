/* eslint-disable no-console */
/**
 * Guards the deploy against Cloudflare Pages hard limits:
 *   - max 25 MiB per file
 *   - max 20 000 files per deployment
 *
 * Wrangler only reports these after the whole build finished, with an error like
 * "Pages only supports files up to 25 MiB in size", so we fail fast here instead.
 * Everything inside `public/` is copied verbatim into `dist/`, so never commit
 * large reports/archives there (keep them gitignored).
 *
 * Usage: node ./dev/checkDistSize.js [distDir]
 */
import { existsSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_FILE_COUNT = 20000;
const REPORTED_FILE_LIMIT = 10;

const distDir = process.argv[2] || 'dist';

if (!existsSync(distDir)) {
  console.log(`[checkDistSize] No "${distDir}" directory, skipping.`);

  process.exit(0);
}

const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      walk(path);
    } else if (entry.isFile()) {
      try {
        files.push({ path, size: statSync(path).size });
      } catch {
        // Ignore files that disappear mid-scan
      }
    }
  }
};

walk(distDir);

const oversized = files.filter(({ size }) => size > MAX_FILE_SIZE).sort((a, b) => b.size - a.size);
const errors = [];

if (oversized.length) {
  errors.push(
    `Files bigger than 25 MiB (Cloudflare Pages limit):\n${
      oversized
        .slice(0, REPORTED_FILE_LIMIT)
        .map(({ path, size }) => `  - ${path} (${(size / 1024 / 1024).toFixed(1)} MiB)`)
        .join('\n')
    }`,
  );
}

if (files.length > MAX_FILE_COUNT) {
  errors.push(`Output directory contains ${files.length} files, limit is ${MAX_FILE_COUNT}.`);
}

if (errors.length) {
  console.error(`[checkDistSize] Deploy would fail:\n${errors.join('\n')}`);

  process.exit(1);
}

console.log(`[checkDistSize] OK: ${files.length} files, largest is ${
  (Math.max(0, ...files.map(({ size }) => size)) / 1024 / 1024).toFixed(2)} MiB.`);
