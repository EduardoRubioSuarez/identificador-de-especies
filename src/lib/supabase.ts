import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** `null` mientras no haya proyecto configurado: la aplicación sigue funcionando en local. */
export const supabase = url && anonKey ? createClient(url, anonKey) : null
