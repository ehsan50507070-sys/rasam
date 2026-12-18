/**
 * Backend-ready Payment Gateway Adapter contract for Cultural Vow financial support.
 * Zero API keys, merchant IDs, or payment tokens are stored in frontend code.
 * In the Chabokan backend phase, swap `OfflineStubPaymentAdapter` for an HTTP
 * adapter calling server-side routes (e.g. POST /api/payments/initiate & /verify).
 */

export interface InitiateDonationInput {
  /** Positive integer amount in Tomans */
  amountToman: number;
  donorName?: string;
  contactInfo?: string;
  intentionNote?: string;
  callbackHashRoute?: string;
}

export interface InitiateDonationResult {
  ok: boolean;
  status: 'redirect_ready' | 'offline_unavailable' | 'invalid_input';
  authority?: string;
  redirectUrl?: string;
  errorCode?: 'INVALID_AMOUNT' | 'GATEWAY_NOT_CONNECTED';
  messageKey: string;
}

export interface VerifyDonationInput {
  authority: string;
  amountToman: number;
}

export interface VerifyDonationResult {
  ok: boolean;
  status: 'verified' | 'offline_unavailable' | 'invalid_input';
  referenceId?: string;
  errorCode?: 'INVALID_AUTHORITY' | 'GATEWAY_NOT_CONNECTED';
  messageKey: string;
}

export interface PaymentGatewayAdapter {
  readonly gatewayName: string;
  readonly isOnlineEnabled: boolean;
  initiateDonation(input: InitiateDonationInput): Promise<InitiateDonationResult>;
  verifyDonation(input: VerifyDonationInput): Promise<VerifyDonationResult>;
}

export const MIN_DONATION_AMOUNT_TOMAN = 1000;
export const MAX_DONATION_AMOUNT_TOMAN = 1_000_000_000;

export class OfflineStubPaymentAdapter implements PaymentGatewayAdapter {
  public readonly gatewayName = 'offline_stub';
  public readonly isOnlineEnabled = false;

  public async initiateDonation(
    input: InitiateDonationInput,
  ): Promise<InitiateDonationResult> {
    if (
      !Number.isFinite(input.amountToman) ||
      !Number.isInteger(input.amountToman) ||
      input.amountToman < MIN_DONATION_AMOUNT_TOMAN ||
      input.amountToman > MAX_DONATION_AMOUNT_TOMAN
    ) {
      return {
        ok: false,
        status: 'invalid_input',
        errorCode: 'INVALID_AMOUNT',
        messageKey: 'culturalVow.finance.error.invalidAmount',
      };
    }

    return {
      ok: false,
      status: 'offline_unavailable',
      errorCode: 'GATEWAY_NOT_CONNECTED',
      messageKey: 'culturalVow.finance.onlineUnavailableNotice',
    };
  }

  public async verifyDonation(
    input: VerifyDonationInput,
  ): Promise<VerifyDonationResult> {
    if (
      typeof input.authority !== 'string' ||
      input.authority.trim().length < 4 ||
      !Number.isFinite(input.amountToman) ||
      input.amountToman < MIN_DONATION_AMOUNT_TOMAN
    ) {
      return {
        ok: false,
        status: 'invalid_input',
        errorCode: 'INVALID_AUTHORITY',
        messageKey: 'culturalVow.finance.error.invalidTrackingCode',
      };
    }

    return {
      ok: false,
      status: 'offline_unavailable',
      errorCode: 'GATEWAY_NOT_CONNECTED',
      messageKey: 'culturalVow.finance.onlineUnavailableNotice',
    };
  }
}
