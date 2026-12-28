-- Cooperative Weekly Income Reporting & Admin/Center Income Tracker
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor or CLI.

-- 1. Safely extend public.profiles.role to allow 'cooperative'
DO $$
DECLARE
  v_role_type_oid OID;
  v_typtype CHAR;
  v_enum_name TEXT;
  v_constraint_rec RECORD;
  v_allowed_list TEXT := '''super_admin'', ''admin'', ''encoder'', ''viewer'', ''cooperative''';
BEGIN
  SELECT a.atttypid, t.typtype, format('%I.%I', n.nspname, t.typname)
    INTO v_role_type_oid, v_typtype, v_enum_name
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace cn ON cn.oid = c.relnamespace
  JOIN pg_type t ON t.oid = a.atttypid
  JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE cn.nspname = 'public'
    AND c.relname = 'profiles'
    AND a.attname = 'role'
    AND NOT a.attisdropped;

  IF v_typtype = 'e' THEN
    EXECUTE format('ALTER TYPE %s ADD VALUE IF NOT EXISTS %L', v_enum_name, 'cooperative');
  END IF;

  -- If profiles.role has CHECK constraint(s), update them to include 'cooperative'
  FOR v_constraint_rec IN
    SELECT con.conname, pg_get_constraintdef(con.oid) AS condef
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace cn ON cn.oid = c.relnamespace
    WHERE cn.nspname = 'public'
      AND c.relname = 'profiles'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%role%'
  LOOP
    IF v_constraint_rec.condef NOT ILIKE '%cooperative%' THEN
      EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_constraint_rec.conname);
      EXECUTE format(
        'ALTER TABLE public.profiles ADD CONSTRAINT %I CHECK (role::TEXT IN (%s))',
        v_constraint_rec.conname,
        v_allowed_list
      );
    END IF;
  END LOOP;
END $$;

-- 2. Add cooperative_id to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cooperative_id UUID REFERENCES public.cooperatives (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_cooperative_id
  ON public.profiles (cooperative_id);

-- 3. RLS helper for cooperative isolation (matches get_my_role / get_my_center pattern)
CREATE OR REPLACE FUNCTION public.get_my_cooperative_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT cooperative_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- 4. Create public.cooperative_weekly_income table
CREATE TABLE IF NOT EXISTS public.cooperative_weekly_income (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives (id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  year INTEGER NOT NULL,
  quarter SMALLINT NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  month SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
  week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 53),
  estimated_income NUMERIC(14, 2) NOT NULL CHECK (estimated_income >= 0),
  mfp_income NUMERIC(14, 2) CHECK (mfp_income IS NULL OR mfp_income >= 0),
  other_income NUMERIC(14, 2) CHECK (other_income IS NULL OR other_income >= 0),
  active_farmers INTEGER CHECK (active_farmers IS NULL OR active_farmers >= 0),
  milk_volume_liters NUMERIC(12, 2) CHECK (milk_volume_liters IS NULL OR milk_volume_liters >= 0),
  remarks TEXT,
  submitted_by UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cooperative_weekly_income_coop_week_unique UNIQUE (cooperative_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_coop_weekly_income_year_week
  ON public.cooperative_weekly_income (year, week_start DESC);

CREATE INDEX IF NOT EXISTS idx_coop_weekly_income_coop_week
  ON public.cooperative_weekly_income (cooperative_id, week_start DESC);

CREATE INDEX IF NOT EXISTS idx_coop_weekly_income_year_quarter
  ON public.cooperative_weekly_income (year, quarter);

CREATE INDEX IF NOT EXISTS idx_coop_weekly_income_year_month
  ON public.cooperative_weekly_income (year, month);

-- Ensure updated_at trigger helper exists and attach trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS coop_weekly_income_set_updated_at ON public.cooperative_weekly_income;
CREATE TRIGGER coop_weekly_income_set_updated_at
  BEFORE UPDATE ON public.cooperative_weekly_income
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

-- 5. Row Level Security on cooperative_weekly_income
-- Always cast p.role::TEXT to avoid Postgres 55P04 when enum value was just added.
ALTER TABLE public.cooperative_weekly_income ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS coop_weekly_income_select ON public.cooperative_weekly_income;
CREATE POLICY coop_weekly_income_select
  ON public.cooperative_weekly_income
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT IN ('super_admin', 'encoder')
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = cooperative_weekly_income.cooperative_id
          )
        )
    )
  );

DROP POLICY IF EXISTS coop_weekly_income_insert ON public.cooperative_weekly_income;
CREATE POLICY coop_weekly_income_insert
  ON public.cooperative_weekly_income
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT = 'super_admin'
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = cooperative_weekly_income.cooperative_id
          )
        )
    )
  );

DROP POLICY IF EXISTS coop_weekly_income_update ON public.cooperative_weekly_income;
CREATE POLICY coop_weekly_income_update
  ON public.cooperative_weekly_income
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT = 'super_admin'
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = cooperative_weekly_income.cooperative_id
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT = 'super_admin'
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = cooperative_weekly_income.cooperative_id
          )
        )
    )
  );

DROP POLICY IF EXISTS coop_weekly_income_delete ON public.cooperative_weekly_income;
CREATE POLICY coop_weekly_income_delete
  ON public.cooperative_weekly_income
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role::TEXT = 'super_admin'
    )
  );

-- 6. Ensure cooperative users can read their own row in public.cooperatives
-- (Additive only — does not drop any existing policies.)
ALTER TABLE public.cooperatives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cooperatives_select_own ON public.cooperatives;
CREATE POLICY cooperatives_select_own
  ON public.cooperatives
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT <> 'cooperative'
          OR id = public.get_my_cooperative_id()
        )
    )
  );
