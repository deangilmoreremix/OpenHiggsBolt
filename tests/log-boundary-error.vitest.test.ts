import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logBoundaryError } from '../lib/logBoundaryError';

describe('logBoundaryError', () => {
  let spy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('logs the boundary, name and message as separate arguments, plus digest and path', () => {
    vi.stubGlobal('window', { location: { pathname: '/how-to-create' } });
    const error = Object.assign(new TypeError('boom'), { digest: '123' });

    logBoundaryError('page', error);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('[page error boundary]', 'TypeError', 'boom', {
      digest: '123',
      path: '/how-to-create',
    });
  });

  it('does not put the message in the format string, so %s and %o cannot swallow the details', () => {
    logBoundaryError('global', new Error('bad LIKE %s and %o'));

    const [first, , message] = spy.mock.calls[0];
    expect(first).toBe('[global error boundary]');
    expect(first).not.toContain('%');
    expect(message).toBe('bad LIKE %s and %o');
  });

  it('truncates the message to 300 characters', () => {
    logBoundaryError('page', new Error('x'.repeat(500)));

    const [, , message] = spy.mock.calls[0];
    expect(message).toHaveLength(300);
  });

  it('uses a null digest and a null path when there is neither', () => {
    vi.stubGlobal('window', undefined);

    logBoundaryError('page', new Error('no digest'));

    expect(spy).toHaveBeenCalledWith('[page error boundary]', 'Error', 'no digest', { digest: null, path: null });
  });

  it('falls back to "Error" for a missing name and an empty string for a missing message', () => {
    logBoundaryError('page', { name: '', message: undefined } as unknown as Error);

    expect(spy).toHaveBeenCalledWith('[page error boundary]', 'Error', '', { digest: null, path: null });
  });

  it('logs nothing for a null or undefined error', () => {
    logBoundaryError('page', null);
    logBoundaryError('page', undefined);

    expect(spy).not.toHaveBeenCalled();
  });

  it('never throws, even when console.error or the message getter does', () => {
    spy.mockImplementation(() => {
      throw new Error('console is broken');
    });
    expect(() => logBoundaryError('page', new Error('x'))).not.toThrow();

    const hostile = {
      name: 'Error',
      get message(): string {
        throw new Error('getter blew up');
      },
    } as unknown as Error;
    expect(() => logBoundaryError('page', hostile)).not.toThrow();
  });
});
