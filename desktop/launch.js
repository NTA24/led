import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const webUrl = process.argv[2] ?? env.LED_WEB_URL;

if (webUrl) {
  env.LED_WEB_URL = new URL(webUrl).href;
}

const appPath = fileURLToPath(new URL('../', import.meta.url));
const child = spawn(electron, [appPath], { env, stdio: 'inherit' });

child.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});

child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
