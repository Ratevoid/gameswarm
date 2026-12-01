// GameSwarm Resilient OpenAI-Compatible LLM Client (src/llm.js)
// Supports BYOK (OpenAI / DeepSeek / Qwen / ModelScope / NVIDIA DGX Spark local vLLM/SGLang/Ollama)
// + automatic local OpenCode Go fallback & live Windows proxy detection. Zero hardcoded secrets.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { execSync } from 'node:child_process';

let cachedProxy = undefined;
let proxyTime = 0;

function readWindowsProxy() {
  if (process.platform !== 'win32') return null;
  try {
    const out = execSync('reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyEnable /v ProxyServer', {
      encoding: 'utf8', timeout: 1500, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (!/ProxyEnable\s+REG_DWORD\s+0x1/i.test(out)) return null;
    const m = /ProxyServer\s+REG_SZ\s+(\S+)/i.exec(out);
    if (!m) return null;
    const raw = m[1].trim();
    return /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  } catch { return null; }
}

export function detectProxy() {
  if (cachedProxy !== undefined && Date.now() - proxyTime < 15000) return cachedProxy;
  proxyTime = Date.now();
  const env = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || '';
  cachedProxy = env.trim() || readWindowsProxy() || null;
  return cachedProxy;
}

function readLocalOpenCodeGoKey() {
  if (process.env.LLM_DISABLE_AUTODETECT === '1') return null;
  const home = process.env.USERPROFILE || process.env.HOME || os.homedir();
  const credYaml = path.join(home, '.dsh', '.credentials.yaml');
  try {
    if (fs.existsSync(credYaml)) {
      const raw = fs.readFileSync(credYaml, 'utf8');
      const m = raw.match(/OPENCODE_GO_API_KEY:\s*["']?([^\s"'#]+)["']?/);
      if (m) return m[1].trim();
    }
  } catch { /* ignore */ }
  const candidates = [
    path.join(home, '.local', 'share', 'opencode', 'auth.json'),
    path.join(home, '.opencode', 'auth.json'),
  ];
  for (const fp of candidates) {
    try {
      if (!fs.existsSync(fp)) continue;
      const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
      const k = j?.['opencode-go']?.key || j?.['opencode-go']?.apiKey || j?.opencode?.key;
      if (k) return String(k).trim();
    } catch { /* ignore */ }
  }
  return null;
}

let runtimeOverride = { baseUrl: '', model: '', apiKey: '' };

export function setRuntimeLlmConfig({ baseUrl, model, apiKey } = {}) {
  runtimeOverride = {
    baseUrl: String(baseUrl || '').trim(),
    model: String(model || '').trim(),
    apiKey: String(apiKey || '').trim(),
  };
}

export function resolveLlmConfig(explicit = {}) {
  if (explicit.offline) {
    return { ready: false, provider: 'offline', baseUrl: '', model: 'offline-rule', apiKey: '', headers: {} };
  }
  const base = explicit.baseUrl || runtimeOverride.baseUrl || process.env.GAMESWARM_BASE_URL || process.env.LLM_BASE_URL || '';
  const model = explicit.model || runtimeOverride.model || process.env.GAMESWARM_MODEL || process.env.LLM_MODEL || '';
  const key = explicit.apiKey || runtimeOverride.apiKey || process.env.GAMESWARM_API_KEY || process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || process.env.MODELSCOPE_API_KEY || process.env.DASHSCOPE_API_KEY || '';

  if (base && (key || /127\.0\.0\.1|localhost/.test(base))) {
    return {
      ready: true,
      provider: /127\.0\.0\.1|localhost/.test(base) ? 'local-dgx' : 'byok',
      baseUrl: base.replace(/\/+$/, ''),
      model: model || 'deepseek-v4.1-flash',
      apiKey: key || 'local',
      headers: {},
    };
  }
  if (process.env.MODELSCOPE_API_KEY) {
    return {
      ready: true,
      provider: 'modelscope',
      baseUrl: 'https://api-inference.modelscope.cn/v1',
      model: model || 'Qwen/Qwen2.5-Coder-32B-Instruct',
      apiKey: process.env.MODELSCOPE_API_KEY.trim(),
      headers: {},
    };
  }
  const goKey = process.env.OPENCODE_GO_API_KEY || readLocalOpenCodeGoKey();
  if (goKey) {
    return {
      ready: true,
      provider: 'opencode-go',
      baseUrl: process.env.OPENCODE_GO_BASE_URL || 'http://127.0.0.1:18766/v1',
      fallbackBaseUrl: 'https://opencode.ai/zen/go/v1',
      model: model || 'deepseek-v4.1-flash',
      apiKey: goKey,
      headers: { 'User-Agent': 'opencode/1.2.15', 'x-opencode-session': 'gameswarm-studio' },
    };
  }
  return { ready: false, provider: 'offline', baseUrl: '', model: 'offline-rule', apiKey: '', headers: {} };
}

function postJsonRaw(urlStr, payload, headers, timeoutMs, proxyUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const reqHeaders = {
      'Content-Type': 'application/json',
      'Content-Length': String(body.length),
      ...headers,
    };
    const isLocal = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    const useProxy = !isLocal && proxyUrl;

    const finishReq = (req) => {
      req.setTimeout(timeoutMs, () => { req.destroy(new Error(`Timeout after ${timeoutMs}ms`)); });
      req.on('error', reject);
      req.write(body);
      req.end();
    };

    const onResp = (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(JSON.parse(text)); } catch (e) { reject(new Error(`Invalid JSON: ${text.slice(0, 140)}`)); }
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${text.slice(0, 200)}`));
        }
      });
    };

    if (useProxy && u.protocol === 'https:') {
      const p = new URL(proxyUrl);
      const connectReq = http.request({
        host: p.hostname,
        port: Number(p.port) || 80,
        method: 'CONNECT',
        path: `${u.hostname}:${u.port || 443}`,
      });
      connectReq.setTimeout(timeoutMs, () => connectReq.destroy(new Error('Proxy CONNECT timeout')));
      connectReq.on('connect', (res, socket) => {
        if (res.statusCode !== 200) { socket.destroy(); reject(new Error(`Proxy CONNECT HTTP ${res.statusCode}`)); return; }
        const tlsSock = tls.connect({ socket, servername: u.hostname });
        const req = https.request({
          host: u.hostname,
          port: u.port || 443,
          path: u.pathname + u.search,
          method: 'POST',
          headers: reqHeaders,
          createConnection: () => tlsSock,
        }, onResp);
        finishReq(req);
      });
      connectReq.on('error', reject);
      connectReq.end();
      return;
    }

    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: 'POST',
      headers: reqHeaders,
    }, onResp);
    finishReq(req);
  });
}

export async function chatCompletion(cfg, body, { timeoutMs = 38000 } = {}) {
  if (!cfg?.ready) throw new Error('LLM provider not configured');
  const url = `${cfg.baseUrl}/chat/completions`;
  const headers = { Authorization: `Bearer ${cfg.apiKey}`, ...(cfg.headers || {}) };
  const payload = {
    model: cfg.model,
    temperature: body.temperature ?? 0.45,
    max_tokens: body.max_tokens ?? 3200,
    ...(cfg.provider === 'opencode-go' ? { reasoning_effort: 'none' } : {}),
    ...body,
  };
  const proxy = detectProxy();
  const tryOnce = async () => {
    try {
      return await postJsonRaw(url, payload, headers, timeoutMs, proxy);
    } catch (err) {
      if (cfg.fallbackBaseUrl) {
        const fbUrl = `${cfg.fallbackBaseUrl}/chat/completions`;
        const regProxy = readWindowsProxy() || proxy;
        return await postJsonRaw(fbUrl, payload, headers, timeoutMs, regProxy);
      }
      const regProxy = readWindowsProxy();
      if (regProxy && regProxy !== proxy) {
        cachedProxy = regProxy;
        return await postJsonRaw(url, payload, headers, timeoutMs, regProxy);
      }
      throw err;
    }
  };

  let data;
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      data = await tryOnce();
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || err);
      const retryable = /socket|TLS|ECONNRESET|ETIMEDOUT|EPIPE|CONNECT|Timeout|HTTP 5\d\d|HTTP 429/i.test(msg);
      if (!retryable || attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1) + Math.floor(Math.random() * 250)));
    }
  }
  if (lastErr) throw lastErr;
  const text = data?.choices?.[0]?.message?.content || '';
  return { text, usage: data?.usage || null };
}
