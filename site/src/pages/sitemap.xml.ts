import type { APIRoute } from 'astro';
import { url } from '../site';

const pages = ['', 'webflow/', 'test-cookie-consent-banner/', 'sample-report/', 'privacy/', 'accessibility/'];

export const GET: APIRoute = ({ site }) => {
  const locs = pages.map((p) => `<url><loc>${new URL(url(p), site).href}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs}</urlset>`, {
    headers: { 'Content-Type': 'application/xml' },
  });
};
