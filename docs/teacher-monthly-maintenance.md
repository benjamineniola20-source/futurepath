# Teacher monthly maintenance

## Monthly fee workflow
- Admin configures the monthly fee, enables or disables payment submissions, and sets the grace-period value.
- Approved teachers see the fee and the bank-transfer destination configured by the platform admin.
- Teachers submit the transfer sender name and transaction reference.
- An admin independently verifies the transfer and approves or rejects the submission.
- Payment review is handled by a database transaction: approving a payment and extending the subscription by one calendar month succeed or fail together.
- Teachers can see their current subscription period and payment history.

## Storage cost controls
- Admin can set a combined per-teacher storage allowance. The initial default is 100 MiB, adjustable from 10 MiB to 2 GiB.
- The database checks the quota when approved teachers upload learning artifacts, course files, or teacher flyers.
- Existing file-size caps on individual storage buckets remain in force.
- The admin maintenance panel reports each approved teacher's stored file count and measured storage usage.
- Deleting a teacher-owned file reduces that teacher's measured usage. No automatic deletion is performed.

## Safe rollout defaults
- Monthly maintenance starts disabled and the monthly fee starts at NGN 0.
- The initial grace-period value is 7 days.
- When maintenance is enabled with a non-zero fee, newly approved teachers and existing teachers receive the configured onboarding grace period when the fee is first activated.\n- After a paid period and its grace period expire, new teacher file uploads are paused until an admin confirms renewal.\n- This upload pause does not disable teacher sign-in or remove existing courses, materials, or published content.
- Inactive subscriptions do not delete teacher accounts, course records, or existing files. Student access to already-published content remains unchanged.
- Payment-reference submission is not proof of payment; an administrator must confirm receipt independently.
- The monthly maintenance fee funds platform costs; the storage quota is the mechanism that directly limits file growth.
