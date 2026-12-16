-- Supabase PostgreSQL schema v2 for InstaCash

CREATE TABLE IF NOT EXISTS public.platform_config (
    id integer PRIMARY KEY DEFAULT 1,
    site_open boolean NOT NULL DEFAULT true,
    work_hours text NOT NULL DEFAULT 'من 8 صباحا إلى 12 ليلا',
    vodafone_wallet text NOT NULL DEFAULT '01068571314',
    etisalat_wallet text NOT NULL DEFAULT '01068571314',
    orange_wallet text NOT NULL DEFAULT '01068571314',
    instapay_ipa text NOT NULL DEFAULT 'ahmedsamy286@instapay',
    whatsapp_number text NOT NULL DEFAULT '201068571314',
    per_mille_cash_to_insta integer NOT NULL DEFAULT 20,
    per_mille_insta_to_cash integer NOT NULL DEFAULT 20,
    min_amount numeric(12,2) NOT NULL DEFAULT 1000,
    max_amount numeric(12,2) NOT NULL DEFAULT 60000,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.wallet_pools (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider text NOT NULL CHECK (provider IN ('vodafone', 'etisalat', 'orange', 'instapay')),
    account_value text NOT NULL,
    daily_limit numeric(12,2) NOT NULL DEFAULT 60000,
    used_today numeric(12,2) NOT NULL DEFAULT 0,
    reset_date date NOT NULL DEFAULT (CURRENT_DATE AT TIME ZONE 'Africa/Cairo'),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.wallet_pools (provider, account_value, daily_limit, used_today, is_active)
SELECT v.provider, v.account_value, 60000, 0, true
FROM (VALUES
    ('vodafone', '01068571314'),
    ('etisalat', '01068571314'),
    ('orange', '01068571314'),
    ('instapay', 'ahmedsamy286@instapay')
) AS v(provider, account_value)
WHERE NOT EXISTS (SELECT 1 FROM public.wallet_pools);

CREATE TABLE IF NOT EXISTS public.exchange_orders (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_code text UNIQUE NOT NULL,
    direction text NOT NULL,
    wallet_provider text NOT NULL,
    send_method text NOT NULL,
    receive_method text NOT NULL,
    send_amount numeric(12,2) NOT NULL,
    receive_amount numeric(12,2) NOT NULL,
    target_account text NOT NULL,
    sender_account text NOT NULL,
    receiver_account text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    admin_note text,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_pools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "deny_anon_config" ON public.platform_config
    FOR ALL TO anon USING (false) WITH CHECK (false);

CREATE POLICY "deny_anon_wallets" ON public.wallet_pools
    FOR ALL TO anon USING (false) WITH CHECK (false);

CREATE POLICY "deny_anon_orders" ON public.exchange_orders
    FOR ALL TO anon USING (false) WITH CHECK (false);

-- Atomic RPC function: selects an active receiving account with enough daily limit,
-- resets daily usage automatically on a new Cairo day, increments used_today atomically,
-- and inserts the exchange order in one transaction.
CREATE OR REPLACE FUNCTION public.create_exchange_order_atomic(
    p_direction text,
    p_wallet_provider text,
    p_send_method text,
    p_receive_method text,
    p_receive_amount numeric,
    p_sender_account text,
    p_receiver_account text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.platform_config%ROWTYPE;
    v_pool public.wallet_pools%ROWTYPE;
    v_pool_provider text;
    v_per_mille integer;
    v_send_amount numeric(12,2);
    v_order_code text;
    v_today date := (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Cairo')::date;
    v_order public.exchange_orders%ROWTYPE;
BEGIN
    SELECT * INTO v_cfg FROM public.platform_config WHERE id = 1;
    IF NOT FOUND OR NOT v_cfg.site_open THEN
        RAISE EXCEPTION 'SERVICE_CLOSED: الخدمة متوقفة حالياً';
    END IF;

    IF p_receive_amount < v_cfg.min_amount OR p_receive_amount > v_cfg.max_amount THEN
        RAISE EXCEPTION 'AMOUNT_OUT_OF_RANGE: المبلغ خارج الحدود المسموحة';
    END IF;

    IF p_direction = 'instapay_to_cash' THEN
        v_per_mille := v_cfg.per_mille_insta_to_cash;
        v_pool_provider := 'instapay';
    ELSE
        v_per_mille := v_cfg.per_mille_cash_to_insta;
        v_pool_provider := p_wallet_provider;
    END IF;

    v_send_amount := CEIL(p_receive_amount * (1 + (v_per_mille::numeric / 1000)));

    -- Reset daily usage if a new Cairo date has started
    UPDATE public.wallet_pools
    SET used_today = 0, reset_date = v_today
    WHERE provider = v_pool_provider AND reset_date < v_today;

    -- Lock and pick the most-available active wallet/account that fits send_amount
    SELECT * INTO v_pool
    FROM public.wallet_pools
    WHERE provider = v_pool_provider
      AND is_active = true
      AND (daily_limit - used_today) >= v_send_amount
    ORDER BY (daily_limit - used_today) DESC, id ASC
    FOR UPDATE SKIP LOCKED
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'WALLET_LIMIT_REACHED: لا توجد محفظة أو حساب متاح بالحد المطلوب حالياً';
    END IF;

    UPDATE public.wallet_pools
    SET used_today = used_today + v_send_amount
    WHERE id = v_pool.id;

    v_order_code := 'IC-' || floor(100000 + random() * 900000)::int::text;

    INSERT INTO public.exchange_orders (
        order_code,
        direction,
        wallet_provider,
        send_method,
        receive_method,
        send_amount,
        receive_amount,
        target_account,
        sender_account,
        receiver_account,
        status
    )
    VALUES (
        v_order_code,
        p_direction,
        p_wallet_provider,
        p_send_method,
        p_receive_method,
        v_send_amount,
        p_receive_amount,
        v_pool.account_value,
        p_sender_account,
        p_receiver_account,
        'pending'
    )
    RETURNING * INTO v_order;

    RETURN jsonb_build_object(
        'order', to_jsonb(v_order),
        'remaining_daily_limit', (v_pool.daily_limit - (v_pool.used_today + v_send_amount))
    );
END;
$$;
