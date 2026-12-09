-- One order can be packed in several kinds of bag (e.g. 29 jumbo bags x 800 kg plus 7 jumbo bags
-- filled with 25 kg bags), so the single bag_count/bag_type pair becomes a list of lines:
--   [{ "count": 29, "type": "Jumbo bag", "kg_per_bag": 800 }, ...]   (kg_per_bag may be null)
-- bag_count/bag_type are kept (not dropped) so nothing is lost; the app stops writing them.
ALTER TABLE public.orders
  ADD COLUMN bag_lines JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(bag_lines) = 'array');

UPDATE public.orders
  SET bag_lines = jsonb_build_array(jsonb_build_object(
    'count', bag_count,
    'type', bag_type,
    'kg_per_bag', NULL
  ))
  WHERE bag_count IS NOT NULL OR bag_type IS NOT NULL;
