export function sanitizeText(value: unknown, maxLength = 2000): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Strip null bytes and ASCII control characters except newline/tab
  str = str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  // Remove complete <script>/<style>/<iframe> tags and their contents
  str = str.replace(/<(script|style|iframe|object|embed|svg)[^>]*>[\s\S]*?<\/\1>/gi, '');
  // Remove remaining HTML tags
  str = str.replace(/<[^>]+>/g, '');
  // Strip inline JS protocol and event handlers
  str = str.replace(/javascript\s*:/gi, '');
  str = str.replace(/vbscript\s*:/gi, '');
  str = str.replace(/data\s*:\s*text\/html/gi, '');
  str = str.replace(/\bon[a-z]+\s*=/gi, '');
  // Neutralize common SQL tautology / stacked statement injections while keeping normal punctuation
  str = str.replace(/(\bUNION\s+SELECT\b|\bDROP\s+TABLE\b|\bDELETE\s+FROM\b|\bINSERT\s+INTO\b|\bALTER\s+TABLE\b|;\s*--)/gi, '');
  str = str.trim();
  if (maxLength > 0 && str.length > maxLength) {
    str = str.slice(0, maxLength);
  }
  return str;
}

export function sanitizeEmail(value: unknown): string {
  return sanitizeText(value, 254).toLowerCase().replace(/\s+/g, '');
}

export function sanitizeSearchQuery(value: unknown): string {
  return sanitizeText(value, 160).replace(/[{}$\\<>]/g, '');
}

export function sanitizeUrl(value: unknown): string {
  const clean = sanitizeText(value, 1000);
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return clean.startsWith('/') ? clean : '';
  }
}

export function sanitizeObjectDeep<T>(input: T, depth = 0): T {
  if (depth > 8 || input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return sanitizeText(input, 4000) as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.slice(0, 200).map((item) => sanitizeObjectDeep(item, depth + 1)) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      const safeKey = sanitizeText(key, 80);
      out[safeKey] = sanitizeObjectDeep(val, depth + 1);
    }
    return out as T;
  }
  return input;
}
