import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowDownLeft, History, LockKeyhole, Plus, QrCode, ShieldCheck, Target, UserRound, WalletCards } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isValidSavingsAmount } from '../lib/vault-amount';
import { VaultAdminPanel } from './VaultAdminPanel';

type Box = { id: string; name: string; capacity: number; created_at: string };
type Goal = { id: string; name: string; icon: string; target: number; due: string };
type Entry = { id: string; box_id: string; goal_id: string | null; amount: number; note: string; created_at: string };
type TotalRow = { kind: 'all' | 'box' | 'goal'; item_id: string | null; total: number };
const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value);
const readableError = (error: unknown) => error instanceof Error ? error.message : 'Please try again.';

function AuthGate() {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signIn' | 'signUp' | 'reset'>('signIn'); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (!supabase) return; setBusy(true); setMessage('');
    try {
      const result = mode === 'signIn' ? await supabase.auth.signInWithPassword({ email, password }) : mode === 'signUp' ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/vault/app` } }) : await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/vault/app?recovery=1` });
      setMessage(result.error?.message || (mode === 'signUp' ? 'Check your email to confirm your account, then sign in.' : mode === 'reset' ? 'If this address has an account, check your email for a recovery link.' : ''));
    } catch { setMessage('Unable to connect. Check your connection and try again.'); }
    finally { setBusy(false); }
  };
  return <div className="av-auth"><Link to="/" className="av-back">← Back to Aplund website</Link><div className="av-card"><span className="av-kicker">APLUND VAULT</span><h1>{mode === 'signIn' ? 'Welcome back' : mode === 'signUp' ? 'Create your account' : 'Reset your password'}</h1><p>Track cash in your physical box from your own private account.</p><form onSubmit={submit}><label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>{mode !== 'reset' && <label>Password<input type="password" minLength={6} autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} required value={password} onChange={e => setPassword(e.target.value)} /></label>}<button className="av-primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'signIn' ? 'Sign in' : mode === 'signUp' ? 'Create account' : 'Send recovery link'}</button></form>{message && <p role="status">{message}</p>}<button className="av-auth-switch" onClick={() => { setMode(mode === 'signIn' ? 'signUp' : 'signIn'); setMessage(''); }}>{mode === 'signIn' ? 'New here? Create an account' : 'Back to sign in'}</button>{mode === 'signIn' && <button className="av-auth-switch" onClick={() => { setMode('reset'); setMessage(''); }}>Forgot password?</button>}</div></div>;
}

function PasswordRecovery({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => { event.preventDefault(); if (!supabase) return; setBusy(true); try { const { error } = await supabase.auth.updateUser({ password }); if (error) setMessage(error.message); else onDone(); } catch { setMessage('Unable to connect. Try again.'); } finally { setBusy(false); } };
  return <div className="av-auth"><div className="av-card"><span className="av-kicker">ACCOUNT RECOVERY</span><h1>Choose a new password</h1><form onSubmit={submit}><label>New password<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label><button className="av-primary" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button></form>{message && <p role="alert">{message}</p>}</div></div>;
}

export function ConnectedVaultApp() {
  const navigate = useNavigate(); const location = useLocation(); const path = location.pathname.replace('/vault/app', '') || '/';
  const [session, setSession] = useState<Session | null>(null); const [checking, setChecking] = useState(true);
  const [recovering, setRecovering] = useState(new URLSearchParams(location.search).get('recovery') === '1');
  const [boxes, setBoxes] = useState<Box[]>([]); const [goals, setGoals] = useState<Goal[]>([]); const [entries, setEntries] = useState<Entry[]>([]);
  const [admin, setAdmin] = useState(false); const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  const [totals, setTotals] = useState<TotalRow[]>([]); const [hasMore, setHasMore] = useState(false);
  const userIdRef = useRef<string | null>(null); const requestEpoch = useRef(0); const busyRef = useRef(false); const saveRequestId = useRef<string | null>(null);
  const [modal, setModal] = useState<'save' | 'goal' | null>(null); const [amount, setAmount] = useState(0); const [note, setNote] = useState('');
  const [boxId, setBoxId] = useState(''); const [goalId, setGoalId] = useState(''); const [goalName, setGoalName] = useState(''); const [target, setTarget] = useState(0);
  const [token, setToken] = useState(new URLSearchParams(location.search).get('box') || ''); const [boxName, setBoxName] = useState('My Vault');

  useEffect(() => { if (!supabase) return; const { data } = supabase.auth.onAuthStateChange((event, current) => {
    if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    const nextId = current?.user.id || null;
    if (nextId !== userIdRef.current) { requestEpoch.current++; userIdRef.current = nextId; setBoxes([]); setGoals([]); setEntries([]); setTotals([]); setAdmin(false); setModal(null); setError(''); setLoading(false); saveRequestId.current = null; }
    setSession(current); setChecking(false);
  }); return () => { requestEpoch.current++; data.subscription.unsubscribe(); }; }, []);
  const refresh = useCallback(async (userId: string) => {
    if (!supabase || userIdRef.current !== userId) return;
    const epoch = ++requestEpoch.current; setLoading(true); setError('');
    const [b, g, e, a, t] = await Promise.all([
      supabase.from('vault_boxes').select('id,name,capacity,created_at').order('created_at'),
      supabase.from('vault_goals').select('id,name,icon,target,due').order('created_at'),
      supabase.from('vault_entries').select('id,box_id,goal_id,amount,note,created_at').order('created_at', { ascending: false }).range(0, 49),
      supabase.from('vault_admins').select('user_id').eq('user_id', userId).maybeSingle(),
      supabase.rpc('vault_totals'),
    ]);
    if (epoch !== requestEpoch.current || userIdRef.current !== userId) return;
    const failure = b.error || g.error || e.error || a.error || t.error;
    if (failure) setError(failure.message);
    else { setBoxes((b.data || []) as Box[]); setGoals((g.data || []) as Goal[]); setEntries((e.data || []) as Entry[]); setHasMore((e.data || []).length === 50); setTotals((t.data || []) as TotalRow[]); setAdmin(!!a.data); }
    setLoading(false);
  }, []);
  useEffect(() => { if (session) void refresh(session.user.id); }, [session?.user.id, refresh]);
  useEffect(() => { setToken(new URLSearchParams(location.search).get('box') || ''); }, [location.search]);
  useEffect(() => { saveRequestId.current = null; }, [amount, note, boxId, goalId]);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>('.av-connected .av-sheet input')?.focus());
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busyRef.current) setModal(null); };
    document.addEventListener('keydown', escape);
    return () => { cancelAnimationFrame(frame); document.body.style.overflow = oldOverflow; document.removeEventListener('keydown', escape); previous?.focus(); };
  }, [modal]);
  const loadMore = async () => {
    if (!supabase || !session || loading || !hasMore) return;
    const userId = session.user.id; const epoch = requestEpoch.current; setLoading(true);
    const start = entries.length;
    const { data, error: failure } = await supabase.from('vault_entries').select('id,box_id,goal_id,amount,note,created_at').order('created_at', { ascending: false }).range(start, start + 49);
    if (epoch === requestEpoch.current && userIdRef.current === userId) {
      if (failure) setError(failure.message);
      else { setEntries(current => [...current, ...((data || []) as Entry[]).filter(row => !current.some(existing => existing.id === row.id))]); setHasMore((data || []).length === 50); }
      setLoading(false);
    }
  };

  const balance = (id: string) => totals.find(row => row.kind === 'box' && row.item_id === id)?.total || 0;
  const saved = (id: string) => totals.find(row => row.kind === 'goal' && row.item_id === id)?.total || 0;
  const total = totals.find(row => row.kind === 'all')?.total || 0;
  const run = async (action: () => Promise<void>) => { if (busyRef.current) return; busyRef.current = true; setError(''); setLoading(true); try { await action(); if (userIdRef.current) await refresh(userIdRef.current); } catch (failure) { setError(readableError(failure)); } finally { busyRef.current = false; setLoading(false); } };
  const addSavings = () => void run(async () => { if (!supabase || !session || !boxId || !isValidSavingsAmount(amount)) throw new Error('Choose a box and enter a valid whole-naira amount.'); const requestId = saveRequestId.current ||= crypto.randomUUID(); const { error: failure } = await supabase.from('vault_entries').insert({ owner_id: session.user.id, box_id: boxId, goal_id: goalId || null, amount, note: note.trim(), request_id: requestId }); if (failure && failure.code !== '23505') throw failure; saveRequestId.current = null; setModal(null); setAmount(0); setNote(''); });
  const addGoal = () => void run(async () => { if (!supabase || !session || !goalName.trim() || target <= 0) throw new Error('Enter a goal and target.'); const { error: failure } = await supabase.from('vault_goals').insert({ owner_id: session.user.id, name: goalName.trim(), target }); if (failure) throw failure; setModal(null); setGoalName(''); setTarget(0); });
  const claim = () => void run(async () => { if (!supabase || !/^[0-9a-f-]{36}$/i.test(token.trim())) throw new Error('Enter a valid code from your box.'); const { error: failure } = await supabase.rpc('claim_vault_box', { p_token: token.trim(), p_name: boxName.trim() }); if (failure) throw failure; navigate('/vault/app/vaults'); });
  const rename = (box: Box) => { const name = window.prompt('Vault name', box.name)?.trim(); if (!name || name === box.name) return; void run(async () => { const { error: failure } = await supabase!.from('vault_boxes').update({ name }).eq('id', box.id); if (failure) throw failure; }); };
  if (checking) return <div className="av-auth">Opening Vault…</div>;
  if (!session) return <AuthGate />;
  if (recovering) return <PasswordRecovery onDone={() => { setRecovering(false); navigate('/vault/app', { replace: true }); }} />;
  if (loading && !boxes.length && !goals.length && !entries.length && !error) return <div className="av-auth" role="status">Loading your Vault…</div>;
  const selected = boxes.find(b => b.id === path.split('/').pop());
  const nav = [['Home', '/vault/app', WalletCards], ['Vaults', '/vault/app/vaults', LockKeyhole], ['Goals', '/vault/app/goals', Target], ['History', '/vault/app/activity', History], ['Profile', '/vault/app/profile', UserRound]] as const;
  const rows = (items: Entry[]) => items.length ? items.map(e => <div className="av-entry-row" key={e.id}><span className="av-entry-icon"><ArrowDownLeft /></span><div><b>{e.note || 'Cash recorded'}</b><small>{boxes.find(b => b.id === e.box_id)?.name || 'Vault'} · {new Date(e.created_at).toLocaleDateString('en-NG')}</small></div><strong>+{money(e.amount)}</strong></div>) : <p>No savings recorded yet.</p>;
  const content = path === '/connect' ? <section className="av-page"><span className="av-kicker">CONNECT YOUR PHYSICAL BOX</span><h1>Register your Vault</h1><p>Scan the QR code on your box or enter its code below. Each code can be claimed once.</p><label className="av-field">Box code<input value={token} onChange={e => setToken(e.target.value)} placeholder="Code from QR label" /></label><label className="av-field">Vault name<input value={boxName} onChange={e => setBoxName(e.target.value)} /></label><button className="av-primary" disabled={loading} onClick={claim}>Connect box</button></section>
    : path === '/admin' ? admin ? <VaultAdminPanel key={session.user.id} /> : <section className="av-page"><span className="av-kicker">BOX ADMIN</span><h1>Admin access required</h1><p>This account is not assigned to Vault administration.</p></section>
    : path === '/profile' ? <section className="av-page"><span className="av-kicker">YOUR ACCOUNT</span><h1>Profile</h1><article className="av-card"><p>{session.user.email}</p><p>Your Vault data is private to this account.</p><button className="av-primary" onClick={() => void supabase?.auth.signOut()}>Sign out</button><Link className="av-profile-return" to="/">Back to Aplund site</Link></article>{admin && <Link className="av-back" to="/vault/app/admin">Open box admin →</Link>}</section>
    : path === '/activity' ? <section className="av-page"><span className="av-kicker">SAVINGS HISTORY</span><h1>Activity</h1><article className="av-card">{rows(entries)}</article>{hasMore && <button className="av-quiet-button av-load-more" disabled={loading} onClick={() => void loadMore()}>{loading ? 'Loading…' : 'Load more records'}</button>}</section>
    : path === '/goals' ? <section className="av-page"><div className="av-page-heading"><div><span className="av-kicker">YOUR PLAN</span><h1>Goals</h1></div><button className="av-primary" onClick={() => setModal('goal')}><Plus /> New goal</button></div><div className="av-goal-grid">{goals.map(g => <article className="av-goal-card" key={g.id}><span>{g.icon}</span><h2>{g.name}</h2><strong>{money(saved(g.id))}</strong><small>of {money(g.target)}</small><div className="av-progress"><i style={{ width: `${Math.min(100, saved(g.id) / g.target * 100)}%` }} /></div></article>)}</div>{!goals.length && <p>No goals yet. Create one to begin.</p>}</section>
    : selected ? <section className="av-page av-detail-page"><Link className="av-back" to="/vault/app/vaults">← All Vaults</Link><article className="av-detail-hero"><div><span className="av-kicker">PHYSICAL SAVINGS BOX</span><h1>{selected.name}</h1><p>Box reference: {selected.id.slice(0, 8)}</p><div className="av-detail-actions"><button className="av-primary" onClick={() => { setBoxId(selected.id); setModal('save'); }}><Plus /> Add savings</button><button className="av-quiet-button" onClick={() => rename(selected)}>Rename</button></div></div><div className="av-fill-safe"><LockKeyhole /></div></article><div className="av-detail-stats"><div><span>RECORDED</span><b>{money(balance(selected.id))}</b></div><div><span>CAPACITY</span><b>{money(selected.capacity)}</b></div><div><span>USED</span><b>{Math.round(balance(selected.id) / selected.capacity * 100)}%</b></div></div><article className="av-card">{rows(entries.filter(e => e.box_id === selected.id))}</article></section>
    : path === '/vaults' ? <section className="av-page"><div className="av-page-heading"><div><span className="av-kicker">YOUR PHYSICAL SAVINGS</span><h1>My Vaults</h1></div><Link className="av-primary" to="/vault/app/connect"><Plus /> Connect box</Link></div><div className="av-vault-grid">{boxes.map(b => <Link className="av-vault-card forest" key={b.id} to={`/vault/app/vaults/${b.id}`}><LockKeyhole /><h3>{b.name}</h3><strong>{money(balance(b.id))}</strong><p>of {money(b.capacity)} capacity</p></Link>)}</div>{!boxes.length && <div className="av-card"><p>No box is connected to this account yet.</p><Link className="av-primary" to="/vault/app/connect">Connect your box</Link></div>}</section>
    : <section className="av-page av-dashboard"><div className="av-greeting"><div><span>YOUR PHYSICAL SAVINGS</span><h1>My savings</h1></div></div><article className="av-balance-hero"><div><span className="av-kicker">TOTAL RECORDED SAVINGS <ShieldCheck /></span><strong>{money(total)}</strong><p>Cash recorded in your physical boxes</p></div></article><div className="av-actions"><button onClick={() => { setBoxId(boxes[0]?.id || ''); setModal('save'); }} disabled={!boxes.length}><span><Plus /></span>Add savings</button><button onClick={() => setModal('goal')}><span><Target /></span>Create goal</button><Link to="/vault/app/connect"><span><QrCode /></span>Connect box</Link><Link to="/vault/app/activity"><span><History /></span>History</Link></div><div className="av-section-title"><h2>My Vaults</h2><Link to="/vault/app/vaults">See all</Link></div><div className="av-vault-strip">{boxes.map(b => <Link className="av-vault-card forest" key={b.id} to={`/vault/app/vaults/${b.id}`}><LockKeyhole /><h3>{b.name}</h3><strong>{money(balance(b.id))}</strong><p>of {money(b.capacity)} capacity</p></Link>)}</div>{!boxes.length && <div className="av-card"><p>Connect your physical box to begin recording savings.</p><Link className="av-primary" to="/vault/app/connect">Connect box</Link></div>}<div className="av-section-title"><h2>Recent activity</h2><Link to="/vault/app/activity">View all</Link></div><article className="av-card">{rows(entries.slice(0, 4))}</article></section>;
  return <div className="aplund-vault av-connected"><aside className="av-sidebar"><Link className="av-brand" to="/vault/app"><span>V</span><b>Aplund <em>Vault</em></b></Link><nav>{nav.map(([label, url, Icon]) => <Link key={url} className={location.pathname === url ? 'active' : ''} to={url}><Icon /><span>{label}</span></Link>)}</nav><Link className="av-sidebar-return" to="/">← Back to Aplund site</Link><div className="av-sidebar-user"><span>{session.user.email?.[0]?.toUpperCase()}</span><div><b>{session.user.email}</b><small>Vault account</small></div></div></aside><header className="av-mobile-top"><Link className="av-brand" to="/vault/app"><span>V</span><b>Aplund <em>Vault</em></b></Link><Link className="av-mobile-return" to="/">← Aplund site</Link></header><main>{error && <div className="av-error" role="alert">{error}</div>}{content}</main><nav className="av-mobile-nav"><Link to="/vault/app"><WalletCards /><span>Home</span></Link><Link to="/vault/app/vaults"><LockKeyhole /><span>Vaults</span></Link><button aria-label="Add savings" disabled={!boxes.length} onClick={() => { setBoxId(boxes[0]?.id || ''); setModal('save'); }}><Plus /></button><Link to="/vault/app/goals"><Target /><span>Goals</span></Link><Link to="/vault/app/profile"><UserRound /><span>Profile</span></Link></nav>{modal && <><button className="av-scrim" aria-label="Close" onClick={() => setModal(null)} /><section className="av-sheet" role="dialog" aria-modal="true"><header><h2>{modal === 'save' ? 'Record cash saved' : 'Create a goal'}</h2><button className="av-round-button" onClick={() => setModal(null)}>×</button></header><div className="av-sheet-body">{modal === 'save' ? <><label className="av-field">Amount (₦)<input type="number" min="1" inputMode="numeric" value={amount || ''} onChange={e => setAmount(Number(e.target.value))} /></label><p>Tap a note to add it to your amount</p><div className="av-note-chips">{[5, 10, 20, 50, 100, 200, 500, 1000].map(n => <button key={n} onClick={() => setAmount(v => v + n)}>{money(n)}</button>)}</div><label className="av-field">Vault<select value={boxId} onChange={e => setBoxId(e.target.value)}>{boxes.map(b => <option value={b.id} key={b.id}>{b.name}</option>)}</select></label><label className="av-field">Goal (optional)<select value={goalId} onChange={e => setGoalId(e.target.value)}><option value="">No goal</option>{goals.map(g => <option value={g.id} key={g.id}>{g.name}</option>)}</select></label><label className="av-field">Note<input value={note} onChange={e => setNote(e.target.value)} /></label></> : <><label className="av-field">Goal name<input value={goalName} onChange={e => setGoalName(e.target.value)} /></label><label className="av-field">Target amount (₦)<input type="number" min="1" value={target || ''} onChange={e => setTarget(Number(e.target.value))} /></label></>}</div><footer><button className="av-primary" disabled={loading} onClick={modal === 'save' ? addSavings : addGoal}>{loading ? 'Saving…' : modal === 'save' ? 'Add to savings' : 'Create goal'}</button><p>{modal === 'save' ? 'This records cash already placed in your physical box.' : 'Your goal is private to your account.'}</p></footer></section></>}</div>;
}
