import { validatePassword } from './password';

describe('validatePassword', () => {
  it('accepts 8+ characters with letters and digits', () => {
    expect(validatePassword('abcdefg1')).toBeNull();
    expect(validatePassword('Admin123!')).toBeNull();
  });

  it('rejects short, letter-only, digit-only, overlong and non-string input', () => {
    expect(validatePassword('abc1')).toMatch(/at least 8/);
    expect(validatePassword('abcdefgh')).toMatch(/letters and numbers/);
    expect(validatePassword('12345678')).toMatch(/letters and numbers/);
    expect(validatePassword('a1'.repeat(65))).toMatch(/too long/);
    expect(validatePassword(undefined)).toMatch(/required/);
    expect(validatePassword(12345678)).toMatch(/required/);
  });
});
