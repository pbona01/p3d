import React, { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import './AplundVaultApp.css';
import { supabase } from '../lib/supabase';
import { ConnectedVaultApp } from './ConnectedVaultApp';
import {
  ArrowDownLeft, ArrowUpRight, Bell, ChevronRight, CircleHelp, History,
  Home, LockKeyhole, Menu, MoreHorizontal, Plus, QrCode, Settings,
  ShieldCheck, Target, UserRound, WalletCards, X
} from 'lucide-react';

type Vault = { id: string; name: string; amount: number; capacity: number; tone: string; last: string };
type Goal = { id: string; name: string; icon: string; saved: number; target: number; due: string };
type Entry = { id: string; amount: number; vault: string; goal: string; date: string; note: string };

const loadLocal = <T,>(key: string, fallback: T): T => {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; }
  catch { return fallback; }
};

const formatNaira = (amount: number) => new Intl.NumberFormat('en-NG', {
  style: 'currency', currency: 'NGN', maximumFractionDigits: 0,
}).format(amount);

const ratio = (value: number, total: number) => Math.min(100, Math.round((value / total) * 100));

const seedVaults: Vault[] = [
  { id: 'main', name: 'My Main Vault', amount: 385000, capacity: 1500000, tone: 'forest', last: '₦10,000 today' },
  { id: 'travel', name: 'Travel Vault', amount: 100000, capacity: 500000, tone: 'copper', last: '₦5,000 today' },
  { id: 'business', name: 'Business Vault', amount: 0, capacity: 5000000, tone: 'slate', last: 'Ready for your first record' },
];

const seedGoals: Goal[] = [
  { id: 'macbook', name: 'MacBook Pro', icon: '💻', saved: 485000, target: 1200000, due: '18 Dec 2026' },
  { id: 'emergency', name: 'Emergency Fund', icon: '🛡️', saved: 200000, target: 500000, due: '30 Mar 2027' },
  { id: 'trip', name: 'December Trip', icon: '✈️', saved: 100000, target: 350000, due: '08 Dec 2026' },
];

const seedEntries: Entry[] = [
  { id: '1', amount: 10000, vault: 'My Main Vault', goal: 'MacBook Pro', date: 'Today · 10:32 AM', note: 'Weekend top-up' },
  { id: '2', amount: 5000, vault: 'Travel Vault', goal: 'December Trip', date: 'Today · 8:14 AM', note: 'Daily saving' },
  { id: '3', amount: 20000, vault: 'My Main Vault', goal: 'MacBook Pro', date: 'Yesterday · 6:40 PM', note: 'Project freelance cash' },
  { id: '4', amount: 15000, vault: 'Business Vault', goal: 'Emergency Fund', date: '28 Sep · 2:12 PM', note: 'Cash reserve' },
];

const navigation = [
  { end: true, to: '/vault/app', label: 'Home', icon: Home },
  { to: '/vault/app/vaults', label: 'Vaults', icon: WalletCards },
  { to: '/vault/app/goals', label: 'Goals', icon: Target },
  { to: '/vault/app/profile', label: 'Profile', icon: UserRound },
];

function Brand() {
  return <Link to="/vault/app" className="av-brand" aria-label="Aplund Vault home"><span>V</span><b>Aplund <em>Vault</em></b></Link>;
}

function Progress({ value }: { value: number }) {
  return <div className="av-progress"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: value / 100 }} transition={{ duration: .75, ease: 'easeOut' }} /></div>;
}

function VaultCard({ vault }: { vault: Vault; key?: React.Key }) {
  const used = ratio(vault.amount, vault.capacity);
  return <Link to={`/vault/app/vaults/${vault.id}`} className={`av-vault-card ${vault.tone}`}>
    <div className="av-vault-card-top"><span className="av-mini-safe"><LockKeyhole /></span><small>APLUND VAULT</small><ArrowUpRight /></div>
    <h3>{vault.name}</h3><strong>{formatNaira(vault.amount)}</strong><p>of {formatNaira(vault.capacity)} capacity</p>
    <Progress value={used} />
    <footer><b>{used}% full</b><span>{vault.last}</span></footer>
  </Link>;
}

function EntryRow({ entry }: { entry: Entry; key?: React.Key }) {
  return <div className="av-entry-row"><span className="av-entry-icon"><ArrowDownLeft /></span><div><b>{entry.note}</b><small>{entry.vault} · {entry.date}</small></div><strong>+{formatNaira(entry.amount)}</strong></div>;
}

function Dashboard({ vaults, goals, entries, onAdd, onGoal }: { vaults: Vault[]; goals: Goal[]; entries: Entry[]; onAdd: () => void; onGoal: () => void }) {
  const total = vaults.reduce((sum, vault) => sum + vault.amount, 0);
  const goal = goals[0];
  return <section className="av-page av-dashboard">
    <div className="av-greeting"><div><span>YOUR PHYSICAL SAVINGS · LOCAL PREVIEW</span><h1>My savings</h1></div><Link className="av-round-button" to="/vault/app/profile" aria-label="Profile"><UserRound /></Link></div>
    <article className="av-balance-hero">
      <div><span className="av-kicker">TOTAL RECORDED SAVINGS <ShieldCheck /></span><strong>{formatNaira(total)}</strong><p>Preview records saved on this device</p></div>
      <div className="av-safe-art" aria-hidden="true"><div><LockKeyhole /><i /><i /><i /></div><span className="av-spark one" /><span className="av-spark two" /></div>
      <footer><div><span>{goal.name}</span><b>{formatNaira(goal.saved)} of {formatNaira(goal.target)}</b></div><Progress value={ratio(goal.saved, goal.target)} /><b>{ratio(goal.saved, goal.target)}%</b></footer>
    </article>
    <div className="av-actions">
      <button onClick={onAdd}><span><Plus /></span>Add savings</button>
      <button onClick={onGoal}><span><Target /></span>Create goal</button>
      <Link to="/vault/app/connect"><span><QrCode /></span>Connect box</Link>
      <Link to="/vault/app/activity"><span><History /></span>History</Link>
    </div>
    <div className="av-grid av-main-grid">
      <article className="av-card av-focus-goal"><div className="av-card-heading"><div><span className="av-kicker">CURRENT GOAL</span><h2>{goal.name}</h2></div><Link to="/vault/app/goals">View goal</Link></div><div className="av-goal-readout"><div className="av-ring" style={{ '--value': `${ratio(goal.saved, goal.target) * 3.6}deg` } as CSSProperties}><b>{ratio(goal.saved, goal.target)}%</b></div><div><strong>{formatNaira(goal.saved)}</strong><span>of {formatNaira(goal.target)}</span><b>{formatNaira(Math.max(0, goal.target - goal.saved))} remaining</b></div></div><div className="av-pace"><Target /><div><span>YOUR TARGET</span><b>{formatNaira(goal.target)}</b></div><small>{goal.due}</small></div></article>
      <article className="av-card av-streak"><span className="av-streak-fire">✦</span><div><span>YOUR SAVINGS STREAK</span><strong>8 days</strong></div><small>Personal best: 14</small><div className="av-week">{['M','T','W','T','F','S','S'].map((day, index) => <span key={`${day}${index}`} className={index < 6 ? 'done' : ''}><b>{day}</b><i>{index < 6 ? '✓' : '·'}</i></span>)}</div><p>You’re building momentum. Save tomorrow to keep it going.</p></article>
    </div>
    <div className="av-section-title"><div><span className="av-kicker">PHYSICAL VAULTS</span><h2>My Vaults</h2></div><Link to="/vault/app/vaults">See all</Link></div>
    <div className="av-vault-strip">{vaults.map(vault => <VaultCard vault={vault} key={vault.id} />)}</div>
    <div className="av-grid av-bottom-grid"><article className="av-card av-chart-card"><div className="av-card-heading"><div><span className="av-kicker">THIS MONTH</span><h2>₦75,000 recorded</h2></div><b className="av-positive">+18%</b></div><div className="av-chart-bars">{[42, 58, 45, 76, 62, 92].map((height, index) => <i key={index} style={{ height: `${height}%` }}><span /></i>)}</div><div className="av-chart-months"><span>May</span><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span></div></article><article className="av-card"><div className="av-card-heading"><div><span className="av-kicker">LATEST RECORDS</span><h2>Recent activity</h2></div><Link to="/vault/app/activity">View all</Link></div>{entries.slice(0, 3).map(entry => <EntryRow entry={entry} key={entry.id} />)}</article></div>
  </section>;
}

function Vaults({ vaults }: { vaults: Vault[] }) {
  const total = vaults.reduce((sum, vault) => sum + vault.amount, 0);
  return <section className="av-page"><div className="av-page-heading"><div><span className="av-kicker">YOUR PHYSICAL SAVINGS</span><h1>My Vaults</h1></div><Link className="av-primary av-small" to="/vault/app/connect"><Plus /> <span>Connect Vault</span></Link></div><article className="av-summary"><div><span>TOTAL RECORDED</span><strong>{formatNaira(total)}</strong><small>Across {vaults.length} physical Vaults</small></div><div className="av-summary-safe"><LockKeyhole /></div></article><div className="av-vault-grid">{vaults.map(vault => <VaultCard vault={vault} key={vault.id} />)}</div><div className="av-info"><ShieldCheck /><div><b>Your cash stays with you</b><span>Vault records cash you add to your physical Aplund box. It never moves or holds your money.</span></div></div></section>;
}

function VaultDetail({ vault, onAdd, onRename }: { vault: Vault; onAdd: () => void; onRename: (id: string) => void }) {
  const used = ratio(vault.amount, vault.capacity);
  return <section className="av-page av-detail-page"><Link className="av-back" to="/vault/app/vaults">← All Vaults</Link><article className={`av-detail-hero ${vault.tone}`}><div><span className="av-kicker">LOCAL VAULT PREVIEW</span><h1>{vault.name}</h1><p>Vault reference: {vault.id}</p><div className="av-detail-actions"><button className="av-primary" onClick={onAdd}><Plus /> Add savings</button><button className="av-quiet-button" onClick={() => onRename(vault.id)}>Rename</button></div></div><div className="av-fill-safe"><i style={{ height: `${Math.max(used, 10)}%` }} /><LockKeyhole /></div></article><div className="av-detail-stats"><div><span>AMOUNT RECORDED</span><b>{formatNaira(vault.amount)}</b></div><div><span>PHYSICAL CAPACITY</span><b>{formatNaira(vault.capacity)}</b></div><div><span>CAPACITY USED</span><b>{used}%</b></div></div><div className="av-grid av-bottom-grid"><article className="av-card av-chart-card"><div className="av-card-heading"><div><span className="av-kicker">SAVINGS GROWTH</span><h2>Build it one record at a time</h2></div></div><div className="av-chart-bars">{[24, 35, 53, 67, 76, used].map((height, index) => <i key={index} style={{ height: `${Math.max(height, 8)}%` }}><span /></i>)}</div><div className="av-chart-months"><span>May</span><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Today</span></div></article><article className="av-card av-detail-list"><span className="av-kicker">VAULT DETAILS</span><div><span>Vault reference</span><b>{vault.id}</b></div><div><span>Type</span><b>Local preview</b></div><div><span>Capacity</span><b>{formatNaira(vault.capacity)}</b></div></article></div></section>;
}

function Goals({ goals, onCreate }: { goals: Goal[]; onCreate: () => void }) {
  return <section className="av-page"><div className="av-page-heading"><div><span className="av-kicker">YOUR SAVINGS PLAN</span><h1>Your Goals</h1></div><button className="av-primary av-small" onClick={onCreate}><Plus /> New goal</button></div><div className="av-goal-summary"><div><span>ACTIVE GOALS</span><b>{goals.length}</b></div><div><span>TOTAL REMAINING</span><b>{formatNaira(goals.reduce((sum, goal) => sum + goal.target - goal.saved, 0))}</b></div><div><span>CLOSEST GOAL</span><b>{goals[0].name}</b></div></div><div className="av-goal-grid">{goals.map(goal => <article className="av-goal-card" key={goal.id}><div><span>{goal.icon}</span><i>{ratio(goal.saved, goal.target) >= 40 ? 'ON TRACK' : 'BUILDING'}</i></div><h2>{goal.name}</h2><strong>{formatNaira(goal.saved)}</strong><small>of {formatNaira(goal.target)}</small><Progress value={ratio(goal.saved, goal.target)} /><footer><b>{ratio(goal.saved, goal.target)}%</b><span>{formatNaira(goal.target - goal.saved)} left</span></footer><p>◷ {goal.due}</p></article>)}</div></section>;
}

function Activity({ entries }: { entries: Entry[] }) {
  const [filter, setFilter] = useState('All');
  const visible = entries.filter(entry => filter === 'All' || /today|just now/i.test(entry.date));
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  const exportCsv = () => { const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`; const csv = [['Date', 'Vault', 'Goal', 'Amount (NGN)', 'Note'], ...entries.map(entry => [entry.date, entry.vault, entry.goal, entry.amount, entry.note])].map(row => row.map(escape).join(',')).join('\r\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = 'aplund-vault-preview-activity.csv'; link.click(); URL.revokeObjectURL(url); };
  return <section className="av-page"><div className="av-page-heading"><div><span className="av-kicker">LOCAL PREVIEW RECORDS</span><h1>Savings History</h1></div><button className="av-quiet-button" onClick={exportCsv}>Export CSV</button></div><div className="av-history-summary"><div><span>TOTAL RECORDED IN ACTIVITY</span><strong>{formatNaira(total)}</strong></div><div><span>RECORDS</span><b>{entries.length}</b></div><div><span>AVERAGE RECORD</span><b>{formatNaira(entries.length ? Math.round(total / entries.length) : 0)}</b></div></div><div className="av-filter-row">{['All', 'Today'].map(label => <button className={filter === label ? 'active' : ''} key={label} onClick={() => setFilter(label)}>{label}</button>)}</div><article className="av-card av-activity-list"><span className="av-kicker">RECENT ACTIVITY</span>{visible.length ? visible.map(entry => <EntryRow entry={entry} key={entry.id} />) : <p>No records in this period.</p>}</article></section>;
}

function Profile() {
  return <section className="av-page av-profile"><div className="av-page-heading"><div><span className="av-kicker">LOCAL PREVIEW</span><h1>Profile</h1></div></div><article className="av-profile-hero"><span>V</span><div><h2>Your Vault preview</h2><p>Records are saved on this device only.</p><i>Sign-in and account settings are coming with Supabase.</i></div></article><article className="av-card av-settings-list"><Link to="/contact"><span><CircleHelp /></span><div><b>Help & Support</b><small>Contact Aplund</small></div><ChevronRight /></Link></article><Link className="av-back-to-aplund" to="/">← Return to Aplund Atelier</Link></section>;
}

function ConnectBox() {
  const navigate = useNavigate();
  return <section className="av-connect"><header><button onClick={() => navigate(-1)} aria-label="Back"><X /></button><Brand /><Link to="/">Aplund</Link></header><div className="av-connect-copy"><span className="av-scan-icon"><QrCode /></span><span className="av-kicker">PHYSICAL BOX CONNECTION</span><h1>QR setup is coming</h1><p>Unique QR labels and box registration need the admin inventory and Supabase connection. This preview cannot verify a physical box yet.</p><Link className="av-primary av-light" to="/vault/app/vaults">View preview Vaults</Link></div></section>;
}

function AddSavings({ open, onClose, vaults, goals, onRecord }: { open: boolean; onClose: () => void; vaults: Vault[]; goals: Goal[]; onRecord: (amount: number, vault: string, goal: string) => void }) {
  const [amount, setAmount] = useState(10000); const [vault, setVault] = useState(vaults[0].name); const [goal, setGoal] = useState(goals[0].name); const [done, setDone] = useState(false);
  const notes = [5, 10, 20, 50, 100, 200, 500, 1000];
  const close = () => { setDone(false); onClose(); };
  return <AnimatePresence>{open && <><motion.button className="av-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-label="Close add savings" onClick={close} /><motion.section className="av-sheet" initial={{ y: '105%' }} animate={{ y: 0 }} exit={{ y: '105%' }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}>{done ? <div className="av-success"><span>✓</span><i className="av-kicker">SAVINGS RECORDED</i><h2>{formatNaira(amount)} added</h2><p>Your {goal} goal is moving forward. Keep that rhythm going.</p><Progress value={41} /><button className="av-primary" onClick={close}>Done</button></div> : <><header><div><span className="av-kicker">RECORD PHYSICAL SAVINGS</span><h2>How much did you save?</h2></div><button className="av-round-button" onClick={close} aria-label="Close"><X /></button></header><div className="av-sheet-body"><label className="av-money-input"><b>₦</b><input inputMode="numeric" value={amount} onChange={event => setAmount(Number(event.target.value.replace(/\D/g, '')))} /></label><p>Tap a note to add it to your total</p><div className="av-note-chips">{notes.map(note => <button key={note} onClick={() => setAmount(current => current + note)}>₦{note.toLocaleString('en-NG')}</button>)}</div><div className="av-sheet-fields"><label>Choose Vault<select value={vault} onChange={event => setVault(event.target.value)}>{vaults.map(item => <option key={item.id}>{item.name}</option>)}</select></label><label>Choose Goal<select value={goal} onChange={event => setGoal(event.target.value)}>{goals.map(item => <option key={item.id}>{item.name}</option>)}</select></label><label>Note <input placeholder="What inspired this saving?" /></label></div></div><footer><button className="av-primary" disabled={!amount} onClick={() => { onRecord(amount, vault, goal); setDone(true); }}>Add to savings</button><p><ShieldCheck /> This records cash already placed in your physical Vault.</p></footer></>}</motion.section></>}</AnimatePresence>;
}

function GoalComposer({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (goal: Goal) => void }) {
  const [name, setName] = useState('New goal'); const [target, setTarget] = useState(250000); const [date, setDate] = useState('30 Jun 2027');
  return <AnimatePresence>{open && <><motion.button className="av-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-label="Close new goal" onClick={onClose} /><motion.section className="av-sheet av-goal-sheet" initial={{ y: '105%' }} animate={{ y: 0 }} exit={{ y: '105%' }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}><header><div><span className="av-kicker">NEW SAVINGS GOAL</span><h2>Make it feel real</h2></div><button className="av-round-button" onClick={onClose} aria-label="Close"><X /></button></header><div className="av-sheet-body"><div className="av-goal-icons">{['💻', '✈️', '🏠', '🎓', '🛡️', '💍'].map(icon => <button key={icon} onClick={() => setName(icon === '💻' ? 'New laptop' : icon === '✈️' ? 'Travel fund' : icon === '🏠' ? 'Rent fund' : icon === '🎓' ? 'School fees' : icon === '🛡️' ? 'Emergency fund' : 'Wedding fund')}>{icon}</button>)}</div><div className="av-sheet-fields"><label>Goal name<input value={name} onChange={event => setName(event.target.value)} /></label><label>Target amount<input inputMode="numeric" value={target} onChange={event => setTarget(Number(event.target.value.replace(/\D/g, '')))} /></label><label>Target date<input value={date} onChange={event => setDate(event.target.value)} /></label></div></div><footer><button className="av-primary" disabled={!name.trim() || !target} onClick={() => { onCreate({ id: `${Date.now()}`, name: name.trim(), icon: '✦', saved: 0, target, due: date }); onClose(); }}>Create goal</button><p><Target /> You can change your pace anytime.</p></footer></motion.section></>}</AnimatePresence>;
}

function PreviewVaultApp() {
  const location = useLocation(); const [vaults, setVaults] = useState(() => loadLocal('aplund_vault_preview_vaults', seedVaults)); const [goals, setGoals] = useState(() => loadLocal('aplund_vault_preview_goals', seedGoals)); const [entries, setEntries] = useState(() => loadLocal('aplund_vault_preview_entries', seedEntries)); const [showAdd, setShowAdd] = useState(false); const [showGoal, setShowGoal] = useState(false); const path = location.pathname.replace('/vault/app', '') || '/';
  useEffect(() => { localStorage.setItem('aplund_vault_preview_vaults', JSON.stringify(vaults)); }, [vaults]);
  useEffect(() => { localStorage.setItem('aplund_vault_preview_goals', JSON.stringify(goals)); }, [goals]);
  useEffect(() => { localStorage.setItem('aplund_vault_preview_entries', JSON.stringify(entries)); }, [entries]);
  const renameVault = (id: string) => { const item = vaults.find(vault => vault.id === id); if (!item) return; const name = window.prompt('Rename Vault', item.name)?.trim(); if (!name || name === item.name) return; setVaults(items => items.map(vault => vault.id === id ? { ...vault, name } : vault)); setEntries(items => items.map(entry => entry.vault === item.name ? { ...entry, vault: name } : entry)); };
  const recordSavings = (amount: number, vaultName: string, goalName: string) => { setVaults(items => items.map(item => item.name === vaultName ? { ...item, amount: item.amount + amount, last: `${formatNaira(amount)} just now` } : item)); setGoals(items => items.map(item => item.name === goalName ? { ...item, saved: item.saved + amount } : item)); setEntries(items => [{ id: `${Date.now()}`, amount, vault: vaultName, goal: goalName, date: 'Just now', note: 'Savings added' }, ...items]); };
  const createGoal = (goal: Goal) => setGoals(items => [goal, ...items]);
  const selectedVault = vaults.find(item => item.id === path.split('/').pop()) || vaults[0];
  const content = path === '/vaults' ? <Vaults vaults={vaults} /> : path === '/goals' ? <Goals goals={goals} onCreate={() => setShowGoal(true)} /> : path === '/activity' ? <Activity entries={entries} /> : path === '/profile' ? <Profile /> : path === '/connect' ? <ConnectBox /> : path.startsWith('/vaults/') ? <VaultDetail vault={selectedVault} onAdd={() => setShowAdd(true)} onRename={renameVault} /> : <Dashboard vaults={vaults} goals={goals} entries={entries} onAdd={() => setShowAdd(true)} onGoal={() => setShowGoal(true)} />;
  if (path === '/connect') return content;
  return <div className="aplund-vault"><aside className="av-sidebar"><Brand /><nav>{navigation.map(item => { const Icon = item.icon; return <NavLink end={item.end} key={item.to} to={item.to}><Icon /><span>{item.label}</span></NavLink>; })}</nav><div className="av-sidebar-user"><span>AB</span><div><b>Aisha Bello</b><small>Aplund Vault</small></div><MoreHorizontal /></div></aside><header className="av-mobile-top"><Brand /><Link to="/" aria-label="Back to Aplund">Aplund</Link></header><main><AnimatePresence mode="wait"><motion.div className="av-route" key={path} initial={{ opacity: 0, y: 12, filter: 'blur(5px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -7, filter: 'blur(3px)' }} transition={{ duration: .3, ease: 'easeOut' }}>{content}</motion.div></AnimatePresence></main><nav className="av-mobile-nav">{navigation.slice(0, 2).map(item => { const Icon = item.icon; return <NavLink end={item.end} key={item.to} to={item.to}><Icon /><span>{item.label}</span></NavLink>; })}<button onClick={() => setShowAdd(true)} aria-label="Add savings"><Plus /></button>{navigation.slice(2).map(item => { const Icon = item.icon; return <NavLink key={item.to} to={item.to}><Icon /><span>{item.label}</span></NavLink>; })}</nav><AddSavings open={showAdd} onClose={() => setShowAdd(false)} vaults={vaults} goals={goals} onRecord={recordSavings} /><GoalComposer open={showGoal} onClose={() => setShowGoal(false)} onCreate={createGoal} /></div>;
}

export function AplundVaultApp() {
  return supabase ? <ConnectedVaultApp /> : <PreviewVaultApp />;
}
