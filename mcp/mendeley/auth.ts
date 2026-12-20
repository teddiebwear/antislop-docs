import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';

export const MENDELEY_AUTH_URL = 'https://api.mendeley.com/oauth/authorize';
export const MENDELEY_TOKEN_URL = 'https://api.mendeley.com/oauth/token';
export const CONFIG_DIR = path.join(os.homedir(), '.config', 'mendeley-mcp');
export const CREDENTIALS_FILE = path.join(CONFIG_DIR, 'credentials.json');

export interface SavedMendeleyCredentials {
  client_id: string;
  client_secret: string;
  access_token?: string;
  refresh_token?: string;
  use_keyring?: boolean;
}

export function saveCredentials(creds: {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
}): void {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  const payload: SavedMendeleyCredentials = {
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    access_token: creds.accessToken,
    refresh_token: creds.refreshToken,
    use_keyring: false,
  };
  const tmpFile = path.join(
    CONFIG_DIR,
    `.credentials-${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), { mode: 0o600 });
    fs.renameSync(tmpFile, CREDENTIALS_FILE);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}

export function saveRefreshedTokens(
  clientId: string,
  previousRefreshToken: string,
  accessToken: string,
  refreshToken: string
): void {
  if (!fs.existsSync(CREDENTIALS_FILE)) {
    throw new Error('Saved Mendeley credentials file does not exist.');
  }
  const raw = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf-8')) as unknown;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Saved Mendeley credentials file is invalid.');
  }
  const config = raw as Record<string, unknown>;
  if (config.client_id !== clientId) {
    throw new Error('Saved Mendeley login changed during token refresh.');
  }
  if (config.refresh_token !== previousRefreshToken) {
    throw new Error('Saved Mendeley login changed during token refresh.');
  }
  config.access_token = accessToken;
  config.refresh_token = refreshToken;

  const tmpFile = path.join(
    CONFIG_DIR,
    `.credentials-${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(config, null, 2), { mode: 0o600 });
    fs.renameSync(tmpFile, CREDENTIALS_FILE);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}

export function loadCredentials(): SavedMendeleyCredentials | null {
  if (!fs.existsSync(CREDENTIALS_FILE)) {
    return null;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf-8')) as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }
    const rec = raw as Record<string, unknown>;
    if (typeof rec.client_id !== 'string' || !rec.client_id) {
      return null;
    }
    return {
      client_id: rec.client_id,
      client_secret: typeof rec.client_secret === 'string' ? rec.client_secret : '',
      access_token: typeof rec.access_token === 'string' ? rec.access_token : undefined,
      refresh_token: typeof rec.refresh_token === 'string' ? rec.refresh_token : undefined,
      use_keyring: Boolean(rec.use_keyring),
    };
  } catch {
    return null;
  }
}

export function deleteCredentials(): boolean {
  if (fs.existsSync(CREDENTIALS_FILE)) {
    fs.unlinkSync(CREDENTIALS_FILE);
    return true;
  }
  return false;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{ accessToken: string; refreshToken: string }> {
  const { code, clientId, clientSecret, redirectUri } = params;
  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`, 'utf-8').toString('base64');

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  });

  let response = await fetch(MENDELEY_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (response.status === 401) {
    const fallbackBody = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
    });
    response = await fetch(MENDELEY_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: fallbackBody.toString(),
    });
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Mendeley token exchange failed (${response.status}): ${text}`);
  }

  const payload = (await response.json()) as Record<string, unknown>;
  const accessToken = payload.access_token;
  const refreshToken = payload.refresh_token;
  if (typeof accessToken !== 'string' || typeof refreshToken !== 'string') {
    throw new Error('Token response missing access_token or refresh_token.');
  }
  return { accessToken, refreshToken };
}

export function buildAuthorizeUrl(clientId: string, port = 8585, state?: string): {
  authUrl: string;
  redirectUri: string;
  state: string;
} {
  const redirectUri = `http://localhost:${port}/callback`;
  const effectiveState = state ?? crypto.randomBytes(16).toString('base64url');
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'all',
    state: effectiveState,
  });
  return {
    authUrl: `${MENDELEY_AUTH_URL}?${query.toString()}`,
    redirectUri,
    state: effectiveState,
  };
}

function openBrowser(url: string): void {
  if (process.platform === 'win32') {
    execFile('cmd.exe', ['/c', 'start', '', url], () => {});
  } else if (process.platform === 'darwin') {
    execFile('open', [url], () => {});
  } else {
    execFile('xdg-open', [url], () => {});
  }
}

export async function startOAuthCallbackServer(params: {
  clientId: string;
  clientSecret: string;
  port?: number;
  timeoutMs?: number;
}): Promise<{
  authUrl: string;
  waitForResult: Promise<{ success: boolean; error?: string }>;
}> {
  const port = params.port ?? 8585;
  const timeoutMs = params.timeoutMs ?? 5 * 60_000;
  const { authUrl, redirectUri, state } = buildAuthorizeUrl(params.clientId, port);

  let resolveWait!: (value: { success: boolean; error?: string }) => void;
  const waitForResult = new Promise<{ success: boolean; error?: string }>((resolve) => {
    resolveWait = resolve;
  });

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://localhost:${port}`);
    if (reqUrl.pathname !== '/callback') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }

    const code = reqUrl.searchParams.get('code');
    const returnedState = reqUrl.searchParams.get('state');
    const error = reqUrl.searchParams.get('error_description') ?? reqUrl.searchParams.get('error');

    const cleanup = () => {
      clearTimeout(timer);
      server.close();
    };

    if (error) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<html><body style="font-family:sans-serif;text-align:center;padding:48px">
          <h1>Mendeley Authentication Failed</h1>
          <p>${error}</p>
        </body></html>`
      );
      cleanup();
      resolveWait({ success: false, error });
      return;
    }

    if (!code) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>Missing authorization code</h1>');
      cleanup();
      resolveWait({ success: false, error: 'Missing authorization code.' });
      return;
    }

    if (returnedState && returnedState !== state) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>OAuth state mismatch</h1>');
      cleanup();
      resolveWait({ success: false, error: 'OAuth state mismatch.' });
      return;
    }

    try {
      const tokens = await exchangeCodeForTokens({
        code,
        clientId: params.clientId,
        clientSecret: params.clientSecret,
        redirectUri,
      });
      saveCredentials({
        clientId: params.clientId,
        clientSecret: params.clientSecret,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<html><body style="font-family:sans-serif;text-align:center;padding:48px">
          <h1>Mendeley Authentication Successful!</h1>
          <p>Credentials saved. You can close this tab and return to AntiSlop Docs.</p>
        </body></html>`
      );
      cleanup();
      resolveWait({ success: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<html><body style="font-family:sans-serif;text-align:center;padding:48px">
          <h1>Token Exchange Failed</h1>
          <p>${msg}</p>
        </body></html>`
      );
      cleanup();
      resolveWait({ success: false, error: msg });
    }
  });

  const timer = setTimeout(() => {
    server.close();
    resolveWait({ success: false, error: 'OAuth callback timed out.' });
  }, timeoutMs);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });

  return { authUrl, waitForResult };
}

async function runCli(): Promise<void> {
  const command = process.argv[2] ?? 'status';

  if (command === 'login') {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      const clientId =
        process.env.MENDELEY_CLIENT_ID?.trim() || (await rl.question('Client ID: ')).trim();
      const clientSecret =
        process.env.MENDELEY_CLIENT_SECRET?.trim() ||
        (await rl.question('Client Secret: ')).trim();
      const portArgIdx = process.argv.indexOf('--port');
      const port =
        portArgIdx !== -1 && process.argv[portArgIdx + 1]
          ? Number.parseInt(process.argv[portArgIdx + 1], 10)
          : 8585;

      if (!clientId || !clientSecret) {
        console.error('Client ID and Client Secret are required.');
        process.exit(1);
      }

      const { authUrl, waitForResult } = await startOAuthCallbackServer({
        clientId,
        clientSecret,
        port,
      });

      console.log('\nOpening browser for Mendeley authentication...');
      console.log(`If the browser does not open, visit:\n${authUrl}\n`);
      openBrowser(authUrl);
      console.log(`Waiting for OAuth callback on http://localhost:${port}/callback ...`);

      const result = await waitForResult;
      if (!result.success) {
        console.error(`\nAuthentication failed: ${result.error ?? 'Unknown error'}`);
        process.exit(1);
      }
      console.log(`\nSuccess! Credentials saved to ${CREDENTIALS_FILE}`);
    } finally {
      rl.close();
    }
    return;
  }

  if (command === 'status') {
    const creds = loadCredentials();
    if (!creds) {
      console.log("Not authenticated. Run 'npm run mendeley:auth -- login' first.");
      process.exit(1);
    }
    console.log('Authenticated with Mendeley');
    console.log(`Client ID: ${creds.client_id}`);
    console.log(`Config file: ${CREDENTIALS_FILE}`);
    if (creds.access_token) {
      try {
        const res = await fetch('https://api.mendeley.com/profiles/me', {
          headers: {
            Authorization: `Bearer ${creds.access_token}`,
            Accept: 'application/vnd.mendeley-profiles.2+json',
          },
        });
        if (res.ok) {
          const profile = (await res.json()) as { first_name?: string; last_name?: string };
          const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim();
          console.log(`Logged in as: ${name || 'Unknown'}`);
        } else if (res.status === 401) {
          console.log('Access token expired (will auto-refresh using refresh token on next call).');
        }
      } catch (err) {
        console.log(`Could not verify profile: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return;
  }

  if (command === 'logout') {
    const removed = deleteCredentials();
    console.log(removed ? 'Credentials file removed. Logged out.' : 'No saved credentials found.');
    return;
  }

  if (command === 'show-env') {
    const creds = loadCredentials();
    if (!creds) {
      console.log("Not authenticated. Run 'npm run mendeley:auth -- login' first.");
      process.exit(1);
    }
    console.log(`MENDELEY_CLIENT_ID=${creds.client_id}`);
    console.log(`MENDELEY_CLIENT_SECRET=${creds.client_secret}`);
    console.log(`MENDELEY_ACCESS_TOKEN=${creds.access_token ?? ''}`);
    console.log(`MENDELEY_REFRESH_TOKEN=${creds.refresh_token ?? ''}`);
    return;
  }

  console.log('Usage: npm run mendeley:auth -- <login|status|logout|show-env>');
}

const isDirectRun =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  runCli().catch((err) => {
    console.error('mendeley-auth error:', err);
    process.exit(1);
  });
}
