-- Surgery (radiology bucket) attachments accept the same formats as the other reports: PNG, JPG/JPEG, WebP, PDF and DOCX.
update storage.buckets
set allowed_mime_types = array['image/png','image/jpeg','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']
where id = 'radiology';
