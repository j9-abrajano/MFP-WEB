-- Track spoiled milk packs per SBFP SDO contract (entered in SBFP Monitoring, reported in SDO Masterlist).
ALTER TABLE public.sbfp_data
  ADD COLUMN IF NOT EXISTS spoilage_packs INTEGER NOT NULL DEFAULT 0;
