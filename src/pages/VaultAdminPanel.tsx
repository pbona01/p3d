import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from '../lib/supabase';

type Inventory = { box_id: string; claim_token: string | null; capacity: number; created_at: string; claimed_at: string | null; owner_id: string | null; is_active: boolean };
type Label = { boxId: string; url: string; image: string };
type Status = 'all' | 'unclaimed' | 'claimed' | 'disabled';
const PAGE_SIZE = 50;
const formatNaira = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value);

export function VaultAdminPanel() {
  const [status, setStatus] = useState<Status>('all');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Inventory[]>([]);
  const [stats, setStats] = useState({ total: 0, unclaimed: 0, claimed: 0, disabled: 0 });
  const [count, setCount] = useState(1);
  const [capacity, setCapacity] = useState(1500000);
  const [labels, setLabels] = useState<Label[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async (nextStatus: Status, nextPage: number) => {
    if (!supabase) return;
    setBusy(true); setError('');
    const [list, summary] = await Promise.all([
      supabase.rpc('vault_admin_inventory', { p_status: nextStatus, p_limit: PAGE_SIZE, p_offset: nextPage * PAGE_SIZE }),
      supabase.rpc('vault_admin_stats'),
    ]);
    if (list.error || summary.error) setError(list.error?.message || summary.error?.message || 'Could not load inventory.');
    else { setItems((list.data || []) as Inventory[]); setStats(summary.data?.[0] || { total: 0, unclaimed: 0, claimed: 0, disabled: 0 }); }
    setBusy(false);
  }, []);
  useEffect(() => { void load(status, page); }, [load, status, page]);

  const toLabel = async (boxId: string, claimToken: string): Promise<Label> => {
    const url = `${window.location.origin}/vault/app/connect?box=${claimToken}`;
    return { boxId, url, image: await QRCode.toDataURL(url, { width: 512, margin: 3, errorCorrectionLevel: 'H' }) };
  };
  const create = async () => {
    if (!supabase || busy) return;
    if (!Number.isInteger(count) || count < 1 || count > 20 || !Number.isSafeInteger(capacity) || capacity < 1) { setError('Enter 1–20 boxes and a positive whole-naira capacity.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const { data, error: failure } = await supabase.rpc('create_vault_boxes', { p_count: count, p_capacity: capacity });
      if (failure) throw failure;
      const records = (data || []) as { box_id: string; claim_token: string }[];
      if (records.length !== count) throw new Error('Box creation returned an unexpected number of labels. Reload inventory before retrying.');
      setLabels(await Promise.all(records.map(item => toLabel(item.box_id, item.claim_token))));
      setMessage(`${records.length} box ${records.length === 1 ? 'label is' : 'labels are'} ready to print.`);
      await load(status, page);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not create boxes.'); }
    finally { setBusy(false); }
  };
  const viewLabel = async (item: Inventory) => {
    if (!item.claim_token) return;
    setBusy(true); setError('');
    try { setLabels([await toLabel(item.box_id, item.claim_token)]); }
    catch { setError('Could not generate this QR label.'); }
    finally { setBusy(false); }
  };
  const disable = async (item: Inventory) => {
    if (!supabase || busy || !window.confirm(`Disable unused box ${item.box_id.slice(0, 8)}? Its printed QR code will stop working.`)) return;
    setBusy(true); setError(''); setMessage('');
    const { data, error: failure } = await supabase.rpc('disable_unclaimed_vault_box', { p_box_id: item.box_id });
    if (failure) setError(failure.message);
    else if (!data) setError('This box was already claimed or disabled. Refresh the inventory.');
    else { setLabels(current => current.filter(label => label.boxId !== item.box_id)); setMessage('Unused box disabled.'); await load(status, page); }
    setBusy(false);
  };
  return <section className="av-page av-admin-page">
    <span className="av-kicker">BOX OPERATIONS</span><h1>Vault admin</h1>
    <p>Generate unique labels for physical boxes, track claims, and disable unused labels. Each QR code opens the one-time box claim page.</p>
    {error && <p className="av-admin-error" role="alert">{error}</p>}{message && <p className="av-admin-message" role="status">{message}</p>}
    <div className="av-admin-stats">{(['total', 'unclaimed', 'claimed', 'disabled'] as const).map(key => <div className="av-card" key={key}><span>{key}</span><strong>{stats[key]}</strong></div>)}</div>
    <div className="av-card av-admin-create"><h2>Create physical box labels</h2><div className="av-admin-fields"><label>Number of boxes<input type="number" min="1" max="20" step="1" value={count} onChange={event => setCount(Number(event.target.value))} /></label><label>Capacity per box (₦)<input type="number" min="1" step="1" value={capacity} onChange={event => setCapacity(Number(event.target.value))} /></label><button className="av-primary" disabled={busy} onClick={() => void create()}>{busy ? 'Working…' : 'Generate QR labels'}</button></div><small>Generate up to 20 at a time. Print and attach one label to each corresponding box.</small></div>
    {labels.length > 0 && <div className="av-admin-label-section"><div className="av-admin-label-heading"><h2>Ready to print · {labels.length}</h2><button className="av-primary" onClick={() => window.print()}>Print labels</button></div><div className="av-admin-label-grid">{labels.map(label => <article className="av-admin-label" key={label.boxId}><b>APLUND VAULT</b><img src={label.image} alt={`QR for box ${label.boxId.slice(0, 8)}`} /><strong>Scan to connect your box</strong><small>Box {label.boxId.slice(0, 8)}</small><code>{label.url}</code></article>)}</div></div>}
    <div className="av-card av-admin-inventory"><div className="av-admin-inventory-heading"><h2>Box inventory</h2><label>Status<select value={status} onChange={event => { setPage(0); setStatus(event.target.value as Status); }}><option value="all">All</option><option value="unclaimed">Unused</option><option value="claimed">Claimed</option><option value="disabled">Disabled</option></select></label></div><div className="av-admin-list">{items.map(item => <div className="av-admin-row" key={item.box_id}><div><strong>{item.box_id.slice(0, 8)}</strong><small>{new Date(item.created_at).toLocaleDateString('en-NG')} · {formatNaira(item.capacity)}</small></div><span className="av-admin-badge">{!item.is_active ? 'Disabled' : item.owner_id ? 'Claimed' : 'Unused'}</span><div className="av-admin-row-actions">{item.claim_token && <><button className="av-quiet-button" disabled={busy} onClick={() => void viewLabel(item)}>View QR</button><button className="av-quiet-button" disabled={busy} onClick={() => void disable(item)}>Disable</button></>}</div></div>)}{!items.length && !busy && <p>No boxes in this view.</p>}</div><div className="av-admin-pager"><button className="av-quiet-button" disabled={page === 0 || busy} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page + 1}</span><button className="av-quiet-button" disabled={items.length < PAGE_SIZE || busy} onClick={() => setPage(value => value + 1)}>Next</button></div></div>
  </section>;
}
