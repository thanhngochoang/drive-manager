import { describe, expect, it } from 'vitest';
import { errorText, toAppError } from './errors';

describe('errors', () => {
  it('giữ mã lỗi từ Rust', () => {
    expect(toAppError({ code: 'Offline', detail: 'x' })).toEqual({ code: 'Offline', detail: 'x' });
  });
  it.each([null, 'hỏng', { code: 'toString' }, new Error('x')])('coi %s là lỗi không rõ', (error) => {
    expect(toAppError(error).code).toBe('Unknown');
    expect(errorText(error).help).not.toBe('');
  });
});
