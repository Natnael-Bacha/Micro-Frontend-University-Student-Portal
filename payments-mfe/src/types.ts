export type PaymentStatus = 'pending' | 'completed' | 'failed';
export type Currency = 'ETB' | 'USD';

export type Payment = {
  id: number;
  student_id: number;
  course_id: number | null;
  course_code: string | null;
  course_title: string | null;
  semester: string | null;
  description: string;
  amount: number;
  currency: Currency;
  provider: string;
  reference: string;
  status: PaymentStatus;
  checkout_url: string | null;
  paid_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export type PaymentSummary = {
  total_paid: number;
  currency: Currency;
  totals_by_currency: Record<string, number>;
  payment_count: number;
  pending_count: number;
  total_records: number;
  provider: string;
  provider_label: string;
};

export type Course = {
  id: number;
  code: string;
  title: string;
  credit_hours: number;
  semester: string;
};

export type Enrollment = {
  id: number;
  course_id: number;
  student_id: number;
  course: Course;
};

export type PaymentForm = {
  course_id: string;
  course_code: string;
  course_title: string;
  semester: string;
  description: string;
  amount: string;
  currency: Currency;
};
