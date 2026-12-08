-- Durable, recipient-authored message receipts.
-- This migration extends the existing legacy table without replacing it.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.messages') IS NULL
    OR to_regclass('public.conversations') IS NULL
    OR to_regclass('public.couples') IS NULL
    OR to_regclass('public.couple_members') IS NULL THEN
    RAISE EXCEPTION 'Message receipt migration requires public.messages, public.conversations, public.couples, and public.couple_members';
  END IF;

  IF to_regclass('public.message_receipts') IS NULL THEN
    RAISE EXCEPTION 'Expected the existing public.message_receipts table; this migration never creates or replaces it';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication
    WHERE pubname = 'supabase_realtime'
  ) THEN
    RAISE EXCEPTION 'Message receipt migration requires the supabase_realtime publication';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'record_message_receipts'
  ) THEN
    RAISE EXCEPTION 'A public.record_message_receipts function already exists; inspect it before applying this migration';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.message_receipts'::regclass
      AND a.attname = 'id'
      AND a.atttypid = 'uuid'::regtype
      AND a.attnotnull
      AND NOT a.attisdropped
      AND EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attrdef AS d
        WHERE d.adrelid = a.attrelid
          AND d.adnum = a.attnum
      )
  ) THEN
    RAISE EXCEPTION 'Expected message_receipts.id to be a non-null UUID with a default';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.message_receipts'::regclass
      AND a.attname = 'message_id'
      AND a.atttypid = 'uuid'::regtype
      AND a.attnotnull
      AND NOT a.attisdropped
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.message_receipts'::regclass
      AND a.attname = 'user_id'
      AND a.atttypid = 'uuid'::regtype
      AND a.attnotnull
      AND NOT a.attisdropped
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.message_receipts'::regclass
      AND a.attname = 'read_at'
      AND a.atttypid = 'timestamptz'::regtype
      AND NOT a.attisdropped
      AND EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attrdef AS d
        WHERE d.adrelid = a.attrelid
          AND d.adnum = a.attnum
          AND pg_catalog.lower(
            pg_catalog.regexp_replace(
              pg_catalog.pg_get_expr(d.adbin, d.adrelid),
              '[[:space:]]+',
              '',
              'g'
            )
          ) IN ('now()', 'pg_catalog.now()')
      )
  ) THEN
    RAISE EXCEPTION 'Existing message_receipts column types, nullability, or read_at DEFAULT now() differ from the confirmed legacy schema';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS receipt_message
    JOIN pg_catalog.pg_attribute AS message_id
      ON message_id.attrelid = 'public.messages'::regclass
      AND message_id.attname = 'id'
      AND message_id.attnum > 0
      AND NOT message_id.attisdropped
    WHERE receipt_message.attrelid = 'public.message_receipts'::regclass
      AND receipt_message.attname = 'message_id'
      AND receipt_message.attnum > 0
      AND NOT receipt_message.attisdropped
      AND receipt_message.atttypid = message_id.atttypid
      AND receipt_message.atttypmod = message_id.atttypmod
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS message_conversation
    JOIN pg_catalog.pg_attribute AS conversation_id
      ON conversation_id.attrelid = 'public.conversations'::regclass
      AND conversation_id.attname = 'id'
      AND conversation_id.attnum > 0
      AND NOT conversation_id.attisdropped
    WHERE message_conversation.attrelid = 'public.messages'::regclass
      AND message_conversation.attname = 'conversation_id'
      AND message_conversation.attnum > 0
      AND NOT message_conversation.attisdropped
      AND message_conversation.atttypid = conversation_id.atttypid
      AND message_conversation.atttypmod = conversation_id.atttypmod
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS receipt_user
    JOIN pg_catalog.pg_attribute AS member_user
      ON member_user.attrelid = 'public.couple_members'::regclass
      AND member_user.attname = 'user_id'
      AND member_user.attnum > 0
      AND NOT member_user.attisdropped
    WHERE receipt_user.attrelid = 'public.message_receipts'::regclass
      AND receipt_user.attname = 'user_id'
      AND receipt_user.attnum > 0
      AND NOT receipt_user.attisdropped
      AND receipt_user.atttypid = member_user.atttypid
      AND receipt_user.atttypmod = member_user.atttypmod
  ) THEN
    RAISE EXCEPTION 'Receipt identifier types do not match the message, conversation, or membership relations';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.message_receipts'::regclass
      AND a.attname IN ('conversation_id', 'reader_id', 'opened_at', 'seen_at')
      AND NOT a.attisdropped
  ) THEN
    RAISE EXCEPTION 'One or more new receipt columns already exist; inspect the table before applying this migration';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.message_receipts'::regclass
      AND c.contype = 'p'
      AND (
        SELECT array_agg(a.attname::text ORDER BY k.ordinality)
        FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ordinality)
        JOIN pg_catalog.pg_attribute AS a
          ON a.attrelid = c.conrelid
          AND a.attnum = k.attnum
      ) = ARRAY['id']::text[]
  ) THEN
    RAISE EXCEPTION 'Expected the existing message_receipts primary key on id';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.message_receipts'::regclass
      AND c.contype = 'u'
      AND (
        SELECT array_agg(a.attname::text ORDER BY k.ordinality)
        FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ordinality)
        JOIN pg_catalog.pg_attribute AS a
          ON a.attrelid = c.conrelid
          AND a.attnum = k.attnum
      ) = ARRAY['message_id', 'user_id']::text[]
  ) THEN
    RAISE EXCEPTION 'Expected the existing unique constraint on (message_id, user_id)';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.message_receipts'::regclass
      AND c.contype = 'f'
      AND c.conkey = ARRAY[(
        SELECT a.attnum
        FROM pg_catalog.pg_attribute AS a
        WHERE a.attrelid = c.conrelid
          AND a.attname = 'message_id'
          AND NOT a.attisdropped
      )]::smallint[]
      AND c.confrelid = 'public.messages'::regclass
      AND c.confkey = ARRAY[(
        SELECT a.attnum
        FROM pg_catalog.pg_attribute AS a
        WHERE a.attrelid = c.confrelid
          AND a.attname = 'id'
          AND NOT a.attisdropped
      )]::smallint[]
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.message_receipts'::regclass
      AND c.contype = 'f'
      AND cardinality(c.conkey) = 1
      AND c.conkey[1] = (
        SELECT a.attnum
        FROM pg_catalog.pg_attribute AS a
        WHERE a.attrelid = c.conrelid
          AND a.attname = 'user_id'
          AND NOT a.attisdropped
      )
      AND c.confrelid = 'auth.users'::regclass
      AND c.confkey = ARRAY[(
        SELECT a.attnum
        FROM pg_catalog.pg_attribute AS a
        WHERE a.attrelid = 'auth.users'::regclass
          AND a.attname = 'id'
          AND NOT a.attisdropped
      )]::smallint[]
      AND c.confdeltype = 'c'
      AND c.confupdtype = 'a'
  ) THEN
    RAISE EXCEPTION 'Expected message_receipts.user_id to reference auth.users(id) ON DELETE CASCADE ON UPDATE NO ACTION';
  END IF;

  IF NOT (
    SELECT c.relrowsecurity
    FROM pg_catalog.pg_class AS c
    WHERE c.oid = 'public.message_receipts'::regclass
  ) THEN
    RAISE EXCEPTION 'Expected row-level security to be enabled on message_receipts';
  END IF;

  IF (
    SELECT count(*)
    FROM pg_catalog.pg_policy AS p
    WHERE p.polrelid = 'public.message_receipts'::regclass
  ) <> 2
    OR EXISTS (
      SELECT 1
      FROM pg_catalog.pg_policy AS p
      WHERE p.polrelid = 'public.message_receipts'::regclass
        AND p.polname NOT IN (
          'Members can view receipts',
          'Users can create own receipts'
        )
    )
    OR NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_policy AS p
      WHERE p.polrelid = 'public.message_receipts'::regclass
        AND p.polname = 'Members can view receipts'
    )
    OR NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_policy AS p
      WHERE p.polrelid = 'public.message_receipts'::regclass
        AND p.polname = 'Users can create own receipts'
    ) THEN
    RAISE EXCEPTION 'Unexpected message_receipts RLS policies; inspect them before applying this migration';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.message_receipts'::regclass
      AND c.conname IN (
        'message_receipts_conversation_id_fkey',
        'message_receipts_reader_matches_user',
        'message_receipts_read_at_matches_seen',
        'message_receipts_seen_requires_opened'
      )
  ) OR to_regclass('public.message_receipts_v2_conversation_reader_idx') IS NOT NULL THEN
    RAISE EXCEPTION 'A target receipt constraint or index name is already in use; inspect before applying this migration';
  END IF;
END
$$;

LOCK TABLE public.message_receipts IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  v_conversation_type text;
  v_reader_type text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.message_receipts LIMIT 1) THEN
    RAISE EXCEPTION 'message_receipts is not empty; refusing to infer receipt history';
  END IF;

  SELECT pg_catalog.format_type(a.atttypid, a.atttypmod)
    INTO v_conversation_type
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = 'public.conversations'::regclass
    AND a.attname = 'id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  SELECT pg_catalog.format_type(a.atttypid, a.atttypmod)
    INTO v_reader_type
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = 'public.message_receipts'::regclass
    AND a.attname = 'user_id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF v_conversation_type IS NULL OR v_reader_type IS NULL THEN
    RAISE EXCEPTION 'Could not derive conversation_id or reader_id type from the existing schema';
  END IF;

  EXECUTE pg_catalog.format(
    'ALTER TABLE public.message_receipts ADD COLUMN conversation_id %s',
    v_conversation_type
  );
  EXECUTE pg_catalog.format(
    'ALTER TABLE public.message_receipts ADD COLUMN reader_id %s',
    v_reader_type
  );
END
$$;

ALTER TABLE public.message_receipts
  ADD COLUMN opened_at timestamptz,
  ADD COLUMN seen_at timestamptz,
  ALTER COLUMN read_at DROP DEFAULT,
  ALTER COLUMN read_at DROP NOT NULL,
  ALTER COLUMN conversation_id SET NOT NULL,
  ALTER COLUMN reader_id SET NOT NULL;

ALTER TABLE public.message_receipts
  ADD CONSTRAINT message_receipts_conversation_id_fkey
    FOREIGN KEY (conversation_id) REFERENCES public.conversations (id) ON DELETE CASCADE,
  ADD CONSTRAINT message_receipts_reader_matches_user
    CHECK (reader_id = user_id),
  ADD CONSTRAINT message_receipts_read_at_matches_seen
    CHECK (read_at IS NOT DISTINCT FROM seen_at),
  ADD CONSTRAINT message_receipts_seen_requires_opened
    CHECK (seen_at IS NULL OR opened_at IS NOT NULL);

CREATE INDEX message_receipts_v2_conversation_reader_idx
  ON public.message_receipts (conversation_id, reader_id);

DROP POLICY "Members can view receipts" ON public.message_receipts;
DROP POLICY "Users can create own receipts" ON public.message_receipts;

CREATE POLICY message_receipts_select_participants
  ON public.message_receipts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.messages AS m
      JOIN public.conversations AS c
        ON c.id::text = m.conversation_id::text
      WHERE m.id::text = message_receipts.message_id::text
        AND m.conversation_id::text = message_receipts.conversation_id::text
        AND c.id::text = message_receipts.conversation_id::text
        AND m.sender_id::text <> message_receipts.reader_id::text
        AND (
          message_receipts.reader_id::text = (SELECT auth.uid()::text)
          OR m.sender_id::text = (SELECT auth.uid()::text)
        )
        AND EXISTS (
          SELECT 1
          FROM public.couple_members AS viewer_membership
          WHERE viewer_membership.couple_id::text = c.couple_id::text
            AND viewer_membership.user_id::text = (SELECT auth.uid()::text)
        )
        AND EXISTS (
          SELECT 1
          FROM public.couple_members AS reader_membership
          WHERE reader_membership.couple_id::text = c.couple_id::text
            AND reader_membership.user_id::text = message_receipts.reader_id::text
        )
        AND EXISTS (
          SELECT 1
          FROM public.couple_members AS sender_membership
          WHERE sender_membership.couple_id::text = c.couple_id::text
            AND sender_membership.user_id::text = m.sender_id::text
        )
    )
  );

REVOKE ALL ON TABLE public.message_receipts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.message_receipts TO authenticated;

-- Writes are only allowed through this validated, monotone RPC.
CREATE FUNCTION public.record_message_receipts(
  p_conversation_id text,
  p_message_ids text[],
  p_level text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_reader_id text := auth.uid()::text;
  v_couple_id text;
  v_now timestamptz := statement_timestamp();
  v_requested_count integer;
  v_eligible_count integer;
  v_changed_count integer;
BEGIN
  IF v_reader_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to record message receipts'
      USING ERRCODE = '42501';
  END IF;

  IF p_conversation_id IS NULL OR btrim(p_conversation_id) = ''
    OR p_message_ids IS NULL
    OR cardinality(p_message_ids) > 100
    OR p_level IS NULL
    OR p_level NOT IN ('opened', 'seen') THEN
    RAISE EXCEPTION 'Invalid message receipt request'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(p_message_ids) AS requested(message_id)
    WHERE requested.message_id IS NULL OR btrim(requested.message_id) = ''
  ) THEN
    RAISE EXCEPTION 'Message receipt IDs must not be empty'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(DISTINCT requested.message_id)::integer
    INTO v_requested_count
  FROM unnest(p_message_ids) AS requested(message_id);

  IF v_requested_count = 0 THEN
    RETURN 0;
  END IF;

  -- Resolve the couple only for a current member before acquiring any row lock.
  SELECT c.couple_id::text
    INTO v_couple_id
  FROM public.conversations AS c
  WHERE c.id::text = p_conversation_id
    AND EXISTS (
      SELECT 1
      FROM public.couple_members AS caller_membership
      WHERE caller_membership.couple_id::text = c.couple_id::text
        AND caller_membership.user_id::text = v_reader_id
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation is unavailable to this user'
      USING ERRCODE = '42501';
  END IF;

  -- FOR UPDATE conflicts with the KEY SHARE lock used by a foreign-key check
  -- when a concurrent row is inserted into couple_members.
  PERFORM 1
  FROM public.couples AS couple
  WHERE couple.id::text = v_couple_id
  FOR UPDATE OF couple;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Couple for conversation is unavailable'
      USING ERRCODE = '42501';
  END IF;

  -- Lock target messages and both membership rows only after locking the couple.
  PERFORM 1
  FROM public.messages AS m
  JOIN public.conversations AS c
    ON c.id::text = m.conversation_id::text
  JOIN public.couple_members AS reader_membership
    ON reader_membership.couple_id::text = c.couple_id::text
      AND reader_membership.user_id::text = v_reader_id
  JOIN public.couple_members AS sender_membership
    ON sender_membership.couple_id::text = c.couple_id::text
      AND sender_membership.user_id::text = m.sender_id::text
  WHERE c.id::text = p_conversation_id
    AND c.couple_id::text = v_couple_id
    AND m.id::text = ANY (p_message_ids)
    AND m.sender_id::text <> v_reader_id
  FOR SHARE OF m, c, reader_membership, sender_membership;

  -- Revalidate the exact two-member relationship and the whole batch under locks.
  SELECT count(DISTINCT m.id::text)::integer
    INTO v_eligible_count
  FROM public.messages AS m
  JOIN public.conversations AS c
    ON c.id::text = m.conversation_id::text
  JOIN public.couple_members AS cm
    ON cm.couple_id::text = c.couple_id::text
  WHERE c.id::text = p_conversation_id
    AND c.couple_id::text = v_couple_id
    AND m.id::text = ANY (p_message_ids)
    AND cm.user_id::text = v_reader_id
    AND m.sender_id::text <> v_reader_id
    AND EXISTS (
      SELECT 1
      FROM public.couple_members AS sender_membership
      WHERE sender_membership.couple_id::text = c.couple_id::text
        AND sender_membership.user_id::text = m.sender_id::text
    )
    AND (
      SELECT count(DISTINCT couple_membership.user_id::text)
      FROM public.couple_members AS couple_membership
      WHERE couple_membership.couple_id::text = c.couple_id::text
    ) = 2;

  IF v_eligible_count <> v_requested_count THEN
    RAISE EXCEPTION 'One or more messages are unavailable for this recipient and conversation'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.message_receipts (
    message_id,
    conversation_id,
    user_id,
    reader_id,
    read_at,
    opened_at,
    seen_at
  )
  SELECT DISTINCT
    m.id,
    m.conversation_id,
    cm.user_id,
    cm.user_id,
    CASE WHEN p_level = 'seen' THEN v_now ELSE NULL END,
    v_now,
    CASE WHEN p_level = 'seen' THEN v_now ELSE NULL END
  FROM public.messages AS m
  JOIN public.conversations AS c
    ON c.id::text = m.conversation_id::text
  JOIN public.couple_members AS cm
    ON cm.couple_id::text = c.couple_id::text
  WHERE c.id::text = p_conversation_id
    AND c.couple_id::text = v_couple_id
    AND m.id::text = ANY (p_message_ids)
    AND cm.user_id::text = v_reader_id
    AND m.sender_id::text <> v_reader_id
    AND EXISTS (
      SELECT 1
      FROM public.couple_members AS sender_membership
      WHERE sender_membership.couple_id::text = c.couple_id::text
        AND sender_membership.user_id::text = m.sender_id::text
    )
    AND (
      SELECT count(DISTINCT couple_membership.user_id::text)
      FROM public.couple_members AS couple_membership
      WHERE couple_membership.couple_id::text = c.couple_id::text
    ) = 2
  ON CONFLICT (message_id, user_id) DO UPDATE
    SET opened_at = COALESCE(message_receipts.opened_at, EXCLUDED.opened_at),
        seen_at = COALESCE(message_receipts.seen_at, EXCLUDED.seen_at),
        read_at = COALESCE(message_receipts.read_at, EXCLUDED.read_at)
    WHERE message_receipts.opened_at IS NULL
      OR (EXCLUDED.seen_at IS NOT NULL AND message_receipts.seen_at IS NULL);

  GET DIAGNOSTICS v_changed_count = ROW_COUNT;
  RETURN v_changed_count;
END
$function$;

REVOKE ALL ON FUNCTION public.record_message_receipts(text, text[], text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_message_receipts(text, text[], text)
  TO authenticated;
ALTER FUNCTION public.record_message_receipts(text, text[], text) OWNER TO postgres;

-- Keep the existing messages publication entry and add only the receipt table.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'message_receipts'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.message_receipts';
  END IF;
END
$$;

COMMIT;
