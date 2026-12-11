/**
 * @jest-environment node
 */
import { toCsv } from './admin-users';

describe('toCsv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(toCsv([['a,b', 'say "hi"', 'line1\nline2', 5]])).toBe('"a,b","say ""hi""","line1\nline2",5\r\n');
  });

  it('neutralises spreadsheet formulas in text cells', () => {
    expect(toCsv([['=HYPERLINK("x")', '+1', '@cmd', '-2']])).toBe(`"'=HYPERLINK(""x"")",'+1,'@cmd,'-2\r\n`);
  });

  it('leaves numbers (including negatives) and empty values alone', () => {
    expect(toCsv([[-12.5, 0, null, undefined]])).toBe('-12.5,0,,\r\n');
  });
});
