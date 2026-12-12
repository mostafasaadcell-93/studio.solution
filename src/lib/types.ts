// Row types for the tables and RPCs the app reads. Mirrors supabase/migrations.
// Once linked to Supabase you can replace these with `npm run db:types`.

export type Role = 'client' | 'creative';
export type WorkMode = 'on_site' | 'remote';
export type UserStatus = 'active' | 'suspended' | 'banned' | 'deleted';

export type Profile = {
  id: string;
  role: Role;
  full_name: string;
  avatar_path: string | null;
  governorate_id: string | null;
  city_id: string | null;
  locale: 'en' | 'ar';
  is_admin: boolean;
  status: UserStatus;
  strikes: number;
  onboarded_at: string | null;
  created_at: string;
};

export type VerificationStatus = 'draft' | 'pending' | 'approved' | 'rejected';

export type CreativeProfile = {
  user_id: string;
  headline: string;
  bio: string;
  base_city_id: string | null;
  service_governorate_ids: string[];
  travels: boolean;
  years_experience: number | null;
  languages: string[];
  starting_price_usd: string | null;
  one_job_per_day: boolean;
  accepting_requests: boolean;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  rating_avg: string;
  rating_count: number;
  jobs_done: number;
  median_reply_minutes: number | null;
  verified_at: string | null;
  created_at: string;
};

export type Governorate = { id: string; name_en: string; name_ar: string; sort: number };
export type City = { id: string; governorate_id: string; name_en: string; name_ar: string; sort: number };
export type Category = {
  id: string;
  name_en: string;
  short_en: string;
  name_ar: string;
  short_ar: string;
  icon: string;
  work_mode: WorkMode;
  sort: number;
};
export type Specialty = { id: string; category_id: string; name_en: string; name_ar: string; sort: number };
export type PresetQuestion = { id: string; category_id: string; text_en: string; text_ar: string; sort: number };
export type NamedType = { id: string; name_en: string; name_ar: string; sort: number };

export type PortfolioItem = {
  id: string;
  creative_id: string;
  storage_path: string;
  caption: string;
  width: number | null;
  height: number | null;
  sort: number;
};

export type Package = {
  id: string;
  creative_id: string;
  category_id: string;
  title: string;
  description: string;
  price_usd: string;
  hours: number | null;
  deliverables: string[];
  is_active: boolean;
  sort: number;
};

export type RequestStatus = 'pending' | 'quoted' | 'booked' | 'declined' | 'expired' | 'cancelled' | 'date_unavailable';

export type QuoteRequest = {
  id: string;
  client_id: string;
  creative_id: string;
  category_id: string;
  work_mode: WorkMode;
  event_type_id: string | null;
  project_type_id: string | null;
  job_date: string;
  start_time: string | null;
  hours: number | null;
  governorate_id: string | null;
  city_id: string | null;
  deliverables: { quantity?: number; formats?: string[] } | null;
  package_id: string | null;
  budget_min_usd: string | null;
  budget_max_usd: string | null;
  question_ids: string[];
  status: RequestStatus;
  decline_reason: string | null;
  expires_at: string;
  created_at: string;
};

export type QuoteStatus = 'sent' | 'accepted' | 'declined' | 'expired' | 'withdrawn';

export type Quote = {
  id: string;
  request_id: string;
  creative_id: string;
  client_id: string;
  price_usd: string;
  commission_rate: string;
  question_answers: Record<string, boolean>;
  included_items: string[];
  delivery_days: number | null;
  note: string;
  valid_until: string;
  status: QuoteStatus;
  created_at: string;
};

export type BookingStatus =
  | 'awaiting_deposit'
  | 'confirmed'
  | 'paid_in_full'
  | 'awaiting_confirmation'
  | 'completed'
  | 'disputed'
  | 'resolved'
  | 'cancelled_by_client'
  | 'cancelled_by_creative'
  | 'cancelled_by_admin'
  | 'cancelled_unpaid_balance'
  | 'expired_unpaid_deposit';

export type Booking = {
  id: string;
  code: string;
  quote_id: string;
  request_id: string;
  client_id: string;
  creative_id: string;
  category_id: string;
  work_mode: WorkMode;
  event_type_id: string | null;
  project_type_id: string | null;
  job_date: string;
  start_time: string | null;
  hours: number | null;
  city_id: string | null;
  price_usd: string;
  deposit_usd: string;
  balance_usd: string;
  commission_rate: string;
  commission_usd: string;
  creative_share_usd: string;
  balance_due_date: string;
  status: BookingStatus;
  contact_unlocked_at: string | null;
  delivered_at: string | null;
  done_at: string | null;
  auto_confirm_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
};

export type BookingEvent = { id: number; booking_id: string; type: string; data: Record<string, unknown>; created_at: string };

export type Payment = {
  id: string;
  booking_id: string;
  kind: 'deposit' | 'balance';
  amount_usd: string;
  provider: 'mock' | 'whish';
  status: 'pending' | 'succeeded' | 'failed' | 'expired';
  created_at: string;
};

export type Message = {
  id: string;
  booking_id: string;
  sender_id: string | null;
  kind: 'text' | 'system' | 'image';
  body: string;
  attachment_path: string | null;
  system_key: string | null;
  params: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
};

export type Review = {
  id: string;
  booking_id: string;
  client_id: string;
  creative_id: string;
  rating: number;
  tags: string[];
  body: string;
  creative_reply: string | null;
  created_at: string;
};

export type Dispute = {
  id: string;
  booking_id: string;
  reason: 'no_show' | 'late' | 'not_as_agreed' | 'not_delivered' | 'other';
  description: string;
  creative_response: string | null;
  status: 'open' | 'resolved';
  client_refund_usd: string | null;
  admin_note: string | null;
  created_at: string;
};

export type AppNotification = {
  id: string;
  type: string;
  title_key: string;
  body_key: string;
  params: Record<string, string | number>;
  data: { route?: string };
  read_at: string | null;
  created_at: string;
};

export type SearchResult = {
  id: string;
  full_name: string;
  avatar_path: string | null;
  headline: string;
  category_id: string;
  category_ids: string[];
  base_city_id: string | null;
  travels: boolean;
  rating_avg: string;
  rating_count: number;
  jobs_done: number;
  median_reply_minutes: number | null;
  starting_price_usd: string | null;
  photos: string[];
  created_at: string;
  serves_area: boolean;
  total_count: number;
  /** Only from search_creatives_v2 (databases with specialties). */
  specialty_ids?: string[];
};

export type Wallet = {
  available: number;
  pending_payout: number;
  held: number;
  earned_this_month: number;
  whish_phone: string | null;
  min_payout: number;
};

export type PayoutRequest = {
  id: string;
  creative_id: string;
  amount_usd: string;
  whish_phone_e164: string;
  status: 'requested' | 'sent' | 'rejected';
  whish_reference: string | null;
  reject_reason: string | null;
  created_at: string;
  processed_at: string | null;
};
