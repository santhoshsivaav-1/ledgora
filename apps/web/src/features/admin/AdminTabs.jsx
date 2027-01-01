import { useCallback, useEffect, useState } from 'react';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { confirmAction, promptAction } from '../../components/ui/ConfirmModal';
import { toast } from '../../components/ui/Toast';
import { apiClient } from '../../lib/apiClient';
import { fmtDate } from '../billing/planFormat';

const errMsg = (e) => e?.message || 'Could not complete the request. Please try again.';
const moneyMinor = (minor, currency = 'INR') =>
  `${currency === 'INR' ? '₹' : `${currency} `}${(Number(minor || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export function CustomersTab({ role }) {
  const [q, setQ] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    const qs = new URLSearchParams({ limit: '50', q, ...(stateFilter ? { state: stateFilter } : {}) });
    apiClient.get(`/v1/platform/customers?${qs}`).then(setData, setError);
  }, [q, stateFilter]);
  useEffect(() => { load(); }, [load]);

  const openDetail = (orgId) =>
    apiClient.get(`/v1/platform/customers/${orgId}`).then(setDetail, (e) => toast(errMsg(e), 'error'));

  const changeState = async (org, action, title, message, label) => {
    const reason = await promptAction({ title, message, placeholder: 'Reason (required)', confirmLabel: label });
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) toast('Enter a reason (at least 3 characters).', 'error');
      return;
    }
    setBusy(true);
    try {
      await apiClient.post(`/v1/platform/customers/${org.id}/${action}`, { reason: reason.trim(), version: org.version });
      toast(action === 'suspend' ? 'Access suspended.' : action === 'restore' ? 'Access restored.' : 'Deletion request recorded.', 'success');
      load();
      if (detail?.profile?.id === org.id) openDetail(org.id);
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };

  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading customers…" />;
  const canSuspend = role === 'platform_owner' || role === 'billing_ops';

  return (
    <div className="glass-panel p-4">
      <div className="adm-tools">
        <div role="group" aria-label="Filter customer state" className="adm-filters">
          {[['', 'All'], ['active', 'Active'], ['suspended', 'Suspended'], ['deletion_requested', 'Deletion requested']].map(([v, l]) => (
            <button key={v} type="button" aria-pressed={stateFilter === v} className={`btn btn-sm ${stateFilter === v ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setStateFilter(v)}>{l}</button>
          ))}
        </div>
        <input className="form-input adm-search" type="search" placeholder="Search name or ID" aria-label="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="table-scroll">
        <table className="ui-table adm-table">
          <thead><tr><th>Customer</th><th>Owner</th><th className="num">Users</th><th>State</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>
            {data.data.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.name}</strong><div className="ui-help">{c.id}</div></td>
                <td>{c.ownerName}<div className="ui-help">{c.ownerEmail}</div></td>
                <td className="num">{c.userCount}</td>
                <td>{c.state}{c.stateReason && <div className="ui-help">{c.stateReason}</div>}</td>
                <td>{fmtDate(c.createdAt)}</td>
                <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDetail(c.id)}>View</button>
                  {canSuspend && c.state !== 'suspended' && (
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => changeState(c, 'suspend', 'Suspend access?', 'Users in this customer account will not be able to perform restricted actions. Data will be retained.', 'Suspend access')}>Suspend access</button>
                  )}
                  {canSuspend && c.state === 'suspended' && (
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => changeState(c, 'restore', 'Restore access?', 'Restore write access for this customer account.', 'Restore access')}>Restore access</button>
                  )}
                  {role === 'platform_owner' && c.state !== 'deletion_requested' && (
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => changeState(c, 'request-deletion', 'Request deletion?', 'Starts a reviewed retention workflow. No financial history is hard-deleted here.', 'Request deletion')}>Request deletion</button>
                  )}
                </td>
              </tr>
            ))}
            {!data.data.length && <tr><td colSpan={6} className="ui-help">No records found</td></tr>}
          </tbody>
        </table>
      </div>
      {detail && (
        <div className="glass-panel p-4" style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>{detail.profile.name} — Details</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(null)}>Close</button>
          </div>
          <p className="ui-help">State: <strong>{detail.profile.state}</strong> · Version: {detail.profile.version} · Businesses: {detail.businesses.length} · Users: {detail.users.length} · Plan: {detail.subscription?.plan || 'none'} ({detail.subscription?.status || 'none'})</p>
        </div>
      )}
    </div>
  );
}

export function UsersTab({ role }) {
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    setError(null);
    apiClient.get(`/v1/platform/users?${new URLSearchParams({ limit: '50', q })}`).then(setData, setError);
  }, [q]);
  useEffect(() => { load(); }, [load]);
  const revoke = async (u) => {
    const reason = await promptAction({ title: `Revoke sessions for ${u.name}?`, message: 'Signs this user out on all devices.', placeholder: 'Reason (required)', confirmLabel: 'Revoke sessions' });
    if (!reason || reason.trim().length < 3) return;
    try {
      const r = await apiClient.post(`/v1/platform/users/${encodeURIComponent(u.id)}/revoke-sessions`, { reason: reason.trim() });
      toast(`Revoked ${r.revoked} session(s).`, 'success');
    } catch (e) { toast(errMsg(e), 'error'); }
  };
  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading users…" />;
  const canRevoke = role === 'platform_owner' || role === 'support';
  return (
    <div className="glass-panel p-4">
      <div className="adm-tools">
        <input className="form-input adm-search" type="search" placeholder="Search name or email" aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="table-scroll">
        <table className="ui-table adm-table">
          <thead><tr><th>Name</th><th>Email</th><th>Verified</th><th>2FA</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>
            {data.data.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td><td>{u.email}</td><td>{u.emailVerified ? 'Yes' : 'No'}</td><td>{u.twoFactorEnabled ? 'On' : 'Off'}</td><td>{fmtDate(u.createdAt)}</td>
                <td>{canRevoke && <button type="button" className="btn btn-secondary btn-sm" onClick={() => revoke(u)}>Revoke sessions</button>}</td>
              </tr>
            ))}
            {!data.data.length && <tr><td colSpan={6} className="ui-help">No records found</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PlansTab({ role }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    setError(null);
    apiClient.get('/v1/platform/plans').then(setData, setError);
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (versionId, kind) => {
    if (!(await confirmAction({ title: `${kind === 'publish' ? 'Publish' : 'Archive'} plan version?`, message: kind === 'publish' ? 'Published versions become immutable.' : 'Existing subscribers keep their contract.', confirmLabel: kind === 'publish' ? 'Publish plan' : 'Archive', tone: kind === 'archive' ? 'warning' : 'default' }))) return;
    try { await apiClient.post(`/v1/platform/plans/versions/${versionId}/${kind}`, {}); toast('Saved successfully', 'success'); load(); } catch (e) { toast(errMsg(e), 'error'); }
  };
  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading plans…" />;
  const canEdit = role === 'platform_owner' || role === 'billing_ops';
  return (
    <div className="glass-panel p-4">
      <div className="table-scroll">
        <table className="ui-table adm-table">
          <thead><tr><th>Plan</th><th>Version</th><th>State</th><th>Interval</th><th className="num">Price</th><th className="num">Trial days</th><th>Actions</th></tr></thead>
          <tbody>
            {data.data.flatMap((p) =>
              p.versions.map((v) => (
                <tr key={v.id}>
                  <td><strong>{p.name}</strong><div className="ui-help">{p.id}</div></td>
                  <td>v{v.version}</td><td>{v.state}</td><td>{v.interval}</td>
                  <td className="num">{moneyMinor(v.priceMinor, v.currency)}</td><td className="num">{v.trialDays}</td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    {canEdit && v.state === 'draft' && <button type="button" className="btn btn-primary btn-sm" onClick={() => act(v.id, 'publish')}>Publish</button>}
                    {canEdit && v.state === 'published' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => act(v.id, 'archive')}>Archive</button>}
                  </td>
                </tr>
              )),
            )}
            {!data.data.length && <tr><td colSpan={7} className="ui-help">No records found</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SubscriptionsTab({ role }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => { setError(null); apiClient.get('/v1/platform/subscriptions?limit=50').then(setData, setError); }, []);
  useEffect(() => { load(); }, [load]);
  const reconcile = async (id) => {
    try { const r = await apiClient.post(`/v1/platform/subscriptions/${id}/reconcile`, {}); toast(r.note || `Remote status: ${r.remoteStatus}`, 'success'); } catch (e) { toast(errMsg(e), 'error'); }
  };
  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading subscriptions…" />;
  const canAct = role === 'platform_owner' || role === 'billing_ops';
  return (
    <div className="glass-panel p-4"><div className="table-scroll"><table className="ui-table adm-table">
      <thead><tr><th>Org ID</th><th>Plan</th><th>Status</th><th>Interval</th><th>Provider ref</th><th>Period end</th><th>Actions</th></tr></thead>
      <tbody>
        {data.data.map((s) => (
          <tr key={s.id}>
            <td>{s.orgId}</td><td>{s.plan}</td><td>{s.status}</td><td>{s.interval || '—'}</td><td>{s.providerRef || '—'}</td><td>{s.currentPeriodEnd ? fmtDate(s.currentPeriodEnd) : '—'}</td>
            <td>{canAct && <button type="button" className="btn btn-secondary btn-sm" onClick={() => reconcile(s.id)}>Retry reconciliation</button>}</td>
          </tr>
        ))}
        {!data.data.length && <tr><td colSpan={7} className="ui-help">No records found</td></tr>}
      </tbody>
    </table></div></div>
  );
}

export function BillingEventsTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => { setError(null); apiClient.get('/v1/platform/billing-events?limit=50').then(setData, setError); }, []);
  useEffect(() => { load(); }, [load]);
  const retry = async (id) => { try { await apiClient.post(`/v1/platform/billing-events/${id}/retry`, {}); toast('Retry queued', 'success'); load(); } catch (e) { toast(errMsg(e), 'error'); } };
  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading billing events…" />;
  return (
    <div className="glass-panel p-4"><div className="table-scroll"><table className="ui-table adm-table">
      <thead><tr><th>Time</th><th>Event ID</th><th>Type</th><th>State</th><th className="num">Attempts</th><th>Error</th><th>Actions</th></tr></thead>
      <tbody>
        {data.data.map((e) => (
          <tr key={e.id}>
            <td>{fmtDate(e.receivedAt)}</td><td>{e.eventId}</td><td>{e.eventType}</td><td>{e.processingState}</td><td className="num">{e.attempts}</td><td>{e.lastErrorCategory || '—'}</td>
            <td>{e.processingState === 'failed' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => retry(e.id)}>Retry</button>}</td>
          </tr>
        ))}
        {!data.data.length && <tr><td colSpan={7} className="ui-help">No events in this period.</td></tr>}
      </tbody>
    </table></div></div>
  );
}

export function SupportTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => { setError(null); apiClient.get('/v1/platform/support').then(setData, setError); }, []);
  useEffect(() => { load(); }, [load]);
  const endAccess = async (id) => { try { await apiClient.post(`/v1/platform/support/${id}/end-access`, {}); toast('Saved successfully', 'success'); load(); } catch (e) { toast(errMsg(e), 'error'); } };
  const closeCase = async (id) => { try { await apiClient.post(`/v1/platform/support/${id}/close`, {}); toast('Saved successfully', 'success'); load(); } catch (e) { toast(errMsg(e), 'error'); } };
  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading support cases…" />;
  return (
    <div className="glass-panel p-4"><div className="table-scroll"><table className="ui-table adm-table">
      <thead><tr><th>Subject</th><th>Org ID</th><th>Category</th><th>State</th><th>Opened</th><th>Actions</th></tr></thead>
      <tbody>
        {data.data.map((c) => (
          <tr key={c.id}>
            <td>{c.subject}</td><td>{c.orgId}</td><td>{c.category}</td><td>{c.state}</td><td>{fmtDate(c.openedAt)}</td>
            <td style={{ display: 'flex', gap: 6 }}>
              {c.state === 'open' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => endAccess(c.id)}>End access</button>}
              {c.state === 'open' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => closeCase(c.id)}>Close case</button>}
            </td>
          </tr>
        ))}
        {!data.data.length && <tr><td colSpan={6} className="ui-help">No records found</td></tr>}
      </tbody>
    </table></div></div>
  );
}

export function JobsTab({ role }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => { setError(null); apiClient.get('/v1/platform/jobs?limit=50').then(setData, setError); }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (id, kind) => { try { await apiClient.post(`/v1/platform/jobs/${id}/${kind}`, {}); toast(kind === 'retry' ? 'Retry queued' : 'Saved successfully', 'success'); load(); } catch (e) { toast(errMsg(e), 'error'); } };
  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading jobs…" />;
  return (
    <div className="glass-panel p-4"><div className="table-scroll"><table className="ui-table adm-table">
      <thead><tr><th>Kind</th><th>Org ID</th><th>Status</th><th className="num">Attempts</th><th>Error</th><th>Created</th><th>Actions</th></tr></thead>
      <tbody>
        {data.data.map((j) => (
          <tr key={j.id}>
            <td>{j.kind}</td><td>{j.orgId}</td><td>{j.status}</td><td className="num">{j.attempts}</td><td>{j.error || '—'}</td><td>{fmtDate(j.createdAt)}</td>
            <td style={{ display: 'flex', gap: 6 }}>
              {role === 'platform_owner' && j.status === 'failed' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => act(j.id, 'retry')}>Retry</button>}
              {role === 'platform_owner' && ['queued', 'running'].includes(j.status) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(j.id, 'cancel')}>Cancel</button>}
            </td>
          </tr>
        ))}
        {!data.data.length && <tr><td colSpan={7} className="ui-help">No records found</td></tr>}
      </tbody>
    </table></div></div>
  );
}

export function AuditTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => { setError(null); apiClient.get('/v1/platform/audit?limit=100').then(setData, setError); }, []);
  useEffect(() => { load(); }, [load]);
  if (error) return <ErrorState message={errMsg(error)} onRetry={load} />;
  if (!data) return <LoadingState label="Loading audit log…" />;
  return (
    <div className="glass-panel p-4"><div className="table-scroll"><table className="ui-table adm-table">
      <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Target</th><th>Result</th><th>Reason</th></tr></thead>
      <tbody>
        {data.data.map((a) => (
          <tr key={a.id}>
            <td>{fmtDate(a.at)}</td><td>{a.actorId}</td><td>{a.actorRole}</td><td>{a.action}</td><td>{a.targetType}{a.targetId ? `:${a.targetId}` : ''}</td><td>{a.outcome}</td><td>{a.reason || '—'}</td>
          </tr>
        ))}
        {!data.data.length && <tr><td colSpan={7} className="ui-help">No events in this period.</td></tr>}
      </tbody>
    </table></div></div>
  );
}
