-- The no-argument legacy RPC returns the entire published question bank, including answer keys.
-- ScholarStep now uses the parameterized selective-pack RPC. Keep the legacy function
-- available to service_role for maintenance, but remove direct student execution.
revoke execute on function public.get_offline_content() from authenticated;
