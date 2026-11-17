export function formatWhen(iso) {
  if (!iso) {
    return '';
  }

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function minutesLeft(expiresAt) {
  if (!expiresAt) {
    return null;
  }

  const ms = new Date(expiresAt).getTime() - Date.now();

  if (Number.isNaN(ms)) {
    return null;
  }

  return Math.max(0, Math.round(ms / 60000));
}

export function initialFor(name) {
  const trimmed = String(name || '').trim();

  if (!trimmed) {
    return '?';
  }

  return trimmed.slice(0, 1).toUpperCase();
}

export function httpUrl(value) {
  try {
    const url = new URL(value);

    if (url.protocol === 'https:' || url.protocol === 'http:') {
      return url.toString();
    }
  } catch {
    return '';
  }

  return '';
}

export function bytesLabel(maxBytes) {
  if (!Number.isFinite(maxBytes) || maxBytes < 1) {
    return '';
  }

  const mb = Math.floor(maxBytes / (1024 * 1024));
  return `${mb} MB`;
}
