import {createHash, randomUUID} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';

const htmlPaths = [
  new URL('../index.html', import.meta.url),
  new URL('../fallback.html', import.meta.url),
  new URL('../system.html', import.meta.url),
];
const assetPattern = /((?:src|href)=["'])(\/?(?:js|css|vendor)\/[^"'?#]+)(?:\?[^"']*)?(["'])/g;
const hashedAssets = new Map();

const pages = new Map();
for (const htmlPath of htmlPaths) {
  let html = await readFile(htmlPath, 'utf8');
  const assets = [...html.matchAll(assetPattern)];
  for (const [, , assetPath] of assets) {
    if (hashedAssets.has(assetPath)) continue;
    const filePath = new URL(`../${assetPath.replace(/^\//, '')}`, import.meta.url);
    const contents = await readFile(filePath);
    const hash = createHash('sha256').update(contents).digest('hex').slice(0, 16);
    hashedAssets.set(assetPath, hash);
  }
  html = html.replace(assetPattern, (_match, attribute, assetPath, quote) =>
    `${attribute}${assetPath}?v=${hashedAssets.get(assetPath)}${quote}`,
  );
  pages.set(htmlPath, html);
}

let html = pages.get(htmlPaths[0]);
const buildMeta = /(<meta\s+name=["']hero-build-id["']\s+content=["'])[^"']*(["']\s*\/?\s*>)/i;
const normalizedHtml = [...pages.values()].map((page) =>
  page
    .replace(assetPattern, (_match, attribute, assetPath, quote) => `${attribute}${assetPath}${quote}`)
    .replace(buildMeta, (_match, prefix, suffix) => `${prefix}local${suffix}`),
).join('\n');
const assetManifest = [...hashedAssets].map(([path, hash]) => `${path}:${hash}`).join('\n');
const contentHash = createHash('sha256').update(`${normalizedHtml}\n${assetManifest}`).digest('hex').slice(0, 12);
const buildId = `${contentHash}-${randomUUID()}`;
if (buildMeta.test(html)) {
  html = html.replace(buildMeta, (_match, prefix, suffix) => `${prefix}${buildId}${suffix}`);
} else {
  html = html.replace('</head>', `    <meta name="hero-build-id" content="${buildId}">\n</head>`);
}
pages.set(htmlPaths[0], html);

for (const [htmlPath, page] of pages) await writeFile(htmlPath, page);
// A tiny file open tabs poll to learn about a new release, instead of downloading the whole page.
await writeFile(new URL('../build.json', import.meta.url), JSON.stringify({ build: buildId }) + '\n');

// EdgeOne can serve the page from its cache without the middleware's rewrites, so per-request nonces
// never reach the HTML. Allow the page's own inline scripts by content hash instead.
const inlineHashes = [...html.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*type=["']application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(([, body]) => `'sha256-${createHash('sha256').update(body.replace(/\r\n/g, '\n')).digest('base64')}'`);
const middlewareUrl = new URL('../middleware.js', import.meta.url);
const middleware = await readFile(middlewareUrl, 'utf8');
const hashBlock = /(\/\/ CSP_INLINE_HASHES_START\n)[\s\S]*?(\/\/ CSP_INLINE_HASHES_END)/;
if (hashBlock.test(middleware)) {
  await writeFile(middlewareUrl, middleware.replace(hashBlock, (_m, start, end) => `${start}const INLINE_SCRIPT_HASHES = ${JSON.stringify(inlineHashes)};\n${end}`));
  console.log(`Allowed ${inlineHashes.length} inline scripts in the CSP.`);
}
console.log(`Stamped ${hashedAssets.size} local assets for build ${buildId}.`);
