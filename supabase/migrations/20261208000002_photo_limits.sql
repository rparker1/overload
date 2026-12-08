-- Progress photos are shrunk to JPEG on the phone before upload; the bucket refuses anything else or anything over 2 MB.
update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'] where id = 'progress-photos';
