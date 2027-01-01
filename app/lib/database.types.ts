export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row extends Record<string, unknown>> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

type IdRow = { id: string; created_at: string; updated_at?: string };
type PublishedRecord = IdRow & {
  slug: string;
  title: string;
  summary?: string;
  description?: string;
  body?: string;
  category?: string;
  status: string;
  featured: boolean;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<IdRow & { display_name: string | null }>;
      admin_roles: Table<IdRow & { user_id: string; role: string; created_by: string | null }>;
      cms_pages: Table<PublishedRecord & { description: string; published_at: string | null; created_by: string | null; updated_by: string | null }>;
      cms_sections: Table<IdRow & { page_id: string; position: number; section_type: string; heading: string | null; body: string; media_asset_id: string | null; created_by: string | null; updated_by: string | null }>;
      media_assets: Table<IdRow & { storage_path: string; alt_text: string; decorative: boolean; mime_type: string; caption: string; consent_record_id: string | null; published: boolean; uploaded_by: string | null; archived_at: string | null; archived_by: string | null; width: number | null; height: number | null; byte_size: number | null; optimized_byte_size: number | null; derivatives: Json }>;
      programs: Table<PublishedRecord & { summary: string; description: string; category: string; availability: string; created_by: string | null; updated_by: string | null }>;
      program_enrollments: Table<IdRow & { program_id: string | null; full_name: string; email: string; notes: string; status: string; reviewed_by: string | null; reviewed_at: string | null }>;
      events: Table<PublishedRecord & { description: string; starts_at: string | null; ends_at: string | null; timezone: string; capacity: number | null; created_by: string | null; updated_by: string | null }>;
      event_registrations: Table<IdRow & { event_id: string; full_name: string; email: string; status: string }>;
      stories: Table<PublishedRecord & { summary: string; body: string; consent_record_id: string | null; consent_required: boolean; published_at: string | null; created_by: string | null; updated_by: string | null }>;
      resources: Table<PublishedRecord & { summary: string; body: string; created_by: string | null; updated_by: string | null }>;
      volunteer_profiles: Table<IdRow & { name: string; role: string; image_url: string | null; media_asset_id: string | null; sort_order: number; consent_confirmed: boolean; published: boolean; created_by: string | null; updated_by: string | null }>;
      donors: Table<IdRow & { email: string; full_name: string | null }>;
      donations: Table<IdRow & { donor_id: string; reference: string; amount_kobo: number; currency: string; status: string; public_anonymous: boolean; provider: string; paid_at: string | null; frequency: string; plan_id: string | null; channel: string | null; reconciled_at: string | null; subscription_id: string | null }>;
      donation_ledger: Table<IdRow & { donation_id: string; entry_type: string; amount_kobo: number; provider_reference: string; idempotency_key: string }>;
      donation_plans: Table<IdRow & { name: string; amount_kobo: number; currency: string; interval: string; provider_plan_code: string | null; enabled: boolean }>;
      donation_tiers: Table<IdRow & { label: string; amount_kobo: number; currency: string; position: number; enabled: boolean; updated_by: string | null }>;
      donor_subscriptions: Table<IdRow & { donor_id: string; plan_id: string | null; provider_subscription_code: string; status: string; next_payment_at: string | null; cancelled_at: string | null; public_anonymous: boolean; email_token: string | null }>;
      volunteer_applications: Table<IdRow & { full_name: string; email: string; message: string; status: string }>;
      inquiries: Table<IdRow & { name: string; email: string; message: string; category: string; status: string }>;
      consent_records: Table<IdRow & { subject_type: string; subject_id: string | null; consent_type: string; email: string | null; granted: boolean; guardian_confirmed: boolean; source: string; recorded_at: string; withdrawn_at: string | null; withdrawn_reason: string | null }>;
      webhook_events: Table<IdRow & { provider: string; payload_hash: string; event_type: string; provider_reference: string; received_at: string }>;
      email_jobs: Table<IdRow & { donation_id: string | null; entity_type: string | null; entity_id: string | null; recipient: string | null; payload: Json; job_type: string; idempotency_key: string; status: string; attempts: number; max_attempts: number; last_error: string | null; sent_at: string | null }>;
      audit_logs: Table<{ id: string; actor_id: string | null; action: string; table_name: string; record_id: string | null; created_at: string; details: Json }>;
      cms_site_sections: Table<IdRow & { route: string; section_key: string; section_type: string; position: number; content: Json; updated_by: string | null }>;
      cms_published_sections: Table<{ section_id: string; route: string; section_key: string; section_type: string; position: number; content: Json; published_by: string | null; published_at: string }>;
      cms_section_snapshots: Table<IdRow & { section_id: string; content: Json; position: number; reason: string; created_by: string | null }>;
      email_templates: Table<IdRow & { template_key: string; subject: string; body: string; enabled: boolean; created_by: string | null; updated_by: string | null }>;
      site_settings: Table<IdRow & { setting_key: string; value: Json; status: string; created_by: string | null; updated_by: string | null }>;
      newsletter_subscribers: Table<IdRow & { email: string; status: string; consent: boolean; consent_at: string | null; subscribed_at: string; unsubscribed_at: string | null; unsubscribe_token: string; source: string }>;
      newsletter_campaigns: Table<IdRow & { subject: string; body: string; signature: string; recipient_mode: string; recipient_count: number; sent_count: number; failed_count: number; status: string; sent_by: string | null }>;
      codebase_error_incidents: Table<IdRow & { route: string; message: string; digest: string | null; source: string; stack: string | null; occurrence_count: number; first_seen_at: string; last_seen_at: string; resolved_at: string | null; resolved_by: string | null }>;
    };
    Views: Record<string, never>;
    Functions: {
      has_c21_role: { Args: { allowed_roles: string[] }; Returns: boolean };
      record_public_form: { Args: { p_kind: string; p_name: string; p_email: string; p_message: string; p_program_slug?: string | null; p_event_slug?: string | null }; Returns: string };
      prepare_donation_intent: { Args: { p_reference: string; p_amount_minor: number; p_currency: string; p_email: string; p_full_name: string | null; p_is_anonymous: boolean; p_frequency: string; p_plan_id: string | null; p_channel: string }; Returns: string };
      confirm_donation: { Args: { p_reference: string; p_amount_minor: number; p_currency: string; p_email: string; p_payload_hash: string; p_channel: string | null; p_subscription_code: string | null; p_provider_plan_code: string | null }; Returns: string };
      record_subscription_event: { Args: { p_payload_hash: string; p_event_type: string; p_subscription_code: string; p_email: string; p_provider_plan_code: string | null; p_status: string; p_next_payment_at?: string | null; p_email_token?: string | null }; Returns: boolean };
      get_published_media: { Args: { p_media_ids: string[] }; Returns: { id: string; storage_path: string; alt_text: string; decorative: boolean; caption: string }[] };
      get_published_media_variants: { Args: { p_media_ids: string[] }; Returns: { id: string; storage_path: string; mime_type: string; alt_text: string; decorative: boolean; caption: string; width: number | null; height: number | null; derivatives: Json }[] };
      claim_email_job: { Args: { p_job_id: string }; Returns: { id: string; job_type: string; recipient: string; payload: Json }[] };
      finish_email_job: { Args: { p_job_id: string; p_sent: boolean; p_error?: string | null }; Returns: boolean };
      claim_donation_receipt: { Args: { p_reference: string }; Returns: { job_id: string; email: string; amount_kobo: number }[] };
      publish_cms_section: { Args: { p_section_id: string }; Returns: undefined };
      unpublish_cms_section: { Args: { p_section_id: string }; Returns: undefined };
      rollback_cms_section: { Args: { p_snapshot_id: string }; Returns: string };
      record_media_publication_consent: { Args: { p_media_id: string; p_subject_name: string; p_purpose: string; p_publish: boolean }; Returns: string };
      record_admin_audit: { Args: { p_action: string; p_table_name: string; p_record_id: string | null; p_details?: Json }; Returns: string };
      finalize_subscription_cancellation: { Args: { p_subscription_id: string; p_actor_id: string; p_actor_kind: string }; Returns: { changed: boolean; job_enqueued: boolean }[] };
      media_object_is_published: { Args: { object_name: string }; Returns: boolean };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
