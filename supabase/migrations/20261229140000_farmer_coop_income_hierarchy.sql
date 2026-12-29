-- 3-Tier Farmer -> Cooperative -> Center / Super Admin MFP Income Hierarchy
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor or CLI.

-- 1. Safely extend public.profiles.role to allow 'farmer'
DO $$
DECLARE
  v_role_type_oid OID;
  v_typtype CHAR;
  v_enum_name TEXT;
  v_constraint_rec RECORD;
  v_allowed_list TEXT := '''super_admin'', ''admin'', ''encoder'', ''viewer'', ''cooperative'', ''farmer''';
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
    EXECUTE format('ALTER TYPE %s ADD VALUE IF NOT EXISTS %L', v_enum_name, 'farmer');
  END IF;

  -- If profiles.role has CHECK constraint(s), update them to include 'cooperative' and 'farmer'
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
    IF v_constraint_rec.condef NOT ILIKE '%farmer%' THEN
      EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_constraint_rec.conname);
      EXECUTE format(
        'ALTER TABLE public.profiles ADD CONSTRAINT %I CHECK (role::TEXT IN (%s))',
        v_constraint_rec.conname,
        v_allowed_list
      );
    END IF;
  END LOOP;
END $$;

-- 2. Ensure cooperative_id column and helper exist
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cooperative_id UUID REFERENCES public.cooperatives (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_cooperative_id
  ON public.profiles (cooperative_id);

CREATE OR REPLACE FUNCTION public.get_my_cooperative_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT cooperative_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- 3. Center-to-SDO participating cooperative resolver (matches NIZ/NHQ aliases)
-- Checks all 3 MFP operational tables: sbfp_data, mfp_program_procurement, mfp_data.
CREATE OR REPLACE FUNCTION public.get_center_participating_coop_ids(p_center TEXT)
RETURNS SETOF UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_norm TEXT := UPPER(BTRIM(COALESCE(p_center, '')));
  v_aliases TEXT[];
BEGIN
  IF v_norm = '' THEN
    RETURN;
  END IF;

  IF v_norm IN ('NIZ', 'NHQ', 'NHQGP (NIZ)', 'NHQGP') THEN
    v_aliases := ARRAY['NIZ', 'NHQ', 'NHQGP (NIZ)', 'NHQGP'];
  ELSE
    v_aliases := ARRAY[v_norm];
  END IF;

  RETURN QUERY
  SELECT DISTINCT src.supplier_id
  FROM (
    SELECT s.supplier_id
    FROM public.sbfp_data s
    WHERE s.supplier_id IS NOT NULL
      AND UPPER(BTRIM(COALESCE(s.center, ''))) = ANY (v_aliases)
    UNION
    SELECT p.supplier_id
    FROM public.mfp_program_procurement p
    WHERE p.supplier_id IS NOT NULL
      AND UPPER(BTRIM(COALESCE(p.center, ''))) = ANY (v_aliases)
    UNION
    SELECT m.supplier_id
    FROM public.mfp_data m
    WHERE m.supplier_id IS NOT NULL
      AND UPPER(BTRIM(COALESCE(m.center, ''))) = ANY (v_aliases)
  ) src
  WHERE src.supplier_id IS NOT NULL;
END;
$$;

-- 4. Ensure updated_at trigger function exists
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 5. Create public.coop_farmers (1 Cooperative -> Many Farmers)
CREATE TABLE IF NOT EXISTS public.coop_farmers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives (id) ON DELETE CASCADE,
  user_id UUID UNIQUE REFERENCES auth.users (id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  default_lactating_cows INTEGER NOT NULL DEFAULT 0 CHECK (default_lactating_cows >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coop_farmers_coop_active
  ON public.coop_farmers (cooperative_id, is_active);

CREATE INDEX IF NOT EXISTS idx_coop_farmers_user_id
  ON public.coop_farmers (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_coop_farmers_coop_name_unique
  ON public.coop_farmers (cooperative_id, LOWER(BTRIM(full_name)));

DROP TRIGGER IF EXISTS coop_farmers_set_updated_at ON public.coop_farmers;
CREATE TRIGGER coop_farmers_set_updated_at
  BEFORE UPDATE ON public.coop_farmers
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

-- 6. Create public.farmer_income_entries (weekly farmer input + coop monthly override)
CREATE TABLE IF NOT EXISTS public.farmer_income_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives (id) ON DELETE CASCADE,
  farmer_id UUID NOT NULL REFERENCES public.coop_farmers (id) ON DELETE CASCADE,
  entry_scope TEXT NOT NULL DEFAULT 'weekly' CHECK (entry_scope IN ('weekly', 'monthly_override')),
  week_start DATE,
  week_end DATE,
  year INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  quarter SMALLINT NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  month SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
  week_number SMALLINT CHECK (week_number IS NULL OR week_number BETWEEN 1 AND 53),
  lactating_cows INTEGER NOT NULL DEFAULT 0 CHECK (lactating_cows >= 0),
  milk_volume_liters NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (milk_volume_liters >= 0),
  price_per_liter NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price_per_liter >= 0),
  cost_feeds_forage NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cost_feeds_forage >= 0),
  cost_biologics NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cost_biologics >= 0),
  cost_labor NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cost_labor >= 0),
  cost_other NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cost_other >= 0),
  gross_income NUMERIC(14, 2) GENERATED ALWAYS AS (
    ROUND(milk_volume_liters * price_per_liter, 2)
  ) STORED,
  total_costs NUMERIC(14, 2) GENERATED ALWAYS AS (
    ROUND(cost_feeds_forage + cost_biologics + cost_labor + cost_other, 2)
  ) STORED,
  net_income NUMERIC(14, 2) GENERATED ALWAYS AS (
    ROUND(
      (milk_volume_liters * price_per_liter)
      - (cost_feeds_forage + cost_biologics + cost_labor + cost_other),
      2
    )
  ) STORED,
  remarks TEXT,
  submitted_by UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT farmer_income_entries_scope_dates_check CHECK (
    (entry_scope = 'weekly' AND week_start IS NOT NULL AND week_end IS NOT NULL)
    OR (entry_scope = 'monthly_override' AND week_start IS NULL AND week_end IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_farmer_income_weekly_unique
  ON public.farmer_income_entries (farmer_id, week_start)
  WHERE entry_scope = 'weekly';

CREATE UNIQUE INDEX IF NOT EXISTS idx_farmer_income_monthly_unique
  ON public.farmer_income_entries (farmer_id, year, month)
  WHERE entry_scope = 'monthly_override';

CREATE INDEX IF NOT EXISTS idx_farmer_income_coop_year_month
  ON public.farmer_income_entries (cooperative_id, year, month);

CREATE INDEX IF NOT EXISTS idx_farmer_income_year_week
  ON public.farmer_income_entries (year, week_start DESC);

CREATE INDEX IF NOT EXISTS idx_farmer_income_farmer_year_month
  ON public.farmer_income_entries (farmer_id, year, month);

DROP TRIGGER IF EXISTS farmer_income_entries_set_updated_at ON public.farmer_income_entries;
CREATE TRIGGER farmer_income_entries_set_updated_at
  BEFORE UPDATE ON public.farmer_income_entries
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

-- 7. Row Level Security for public.coop_farmers
ALTER TABLE public.coop_farmers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS coop_farmers_select ON public.coop_farmers;
CREATE POLICY coop_farmers_select
  ON public.coop_farmers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT = 'super_admin'
          OR (
            p.role::TEXT = 'encoder'
            AND coop_farmers.cooperative_id IN (
              SELECT public.get_center_participating_coop_ids(p.center)
            )
          )
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = coop_farmers.cooperative_id
          )
          OR (
            p.role::TEXT = 'farmer'
            AND coop_farmers.user_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS coop_farmers_insert ON public.coop_farmers;
CREATE POLICY coop_farmers_insert
  ON public.coop_farmers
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
            AND p.cooperative_id = coop_farmers.cooperative_id
          )
        )
    )
  );

DROP POLICY IF EXISTS coop_farmers_update ON public.coop_farmers;
CREATE POLICY coop_farmers_update
  ON public.coop_farmers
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
            AND p.cooperative_id = coop_farmers.cooperative_id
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
            AND p.cooperative_id = coop_farmers.cooperative_id
          )
        )
    )
  );

DROP POLICY IF EXISTS coop_farmers_delete ON public.coop_farmers;
CREATE POLICY coop_farmers_delete
  ON public.coop_farmers
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT = 'super_admin'
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = coop_farmers.cooperative_id
          )
        )
    )
  );

-- 8. Row Level Security for public.farmer_income_entries
ALTER TABLE public.farmer_income_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS farmer_income_entries_select ON public.farmer_income_entries;
CREATE POLICY farmer_income_entries_select
  ON public.farmer_income_entries
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT = 'super_admin'
          OR (
            p.role::TEXT = 'encoder'
            AND farmer_income_entries.cooperative_id IN (
              SELECT public.get_center_participating_coop_ids(p.center)
            )
          )
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = farmer_income_entries.cooperative_id
          )
          OR (
            p.role::TEXT = 'farmer'
            AND EXISTS (
              SELECT 1 FROM public.coop_farmers cf
              WHERE cf.id = farmer_income_entries.farmer_id
                AND cf.user_id = auth.uid()
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS farmer_income_entries_insert ON public.farmer_income_entries;
CREATE POLICY farmer_income_entries_insert
  ON public.farmer_income_entries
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
            AND p.cooperative_id = farmer_income_entries.cooperative_id
          )
          OR (
            p.role::TEXT = 'farmer'
            AND farmer_income_entries.entry_scope = 'weekly'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = farmer_income_entries.cooperative_id
            AND EXISTS (
              SELECT 1 FROM public.coop_farmers cf
              WHERE cf.id = farmer_income_entries.farmer_id
                AND cf.user_id = auth.uid()
                AND cf.cooperative_id = p.cooperative_id
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS farmer_income_entries_update ON public.farmer_income_entries;
CREATE POLICY farmer_income_entries_update
  ON public.farmer_income_entries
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
            AND p.cooperative_id = farmer_income_entries.cooperative_id
          )
          OR (
            p.role::TEXT = 'farmer'
            AND farmer_income_entries.entry_scope = 'weekly'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = farmer_income_entries.cooperative_id
            AND EXISTS (
              SELECT 1 FROM public.coop_farmers cf
              WHERE cf.id = farmer_income_entries.farmer_id
                AND cf.user_id = auth.uid()
                AND cf.cooperative_id = p.cooperative_id
            )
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
            AND p.cooperative_id = farmer_income_entries.cooperative_id
          )
          OR (
            p.role::TEXT = 'farmer'
            AND farmer_income_entries.entry_scope = 'weekly'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = farmer_income_entries.cooperative_id
            AND EXISTS (
              SELECT 1 FROM public.coop_farmers cf
              WHERE cf.id = farmer_income_entries.farmer_id
                AND cf.user_id = auth.uid()
                AND cf.cooperative_id = p.cooperative_id
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS farmer_income_entries_delete ON public.farmer_income_entries;
CREATE POLICY farmer_income_entries_delete
  ON public.farmer_income_entries
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role::TEXT = 'super_admin'
          OR (
            p.role::TEXT = 'cooperative'
            AND p.cooperative_id IS NOT NULL
            AND p.cooperative_id = farmer_income_entries.cooperative_id
          )
        )
    )
  );

-- 9. Allow both 'cooperative' and 'farmer' roles to read their own cooperative row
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
          p.role::TEXT NOT IN ('cooperative', 'farmer')
          OR id = public.get_my_cooperative_id()
        )
    )
  );
