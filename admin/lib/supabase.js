import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

const SUPABASE_URL = 'https://sevwmqmzawqldbnoyeng.supabase.co';
const SUPABASE_KEY = 'sb_publishable_GYYPD8WhHH8K-CwCmSwtvA_AXjINfCp';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// A Supabase reply's data, or its error thrown.
export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}
