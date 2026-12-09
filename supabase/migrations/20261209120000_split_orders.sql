-- Large orders that leave the factory in several trucks are split into separate orders, one per
-- truck load: ORDER 010 -> ORDER 010-A, ORDER 010-B, ... Each part is a normal order (own status,
-- factory steps, logistics). The original stays on record with status 'split' and is left out of
-- lists, counts and pipeline value, so nothing is counted twice.

ALTER TABLE public.orders
  ADD COLUMN parent_order_id UUID REFERENCES public.orders(id);

CREATE INDEX orders_parent_order_id_idx ON public.orders (parent_order_id) WHERE parent_order_id IS NOT NULL;

ALTER TABLE public.orders DROP CONSTRAINT orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'production', 'ready', 'dispatched', 'cancelled', 'split'));

-- Parts are numbered after their original: "<parent number>-A", "-B", ... (split_order locks the
-- parent row, so two splits can't hand out the same letter).
CREATE OR REPLACE FUNCTION public.assign_order_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_number TEXT;
  sibling_count INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.parent_order_id IS NULL THEN
      NEW.order_number := public.format_order_number(nextval('public.order_number_seq'));
    ELSE
      SELECT order_number INTO parent_number FROM public.orders WHERE id = NEW.parent_order_id;
      SELECT count(*) INTO sibling_count FROM public.orders WHERE parent_order_id = NEW.parent_order_id;
      IF sibling_count >= 26 THEN
        RAISE EXCEPTION 'An order can be split into at most 26 parts';
      END IF;
      NEW.order_number := parent_number || '-' || chr(65 + sibling_count);
    END IF;
  ELSE
    NEW.order_number := OLD.order_number;
  END IF;
  RETURN NEW;
END;
$$;

-- p_parts: [{ "quantity": 12000, "order_value": 3960.00, "selling_price": 3960.00,
--             "bag_lines": [...] }, ...]  — money shares are worked out by the app (src/lib/split.js).
-- Every other field is copied from the original. SECURITY INVOKER: the caller's own RLS applies
-- (owner-only inserts/updates), on top of the explicit owner check.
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
  IF parent.status NOT IN ('pending', 'production', 'ready') THEN
    RAISE EXCEPTION 'Only pending, in-production or ready orders can be split (% is %)', parent.order_number, parent.status;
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

    INSERT INTO public.audit_trail (order_id, action, old_status, new_status, changed_by, notes)
    VALUES (child.id, 'Order Created', NULL, child.status, 'split', 'Split from ' || parent.order_number);

    RETURN NEXT child;
  END LOOP;

  UPDATE public.orders SET status = 'split', updated_at = now() WHERE id = parent.id;
  INSERT INTO public.audit_trail (order_id, action, old_status, new_status, changed_by, notes)
  VALUES (parent.id, 'Split', parent.status, 'split', 'split', 'Split into ' || array_to_string(part_numbers, ', '));
END;
$$;

REVOKE ALL ON FUNCTION public.split_order(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.split_order(UUID, JSONB) TO authenticated;
