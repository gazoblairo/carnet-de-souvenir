BEGIN;

CREATE TABLE IF NOT EXISTS public.call_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  subscription jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT call_push_endpoint_https CHECK (endpoint LIKE 'https://%'),
  CONSTRAINT call_push_subscription_shape CHECK (
    jsonb_typeof(subscription) = 'object'
    AND subscription->>'endpoint' = endpoint
    AND jsonb_typeof(subscription->'keys') = 'object'
    AND jsonb_typeof(subscription->'keys'->'p256dh') = 'string'
    AND jsonb_typeof(subscription->'keys'->'auth') = 'string'
  )
);

ALTER TABLE public.call_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.call_push_subscriptions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_push_subscriptions TO authenticated;
DROP POLICY IF EXISTS call_push_subscriptions_owner ON public.call_push_subscriptions;
CREATE POLICY call_push_subscriptions_owner ON public.call_push_subscriptions
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.call_push_deliveries (
  call_id text NOT NULL,
  subscription_id uuid NOT NULL REFERENCES public.call_push_subscriptions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (call_id, subscription_id)
);
ALTER TABLE public.call_push_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.call_push_deliveries FROM anon, authenticated;
GRANT ALL ON public.call_push_deliveries TO service_role;

COMMIT;
