// Payment provider interface (docs/PAYMENTS.md §2). Keep every Whish-specific detail in whish.ts.
export type ProviderStatus = 'pending' | 'succeeded' | 'failed' | 'expired';

export interface PaymentProvider {
  name: 'whish' | 'mock';
  /** Create a hosted payment and return where to send the user. */
  createPayment(input: {
    paymentId: string; // our payments.id
    externalNo: number; // payments.external_no — numeric merchant reference (Whish needs an integer)
    amountUsd: string; // "360.00"
    description: string; // "ClientTalentLink deposit CH-2481"
    successUrl: string; // deep link back into the app
    failureUrl: string;
    callbackUrl: string; // our payments-webhook URL
  }): Promise<{ redirectUrl: string; providerRef: string }>;
  /** Ask the provider for the real status (webhook + reconcile job). */
  getStatus(providerRef: string): Promise<ProviderStatus>;
  /** Validate an incoming callback (signature/secret) and extract the reference. */
  parseCallback(req: Request): Promise<{ providerRef: string } | null>;
}

export async function getProvider(): Promise<PaymentProvider> {
  const name = Deno.env.get('PAYMENT_PROVIDER') ?? 'mock';
  if (name === 'whish') return (await import('./whish.ts')).whish;
  throw new Error('PAYMENT_PROVIDER is mock: mock payments are settled in-app via mock_pay(), not through edge functions.');
}
