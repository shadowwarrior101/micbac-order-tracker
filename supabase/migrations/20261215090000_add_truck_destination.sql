-- City the loaded truck drives to from the factory (usually a port or a warehouse). Separate from
-- destination_country, which is where the goods are finally shipped. Shown to the factory and on
-- the shared order card.
ALTER TABLE public.orders ADD COLUMN truck_destination TEXT;
