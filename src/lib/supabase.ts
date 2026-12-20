/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

// These are public browser credentials. Database access is enforced by RLS.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://vufyyfnityeysecbmgfr.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_rkCGj9-3rVSHlj-e-w4yfw_lftYbLWY';

export const supabase = url && key ? createClient(url, key) : null;
