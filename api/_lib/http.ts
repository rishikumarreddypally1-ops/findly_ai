import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { ZodError } from 'zod';

export function sendError(
  res: VercelResponse,
  status: number,
  code: string,
  message: string,
): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json({
    error: {
      code,
      message,
    },
  });
}

export function sendValidationError(res: VercelResponse, zodError: ZodError): void {
  const firstIssue = zodError.issues[0];
  const message = firstIssue?.message ?? 'Invalid request payload.';
  sendError(res, 400, 'VALIDATION_ERROR', message);
}

export function requireMethod(
  req: VercelRequest,
  res: VercelResponse,
  allowedMethods: readonly string[],
): boolean {
  const method = (req.method ?? '').toUpperCase();
  if (!allowedMethods.includes(method)) {
    res.setHeader('Allow', allowedMethods.join(', '));
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    return false;
  }
  return true;
}

export function parseJsonBody(req: VercelRequest): unknown {
  if (req.body === undefined || req.body === null) {
    return {};
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return req.body;
}

export function getQueryString(
  req: VercelRequest,
  key: string,
): string | null {
  const raw = req.query?.[key];
  if (typeof raw === 'string') {
    return raw;
  }
  if (Array.isArray(raw) && typeof raw[0] === 'string') {
    return raw[0];
  }
  return null;
}
