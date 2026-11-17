const SECRET_KEYS = new Set([
  'access_token',
  'refresh_token',
  'client_secret',
  'code_verifier',
  'authorization',
]);

export function redact(value) {
  if (Array.isArray(value)) {
    return value.map((item) => redact(item));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const out = {};

  for (const [key, item] of Object.entries(value)) {
    if (SECRET_KEYS.has(key.toLowerCase())) {
      continue;
    }
    out[key] = redact(item);
  }

  return out;
}

export async function readPayload(response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return { detail: text.slice(0, 500) };
  }
}

export function publicProblem(err) {
  const payload = err && err.payload && typeof err.payload === 'object' ? redact(err.payload) : {};

  return {
    status: err.status || payload.status || 500,
    code: payload.code || payload.error || err.code || 'error',
    title: payload.title || null,
    detail: payload.detail || payload.error_description || err.message || 'Request failed.',
    instance: payload.instance || null,
    error: payload.error || null,
    error_description: payload.error_description || null,
    method: err.method || null,
    path: err.path || null,
    body: payload,
  };
}

export function sendProblem(res, err, calls) {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600
    ? err.status
    : 500;

  res.status(status).json({
    problem: publicProblem(err),
    calls: calls || err.calls || [],
    partial: err.partial || null,
  });
}
