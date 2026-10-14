import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { rpc, supabase } from '@/lib/supabase';

type Started = { payment_id: string; booking_id: string; amount: number; provider: 'mock' | 'whish' };

/**
 * Starts a deposit (quoteId) or balance (bookingId) payment. The server computes the
 * amount. Mock → in-app test page. Whish → hosted checkout in the browser, then
 * back to /payment-return which waits for the server to confirm (never trusts the redirect).
 */
export async function startPayment(args: { quoteId?: string; bookingId?: string }) {
  const started = await rpc<Started>('start_payment', { p_quote_id: args.quoteId ?? null, p_booking_id: args.bookingId ?? null });

  if (started.provider === 'mock') {
    router.push({ pathname: '/mock-pay/[paymentId]', params: { paymentId: started.payment_id } });
    return started;
  }

  const returnUrl = Linking.createURL('/payment-return', { queryParams: { paymentId: started.payment_id } });
  const { data, error } = await supabase.functions.invoke<{ redirectUrl: string }>('payments-create', {
    body: { paymentId: started.payment_id, returnUrl },
  });
  if (error || !data?.redirectUrl) throw error ?? new Error('PAYMENT_START_FAILED');
  await WebBrowser.openAuthSessionAsync(data.redirectUrl, returnUrl);
  router.replace({ pathname: '/payment-return', params: { paymentId: started.payment_id } });
  return started;
}
