import { useEffect, useState } from 'react';

import { getSupabase } from './supabaseClient';

/** The signed-in email, or null. `configured` is false when the app has no project. */
export function useAccount(): { configured: boolean; email: string | null; ready: boolean } {
  const client = getSupabase();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(!client);

  useEffect(() => {
    if (!client) return;
    let active = true;
    void client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setEmail(data.session?.user.email ?? null);
      setReady(true);
    });
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  return { configured: !!client, email, ready };
}
