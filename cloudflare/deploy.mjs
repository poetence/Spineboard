// Builds the web app and deploys it to Cloudflare Workers (`npm run web:deploy`).
//
// The client bundle inlines EXPO_PUBLIC_* at build time, and the server reads the same values
// from process.env at runtime, so both get them from one place: the environment, or .env.local
// (which `expo export` reads too). They are public values; never put secrets in EXPO_PUBLIC_*.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const WRANGLER = 'wrangler@4.176.0';
const PUBLIC_VARS = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'EXPO_PUBLIC_AUTH_PROVIDERS',
  'EXPO_PUBLIC_WEB_URL',
];

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
for (const name of ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY']) {
  if (!process.env[name]) throw new Error(`${name} is not set (in the environment or .env.local).`);
}

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
run('npm', ['run', 'web:build']);

const vars = PUBLIC_VARS.filter((name) => process.env[name]).flatMap((name) => [
  '--var',
  `${name}:${process.env[name]}`,
]);
run('npx', ['--yes', WRANGLER, 'deploy', ...vars, ...process.argv.slice(2)]);
