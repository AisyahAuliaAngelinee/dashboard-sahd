import 'server-only';
import {createClient} from '@supabase/supabase-js';
/** Session-less public client for anon-granted RPCs; never reads or refreshes the visitor's portal cookies. */
export function anonClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 return url&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;
}
