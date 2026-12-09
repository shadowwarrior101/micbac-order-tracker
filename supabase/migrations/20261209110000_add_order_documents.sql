-- PO / sales-contract attachments on an order. Unlike logistics-documents (public bucket), these
-- are commercial documents, so the bucket is PRIVATE: files are opened through short-lived
-- signed URLs, and only signed-in users can get one. Owner uploads and deletes; admin views only;
-- the unauthenticated factory route gets nothing.

CREATE TABLE public.order_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('po', 'sales_contract', 'other')),
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX order_documents_order_id_idx ON public.order_documents (order_id);

-- Grants spelled out exactly: new tables no longer get Data API grants automatically (Supabase,
-- from 2026-10-30), but this project's default privileges still hand out broad ones, so trim
-- them too. RLS would deny these anyway; this is a second layer.
REVOKE ALL ON public.order_documents FROM anon;
REVOKE ALL ON public.order_documents FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.order_documents TO authenticated;
GRANT ALL ON public.order_documents TO service_role;

ALTER TABLE public.order_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_documents_select_authenticated" ON public.order_documents
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "order_documents_insert_owner" ON public.order_documents
  FOR INSERT TO authenticated WITH CHECK (public.is_owner());

CREATE POLICY "order_documents_delete_owner" ON public.order_documents
  FOR DELETE TO authenticated USING (public.is_owner());

-- Same server-side stamping as orders.created_by, so uploads can't be attributed to someone else.
CREATE TRIGGER order_documents_stamp_created_by
  BEFORE INSERT ON public.order_documents
  FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();

INSERT INTO storage.buckets (id, name, public)
VALUES ('order-documents', 'order-documents', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "order_documents_bucket_read_authenticated" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'order-documents');

CREATE POLICY "order_documents_bucket_insert_owner" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'order-documents' AND public.is_owner());

CREATE POLICY "order_documents_bucket_delete_owner" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'order-documents' AND public.is_owner());
