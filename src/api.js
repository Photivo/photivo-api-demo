export class ApiError extends Error {
  constructor(body, status) {
    super(body?.problem?.detail || 'Request failed.');
    this.name = 'ApiError';
    this.status = status;
    this.problem = body?.problem || {
      status,
      code: 'error',
      detail: 'Request failed.',
    };
    this.calls = body?.calls || [];
    this.steps = body?.steps || null;
    this.body = body;
  }
}

export async function api(path, { method = 'GET', body, csrf, signal } = {}) {
  const headers = { Accept: 'application/json' };
  let payload;

  if (csrf && method !== 'GET' && method !== 'HEAD') {
    headers['x-csrf-token'] = csrf;
  }

  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;

  try {
    response = await fetch(path, {
      method,
      headers,
      body: payload,
      credentials: 'same-origin',
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw err;
    }

    throw new ApiError({
      problem: {
        status: 0,
        code: 'network',
        detail: 'Could not reach this demo server.',
      },
    }, 0);
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(data, response.status);
  }

  return data;
}
