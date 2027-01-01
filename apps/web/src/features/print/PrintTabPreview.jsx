import { useMemo } from 'react';
import { Link } from 'react-router';
import { Check, ExternalLink } from 'lucide-react';
import { SettingsSection } from '../../components/ui/SettingRow';
import InvoicePreview from './InvoicePreview';
import { buildSampleInvoice, getPrintSettings, savePrintSettings } from './printSettingsStore';

const PAPER_MAP = {
  a4: 'a4',
  a5: 'a5',
  thermal2: 'thermal58',
  thermal3: 'thermal80',
};

const PAPER_BUTTONS = [
  ['a4', 'A4 (210mm)'],
  ['a5', 'A5 (148mm)'],
  ['thermal3', 'Thermal 3" (80mm)'],
  ['thermal2', 'Thermal 2" (58mm)'],
];

const PRINT_TEMPLATE_CARDS = [
  { id: 'classic', name: 'Classic GST', accent: '#1e293b', tag: 'A4 · A5 · Thermal', desc: 'Traditional bordered GST tax invoice' },
  { id: 'modern', name: 'Aurora Modern', accent: '#2563eb', tag: 'A4 · A5 · Thermal', desc: 'Clean blue accent, modern layout' },
  { id: 'corporate', name: 'Executive Navy', accent: '#0c1e3d', tag: 'A4 · A5 · Thermal', desc: 'Structured B2B executive header' },
  { id: 'minimalist', name: 'Minimalist Clean', accent: '#0f766e', tag: 'A4 · A5 · Thermal', desc: 'Airy studio typography, low ink' },
  { id: 'boxed', name: 'Boxed Grid', accent: '#4f46e5', tag: 'A4 · A5 · Thermal', desc: 'Full cell grid ideal for wholesale' },
  { id: 'tally', name: 'Tally Ledger', accent: '#15803d', tag: 'A4 · A5 · Thermal', desc: 'Compact Tally-style accounting sheet' },
];

export default function PrintTabPreview({ settings, profile, disabled, onChange }) {
  const activeTemplate = settings['print.template'] || 'classic';
  const activePaper = settings['print.paper'] || 'a4';
  const paperKey = PAPER_MAP[activePaper] || 'a4';
  const isThermal = paperKey === 'thermal58' || paperKey === 'thermal80';

  const sample = useMemo(() => buildSampleInvoice(profile), [profile]);

  const previewOptions = useMemo(
    () => ({
      pdfStyle: activeTemplate,
      paperSize: paperKey,
      orientation: settings['print.orientation'] || 'portrait',
      showHSN: settings['print.show.hsn'] !== false,
      showUpiQR: settings['print.show.upiQr'] !== false,
      showBankDetails: settings['print.show.bank'] !== false,
      showItemDescription: settings['print.show.description'] !== false,
      showMRP: !!settings['print.show.mrp'],
      showBatch: !!settings['print.show.batch'],
      showPaymentMode: !!settings['print.show.paymentMode'],
      showAmountInWords: settings['print.show.amountInWords'] !== false,
      showPartyBalance: !!settings['print.show.partyBalance'],
      showPaidStamp: !!settings['print.show.paidStamp'],
      showSignature: settings['print.show.signature'] !== false,
      copies: settings['print.copies'] || 'original',
      customFooter: settings['print.footer'] || '',
      accentColor: PRINT_TEMPLATE_CARDS.find((t) => t.id === activeTemplate)?.accent || '#1e293b',
      thermalAllCaps: false,
      thermalFontSize: 'medium',
      thermalShowHSN: settings['print.show.hsn'] !== false,
      thermalShowLogo: true,
      thermalShowRate: true,
    }),
    [activeTemplate, paperKey, settings],
  );

  const pickTemplate = (id) => {
    if (disabled) return;
    onChange('print.template', id);
    try {
      const ps = getPrintSettings();
      savePrintSettings({ ...ps, pdfTemplate: id });
    } catch {
      /* ignore local mirror error */
    }
  };

  return (
    <SettingsSection title="Templates & live preview">
      <div style={{ display: 'grid', gap: 16 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
            gap: 10,
          }}
        >
          {PRINT_TEMPLATE_CARDS.map((tpl) => {
            const selected = activeTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={disabled}
                onClick={() => pickTemplate(tpl.id)}
                aria-pressed={selected}
                style={{
                  textAlign: 'left',
                  padding: 10,
                  borderRadius: 10,
                  border: selected ? `2px solid ${tpl.accent}` : '1px solid var(--border)',
                  background: selected ? 'var(--surface-2)' : 'var(--card-bg)',
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  position: 'relative',
                }}
              >
                <div
                  aria-hidden="true"
                  style={{
                    height: 44,
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: '#fff',
                    padding: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ height: 6, width: '55%', borderRadius: 2, background: tpl.accent }} />
                  <div style={{ display: 'grid', gap: 3 }}>
                    <div style={{ height: 3, width: '100%', background: '#cbd5e1', borderRadius: 1 }} />
                    <div style={{ height: 3, width: '80%', background: '#e2e8f0', borderRadius: 1 }} />
                    <div style={{ height: 3, width: '65%', background: '#e2e8f0', borderRadius: 1 }} />
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                  <strong style={{ fontSize: 13 }}>{tpl.name}</strong>
                  {selected && <Check size={14} style={{ color: tpl.accent, flexShrink: 0 }} />}
                </div>
                <span className="ui-help" style={{ fontSize: 11 }}>{tpl.desc}</span>
                <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)' }}>{tpl.tag}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Preview paper format">
            {PAPER_BUTTONS.map(([val, label]) => (
              <button
                key={val}
                type="button"
                disabled={disabled}
                className={`btn btn-sm ${activePaper === val ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onChange('print.paper', val)}
              >
                {label}
              </button>
            ))}
          </div>
          <Link to="/settings/documents" className="btn btn-ghost btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            Full print designer <ExternalLink size={13} />
          </Link>
        </div>

        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 10,
            background: 'var(--surface-2)',
            padding: 16,
            overflow: 'auto',
            maxHeight: 540,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
          }}
          aria-label={`Live preview of ${activeTemplate} on ${activePaper}`}
        >
          <div
            style={{
              background: '#fff',
              boxShadow: '0 4px 18px rgba(15, 23, 42, 0.12)',
              zoom: isThermal ? 1.05 : activePaper === 'a5' ? 0.65 : 0.55,
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            <InvoicePreview
              previewOnly
              profile={sample.profile}
              client={sample.client}
              details={sample.details}
              items={sample.items}
              totals={sample.totals}
              invoiceType={sample.invoiceType}
              options={previewOptions}
              customTerms=""
              customNotes=""
              extraSections={[]}
            />
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
