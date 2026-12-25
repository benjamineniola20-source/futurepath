-- Free-launch mode: no course charges, payment collection, payouts or maintenance fees.
begin;
update public.courses set price_ngn = 0 where price_ngn is distinct from 0;
alter table public.courses alter column price_ngn set default 0;
insert into public.platform_settings(setting_key,setting_value,updated_at)
values ('finance_settings', jsonb_build_object(
  'payments_enabled', false,
  'payouts_enabled', false,
  'maintenance_fee_enabled', false,
  'maintenance_fee_amount_kobo', 0,
  'platform_commission_percent', 0,
  'currency', 'NGN'
), now())
on conflict (setting_key) do update set
  setting_value = coalesce(public.platform_settings.setting_value,'{}'::jsonb) ||
    jsonb_build_object(
      'payments_enabled',false,
      'payouts_enabled',false,
      'maintenance_fee_enabled',false,
      'maintenance_fee_amount_kobo',0,
      'platform_commission_percent',0
    ),
  updated_at = now();
commit;
