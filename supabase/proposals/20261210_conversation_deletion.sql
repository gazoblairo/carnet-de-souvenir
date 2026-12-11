-- PROPOSITION NON APPLIQUÉE — suppression consentie de toute une conversation.
-- Ne pas exécuter avant validation du DDL/RLS/storage actuellement déployés.
-- Cette proposition suppose les tables public.conversations, public.couples,
-- public.couple_members, public.messages et public.message_receipts.

BEGIN;

CREATE TABLE IF NOT EXISTS public.conversation_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id text NOT NULL,
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'purging', 'completed', 'failed')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  completed_at timestamptz,
  failure_reason text,
  CONSTRAINT conversation_deletion_requests_distinct_users CHECK (requester_id <> recipient_id),
  CONSTRAINT conversation_deletion_requests_expiry CHECK (expires_at > created_at),
  CONSTRAINT conversation_deletion_requests_response CHECK (
    (status IN ('accepted', 'rejected') AND responded_at IS NOT NULL)
    OR (status NOT IN ('accepted', 'rejected') AND responded_at IS NULL)
  )
);

CREATE UNIQUE INDEX conversation_deletion_requests_one_pending_idx
  ON public.conversation_deletion_requests (conversation_id)
  WHERE status = 'pending';

CREATE INDEX conversation_deletion_requests_recipient_idx
  ON public.conversation_deletion_requests (recipient_id, status, expires_at);

ALTER TABLE public.conversation_deletion_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.conversation_deletion_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.conversation_deletion_requests TO authenticated;

CREATE POLICY conversation_deletion_requests_select_participants
  ON public.conversation_deletion_requests
  FOR SELECT
  TO authenticated
  USING (
    (
      requester_id = (SELECT auth.uid())
      OR recipient_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1
      FROM public.conversations AS c
      JOIN public.couple_members AS viewer
        ON viewer.couple_id::text = c.couple_id::text
      WHERE c.id::text = conversation_deletion_requests.conversation_id
        AND viewer.user_id::text = (SELECT auth.uid())::text
        AND (
          conversation_deletion_requests.requester_id::text = viewer.user_id::text
          OR conversation_deletion_requests.recipient_id::text = viewer.user_id::text
        )
    )
  );

CREATE OR REPLACE FUNCTION public.request_conversation_deletion(p_conversation_id text)
RETURNS public.conversation_deletion_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_couple_id uuid;
  v_recipient_id uuid;
  v_request public.conversation_deletion_requests;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
  END IF;
  SELECT c.couple_id
    INTO v_couple_id
  FROM public.conversations AS c
  WHERE c.id::text = p_conversation_id
    AND EXISTS (
      SELECT 1 FROM public.couple_members AS m
      WHERE m.couple_id = c.couple_id AND m.user_id = v_user_id
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation is unavailable' USING ERRCODE = '42501';
  END IF;

  IF (
    SELECT count(DISTINCT m.user_id)
    FROM public.couple_members AS m
    WHERE m.couple_id = v_couple_id
  ) <> 2 THEN
    RAISE EXCEPTION 'Conversation must have exactly two members' USING ERRCODE = '42501';
  END IF;

  SELECT m.user_id
    INTO v_recipient_id
  FROM public.couple_members AS m
  WHERE m.couple_id = v_couple_id AND m.user_id <> v_user_id;

  PERFORM 1
  FROM public.conversations AS c
  WHERE c.id::text = p_conversation_id
  FOR UPDATE;

  UPDATE public.conversation_deletion_requests
    SET status = 'expired'
  WHERE conversation_id = p_conversation_id
    AND status = 'pending'
    AND expires_at <= statement_timestamp();

  IF EXISTS (
    SELECT 1 FROM public.conversation_deletion_requests
    WHERE conversation_id = p_conversation_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'A deletion request is already pending' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.conversation_deletion_requests (
    conversation_id, requester_id, recipient_id, expires_at
  ) VALUES (
    p_conversation_id, v_user_id, v_recipient_id, statement_timestamp() + interval '24 hours'
  )
  RETURNING * INTO v_request;

  RETURN v_request;
END
$function$;

CREATE OR REPLACE FUNCTION public.respond_to_conversation_deletion(
  p_request_id uuid,
  p_accept boolean
)
RETURNS public.conversation_deletion_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_request public.conversation_deletion_requests;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
  END IF;
  IF p_accept IS NULL THEN
    RAISE EXCEPTION 'A response is required' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_request
  FROM public.conversation_deletion_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_request.recipient_id <> v_user_id THEN
    RAISE EXCEPTION 'Only the recipient can respond' USING ERRCODE = '42501';
  END IF;

  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'Deletion request is no longer pending' USING ERRCODE = 'P0001';
  END IF;

  IF v_request.expires_at <= statement_timestamp() THEN
    UPDATE public.conversation_deletion_requests
      SET status = 'expired'
    WHERE id = p_request_id
    RETURNING * INTO v_request;
    RETURN v_request;
  END IF;

  UPDATE public.conversation_deletion_requests
    SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END,
        responded_at = statement_timestamp()
  WHERE id = p_request_id
  RETURNING * INTO v_request;

  RETURN v_request;
END
$function$;

CREATE OR REPLACE FUNCTION public.get_messages_deletable_for_everyone(
  p_conversation_id text,
  p_message_ids text[]
)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
  SELECT coalesce(array_agg(m.id ORDER BY m.id), ARRAY[]::uuid[])
  FROM public.messages AS m
  JOIN public.conversations AS c ON c.id = m.conversation_id
  JOIN public.couple_members AS caller ON caller.couple_id = c.couple_id
    AND caller.user_id = auth.uid()
  WHERE m.conversation_id::text = p_conversation_id
    AND m.id::text = ANY(p_message_ids)
    AND m.sender_id = auth.uid()
    AND m.deleted_at IS NULL
    AND m.created_at > statement_timestamp() - interval '24 hours'
    AND (
      SELECT count(DISTINCT member.user_id)
      FROM public.couple_members AS member
      WHERE member.couple_id = c.couple_id
    ) = 2
$function$;

CREATE OR REPLACE FUNCTION public.delete_message_for_everyone(
  p_conversation_id text,
  p_message_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_deleted integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.messages AS m
    SET deleted_at = statement_timestamp()
  FROM public.conversations AS c
  WHERE m.id::text = p_message_id
    AND m.conversation_id::text = p_conversation_id
    AND c.id::text = m.conversation_id::text
    AND m.sender_id = auth.uid()
    AND m.deleted_at IS NULL
    AND m.created_at > statement_timestamp() - interval '24 hours'
    AND EXISTS (
      SELECT 1 FROM public.couple_members AS caller
      WHERE caller.couple_id = c.couple_id AND caller.user_id = auth.uid()
    )
    AND (
      SELECT count(DISTINCT member.user_id)
      FROM public.couple_members AS member
      WHERE member.couple_id = c.couple_id
    ) = 2;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted = 1;
END
$function$;

REVOKE ALL ON TABLE public.conversation_deletion_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.conversation_deletion_requests TO authenticated;
REVOKE ALL ON FUNCTION public.request_conversation_deletion(text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.respond_to_conversation_deletion(uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_messages_deletable_for_everyone(text, text[]) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.delete_message_for_everyone(text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_conversation_deletion(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_conversation_deletion(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_messages_deletable_for_everyone(text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_message_for_everyone(text, text) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_deletion_requests;

ALTER TABLE public.conversation_deletion_requests OWNER TO postgres;
ALTER FUNCTION public.request_conversation_deletion(text) OWNER TO postgres;
ALTER FUNCTION public.respond_to_conversation_deletion(uuid, boolean) OWNER TO postgres;
ALTER FUNCTION public.get_messages_deletable_for_everyone(text, text[]) OWNER TO postgres;
ALTER FUNCTION public.delete_message_for_everyone(text, text) OWNER TO postgres;

COMMIT;

-- ADAPTATION SERVEUR À FINALISER AVANT APPLICATION :
-- 1. Une Edge Function/worker avec service_role doit traiter les demandes accepted,
--    supprimer les objets Storage référencés, puis les reçus et messages dans une
--    transaction durable. La suppression directe des lignes Storage ne garantit pas
--    la destruction physique des blobs.
-- 2. Le worker doit marquer purging/completed/failed et relancer les échecs de façon
--    idempotente. Il ne doit jamais modifier les couples, comptes ou paramètres.
-- 3. created_at doit être imposé par DEFAULT now() et rendu immuable côté serveur.
--    Proposition minimale :
--      ALTER TABLE public.messages ALTER COLUMN created_at SET DEFAULT statement_timestamp();
--      CREATE FUNCTION public.protect_message_created_at() ... IF OLD.created_at IS DISTINCT FROM NEW.created_at THEN RAISE ...
--      CREATE TRIGGER messages_created_at_immutable BEFORE UPDATE ON public.messages
--        FOR EACH ROW EXECUTE FUNCTION public.protect_message_created_at();
-- 4. Les politiques RLS des tables messages, receipts et Storage doivent être
--    vérifiées avant application. Les fonctions SECURITY DEFINER doivent avoir un
--    owner postgres et un search_path fixe.
