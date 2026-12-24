-- Allows the grouped "bank" payment option (bank transfer / USSD / bank / QR) on pending one-time donations.
-- Idempotent: rewrites the existing prepare_donation_intent definition in place, keeping its owner, security definer and grants.
do $patch$
declare
  v_def text;
begin
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'prepare_donation_intent';
  if v_def is null then
    raise exception 'public.prepare_donation_intent is missing; apply 202612240001_fix_prepare_donation_intent_rpc.sql first';
  end if;
  if v_def like '%''google_pay'', ''bank'')%' then return; end if;
  execute replace(v_def, '''google_pay'')', '''google_pay'', ''bank'')');
end
$patch$;

notify pgrst, 'reload schema';
