-- Label stickers + a "Labels Applied" step.
-- Pipeline: pending -> production -> labelled -> ready -> dispatched. Every order takes the new
-- step. Release together with the matching site build: the old factory page goes production ->
-- ready, which this rejects.

ALTER TABLE public.orders DROP CONSTRAINT orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'production', 'labelled', 'ready', 'dispatched', 'cancelled', 'split'));

CREATE OR REPLACE FUNCTION public.validate_order_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF NOT (
    (OLD.status = 'pending' AND NEW.status = 'production') OR
    (OLD.status = 'production' AND NEW.status = 'labelled') OR
    (OLD.status = 'labelled' AND NEW.status = 'ready') OR
    (OLD.status = 'ready' AND NEW.status = 'dispatched') OR
    (OLD.status <> 'cancelled' AND NEW.status = 'cancelled') OR
    (OLD.status IN ('pending', 'production', 'labelled', 'ready') AND NEW.status = 'split')
  ) THEN
    RAISE EXCEPTION 'Invalid order status transition: % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

-- Factory (anon) policies: same as before plus the new status.
DROP POLICY "factory_select_active_orders" ON public.orders;
CREATE POLICY "factory_select_active_orders" ON public.orders
  FOR SELECT TO anon USING (status IN ('pending', 'production', 'labelled', 'ready', 'dispatched'));

DROP POLICY "factory_update_active_orders" ON public.orders;
CREATE POLICY "factory_update_active_orders" ON public.orders
  FOR UPDATE TO anon
  USING (status IN ('pending', 'production', 'labelled', 'ready'))
  WITH CHECK (status IN ('production', 'labelled', 'ready', 'dispatched'));

DROP POLICY "factory_insert_audit_trail" ON public.audit_trail;
CREATE POLICY "factory_insert_audit_trail" ON public.audit_trail
  FOR INSERT TO anon
  WITH CHECK (
    (action = 'Started Production' AND old_status = 'pending' AND new_status = 'production')
    OR (action = 'Labels Ready' AND old_status = 'production' AND new_status = 'labelled')
    OR (action = 'Marked Ready' AND old_status = 'labelled' AND new_status = 'ready')
    OR (action = 'Dispatched' AND old_status = 'ready' AND new_status = 'dispatched')
  );

-- New attachment type. The existing anon policies hide only POs, so the factory sees labels.
ALTER TABLE public.order_documents DROP CONSTRAINT order_documents_doc_type_check;
ALTER TABLE public.order_documents ADD CONSTRAINT order_documents_doc_type_check
  CHECK (doc_type IN ('label', 'po', 'sales_contract', 'other'));

-- Parts of a split order point at the same label files as the original, so a file can now belong
-- to several orders (the app deletes the file only with its last row).
ALTER TABLE public.order_documents DROP CONSTRAINT order_documents_storage_path_key;
ALTER TABLE public.order_documents ADD CONSTRAINT order_documents_storage_path_order_id_key
  UNIQUE (storage_path, order_id);

-- Same as 20261209120000 plus: 'labelled' orders can be split, and parts get the original's labels.
CREATE OR REPLACE FUNCTION public.split_order(p_order_id UUID, p_parts JSONB)
RETURNS SETOF public.orders
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  parent public.orders;
  child public.orders;
  part JSONB;
  parts_total BIGINT;
  part_numbers TEXT[] := '{}';
BEGIN
  -- COALESCE: is_owner() is NULL (not false) when there is no session or no profile row.
  IF NOT COALESCE(public.is_owner(), false) THEN
    RAISE EXCEPTION 'Only an owner can split an order' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO parent FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF parent.parent_order_id IS NOT NULL THEN
    RAISE EXCEPTION '% is already a part of a split order', parent.order_number;
  END IF;
  IF parent.status NOT IN ('pending', 'production', 'labelled', 'ready') THEN
    RAISE EXCEPTION 'Only orders that have not been dispatched can be split (% is %)', parent.order_number, parent.status;
  END IF;
  IF jsonb_typeof(p_parts) <> 'array' OR jsonb_array_length(p_parts) NOT BETWEEN 2 AND 26 THEN
    RAISE EXCEPTION 'Split into between 2 and 26 parts';
  END IF;

  SELECT sum((p->>'quantity')::BIGINT) INTO parts_total FROM jsonb_array_elements(p_parts) AS p;
  IF parts_total IS DISTINCT FROM parent.quantity THEN
    RAISE EXCEPTION 'Parts add up to % kg but % is % kg', parts_total, parent.order_number, parent.quantity;
  END IF;

  FOR part IN SELECT value FROM jsonb_array_elements(p_parts) WITH ORDINALITY ORDER BY ordinality LOOP
    -- Start from the original row and override only what differs per part.
    child := jsonb_populate_record(parent, jsonb_build_object(
      'id', gen_random_uuid(),
      'parent_order_id', parent.id,
      'quantity', (part->>'quantity')::INTEGER,
      'order_value', part->'order_value',
      'selling_price', part->'selling_price',
      'bag_lines', COALESCE(part->'bag_lines', '[]'::JSONB),
      'created_at', now(),
      'updated_at', now()
    ));
    INSERT INTO public.orders SELECT child.* RETURNING * INTO child;
    part_numbers := part_numbers || child.order_number;

    INSERT INTO public.order_documents (order_id, doc_type, file_name, storage_path)
    SELECT child.id, d.doc_type, d.file_name, d.storage_path
    FROM public.order_documents d
    WHERE d.order_id = parent.id AND d.doc_type = 'label';

    INSERT INTO public.audit_trail (order_id, action, old_status, new_status, changed_by, notes)
    VALUES (child.id, 'Order Created', NULL, child.status, 'split', 'Split from ' || parent.order_number);

    RETURN NEXT child;
  END LOOP;

  UPDATE public.orders SET status = 'split', updated_at = now() WHERE id = parent.id;
  INSERT INTO public.audit_trail (order_id, action, old_status, new_status, changed_by, notes)
  VALUES (parent.id, 'Split', parent.status, 'split', 'split', 'Split into ' || array_to_string(part_numbers, ', '));
END;
$$;
