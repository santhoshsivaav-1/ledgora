import { describe, expect, it } from 'vitest';
import { csvCell, maskEmailDisplay, rowsToCsv } from '../src/features/admin/adminCsv';

describe('admin CSV and PII safety helpers', () => {
  it('neutralizes spreadsheet formula prefixes', () => {
    expect(csvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(csvCell('+12345')).toBe('"\'+12345"');
    expect(csvCell('-cmd')).toBe('"\'-cmd"');
    expect(csvCell('@evil')).toBe('"\'@evil"');
    expect(csvCell('\tlead')).toBe('"\'\tlead"');
    expect(csvCell('normal "quoted" text')).toBe('"normal ""quoted"" text"');
  });

  it('formats full CSV rows safely', () => {
    const out = rowsToCsv(['Name', 'Note'], [['Acme', '=HYPERLINK("https://evil")']]);
    expect(out).toBe('"Name","Note"\n"Acme","\'=HYPERLINK(""https://evil"")"');
  });

  it('masks emails for least-privilege operator roles', () => {
    expect(maskEmailDisplay('alice@example.com')).toBe('al***@example.com');
    expect(maskEmailDisplay('')).toBe('');
  });
});
