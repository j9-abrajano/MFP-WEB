-- Track spoiled milk packs per DSWD / LDS / LGU / Others procurement contract
-- (entered in Monitoring Procurement Status table, reported in Program Masterlist).
ALTER TABLE public.mfp_program_procurement
  ADD COLUMN IF NOT EXISTS spoilage_packs INTEGER NOT NULL DEFAULT 0;
