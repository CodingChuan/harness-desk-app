import { describe, expect, it } from 'vitest';
import {
  isLoopbackUrl,
  normalizeRuntimeError,
  parseReadyUrl,
  RuntimeControllerError
} from './runtime-controller';

describe('runtime readiness helpers', () => {
  it('parses the localhost URL from a Harness ready line', () => {
    const parsed = parseReadyUrl('dsh web: http://127.0.0.1:43127/');
    expect(parsed?.origin).toBe('http://127.0.0.1:43127');
  });

  it('does not treat an external URL as loopback', () => {
    const parsed = parseReadyUrl('ready at https://example.com:443/');
    expect(parsed).toBeDefined();
    expect(isLoopbackUrl(parsed!)).toBe(false);
    expect(isLoopbackUrl('http://127.0.0.1:43127')).toBe(true);
  });

  it('normalizes errors without leaking sensitive values', () => {
    const failure = normalizeRuntimeError(
      new RuntimeControllerError('BAD_START', 'apiKey=super-secret-value')
    );
    expect(failure.code).toBe('BAD_START');
    expect(failure.message).toContain('[REDACTED]');
    expect(failure.message).not.toContain('super-secret-value');
  });
});
