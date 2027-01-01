import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Lock } from 'lucide-react';
import { SETTINGS, SETTINGS_TABS } from '@ledgora/contracts';
import { SettingRow, SettingsSection } from '../../../components/ui/SettingRow';
import { LoadingState, ErrorState } from '../../../components/ui/States';
import { toast } from '../../../components/ui/Toast';
import PageHeader from '../../../components/ui/PageHeader';
import { listAccounts, listBusinesses } from '../../../lib/data/accounting';
import { DEFAULT_ACCOUNT_ROLES } from '@ledgora/tax-engine';
import { useEntitlements } from '../../billing/useEntitlements';
import { comingSoonLabel, plannedOf, searchSettings, sectionsOf } from './model';
import { useSettings } from './useSettings';
import BusinessProfile from './BusinessProfile';
import { confirmAction } from '../../../components/ui/ConfirmModal';
import PrintTabPreview from '../../print/PrintTabPreview';

// Vyapar parity P8-S1: one page per tab of the registry. A row whose behaviour is not built is shown disabled with a
// "Coming soon" badge, never as a working control. Owner-only rows show a lock for everyone else; the API enforces it.

const soon = { fontSize: 11, fontWeight: 600, padding: '1px 8px', borderRadius: 999, background: 'var(--surface-2)', color: 'var(--text-muted)', border: '1px solid var(--border)', marginLeft: 8 };

const STANDARD_GST_SLABS = [0, 0.1, 0.25, 3, 5, 12, 18, 28, 40];

// Tax slab chips + custom rate input for `tax.gstRates`, falling back to text list for other numlist keys.
function NumList({ id, settingKey, value, disabled, onChange }) {
  const [text, setText] = useState((value || []).join(', '));
  const [custom, setCustom] = useState('');
  useEffect(() => setText((value || []).join(', ')), [value]);
  if (settingKey === 'tax.gstRates') {
    const list = Array.isArray(value) ? value : [];
    const sorted = [...new Set(list)].sort((a, b) => a - b);
    const toggle = (rate) => {
      if (disabled) return;
      if (sorted.includes(rate)) {
        if (sorted.length <= 1) return;
        onChange(sorted.filter((r) => r !== rate));
      } else {
        onChange([...sorted, rate].sort((a, b) => a - b));
      }
    };
    const addCustom = () => {
      const n = Number(custom);
      if (!Number.isFinite(n) || n < 0 || n > 100 || sorted.includes(n)) return;
      onChange([...sorted, n].sort((a, b) => a - b));
      setCustom('');
    };
    return (
      <div id={id} style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[...new Set([...STANDARD_GST_SLABS, ...sorted])].sort((a, b) => a - b).map((rate) => {
            const on = sorted.includes(rate);
            return (
              <button
                key={rate}
                type="button"
                disabled={disabled}
                aria-pressed={on}
                className={`btn btn-sm ${on ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => toggle(rate)}
              >
                {rate}%
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            disabled={disabled}
            className="ui-input"
            style={{ width: 120 }}
            placeholder="Custom %"
            aria-label="Add custom GST rate"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom())}
          />
          <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={addCustom}>
            Add rate
          </button>
        </div>
      </div>
    );
  }
  const commit = () => {
    const nums = text.split(/[,\s]+/).filter(Boolean).map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return setText((value || []).join(', ')); // the API checks whole numbers where it must
    if (nums.join(',') !== (value || []).join(',')) onChange(nums);
  };
  return <input id={id} className="ui-input" disabled={disabled} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}

// Rows of a list setting (additional charges, custom fields): edited in place, saved together with Save.
const LIST_COLUMNS = {
  'txn.charges': { add: { name: '', gst: 18, sac: '' }, cols: [{ k: 'name', label: 'Name' }, { k: 'gst', label: 'GST %', type: 'number' }, { k: 'sac', label: 'SAC' }] },
  'party.custom': { add: { label: '', printOnInvoice: false }, cols: [{ k: 'label', label: 'Field name' }, { k: 'printOnInvoice', label: 'Print on invoice', type: 'checkbox' }] },
  'item.custom': { add: { label: '', printOnInvoice: false }, cols: [{ k: 'label', label: 'Field name' }, { k: 'printOnInvoice', label: 'Print on invoice', type: 'checkbox' }] },
  'tax.tdsRates': { add: { code: '', rate: 0 }, cols: [{ k: 'code', label: 'Section (e.g. 194J)' }, { k: 'rate', label: 'Rate %', type: 'number' }] },
  'offer.coupons': {
    add: { code: '', percent: 0, amount: 0, minBill: 0, from: '', to: '' },
    cols: [{ k: 'code', label: 'Code' }, { k: 'percent', label: '% off', type: 'number' }, { k: 'amount', label: '₹ off', type: 'number' }, { k: 'minBill', label: 'Min bill ₹', type: 'number' }, { k: 'from', label: 'From', type: 'date' }, { k: 'to', label: 'To', type: 'date' }],
  },
  'tax.tcsRates': { add: { code: '', rate: 0 }, cols: [{ k: 'code', label: 'Section' }, { k: 'rate', label: 'Rate %', type: 'number' }] },
  'tax.customTaxes': {
    add: { name: '', rate: 1, type: 'cess', applyOn: 'taxable', active: true },
    cols: [
      { k: 'name', label: 'Tax name (e.g. Flood Cess)' },
      { k: 'rate', label: 'Rate %', type: 'number' },
      {
        k: 'type',
        label: 'Type',
        type: 'select',
        options: [
          ['cess', 'Cess'],
          ['surcharge', 'Surcharge'],
          ['additional', 'Additional tax'],
          ['other', 'Other'],
        ],
      },
      {
        k: 'applyOn',
        label: 'Apply on',
        type: 'select',
        options: [
          ['taxable', 'Taxable value'],
          ['total', 'Bill subtotal'],
        ],
      },
      { k: 'active', label: 'Active', type: 'checkbox' },
    ],
  },
  'mc.rates': {
    add: { code: 'USD', rate: 84, updatedAt: new Date().toISOString().slice(0, 10) },
    cols: [
      { k: 'code', label: 'Currency (e.g. USD)' },
      { k: 'rate', label: 'INR per 1 unit', type: 'number' },
      { k: 'updatedAt', label: 'Updated', type: 'date' },
    ],
  },
};

// Settings > Accounting > Default accounts: for each posting, one of this business's accounts of the same kind.
function AccountsMap({ businessId, value, disabled, onChange }) {
  const [accounts, setAccounts] = useState(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    if (!businessId) return;
    listAccounts(businessId).then(setAccounts).catch((e) => setFailed(e?.message || 'Could not load accounts'));
  }, [businessId]);
  if (failed) return <span className="ui-help">{failed}</span>;
  if (!accounts) return <span className="ui-help">Loading accounts…</span>;
  if (!accounts.length) return <span className="ui-help">Switch the ledger on in Accounting first.</span>;
  const v = value || {};
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {DEFAULT_ACCOUNT_ROLES.map((r) => (
        <label key={r.role} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <span>{r.label}</span>
          <select className="ui-select" disabled={disabled} value={v[r.role] || r.code}
            onChange={(e) => {
              const next = { ...v };
              if (e.target.value === r.code) delete next[r.role];
              else next[r.role] = e.target.value;
              onChange(next);
            }}>
            {accounts.filter((a) => a.kind === r.kind).map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}
function ListEditor({ settingKey, value, disabled, onChange }) {
  const spec = LIST_COLUMNS[settingKey];
  const [rows, setRows] = useState(value || []);
  useEffect(() => setRows(value || []), [value]);
  if (!spec) return <span className="ui-help">{Array.isArray(value) ? `${value.length} configured` : ''}</span>;
  const dirty = JSON.stringify(rows) !== JSON.stringify(value || []);
  const edit = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {spec.cols.map((c) =>
            c.type === 'checkbox' ? (
              <label key={c.k} className="ui-help" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input type="checkbox" disabled={disabled} checked={!!r[c.k]} onChange={(e) => edit(i, c.k, e.target.checked)} /> {c.label}
              </label>
            ) : c.type === 'select' ? (
              <select
                key={c.k}
                className="ui-select"
                style={{ width: 'auto', minWidth: 110 }}
                aria-label={`${c.label} ${i + 1}`}
                disabled={disabled}
                value={r[c.k] ?? c.options[0][0]}
                onChange={(e) => edit(i, c.k, e.target.value)}
              >
                {c.options.map(([ov, ol]) => <option key={ov} value={ov}>{ol}</option>)}
              </select>
            ) : (
              <input key={c.k} className="ui-input" style={{ width: c.type === 'number' ? 92 : c.type === 'date' ? 140 : 160 }} aria-label={`${c.label} ${i + 1}`} placeholder={c.label} type={c.type || 'text'} step={c.type === 'number' ? 'any' : undefined} disabled={disabled}
                value={r[c.k] ?? ''} onChange={(e) => edit(i, c.k, c.type === 'number' ? Number(e.target.value) : e.target.value)} />
            ),
          )}
          <button type="button" className="btn btn-ghost" disabled={disabled} aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn-ghost" disabled={disabled} onClick={() => setRows([...rows, { ...spec.add }])}>Add</button>
        {dirty && <button type="button" className="btn btn-primary" disabled={disabled} onClick={() => onChange(rows)}>Save</button>}
      </div>
    </div>
  );
}

function Control({ id, settingKey, def, value, disabled, onChange, businessId }) {
  const common = { id, disabled, 'aria-disabled': disabled || undefined };
  if (def.control === 'switch')
    return <input type="checkbox" role="switch" {...common} checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
  if (def.control === 'select')
    return (
      <select className="ui-select" {...common} value={String(value)} onChange={(e) => onChange(typeof def.options[0].value === 'number' ? Number(e.target.value) : e.target.value)}>
        {def.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  if (def.control === 'radio')
    return (
      <div role="radiogroup" aria-labelledby={`${id}-label`} style={{ display: 'flex', gap: 12 }}>
        {def.options.map((o) => (
          <label key={o.value} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            <input type="radio" name={id} disabled={disabled} checked={value === o.value} onChange={() => onChange(o.value)} /> {o.label}
          </label>
        ))}
      </div>
    );
  if (def.control === 'date')
    return <input type="date" className="ui-input" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} />;
  if (def.control === 'number' || def.control === 'money')
    return <input type="number" className="ui-input ui-input-num" {...common} value={value ?? ''} onChange={(e) => e.target.value !== '' && onChange(Number(e.target.value))} />;
  if (def.control === 'numlist')
    return <NumList id={id} settingKey={settingKey} value={value} disabled={disabled} onChange={onChange} />;
  if (def.control === 'list')
    return <ListEditor settingKey={settingKey} value={value} disabled={disabled} onChange={onChange} />;
  if (def.control === 'accounts')
    return <AccountsMap businessId={businessId} value={value} disabled={disabled} onChange={onChange} />;
  if (def.control === 'textarea')
    return <textarea className="ui-input" rows={2} {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  return <input className="ui-input" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}

function Row({ k, value, canEdit, isOwner, onChange, highlight, needsPlan, businessId }) {
  const def = SETTINGS[k];
  const id = `setting-${k}`;
  const locked = def.ownerOnly && !isOwner;
  // A setting that belongs to a paid feature the plan lacks can be switched off but not on (the API says so too).
  const disabled = !def.live || !canEdit || locked || !!def.managedAt || (!!needsPlan && !!value === false && def.control === 'switch');
  return (
    <div id={id} style={highlight ? { outline: '2px solid var(--link)', borderRadius: 8, transition: 'outline-color .3s' } : undefined}>
      <SettingRow
        htmlFor={`${id}-control`}
        label={
          <span id={`${id}-label`}>
            {def.label}
            {def.ownerOnly && <span title="Owner only" aria-label="Owner only" style={{ marginLeft: 6 }}><Lock size={12} /></span>}
            {!def.live && <span style={soon} title="The screens do not use this yet">{comingSoonLabel(k)}</span>}
            {needsPlan && <span style={soon} title="Not in your plan"><Link to="/settings/billing">Upgrade to use</Link></span>}
            {def.managedAt && <span style={soon}><Link to={def.managedAt.href}>Change in its own screen</Link></span>}
          </span>
        }
        help={locked && def.live ? `${def.help}. Only the owner can change this.` : def.managedAt ? def.managedAt.note : def.help}
      >
        <Control id={`${id}-control`} settingKey={k} def={def} value={value} disabled={disabled} businessId={businessId} onChange={(v) => onChange(k, v)} />
      </SettingRow>
    </div>
  );
}

export default function SettingsTabPage({ tab }) {
  const { can, role } = useEntitlements();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const focus = params.get('focus');
  const [businesses, setBusinesses] = useState(null);
  const [businessId, setBusinessId] = useState('');
  const [error, setError] = useState(null);
  const [q, setQ] = useState('');
  const [litDone, setLitDone] = useState(null);
  const { settings, locked: planLocked, loading, error: loadError, set, refetch } = useSettings(businessId);
  const info = SETTINGS_TABS.find((t) => t.id === tab);
  const sections = useMemo(() => sectionsOf(tab), [tab]);
  const hits = useMemo(() => searchSettings(q), [q]);
  const timer = useRef();

  useEffect(() => {
    listBusinesses().then((b) => { setBusinesses(b); setBusinessId((cur) => cur || (b.find((x) => x.isDefault) || b[0])?.id || ''); }).catch(setError);
  }, []);

  // Search result or deep link: scroll to the row and mark it for two seconds.
  useEffect(() => {
    if (!focus || !settings) return undefined;
    const el = document.getElementById(`setting-${focus}`);
    if (!el) return undefined;
    el.scrollIntoView({ block: 'center' });
    timer.current = setTimeout(() => setLitDone(focus), 2000);
    return () => clearTimeout(timer.current);
  }, [focus, settings, tab]);

  const change = async (key, value) => {
    // Switches that are hard to undo say what they will do first.
    if (SETTINGS[key].confirm && value !== settings[key]) {
      const ok = await confirmAction({ title: `Change “${SETTINGS[key].label}”?`, message: SETTINGS[key].confirm, confirmLabel: 'Change', tone: 'warning' });
      if (!ok) return;
    }
    try {
      await set(key, value);
      toast('Saved', 'success', 1500);
    } catch (e) {
      toast(e?.status === 403 ? 'Only the owner can change this setting' : e?.message || 'Could not save', 'error');
    }
  };

  if (error || loadError) return <ErrorState message={(error || loadError).message} onRetry={() => (loadError ? refetch() : window.location.reload())} />;
  if (!businesses || loading || !settings) return <LoadingState label="Opening settings…" />;

  return (
    <div>
      <PageHeader icon="⚙️" title={info.label} subtitle={info.hint} />
      <div style={{ display: 'flex', gap: 12, margin: '0 0 12px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <input className="ui-input" type="search" placeholder="Search settings…" aria-label="Search settings" value={q} onChange={(e) => setQ(e.target.value)} />
          {q.trim() && (
            <ul role="listbox" aria-label="Matching settings" className="ui-card" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, margin: '4px 0 0', padding: 4, listStyle: 'none', maxHeight: 280, overflow: 'auto' }}>
              {hits.length === 0 && <li className="ui-help" style={{ padding: 8 }}>No setting matches “{q}”</li>}
              {hits.map((h) => (
                <li key={h.key}>
                  <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'space-between' }} onClick={() => { setQ(''); navigate(`/settings/${h.tab}?focus=${encodeURIComponent(h.key)}`); }}>
                    <span>{h.label}</span>
                    <span className="ui-help">{SETTINGS_TABS.find((t) => t.id === h.tab).label}{h.live ? '' : ' · coming soon'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {businesses.length > 1 && (
          <select className="ui-select" aria-label="Business" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
            {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
      </div>

      {tab === 'general' && businessId && <BusinessProfile key={businessId} businessId={businessId} canEdit={can('business:write')} />}

      {tab === 'print' && (
        <PrintTabPreview
          settings={settings}
          profile={(() => {
            const b = businesses.find((x) => x.id === businessId);
            return b ? { businessName: b.name, gstin: b.gstin || '', state: b.state || '', address: b.address || '', phone: b.phone || '', email: b.email || '', country: 'India' } : null;
          })()}
          disabled={!can('settings:write')}
          onChange={change}
        />
      )}

      {sections.map((s) => (
        <SettingsSection key={s.title} title={s.title}>
          {s.keys.map((k) => (
            <Row key={k} k={k} value={settings[k]} canEdit={can('settings:write')} isOwner={role === 'owner'} needsPlan={planLocked[k]} businessId={businessId} onChange={change} highlight={focus === k && litDone !== focus} />
          ))}
        </SettingsSection>
      ))}

      {plannedOf(tab).map((p) => (
        <SettingsSection key={p.title} title={p.title}>
          {p.href ? <Link to={p.href}>Open</Link> : <span style={soon}>Coming soon</span>} <span className="ui-help">{p.note}</span>
        </SettingsSection>
      ))}
    </div>
  );
}
