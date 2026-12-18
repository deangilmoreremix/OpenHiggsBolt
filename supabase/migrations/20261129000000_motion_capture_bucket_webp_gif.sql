-- Motion Director: the asset finder stores the site's own pictures in their original type, and many sites serve
-- WebP or GIF. The bucket only took JPEG, PNG and JSON, so one such picture failed the whole capture
-- ("mime type image/webp is not supported"). Accept both.
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','application/json']
where id = 'motion-capture';
