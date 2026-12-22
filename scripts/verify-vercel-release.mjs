import assert from 'node:assert/strict';
import { readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function releaseUrl(data) {
  const value = data.url || data.deployment?.url;
  assert.equal(typeof value, 'string', 'Vercel did not return a deployment URL');
  const url = value.startsWith('https://') ? value : `https://${value}`;
  assert.match(url, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, 'Unexpected Vercel deployment URL');
  return url;
}

export function verifyEdthonPage(html) {
  for (const text of ['ChatGPT Plus', 'participation certificate', 'PS01', 'PS18', 'Free entry', 'Register your team']) {
    assert.ok(html.includes(text), `EdThon page is missing expected content: ${text}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, value] = process.argv.slice(2);
  if (mode === 'output') {
    const url = releaseUrl(JSON.parse(readFileSync(value, 'utf8')));
    assert.ok(process.env.GITHUB_OUTPUT, 'Missing GitHub Actions output path');
    appendFileSync(process.env.GITHUB_OUTPUT, `url=${url}\n`);
    console.log(`Deployment URL: ${url}`);
  } else if (mode === 'smoke') {
    const url = value === 'https://www.edworld.co.in' ? value : releaseUrl({url:value});
    const args = ['curl', '/ed-thon/2027', '--deployment', url, '--', '--fail', '--silent', '--show-error', '--location', '--user-agent', 'EdWorld-Release-Verification/1.0', '--max-time', '60'];
    const html = execFileSync('vercel', args, {encoding:'utf8', maxBuffer:8*1024*1024, timeout:90_000});
    verifyEdthonPage(html);
    console.log(`Verified EdThon page at ${url}/ed-thon/2027`);
  } else {
    throw new Error('Expected output or smoke command');
  }
}
