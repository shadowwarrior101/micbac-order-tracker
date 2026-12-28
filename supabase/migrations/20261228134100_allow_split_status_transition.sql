-- split_order() marks the original as 'split', but the status rule never listed that step, so every
-- split was rejected with "Invalid order status transition". Allow it from the same states
-- split_order() accepts. The factory still can't do it: its RLS policy has no 'split' status.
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
    (OLD.status = 'production' AND NEW.status = 'ready') OR
    (OLD.status = 'ready' AND NEW.status = 'dispatched') OR
    (OLD.status <> 'cancelled' AND NEW.status = 'cancelled') OR
    (OLD.status IN ('pending', 'production', 'ready') AND NEW.status = 'split')
  ) THEN
    RAISE EXCEPTION 'Invalid order status transition: % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END;
$$;
