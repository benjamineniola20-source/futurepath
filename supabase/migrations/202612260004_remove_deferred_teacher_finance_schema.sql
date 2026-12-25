-- Remove the unused payment and teacher finance schema from the free-launch project.
-- The six tables were checked and contained zero rows before this migration.
begin;
drop table if exists public.teacher_maintenance_fee_charges restrict;
drop table if exists public.teacher_wallet_ledger restrict;
drop table if exists public.teacher_withdrawal_requests restrict;
drop table if exists public.finance_payments restrict;
drop table if exists public.teacher_payout_accounts restrict;
drop table if exists public.teacher_wallet_accounts restrict;
delete from public.platform_settings where setting_key = 'finance_settings';
commit;
