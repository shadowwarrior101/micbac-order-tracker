-- The factory view (anon key, no login) may see an order's attachments except POs.
-- POs stay visible to logged-in users only (owner + ops).

-- Column grant: no created_by for anon. Only what the factory list needs.
GRANT SELECT (id, order_id, doc_type, file_name, storage_path, created_at) ON public.order_documents TO anon;

-- The EXISTS runs under anon's own orders RLS, so it only matches orders the factory can already see
-- (pending/production/ready/dispatched).
CREATE POLICY order_documents_select_anon_non_po ON public.order_documents
  FOR SELECT TO anon
  USING (doc_type <> 'po' AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id));

-- Signed URLs need SELECT on the object; tie it to a visible non-PO row so a guessed path doesn't work.
CREATE POLICY order_documents_bucket_read_anon_non_po ON storage.objects
  FOR SELECT TO anon
  USING (
    bucket_id = 'order-documents'
    AND EXISTS (SELECT 1 FROM public.order_documents d WHERE d.storage_path = storage.objects.name)
  );
