export function requireId(raw, label) {
  if (
    typeof raw !== 'string'
    || raw.length < 1
    || raw.length > 256
    || raw.includes('/')
    || raw.includes('\\')
  ) {
    const error = new Error(`${label} is not valid.`);
    error.status = 400;
    error.code = 'invalid_request';
    throw error;
  }

  return raw;
}

export function requireIdList(raw, label, max = 100) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > max) {
    const error = new Error(`${label} must list 1 to ${max} ids.`);
    error.status = 400;
    error.code = 'invalid_request';
    throw error;
  }

  return [...new Set(raw.map((item) => requireId(item, label)))];
}

export function optionalCursor(raw) {
  if (raw == null || raw === '') {
    return '';
  }

  const value = Array.isArray(raw) ? raw[0] : raw;

  if (typeof value !== 'string' || value.length > 4000) {
    const error = new Error('That cursor is not valid.');
    error.status = 400;
    error.code = 'invalid_request';
    throw error;
  }

  return value;
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
