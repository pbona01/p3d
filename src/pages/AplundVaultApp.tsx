import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { ConnectedVaultApp } from './ConnectedVaultApp';
import './AplundVaultApp.css';

export function AplundVaultApp() {
  if (supabase) return <ConnectedVaultApp />;
  return <div className="av-auth"><Link className="av-back" to="/vault">← The Vault</Link><div className="av-card"><span className="av-kicker">APLUND VAULT</span><h1>Vault is being prepared</h1><p>Account access is temporarily unavailable. Please return soon or contact Aplund for help.</p><Link className="av-primary" to="/contact">Contact Aplund</Link></div></div>;
}
