export type PaymentRequest = {
  courseId: number;
  studentId: number;
  amount: number;
  currency: string;
  description: string;
};

export type PaymentReceipt = {
  provider: string;
  reference: string;
  amount: number;
  currency: string;
  paidAt: string;
};

export interface PaymentProvider {
  readonly id: string;
  readonly label: string;
  pay(request: PaymentRequest): Promise<PaymentReceipt>;
}

export class SandboxPaymentProvider implements PaymentProvider {
  readonly id = 'sandbox';
  readonly label = 'Sandbox payment';

  async pay(request: PaymentRequest): Promise<PaymentReceipt> {
    await new Promise((resolve) => setTimeout(resolve, 400));

    return {
      provider: this.id,
      reference: `SBX-${request.courseId}-${Date.now()}`,
      amount: request.amount,
      currency: request.currency,
      paidAt: new Date().toISOString(),
    };
  }
}

export const paymentProvider: PaymentProvider = new SandboxPaymentProvider();

export const COURSE_FEE_PER_CREDIT = 500;
export const COURSE_FEE_CURRENCY = 'ETB';

export const courseFee = (creditHours: number): number =>
  creditHours * COURSE_FEE_PER_CREDIT;
