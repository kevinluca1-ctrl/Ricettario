// The Supabase client (docs/SUPABASE.md). The address and the publishable key are public
// by design; every call that costs money (AI reading) also needs a signed-in user.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Where the sign-in link brings the user back to; also listed in the Supabase dashboard. */
export const AUTH_REDIRECT = 'ricettario://auth/callback';

let client: SupabaseClient | null | undefined;

/** The shared client, or null when the app was built without a project (tests, forks). */
export function getSupabase(
  url = process.env.EXPO_PUBLIC_SUPABASE_URL,
  key = process.env.EXPO_PUBLIC_SUPABASE_KEY,
): SupabaseClient | null {
  if (client !== undefined) return client;
  client =
    url && key
      ? createClient(url, key, {
          auth: {
            storage: AsyncStorage,
            flowType: 'pkce',
            autoRefreshToken: true,
            persistSession: true,
            // The link is handled by app/auth/callback.tsx, not by reading the address bar.
            detectSessionInUrl: false,
          },
        })
      : null;
  return client;
}
