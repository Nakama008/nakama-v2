import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://exnallhaomqazrgfldfk.supabase.co'
const supabaseAnonKey = 'sb_publishable_teJaECl1itTXSSnDu6b3YA_khFyEzAB'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)