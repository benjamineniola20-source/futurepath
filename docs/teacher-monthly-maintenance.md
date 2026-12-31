# Teacher monthly maintenance

ScholarStep now has an admin-configurable monthly maintenance foundation.

## Workflow
- Admin configures the monthly fee, enables or disables requests, and sets a grace-period value.
- Approved teachers can view the configured fee and bank transfer instructions.
- Teachers submit the sender name and transfer reference.
- An admin verifies the transaction independently and approves or rejects it.
- Approval extends the subscription by one calendar month.

## Safety and current rollout state
- The fee defaults to NGN 0 and maintenance is disabled by default.
- Teacher content and account history are not deleted when a subscription is inactive.
- The grace-period setting is stored for the next enforcement phase; automatic expiry restrictions are intentionally not enabled yet.
- Payment-reference submission is not proof of payment.
- Storage quotas and usage monitoring are a separate cost-control task; the maintenance fee does not itself reduce storage consumption.
