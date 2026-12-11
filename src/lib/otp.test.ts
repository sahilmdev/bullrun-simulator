/**
 * @jest-environment node
 */
import { generateOtp, hashOtp } from './otp';

describe('otp helpers', () => {
  it('generates 6-digit codes', () => {
    for (let i = 0; i < 200; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
  });

  it('hashes deterministically and never stores the raw code', () => {
    expect(hashOtp('123456')).toBe(hashOtp('123456'));
    expect(hashOtp('123456')).not.toBe(hashOtp('123457'));
    expect(hashOtp('123456')).toMatch(/^[0-9a-f]{64}$/);
  });
});
