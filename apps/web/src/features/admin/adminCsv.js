// Safe CSV export helpers for the platform console (guards against spreadsheet formula injection).

export function csvCell(v) {
  const s = String(v ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function rowsToCsv(head, rows) {
  return [head, ...rows].map((line) => line.map(csvCell).join(',')).join('\n');
}

export function maskEmailDisplay(email) {
  if (!email) return '';
  const [name, dom] = String(email).split('@');
  if (!name || !dom) return '***';
  return `${name.slice(0, 2)}***@${dom}`;
}
