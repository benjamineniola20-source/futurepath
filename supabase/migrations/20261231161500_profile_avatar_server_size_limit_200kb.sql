-- Enforce the same 200 KB cap at Storage, not only in the browser.
update storage.buckets set file_size_limit=204800 where id='profile-avatars';
