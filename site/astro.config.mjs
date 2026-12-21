import { defineConfig } from 'astro/config';

// Defaults serve the GitHub project Pages URL. For a custom domain, build with
// SITE_URL=https://your-domain BASE_PATH=/ (set both in .github/workflows/pages.yml).
export default defineConfig({
  site: process.env.SITE_URL || 'https://oxmin-dev28.github.io',
  base: process.env.BASE_PATH || '/qa-overlay-extension',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
