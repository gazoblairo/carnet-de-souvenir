-- PROPOSITION NON APPLIQUÉE — consentement explicite pour la suppression d'une conversation.
-- Cette proposition ne supprime aucun contenu et ne lance aucune purge.
-- Elle prépare uniquement la demande, la réponse, l'expiration et le suivi futur de la purge.
--
-- Prérequis de schéma confirmés avant application :
--   couples.id, conversations.id, conversations.couple_id,
--   couple_members.couple_id, couple_members.user_id,
--   messages.id, messages.conversation_id, messages.sender_id,
--   message_receipts.message_id, message_receipts.conversation_id,
--   message_receipts.user_id sont des UUID.
--
-- Les relations suivantes sont supposées être présentes avec les actions indiquées :
--   conversations.couple_id -> couples.id ON DELETE CASCADE
--   couple_members.couple_id -> couples.id ON DELETE CASCADE
--   messages.conversation_id -> conversations.id ON DELETE CASCADE
--   message_receipts.message_id -> messages.id ON DELETE CASCADE
--   message_receipts.conversation_id -> conversations.id ON DELETE CASCADE
--
-- La clé étrangère couple_members.couple_id -> couples.id doit être non différable.
-- Dans ce cas, FOR UPDATE sur couples bloque une insertion concurrente de membre.
-- Cette propriété doit être vérifiée dans le schéma déployé avant application.

BEGIN;

CREATE TABLE public.conversation_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  couple_id uuid NOT NULL,
  requester_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'accepted',
      'rejected',
      'expired',
      'purging',
      'completed',
      'failed'
    )),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  expired_at timestamptz,
  completed_at timestamptz,
  failure_reason text,

  -- Champs préparatoires pour la future purge. Aucun worker n'est fourni ici.
  purge_started_at timestamptz,
  purge_last_attempt_at timestamptz,
  purge_attempt_count integer NOT NULL DEFAULT 0,
  purge_phase text
    CHECK (purge_phase IS NULL OR purge_phase IN (
      'inventory',
      'storage',
      'conversation',
      'verification'
    )),
  purge_token uuid,

  -- conversation_id est volontairement sans FK : l'historique des demandes doit
  -- rester disponible après la suppression définitive de la conversation.
  -- L'identifiant UUID est conservé comme référence historique, sans empêcher
  -- la suppression de public.conversations.
  CONSTRAINT conversation_deletion_requests_couple_fkey
    FOREIGN KEY (couple_id)
    REFERENCES public.couples (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT conversation_deletion_requests_requester_fkey
    FOREIGN KEY (requester_id)
    REFERENCES auth.users (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT conversation_deletion_requests_recipient_fkey
    FOREIGN KEY (recipient_id)
    REFERENCES auth.users (id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,

  CONSTRAINT conversation_deletion_requests_distinct_users
    CHECK (requester_id <> recipient_id),
  CONSTRAINT conversation_deletion_requests_expiry
    CHECK (expires_at > created_at),
  CONSTRAINT conversation_deletion_requests_response_timestamps
    CHECK (
      responded_at IS NULL OR responded_at >= created_at
    ),
  CONSTRAINT conversation_deletion_requests_acceptance_timestamp
    CHECK (
      accepted_at IS NULL OR accepted_at >= created_at
    ),
  CONSTRAINT conversation_deletion_requests_rejection_timestamp
    CHECK (
      rejected_at IS NULL OR rejected_at >= created_at
    ),
  CONSTRAINT conversation_deletion_requests_expiration_timestamp
    CHECK (
      expired_at IS NULL OR expired_at >= created_at
    ),
  CONSTRAINT conversation_deletion_requests_attempt_count
    CHECK (purge_attempt_count BETWEEN 0 AND 5),
  CONSTRAINT conversation_deletion_requests_failure_reason
    CHECK (failure_reason IS NULL OR btrim(failure_reason) <> ''),

  -- Les timestamps sont strictement liés au statut. Une expiration n'est pas une
  -- réponse du partenaire : responded_at reste NULL dans cet état.
  CONSTRAINT conversation_deletion_requests_status_timestamps CHECK (
    (
      status = 'pending'
      AND responded_at IS NULL
      AND accepted_at IS NULL
      AND rejected_at IS NULL
      AND expired_at IS NULL
      AND completed_at IS NULL
      AND failure_reason IS NULL
      AND purge_started_at IS NULL
      AND purge_last_attempt_at IS NULL
      AND purge_attempt_count = 0
      AND purge_phase IS NULL
      AND purge_token IS NULL
    )
    OR
    (
      status = 'accepted'
      AND responded_at IS NOT NULL
      AND responded_at = accepted_at
      AND responded_at >= created_at
      AND responded_at <= expires_at
      AND rejected_at IS NULL
      AND expired_at IS NULL
      AND completed_at IS NULL
      AND failure_reason IS NULL
      AND purge_started_at IS NULL
      AND purge_last_attempt_at IS NULL
      AND purge_attempt_count = 0
      AND purge_phase IS NULL
      AND purge_token IS NULL
    )
    OR
    (
      status = 'rejected'
      AND responded_at IS NOT NULL
      AND responded_at = rejected_at
      AND responded_at >= created_at
      AND responded_at <= expires_at
      AND accepted_at IS NULL
      AND expired_at IS NULL
      AND completed_at IS NULL
      AND failure_reason IS NULL
      AND purge_started_at IS NULL
      AND purge_last_attempt_at IS NULL
      AND purge_attempt_count = 0
      AND purge_phase IS NULL
      AND purge_token IS NULL
    )
    OR
    (
      status = 'expired'
      AND responded_at IS NULL
      AND accepted_at IS NULL
      AND rejected_at IS NULL
      AND expired_at IS NOT NULL
      AND expired_at >= created_at
      AND expired_at >= expires_at
      AND completed_at IS NULL
      AND failure_reason IS NULL
      AND purge_started_at IS NULL
      AND purge_last_attempt_at IS NULL
      AND purge_attempt_count = 0
      AND purge_phase IS NULL
      AND purge_token IS NULL
    )
    OR
    (
      status = 'purging'
      AND responded_at IS NOT NULL
      AND responded_at = accepted_at
      AND responded_at >= created_at
      AND responded_at <= expires_at
      AND rejected_at IS NULL
      AND expired_at IS NULL
      AND completed_at IS NULL
      AND failure_reason IS NULL
      AND purge_started_at IS NOT NULL
      AND purge_started_at >= accepted_at
      AND purge_last_attempt_at IS NOT NULL
      AND purge_last_attempt_at >= purge_started_at
      AND purge_attempt_count >= 1
      AND purge_phase IS NOT NULL
      AND purge_token IS NOT NULL
    )
    OR
    (
      status = 'completed'
      AND responded_at IS NOT NULL
      AND responded_at = accepted_at
      AND responded_at >= created_at
      AND responded_at <= expires_at
      AND rejected_at IS NULL
      AND expired_at IS NULL
      AND completed_at IS NOT NULL
      AND completed_at >= purge_last_attempt_at
      AND failure_reason IS NULL
      AND purge_started_at IS NOT NULL
      AND purge_started_at >= accepted_at
      AND purge_last_attempt_at IS NOT NULL
      AND purge_last_attempt_at >= purge_started_at
      AND purge_attempt_count >= 1
      AND purge_phase = 'verification'
      AND purge_token IS NOT NULL
    )
    OR
    (
      status = 'failed'
      AND responded_at IS NOT NULL
      AND responded_at = accepted_at
      AND responded_at >= created_at
      AND responded_at <= expires_at
      AND rejected_at IS NULL
      AND expired_at IS NULL
      AND completed_at IS NULL
      AND failure_reason IS NOT NULL
      AND purge_started_at IS NOT NULL
      AND purge_started_at >= accepted_at
      AND purge_last_attempt_at IS NOT NULL
      AND purge_last_attempt_at >= purge_started_at
      AND purge_attempt_count >= 1
      AND purge_phase IS NOT NULL
      AND purge_token IS NOT NULL
    )
  )
);

-- Une seule demande active empêche une nouvelle demande pendant pending, accepted
-- ou purging. Cette protection reste active après l'acceptation afin d'éviter
-- qu'une nouvelle demande soit créée pendant la future purge, et elle reste
-- active pendant purging pour empêcher toute nouvelle demande concurrente.
-- Les demandes rejected, expired, completed et failed restent dans l'historique
-- et ne sont pas couvertes par cet index.
CREATE UNIQUE INDEX conversation_deletion_requests_one_active_idx
  ON public.conversation_deletion_requests (conversation_id)
  WHERE status IN ('pending', 'accepted', 'purging');

CREATE INDEX conversation_deletion_requests_recipient_idx
  ON public.conversation_deletion_requests (recipient_id, status, expires_at);

CREATE INDEX conversation_deletion_requests_couple_idx
  ON public.conversation_deletion_requests (couple_id, status, created_at);

-- La tâche est persistante et reste liée à la demande après suppression de la
-- conversation. Aucun contenu n'est supprimé par la création de cette tâche.
CREATE TABLE public.conversation_deletion_purge_tasks (
  request_id uuid PRIMARY KEY
    REFERENCES public.conversation_deletion_requests (id)
    ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  phase text NOT NULL DEFAULT 'inventory'
    CHECK (phase IN ('inventory', 'storage', 'conversation', 'verification')),
  attempt_count integer NOT NULL DEFAULT 0
    CHECK (attempt_count BETWEEN 0 AND 5),
  worker_token uuid,
  lease_until timestamptz,
  inventory_completed boolean NOT NULL DEFAULT false,
  storage_completed boolean NOT NULL DEFAULT false,
  conversation_deleted boolean NOT NULL DEFAULT false,
  verification_completed boolean NOT NULL DEFAULT false,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  started_at timestamptz,
  completed_at timestamptz,
  CONSTRAINT conversation_deletion_purge_tasks_status CHECK (
    (status = 'pending' AND worker_token IS NULL AND lease_until IS NULL
      AND started_at IS NULL AND completed_at IS NULL AND last_error IS NULL)
    OR
    (status = 'running' AND worker_token IS NOT NULL AND lease_until IS NOT NULL
      AND started_at IS NOT NULL AND completed_at IS NULL)
    OR
    (status = 'completed' AND worker_token IS NOT NULL AND completed_at IS NOT NULL
      AND inventory_completed AND storage_completed
      AND conversation_deleted AND verification_completed
      AND last_error IS NULL)
    OR
    (status = 'failed' AND worker_token IS NOT NULL
      AND completed_at IS NULL AND last_error IS NOT NULL)
  )
);

CREATE INDEX conversation_deletion_purge_tasks_status_idx
  ON public.conversation_deletion_purge_tasks (status, lease_until);

-- Inventaire des objets Storage. Les lignes sont créées par la Edge Function
-- serveur après validation des métadonnées du message. Une ligne "shared"
-- signifie que l'objet reste intact parce qu'un autre contenu actif le référence.
CREATE TABLE public.conversation_deletion_storage_items (
  request_id uuid NOT NULL
    REFERENCES public.conversation_deletion_purge_tasks (request_id)
    ON DELETE CASCADE,
  bucket text NOT NULL,
  object_path text NOT NULL,
  message_id uuid NOT NULL,
  kind text NOT NULL
    CHECK (kind IN ('image', 'music', 'sticker', 'video')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'removing', 'removed', 'shared', 'failed')),
  attempt_count integer NOT NULL DEFAULT 0
    CHECK (attempt_count >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  PRIMARY KEY (request_id, bucket, object_path),
  CONSTRAINT conversation_deletion_storage_items_error
    CHECK (
      (status = 'failed' AND last_error IS NOT NULL)
      OR (status <> 'failed' AND last_error IS NULL)
    )
);

CREATE INDEX conversation_deletion_storage_items_status_idx
  ON public.conversation_deletion_storage_items (request_id, status);

-- Empêche une nouvelle référence active pendant la suppression ou après la
-- suppression d'un objet, jusqu'à la suppression définitive de la demande.
-- Le worker marque l'objet "removing" avant l'appel Storage ; l'insertion ou la
-- modification d'une métadonnée concurrente est alors refusée atomiquement.
CREATE OR REPLACE FUNCTION public.protect_conversation_deletion_storage_reference()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
BEGIN
  IF NEW.metadata IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.conversation_deletion_storage_items AS item
      WHERE item.bucket = NEW.metadata->>'bucket'
        AND item.object_path = NEW.metadata->>'path'
        AND item.status IN ('pending', 'removing', 'removed')
    ) THEN
    RAISE EXCEPTION 'Storage object is being deleted'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END
$function$;

CREATE TRIGGER messages_conversation_deletion_storage_guard
  BEFORE INSERT OR UPDATE OF metadata
  ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_conversation_deletion_storage_reference();

ALTER TABLE public.conversation_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_deletion_purge_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_deletion_storage_items ENABLE ROW LEVEL SECURITY;

-- L'application peut seulement lire les demandes auxquelles elle participe.
-- Toute écriture doit passer par les RPC SECURITY DEFINER ci-dessous.
REVOKE ALL ON TABLE public.conversation_deletion_requests
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.conversation_deletion_requests
  TO authenticated;

REVOKE ALL ON TABLE public.conversation_deletion_purge_tasks
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.conversation_deletion_storage_items
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.conversation_deletion_purge_tasks
  TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.conversation_deletion_storage_items
  TO service_role;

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
      FROM public.couple_members AS viewer
      WHERE viewer.couple_id = conversation_deletion_requests.couple_id
        AND viewer.user_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.request_conversation_deletion(
  p_conversation_id uuid
)
RETURNS public.conversation_deletion_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_couple_id uuid;
  v_revalidated_couple_id uuid;
  v_member_ids uuid[];
  v_recipient_id uuid;
  v_now timestamptz;
  v_request public.conversation_deletion_requests;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = '42501';
  END IF;

  -- Lecture initiale sans verrou uniquement pour déterminer l'ordre des verrous.
  SELECT c.couple_id
    INTO v_couple_id
  FROM public.conversations AS c
  WHERE c.id = p_conversation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  -- Ordre obligatoire : couple -> conversation -> memberships -> demande.
  PERFORM 1
  FROM public.couples AS couple
  WHERE couple.id = v_couple_id
  FOR UPDATE OF couple;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Couple is unavailable'
      USING ERRCODE = '42501';
  END IF;

  -- Relecture après acquisition du verrou du couple.
  SELECT c.couple_id
    INTO v_revalidated_couple_id
  FROM public.conversations AS c
  WHERE c.id = p_conversation_id
  FOR UPDATE OF c;

  IF NOT FOUND OR v_revalidated_couple_id IS DISTINCT FROM v_couple_id THEN
    RAISE EXCEPTION 'Conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  -- Le FOR SHARE des memberships est acquis après le couple. Une insertion
  -- concurrente de membre utilise la FK vers couples et attend ce verrou.
  PERFORM 1
  FROM public.couple_members AS member
  WHERE member.couple_id = v_couple_id
  ORDER BY member.user_id
  FOR SHARE OF member;

  -- Relecture et revalidation après acquisition des verrous.
  SELECT array_agg(member.user_id ORDER BY member.user_id)
    INTO v_member_ids
  FROM public.couple_members AS member
  WHERE member.couple_id = v_couple_id;

  IF cardinality(v_member_ids) IS DISTINCT FROM 2
    OR v_member_ids[1] = v_member_ids[2]
    OR v_member_ids[1] IS DISTINCT FROM v_user_id
       AND v_member_ids[2] IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Conversation must have exactly two members'
      USING ERRCODE = '42501';
  END IF;

  IF v_member_ids[1] = v_user_id THEN
    v_recipient_id := v_member_ids[2];
  ELSE
    v_recipient_id := v_member_ids[1];
  END IF;

  -- Verrouiller les demandes existantes en dernier. Cela évite toute inversion
  -- avec la réponse, qui utilise exactement le même ordre.
  PERFORM 1
  FROM public.conversation_deletion_requests AS existing_request
  WHERE existing_request.conversation_id = p_conversation_id
  ORDER BY existing_request.created_at, existing_request.id
  FOR UPDATE OF existing_request;

  -- clock_timestamp() est capturé après tous les verrous. Une seule valeur est
  -- utilisée pour created_at et expires_at.
  v_now := pg_catalog.clock_timestamp();

  UPDATE public.conversation_deletion_requests AS existing_request
    SET status = 'expired',
        expired_at = v_now
  WHERE existing_request.conversation_id = p_conversation_id
    AND existing_request.status = 'pending'
    AND existing_request.expires_at <= v_now;

  IF EXISTS (
    SELECT 1
    FROM public.conversation_deletion_requests AS existing_request
    WHERE existing_request.conversation_id = p_conversation_id
      AND existing_request.status IN ('pending', 'accepted', 'purging')
  ) THEN
    RAISE EXCEPTION 'A deletion request is already active'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.conversation_deletion_requests (
    conversation_id,
    couple_id,
    requester_id,
    recipient_id,
    status,
    created_at,
    expires_at
  ) VALUES (
    p_conversation_id,
    v_couple_id,
    v_user_id,
    v_recipient_id,
    'pending',
    v_now,
    v_now + interval '24 hours'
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
  v_couple_id uuid;
  v_conversation_id uuid;
  v_requester_id uuid;
  v_recipient_id uuid;
  v_revalidated_couple_id uuid;
  v_revalidated_conversation_id uuid;
  v_revalidated_requester_id uuid;
  v_revalidated_recipient_id uuid;
  v_member_ids uuid[];
  v_now timestamptz;
  v_request public.conversation_deletion_requests;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = '42501';
  END IF;

  IF p_accept IS NULL THEN
    RAISE EXCEPTION 'A response is required'
      USING ERRCODE = '22023';
  END IF;

  -- Lecture initiale sans verrou uniquement pour déterminer l'ordre des verrous.
  SELECT request.couple_id,
         request.conversation_id,
         request.requester_id,
         request.recipient_id
    INTO v_couple_id,
         v_conversation_id,
         v_requester_id,
         v_recipient_id
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request not found'
      USING ERRCODE = 'P0002';
  END IF;

  -- Ordre obligatoire : couple -> conversation -> memberships -> demande.
  PERFORM 1
  FROM public.couples AS couple
  WHERE couple.id = v_couple_id
  FOR UPDATE OF couple;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Couple is unavailable'
      USING ERRCODE = '42501';
  END IF;

  -- Relecture de la demande après verrouillage du couple.
  SELECT request.couple_id,
         request.conversation_id,
         request.requester_id,
         request.recipient_id
    INTO v_revalidated_couple_id,
         v_revalidated_conversation_id,
         v_revalidated_requester_id,
         v_revalidated_recipient_id
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id;

  IF NOT FOUND
    OR v_revalidated_couple_id IS DISTINCT FROM v_couple_id
    OR v_revalidated_conversation_id IS DISTINCT FROM v_conversation_id
    OR v_revalidated_requester_id IS DISTINCT FROM v_requester_id
    OR v_revalidated_recipient_id IS DISTINCT FROM v_recipient_id THEN
    RAISE EXCEPTION 'Deletion request is unavailable'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.conversations AS conversation
  WHERE conversation.id = v_conversation_id
  FOR UPDATE OF conversation;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  SELECT conversation.couple_id
    INTO v_revalidated_couple_id
  FROM public.conversations AS conversation
  WHERE conversation.id = v_conversation_id;

  IF v_revalidated_couple_id IS DISTINCT FROM v_couple_id THEN
    RAISE EXCEPTION 'Conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.couple_members AS member
  WHERE member.couple_id = v_couple_id
  ORDER BY member.user_id
  FOR SHARE OF member;

  SELECT array_agg(member.user_id ORDER BY member.user_id)
    INTO v_member_ids
  FROM public.couple_members AS member
  WHERE member.couple_id = v_couple_id;

  IF cardinality(v_member_ids) IS DISTINCT FROM 2
    OR v_member_ids[1] = v_member_ids[2]
    OR v_member_ids[1] IS DISTINCT FROM v_requester_id
       AND v_member_ids[2] IS DISTINCT FROM v_requester_id
    OR v_member_ids[1] IS DISTINCT FROM v_recipient_id
       AND v_member_ids[2] IS DISTINCT FROM v_recipient_id THEN
    RAISE EXCEPTION 'Conversation members have changed'
      USING ERRCODE = '42501';
  END IF;

  -- La demande est verrouillée en dernier, après couple, conversation et membres.
  PERFORM 1
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id
  FOR UPDATE OF request;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request not found'
      USING ERRCODE = 'P0002';
  END IF;

  -- Relecture finale après tous les verrous.
  SELECT *
    INTO v_request
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id;

  IF v_request.recipient_id <> v_user_id THEN
    RAISE EXCEPTION 'Only the recipient can respond'
      USING ERRCODE = '42501';
  END IF;

  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'Deletion request is no longer pending'
      USING ERRCODE = 'P0001';
  END IF;

  -- Une seule valeur temporelle est utilisée pour le contrôle et la transition.
  v_now := pg_catalog.clock_timestamp();

  IF v_request.expires_at <= v_now THEN
    UPDATE public.conversation_deletion_requests AS request
      SET status = 'expired',
          responded_at = NULL,
          accepted_at = NULL,
          rejected_at = NULL,
          expired_at = v_now
    WHERE request.id = p_request_id
      AND request.status = 'pending'
    RETURNING * INTO v_request;

    RETURN v_request;
  END IF;

  UPDATE public.conversation_deletion_requests AS request
    SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END,
        responded_at = v_now,
        accepted_at = CASE WHEN p_accept THEN v_now ELSE NULL END,
        rejected_at = CASE WHEN p_accept THEN NULL ELSE v_now END,
        expired_at = NULL
  WHERE request.id = p_request_id
    AND request.status = 'pending'
  RETURNING * INTO v_request;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request is no longer pending'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN v_request;
END
$function$;

-- Revendique une demande acceptée pour une seule instance de worker.
-- Cette RPC est destinée au serveur : elle vérifie toujours l'utilisateur
-- authentifié, son appartenance au couple et le consentement enregistré.
CREATE OR REPLACE FUNCTION public.claim_conversation_deletion_purge(
  p_request_id uuid,
  p_worker_token uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_request public.conversation_deletion_requests;
  v_task public.conversation_deletion_purge_tasks;
  v_now timestamptz;
  v_member_count integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = '42501';
  END IF;
  IF p_worker_token IS NULL THEN
    RAISE EXCEPTION 'A worker token is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_request
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_user_id <> v_request.requester_id AND v_user_id <> v_request.recipient_id THEN
    RAISE EXCEPTION 'Only a participant can start the purge'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.couples AS couple
  WHERE couple.id = v_request.couple_id
  FOR UPDATE OF couple;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Couple is unavailable'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.conversations AS conversation
  WHERE conversation.id = v_request.conversation_id
    AND conversation.couple_id = v_request.couple_id
  FOR UPDATE OF conversation;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.couple_members AS member
  WHERE member.couple_id = v_request.couple_id
  ORDER BY member.user_id
  FOR SHARE OF member;

  SELECT count(DISTINCT member.user_id)::integer
    INTO v_member_count
  FROM public.couple_members AS member
  WHERE member.couple_id = v_request.couple_id;

  IF v_member_count <> 2
    OR NOT EXISTS (
      SELECT 1
      FROM public.couple_members AS member
      WHERE member.couple_id = v_request.couple_id
        AND member.user_id = v_request.requester_id
    )
    OR NOT EXISTS (
      SELECT 1
      FROM public.couple_members AS member
      WHERE member.couple_id = v_request.couple_id
        AND member.user_id = v_request.recipient_id
    ) THEN
    RAISE EXCEPTION 'Conversation members have changed'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id
  FOR UPDATE OF request;

  SELECT *
    INTO v_request
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id;

  IF v_request.status NOT IN ('accepted', 'purging', 'failed') THEN
    RAISE EXCEPTION 'Deletion request is not eligible for purge'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT *
    INTO v_task
  FROM public.conversation_deletion_purge_tasks AS task
  WHERE task.request_id = p_request_id
  FOR UPDATE OF task;

  v_now := pg_catalog.clock_timestamp();

  IF FOUND
    AND v_task.status = 'running'
    AND v_task.lease_until > v_now
  THEN
    IF v_task.worker_token = p_worker_token THEN
      RETURN jsonb_build_object(
        'request_id', v_request.id,
        'conversation_id', v_request.conversation_id,
        'couple_id', v_request.couple_id,
        'requester_id', v_request.requester_id,
        'recipient_id', v_request.recipient_id,
        'worker_token', v_task.worker_token,
        'phase', v_task.phase,
        'attempt_count', v_task.attempt_count
      );
    END IF;

    RAISE EXCEPTION 'Purge task is already leased'
      USING ERRCODE = '55P03';
  END IF;

  IF FOUND AND v_task.status = 'failed' AND v_task.attempt_count >= 5 THEN
    RAISE EXCEPTION 'Purge retry limit reached'
      USING ERRCODE = 'P0001';
  END IF;

  IF NOT FOUND THEN
    INSERT INTO public.conversation_deletion_purge_tasks (
      request_id,
      status,
      phase,
      attempt_count,
      worker_token,
      lease_until,
      started_at,
      created_at,
      updated_at
    ) VALUES (
      p_request_id,
      'running',
      'inventory',
      1,
      p_worker_token,
      v_now + interval '5 minutes',
      v_now,
      v_now,
      v_now
    )
    RETURNING * INTO v_task;
  ELSE
    UPDATE public.conversation_deletion_purge_tasks AS task
      SET status = 'running',
          phase = 'inventory',
          attempt_count = task.attempt_count + 1,
          worker_token = p_worker_token,
          lease_until = v_now + interval '5 minutes',
          inventory_completed = false,
          storage_completed = false,
          conversation_deleted = false,
          verification_completed = false,
          last_error = NULL,
          started_at = COALESCE(task.started_at, v_now),
          updated_at = v_now
    WHERE task.request_id = p_request_id
    RETURNING * INTO v_task;

    UPDATE public.conversation_deletion_storage_items AS item
      SET status = 'pending',
          attempt_count = 0,
          last_error = NULL,
          updated_at = v_now
    WHERE item.request_id = p_request_id
      AND item.status = 'failed';
  END IF;

  UPDATE public.conversation_deletion_requests AS request
    SET status = 'purging',
        purge_started_at = COALESCE(request.purge_started_at, v_now),
        purge_last_attempt_at = v_now,
        purge_attempt_count = request.purge_attempt_count + 1,
        purge_phase = 'inventory',
        purge_token = p_worker_token,
        failure_reason = NULL
  WHERE request.id = p_request_id
  RETURNING * INTO v_request;

  RETURN jsonb_build_object(
    'request_id', v_request.id,
    'conversation_id', v_request.conversation_id,
    'couple_id', v_request.couple_id,
    'requester_id', v_request.requester_id,
    'recipient_id', v_request.recipient_id,
    'worker_token', v_task.worker_token,
    'phase', v_task.phase,
    'attempt_count', v_task.attempt_count
  );
END
$function$;

-- Revendication réservée au scheduler serveur. Elle ne dépend pas d'un utilisateur
-- authentifié et ne peut être exécutée que par service_role.
CREATE OR REPLACE FUNCTION public.claim_conversation_deletion_purge_recovery(
  p_worker_token uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_request_id uuid;
  v_request public.conversation_deletion_requests;
  v_task public.conversation_deletion_purge_tasks;
  v_now timestamptz;
  v_member_count integer;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Recovery can only be executed by the server'
      USING ERRCODE = '42501';
  END IF;
  IF p_worker_token IS NULL THEN
    RAISE EXCEPTION 'A worker token is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT request.id
    INTO v_request_id
  FROM public.conversation_deletion_requests AS request
  LEFT JOIN public.conversation_deletion_purge_tasks AS task
    ON task.request_id = request.id
  WHERE request.status = 'accepted'
    OR (request.status = 'failed'
        AND COALESCE(task.attempt_count, request.purge_attempt_count) < 5)
    OR (request.status = 'purging'
        AND task.status = 'running'
        AND task.attempt_count < 5
        AND task.lease_until <= pg_catalog.clock_timestamp())
  ORDER BY
    CASE WHEN request.status = 'accepted' THEN 0 ELSE 1 END,
    request.purge_last_attempt_at NULLS FIRST,
    request.created_at,
    request.id
  LIMIT 1
  FOR UPDATE OF request
  SKIP LOCKED;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT *
    INTO v_request
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = v_request_id
  FOR UPDATE OF request;

  PERFORM 1
  FROM public.couples AS couple
  WHERE couple.id = v_request.couple_id
  FOR UPDATE OF couple;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Couple is unavailable'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.conversations AS conversation
  WHERE conversation.id = v_request.conversation_id
    AND conversation.couple_id = v_request.couple_id
  FOR UPDATE OF conversation;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.couple_members AS member
  WHERE member.couple_id = v_request.couple_id
  ORDER BY member.user_id
  FOR SHARE OF member;

  SELECT count(DISTINCT member.user_id)::integer
    INTO v_member_count
  FROM public.couple_members AS member
  WHERE member.couple_id = v_request.couple_id;

  IF v_member_count <> 2
    OR NOT EXISTS (
      SELECT 1
      FROM public.couple_members AS member
      WHERE member.couple_id = v_request.couple_id
        AND member.user_id = v_request.requester_id
    )
    OR NOT EXISTS (
      SELECT 1
      FROM public.couple_members AS member
      WHERE member.couple_id = v_request.couple_id
        AND member.user_id = v_request.recipient_id
    ) THEN
    RAISE EXCEPTION 'Conversation members have changed'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_task
  FROM public.conversation_deletion_purge_tasks AS task
  WHERE task.request_id = v_request_id
  FOR UPDATE OF task;

  v_now := pg_catalog.clock_timestamp();

  IF FOUND
    AND v_task.status = 'running'
    AND v_task.lease_until > v_now THEN
    RAISE EXCEPTION 'Purge task is already leased'
      USING ERRCODE = '55P03';
  END IF;

  IF NOT FOUND THEN
    INSERT INTO public.conversation_deletion_purge_tasks (
      request_id,
      status,
      phase,
      attempt_count,
      worker_token,
      lease_until,
      started_at,
      created_at,
      updated_at
    ) VALUES (
      v_request_id,
      'running',
      'inventory',
      1,
      p_worker_token,
      v_now + interval '5 minutes',
      v_now,
      v_now,
      v_now
    )
    RETURNING * INTO v_task;
  ELSE
    UPDATE public.conversation_deletion_purge_tasks AS task
      SET status = 'running',
          phase = 'inventory',
          attempt_count = task.attempt_count + 1,
          worker_token = p_worker_token,
          lease_until = v_now + interval '5 minutes',
          inventory_completed = false,
          storage_completed = false,
          conversation_deleted = false,
          verification_completed = false,
          last_error = NULL,
          started_at = COALESCE(task.started_at, v_now),
          updated_at = v_now
    WHERE task.request_id = v_request_id
    RETURNING * INTO v_task;

    UPDATE public.conversation_deletion_storage_items AS item
      SET status = 'pending',
          attempt_count = 0,
          last_error = NULL,
          updated_at = v_now
    WHERE item.request_id = v_request_id
      AND item.status = 'failed';
  END IF;

  UPDATE public.conversation_deletion_requests AS request
    SET status = 'purging',
        purge_started_at = COALESCE(request.purge_started_at, v_now),
        purge_last_attempt_at = v_now,
        purge_attempt_count = request.purge_attempt_count + 1,
        purge_phase = 'inventory',
        purge_token = p_worker_token,
        failure_reason = NULL
  WHERE request.id = v_request_id
  RETURNING * INTO v_request;

  RETURN jsonb_build_object(
    'request_id', v_request.id,
    'conversation_id', v_request.conversation_id,
    'couple_id', v_request.couple_id,
    'requester_id', v_request.requester_id,
    'recipient_id', v_request.recipient_id,
    'worker_token', v_task.worker_token,
    'phase', v_task.phase,
    'attempt_count', v_task.attempt_count
  );
END
$function$;

-- Enregistre une phase de purge. Cette RPC n'est accessible qu'au rôle serveur.
CREATE OR REPLACE FUNCTION public.record_conversation_deletion_purge_progress(
  p_request_id uuid,
  p_worker_token uuid,
  p_phase text,
  p_success boolean,
  p_error text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_now timestamptz;
  v_task public.conversation_deletion_purge_tasks;
BEGIN
  IF p_worker_token IS NULL OR p_phase IS NULL OR p_success IS NULL THEN
    RAISE EXCEPTION 'Invalid purge progress'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_task
  FROM public.conversation_deletion_purge_tasks AS task
  WHERE task.request_id = p_request_id
    AND task.worker_token = p_worker_token
    AND task.status = 'running'
  FOR UPDATE OF task;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purge task is unavailable'
      USING ERRCODE = 'P0002';
  END IF;

  v_now := pg_catalog.clock_timestamp();

  IF v_task.lease_until IS NULL OR v_task.lease_until <= v_now THEN
    RAISE EXCEPTION 'Purge task lease has expired'
      USING ERRCODE = '55P03';
  END IF;

  IF NOT p_success THEN
    IF p_error IS NULL OR btrim(p_error) = '' THEN
      RAISE EXCEPTION 'A purge failure reason is required'
        USING ERRCODE = '22023';
    END IF;

    UPDATE public.conversation_deletion_purge_tasks AS task
      SET status = 'failed',
          phase = p_phase,
          last_error = p_error,
          lease_until = NULL,
          updated_at = v_now
    WHERE task.request_id = p_request_id;

    UPDATE public.conversation_deletion_requests AS request
      SET status = 'failed',
          purge_phase = p_phase,
          purge_last_attempt_at = v_now,
          failure_reason = p_error
    WHERE request.id = p_request_id;

    RETURN false;
  END IF;

  UPDATE public.conversation_deletion_purge_tasks AS task
    SET phase = p_phase,
        inventory_completed = inventory_completed OR p_phase = 'inventory',
        storage_completed = storage_completed OR p_phase = 'storage',
        conversation_deleted = conversation_deleted OR p_phase = 'conversation',
        verification_completed = verification_completed OR p_phase = 'verification',
        lease_until = v_now + interval '5 minutes',
        last_error = NULL,
        updated_at = v_now
  WHERE task.request_id = p_request_id;

  UPDATE public.conversation_deletion_requests AS request
    SET purge_phase = p_phase,
        purge_last_attempt_at = v_now,
        failure_reason = NULL
  WHERE request.id = p_request_id;

  RETURN true;
END
$function$;

-- Finalise atomiquement la purge après vérification complète des objets et
-- des données. Cette RPC supprime uniquement la conversation ciblée.
CREATE OR REPLACE FUNCTION public.complete_conversation_deletion_purge(
  p_request_id uuid,
  p_worker_token uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_now timestamptz;
  v_request public.conversation_deletion_requests;
  v_task public.conversation_deletion_purge_tasks;
  v_member_count integer;
BEGIN
  SELECT *
    INTO v_request
  FROM public.conversation_deletion_requests AS request
  WHERE request.id = p_request_id
  FOR UPDATE OF request;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT *
    INTO v_task
  FROM public.conversation_deletion_purge_tasks AS task
  WHERE task.request_id = p_request_id
    AND task.worker_token = p_worker_token
    AND task.status = 'running'
  FOR UPDATE OF task;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purge task is unavailable'
      USING ERRCODE = 'P0002';
  END IF;

  v_now := pg_catalog.clock_timestamp();

  IF v_task.lease_until IS NULL OR v_task.lease_until <= v_now THEN
    RAISE EXCEPTION 'Purge task lease has expired'
      USING ERRCODE = '55P03';
  END IF;

  IF v_request.status <> 'purging'
    OR v_task.phase <> 'verification'
    OR NOT v_task.inventory_completed
    OR NOT v_task.storage_completed
    OR NOT v_task.verification_completed THEN
    RAISE EXCEPTION 'Purge is not ready for completion'
      USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.conversation_deletion_storage_items AS item
    WHERE item.request_id = p_request_id
      AND item.status NOT IN ('removed', 'shared')
  ) THEN
    RAISE EXCEPTION 'Storage purge is incomplete'
      USING ERRCODE = 'P0001';
  END IF;

  PERFORM 1
  FROM public.couples AS couple
  WHERE couple.id = v_request.couple_id
  FOR UPDATE OF couple;

  PERFORM 1
  FROM public.conversations AS conversation
  WHERE conversation.id = v_request.conversation_id
    AND conversation.couple_id = v_request.couple_id
  FOR UPDATE OF conversation;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.couple_members AS member
  WHERE member.couple_id = v_request.couple_id
  ORDER BY member.user_id
  FOR SHARE OF member;

  SELECT count(DISTINCT member.user_id)::integer
    INTO v_member_count
  FROM public.couple_members AS member
  WHERE member.couple_id = v_request.couple_id;

  IF v_member_count <> 2
    OR NOT EXISTS (
      SELECT 1
      FROM public.couple_members AS member
      WHERE member.couple_id = v_request.couple_id
        AND member.user_id = v_request.requester_id
    )
    OR NOT EXISTS (
      SELECT 1
      FROM public.couple_members AS member
      WHERE member.couple_id = v_request.couple_id
        AND member.user_id = v_request.recipient_id
    ) THEN
    RAISE EXCEPTION 'Conversation members have changed'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.conversations AS conversation
  WHERE conversation.id = v_request.conversation_id
    AND conversation.couple_id = v_request.couple_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation could not be deleted'
      USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.messages AS message
    WHERE message.conversation_id = v_request.conversation_id
  ) OR EXISTS (
    SELECT 1
    FROM public.message_receipts AS receipt
    WHERE receipt.conversation_id = v_request.conversation_id
  ) THEN
    RAISE EXCEPTION 'Conversation data remains after cascade'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.conversation_deletion_purge_tasks AS task
    SET status = 'completed',
        phase = 'verification',
        conversation_deleted = true,
        verification_completed = true,
        lease_until = NULL,
        completed_at = v_now,
        updated_at = v_now
  WHERE task.request_id = p_request_id;

  UPDATE public.conversation_deletion_requests AS request
    SET status = 'completed',
        completed_at = v_now,
        purge_phase = 'verification',
        purge_last_attempt_at = v_now,
        failure_reason = NULL
  WHERE request.id = p_request_id;

  RETURN true;
END
$function$;

REVOKE ALL ON FUNCTION public.request_conversation_deletion(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_conversation_deletion(uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.respond_to_conversation_deletion(uuid, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_conversation_deletion(uuid, boolean)
  TO authenticated;

REVOKE ALL ON FUNCTION public.claim_conversation_deletion_purge(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_conversation_deletion_purge(uuid, uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.claim_conversation_deletion_purge_recovery(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_conversation_deletion_purge_recovery(uuid)
  TO service_role;

REVOKE ALL ON FUNCTION public.record_conversation_deletion_purge_progress(uuid, uuid, text, boolean, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_conversation_deletion_purge_progress(uuid, uuid, text, boolean, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.complete_conversation_deletion_purge(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_conversation_deletion_purge(uuid, uuid)
  TO service_role;

ALTER FUNCTION public.request_conversation_deletion(uuid) OWNER TO postgres;
ALTER FUNCTION public.respond_to_conversation_deletion(uuid, boolean) OWNER TO postgres;
ALTER FUNCTION public.claim_conversation_deletion_purge(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.claim_conversation_deletion_purge_recovery(uuid) OWNER TO postgres;
ALTER FUNCTION public.record_conversation_deletion_purge_progress(uuid, uuid, text, boolean, text) OWNER TO postgres;
ALTER FUNCTION public.complete_conversation_deletion_purge(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.protect_conversation_deletion_storage_reference() OWNER TO postgres;

-- Publication nécessaire pour notifier les deux appareils des changements
-- de statut. Aucun worker ni aucune suppression n'est ajouté ici.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'conversation_deletion_requests'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_deletion_requests';
  END IF;
END
$$;

COMMIT;

-- POINTS À VALIDER AVANT APPLICATION :
-- 1. Vérifier les types UUID réels et toutes les contraintes FK existantes.
-- 2. Vérifier que couple_members.couple_id référence couples.id avec une FK
--    non différable et que l'insertion concurrente prend bien le verrou KEY SHARE.
-- 3. Vérifier l'unicité de (couple_members.couple_id, couple_members.user_id).
-- 4. Vérifier les politiques RLS et permissions réelles des tables concernées.
-- 5. Vérifier que la publication supabase_realtime existe et que les politiques
--    Realtime autorisent les deux membres à recevoir les changements.
-- 6. La future migration de purge devra accorder des droits minimaux au worker,
--    définir les transitions accepted -> purging -> completed/failed et vérifier
--    toutes les suppressions avant completed.
-- 7. Cette proposition ne modifie ni les comptes, ni les couples, ni les membres,
--    ni les messages, ni les reçus, ni les objets Storage.
