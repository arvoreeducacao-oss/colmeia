SET LOCAL check_function_bodies = false;

CREATE FUNCTION audit_copy_allows(source text, row_data jsonb) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
  SELECT CASE source
    WHEN 'read_audit' THEN
      (coalesce(row_data ->> 'subject_kind', '') <> 'report' AND coalesce(row_data ->> 'tier', '') <> 'listening')
      OR EXISTS (
        SELECT 1 FROM person_roles r
        WHERE r.role = 'listening_recipient' AND r.person_id::text = row_data ->> 'viewer_id'
      )
      OR EXISTS (
        SELECT 1 FROM listening_recipient_changes c WHERE c.person_id::text = row_data ->> 'viewer_id'
      )
    WHEN 'agent_actions' THEN
      coalesce(row_data ->> 'action', '') <> 'request_kind'
      AND coalesce(row_data ->> 'subject_ref', '') !~* 'listening'
    WHEN 'flow_approvals' THEN
      coalesce(row_data ->> 'subject_ref', '') !~* 'listening'
    ELSE true
  END
$$;

CREATE FUNCTION audit_copy_enqueue() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  picked text[];
  row_data jsonb := '{}'::jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM audit_copy_state WHERE active) THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'DELETE' THEN
    row_data := to_jsonb(OLD);
  ELSIF TG_OP IN ('INSERT', 'UPDATE') THEN
    row_data := to_jsonb(NEW);
  END IF;
  IF TG_OP <> 'TRUNCATE' AND NOT audit_copy_allows(TG_TABLE_NAME, row_data) THEN
    RETURN NULL;
  END IF;
  SELECT columns INTO picked FROM audit_copy_sources WHERE source = TG_TABLE_NAME;
  INSERT INTO audit_copy_queue (source, change, record)
  VALUES (TG_TABLE_NAME, lower(TG_OP), audit_copy_pick(row_data, picked));
  RETURN NULL;
END
$$;

CREATE FUNCTION audit_copy_pick(row_data jsonb, columns text[]) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    AS $$
  SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb) FROM jsonb_each(row_data) WHERE key = ANY (columns)
$$;

CREATE TABLE access_grants (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    system_id text NOT NULL,
    scope text,
    source text NOT NULL,
    position_id uuid,
    status text NOT NULL,
    granted_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    account_ref text,
    CONSTRAINT access_grants_source_check CHECK ((source = ANY (ARRAY['package'::text, 'manual'::text]))),
    CONSTRAINT access_grants_status_check CHECK ((status = ANY (ARRAY['active'::text, 'revoked'::text])))
);

CREATE TABLE access_outsiders (
    email text NOT NULL,
    marked_by uuid NOT NULL,
    marked_at timestamp with time zone NOT NULL
);

CREATE TABLE access_own_packages (
    person_id uuid NOT NULL,
    position_id uuid NOT NULL,
    items jsonb NOT NULL
);

CREATE TABLE access_package_items (
    position_id uuid NOT NULL,
    sort_order integer NOT NULL,
    system_id text NOT NULL,
    scope text
);

CREATE TABLE access_packages (
    position_id uuid NOT NULL
);

CREATE TABLE access_revocation_approvals (
    person_id uuid NOT NULL,
    approved_by uuid NOT NULL,
    approved_at timestamp with time zone NOT NULL
);

CREATE TABLE access_systems (
    id text NOT NULL,
    name text NOT NULL,
    icon text
);

CREATE TABLE access_tasks (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    system_id text NOT NULL,
    action text NOT NULL,
    reason text NOT NULL,
    scope text,
    from_position_id uuid,
    status text NOT NULL,
    created_at timestamp with time zone NOT NULL,
    closed_at timestamp with time zone,
    closed_by uuid,
    state text DEFAULT 'open'::text NOT NULL,
    error text,
    CONSTRAINT access_tasks_action_check CHECK ((action = ANY (ARRAY['grant'::text, 'revoke'::text]))),
    CONSTRAINT access_tasks_reason_check CHECK ((reason = ANY (ARRAY['joined'::text, 'position_changed'::text, 'package_changed'::text, 'offboarded'::text, 'requested'::text]))),
    CONSTRAINT access_tasks_state_check CHECK ((state = ANY (ARRAY['open'::text, 'running'::text, 'done'::text, 'error'::text]))),
    CONSTRAINT access_tasks_status_check CHECK ((status = ANY (ARRAY['open'::text, 'done'::text, 'dismissed'::text])))
);

CREATE TABLE agent_actions (
    id uuid NOT NULL,
    agent text NOT NULL,
    action text NOT NULL,
    subject_ref text NOT NULL,
    input jsonb NOT NULL,
    output jsonb,
    error text,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE agent_launches (
    key text NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    changed_by uuid,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT agent_launches_key_check CHECK ((key = ANY (ARRAY['one_on_one_nudges'::text, 'feedback_confirmation'::text, 'peer_feedback'::text, 'weekly_checkin'::text, 'climate_signals'::text, 'slack_direct_climate'::text])))
);

CREATE TABLE audit_copy_queue (
    id bigint NOT NULL,
    source text NOT NULL,
    change text NOT NULL,
    record jsonb NOT NULL,
    queued_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT audit_copy_queue_change_check CHECK ((change = ANY (ARRAY['snapshot'::text, 'insert'::text, 'update'::text, 'delete'::text, 'truncate'::text])))
);

CREATE SEQUENCE audit_copy_queue_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE audit_copy_queue_id_seq OWNED BY audit_copy_queue.id;

CREATE TABLE audit_copy_sources (
    source text NOT NULL,
    columns text[] NOT NULL
);

CREATE TABLE audit_copy_state (
    only_row boolean DEFAULT true NOT NULL,
    active boolean DEFAULT false NOT NULL,
    started_at timestamp with time zone,
    CONSTRAINT audit_copy_state_only_row_check CHECK (only_row)
);

CREATE TABLE careers_page_versions (
    page_key text NOT NULL,
    version integer NOT NULL,
    html text NOT NULL,
    css text NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT careers_page_versions_version_check CHECK ((version > 0))
);

CREATE TABLE careers_pages (
    page_key text NOT NULL,
    published_version integer NOT NULL,
    published_by uuid NOT NULL,
    published_at timestamp with time zone NOT NULL
);

CREATE TABLE checkin_alerts (
    survey_id uuid NOT NULL,
    group_key text NOT NULL,
    question_key text NOT NULL,
    current numeric(4,2) NOT NULL,
    previous numeric(4,2) NOT NULL,
    answers integer NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE checkin_surveys (
    survey_id uuid NOT NULL,
    week date NOT NULL,
    trend_read_at timestamp with time zone
);

CREATE TABLE climate_readings (
    id uuid NOT NULL,
    week date NOT NULL,
    groups jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE climate_slack_channels (
    channel_id text NOT NULL,
    name text NOT NULL,
    added_by uuid,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    joined_at timestamp with time zone
);

CREATE TABLE climate_slack_excluded_channels (
    channel_id text NOT NULL,
    name text NOT NULL,
    added_by uuid,
    added_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE conversation_climate (
    conversation_id uuid NOT NULL,
    team_id uuid,
    held_on date NOT NULL,
    kind text NOT NULL,
    sentiment smallint NOT NULL,
    themes text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT conversation_climate_kind_check CHECK ((kind = ANY (ARRAY['one_on_one'::text, 'results_meeting'::text, 'other'::text]))),
    CONSTRAINT conversation_climate_sentiment_check CHECK (((sentiment >= 1) AND (sentiment <= 5)))
);

CREATE TABLE conversation_feedbacks (
    id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    "position" integer NOT NULL,
    giver_id uuid NOT NULL,
    receiver_id uuid NOT NULL,
    given_at timestamp with time zone NOT NULL,
    content text NOT NULL,
    state text DEFAULT 'earlier'::text NOT NULL,
    decided_at timestamp with time zone,
    told_at timestamp with time zone,
    CONSTRAINT conversation_feedbacks_state_check CHECK ((state = ANY (ARRAY['earlier'::text, 'waiting'::text, 'confirmed'::text, 'refused'::text])))
);

CREATE TABLE conversation_notes (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    held_with uuid,
    held_on date NOT NULL,
    kind text NOT NULL,
    content text NOT NULL,
    written_by uuid NOT NULL,
    written_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT conversation_notes_kind_check CHECK ((kind = ANY (ARRAY['conversation'::text, 'feedback'::text])))
);

CREATE TABLE conversation_notices (
    recipient_id uuid NOT NULL,
    leader_id uuid NOT NULL,
    person_id uuid NOT NULL,
    since timestamp with time zone NOT NULL,
    reached boolean NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE conversation_rubric_versions (
    version integer NOT NULL,
    definition jsonb NOT NULL,
    source text NOT NULL,
    saved_by uuid,
    saved_at timestamp with time zone DEFAULT now() NOT NULL,
    published_by uuid,
    published_at timestamp with time zone,
    effective_from date,
    CONSTRAINT conversation_rubric_versions_source_check CHECK ((source = ANY (ARRAY['starter'::text, 'agent'::text, 'person'::text]))),
    CONSTRAINT conversation_rubric_versions_version_check CHECK ((version > 0))
);

CREATE TABLE conversations (
    id uuid NOT NULL,
    source text NOT NULL,
    external_id text NOT NULL,
    channel text NOT NULL,
    kind text NOT NULL,
    leader_id uuid,
    person_id uuid,
    participant_ids uuid[] NOT NULL,
    held_at timestamp with time zone NOT NULL,
    minutes integer,
    link text,
    rubric_version integer,
    signals text,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    conduct_judge_version integer,
    CONSTRAINT conversations_channel_check CHECK ((channel = ANY (ARRAY['meeting'::text, 'chat'::text]))),
    CONSTRAINT conversations_kind_check CHECK ((kind = ANY (ARRAY['one_on_one'::text, 'results_meeting'::text, 'other'::text]))),
    CONSTRAINT conversations_minutes_check CHECK ((minutes >= 0))
);

CREATE TABLE development_plans (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    leader_id uuid,
    source text NOT NULL,
    source_ref text,
    status text NOT NULL,
    draft text,
    content text,
    draft_attempts integer DEFAULT 0 NOT NULL,
    drafted_at timestamp with time zone,
    leader_notified_at timestamp with time zone,
    approved_by uuid,
    approved_at timestamp with time zone,
    actions_total integer DEFAULT 0 NOT NULL,
    actions_done integer DEFAULT 0 NOT NULL,
    next_due_on date,
    next_check_in_on date,
    last_check_in_at timestamp with time zone,
    closed_by uuid,
    closed_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT development_plans_source_check CHECK ((source = ANY (ARRAY['review'::text, 'request'::text]))),
    CONSTRAINT development_plans_status_check CHECK ((status = ANY (ARRAY['drafting'::text, 'to_approve'::text, 'active'::text, 'closed'::text])))
);

CREATE TABLE employer_brand_mentions (
    id uuid NOT NULL,
    url text NOT NULL,
    source text NOT NULL,
    site text NOT NULL,
    title text NOT NULL,
    excerpt text NOT NULL,
    published_on date,
    found_at timestamp with time zone DEFAULT now() NOT NULL,
    dismissed_at timestamp with time zone,
    dismissed_by uuid,
    CONSTRAINT employer_brand_mentions_source_check CHECK ((source = ANY (ARRAY['linkedin'::text, 'web'::text])))
);

CREATE TABLE employer_brand_reviews (
    id uuid NOT NULL,
    key text NOT NULL,
    source text NOT NULL,
    kind text NOT NULL,
    count integer NOT NULL,
    rating numeric(2,1),
    title text,
    url text,
    received_at timestamp with time zone NOT NULL,
    alerted_at timestamp with time zone,
    read_at timestamp with time zone,
    read_by uuid,
    CONSTRAINT employer_brand_reviews_count_check CHECK ((count > 0)),
    CONSTRAINT employer_brand_reviews_kind_check CHECK ((kind = ANY (ARRAY['employee_review'::text, 'interview_review'::text]))),
    CONSTRAINT employer_brand_reviews_rating_check CHECK (((rating >= (1)::numeric) AND (rating <= (5)::numeric))),
    CONSTRAINT employer_brand_reviews_source_check CHECK ((source = 'glassdoor'::text))
);

CREATE TABLE employer_brand_runs (
    id uuid NOT NULL,
    kind text NOT NULL,
    status text NOT NULL,
    found integer DEFAULT 0 NOT NULL,
    error text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT employer_brand_runs_kind_check CHECK ((kind = ANY (ARRAY['search'::text, 'digest'::text]))),
    CONSTRAINT employer_brand_runs_status_check CHECK ((status = ANY (ARRAY['running'::text, 'done'::text, 'failed'::text])))
);

CREATE TABLE employer_brand_terms (
    id uuid NOT NULL,
    kind text NOT NULL,
    term text NOT NULL,
    "position" integer NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT employer_brand_terms_kind_check CHECK ((kind = ANY (ARRAY['search'::text, 'ignore'::text])))
);

CREATE TABLE employer_brand_themes (
    id uuid NOT NULL,
    tone text NOT NULL,
    title text NOT NULL,
    review_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    mention_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    dismissed_at timestamp with time zone,
    dismissed_by uuid,
    CONSTRAINT employer_brand_themes_tone_check CHECK ((tone = ANY (ARRAY['praise'::text, 'complaint'::text])))
);

CREATE TABLE evidence_sources (
    scope text NOT NULL,
    sources text[] NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT evidence_sources_scope_check CHECK (((scope = 'company'::text) OR (scope ~ '^leader:[0-9a-f-]{36}$'::text)))
);

CREATE TABLE exit_asks (
    id uuid NOT NULL,
    request_id uuid,
    person_id uuid NOT NULL,
    asked_by uuid NOT NULL,
    last_day date,
    reason text,
    comment text,
    asked_at timestamp with time zone NOT NULL,
    cancelled_at timestamp with time zone,
    reminded_on date
);

CREATE TABLE exit_contacts (
    request_id uuid NOT NULL,
    person_id uuid NOT NULL,
    email text NOT NULL,
    confirmed_by uuid,
    confirmed_at timestamp with time zone NOT NULL
);

CREATE TABLE exit_reason_merges (
    key text NOT NULL,
    reason_id uuid NOT NULL,
    merged_by uuid,
    merged_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE exit_reasons (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    decided_by text NOT NULL,
    name text NOT NULL,
    former_names jsonb DEFAULT '[]'::jsonb NOT NULL,
    archived_at timestamp with time zone,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT exit_reasons_decided_by_check CHECK ((decided_by = ANY (ARRAY['person'::text, 'company'::text])))
);

CREATE TABLE exit_settings (
    id boolean DEFAULT true NOT NULL,
    own_asks boolean NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    leaders_read_reason boolean DEFAULT false NOT NULL,
    CONSTRAINT exit_settings_id_check CHECK (id)
);

CREATE TABLE exit_talks (
    request_id uuid NOT NULL,
    person_id uuid NOT NULL,
    happened_on date NOT NULL,
    held_by uuid,
    reason text,
    notes text NOT NULL,
    leaders_read_reason boolean DEFAULT false NOT NULL,
    recorded_by uuid,
    recorded_at timestamp with time zone NOT NULL
);

CREATE TABLE flow_approvals (
    id uuid NOT NULL,
    flow text NOT NULL,
    point text NOT NULL,
    subject_ref text NOT NULL,
    decision text NOT NULL,
    reason text,
    decided_by uuid NOT NULL,
    decided_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT flow_approvals_decision_check CHECK ((decision = ANY (ARRAY['approved'::text, 'rejected'::text])))
);

CREATE TABLE flow_lessons (
    id uuid NOT NULL,
    flow text NOT NULL,
    step text NOT NULL,
    scope_ref text NOT NULL,
    kind text NOT NULL,
    lesson text NOT NULL,
    author_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT flow_lessons_kind_check CHECK ((kind = ANY (ARRAY['rejection'::text, 'correction'::text, 'instruction'::text])))
);

CREATE TABLE flow_requests (
    id uuid NOT NULL,
    kind text NOT NULL,
    template_id uuid,
    template_version integer,
    subject_ref text NOT NULL,
    person_id uuid,
    title text NOT NULL,
    request_text text NOT NULL,
    requested_by uuid,
    source text NOT NULL,
    status text NOT NULL,
    plan jsonb,
    anchor_date date,
    card_id text,
    error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    CONSTRAINT flow_requests_kind_check CHECK ((kind = ANY (ARRAY['hiring'::text, 'admission'::text, 'position_change'::text, 'time_off'::text, 'offboarding'::text]))),
    CONSTRAINT flow_requests_source_check CHECK ((source = ANY (ARRAY['web'::text, 'slack'::text, 'mcp'::text, 'event'::text]))),
    CONSTRAINT flow_requests_status_check CHECK ((status = ANY (ARRAY['planning'::text, 'awaiting_plan_approval'::text, 'running'::text, 'done'::text, 'cancelled'::text, 'failed'::text])))
);

CREATE TABLE flow_slack_threads (
    subject_ref text NOT NULL,
    channel text NOT NULL,
    thread_ts text NOT NULL,
    slack_user text NOT NULL,
    person_id uuid NOT NULL,
    notified_status text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE flow_steps (
    id uuid NOT NULL,
    request_id uuid NOT NULL,
    "position" integer NOT NULL,
    key text NOT NULL,
    definition jsonb NOT NULL,
    owner text NOT NULL,
    approval text,
    assignee_id uuid,
    status text NOT NULL,
    due_date date,
    runs_on date,
    wake_at timestamp with time zone,
    note text,
    feedback text,
    output jsonb,
    attempts integer DEFAULT 0 NOT NULL,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT flow_steps_approval_check CHECK ((approval = ANY (ARRAY['people_team'::text, 'leader'::text, 'payroll'::text]))),
    CONSTRAINT flow_steps_owner_check CHECK ((owner = ANY (ARRAY['agent'::text, 'people_team'::text, 'leader'::text, 'payroll'::text, 'person'::text]))),
    CONSTRAINT flow_steps_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'waiting'::text, 'awaiting_approval'::text, 'done'::text, 'skipped'::text, 'failed'::text])))
);

CREATE TABLE flow_template_versions (
    template_id uuid NOT NULL,
    version integer NOT NULL,
    definition jsonb NOT NULL,
    saved_by uuid,
    saved_at timestamp with time zone DEFAULT now() NOT NULL,
    published_by uuid,
    published_at timestamp with time zone,
    CONSTRAINT flow_template_versions_version_check CHECK ((version > 0))
);

CREATE TABLE flow_templates (
    id uuid NOT NULL,
    kind text NOT NULL,
    name text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    CONSTRAINT flow_templates_kind_check CHECK ((kind = ANY (ARRAY['hiring'::text, 'admission'::text, 'position_change'::text, 'time_off'::text, 'offboarding'::text])))
);

CREATE TABLE goal_alerts (
    id uuid NOT NULL,
    goal_id uuid NOT NULL,
    leader_id uuid NOT NULL,
    reason text NOT NULL,
    message text NOT NULL,
    status text NOT NULL,
    sent boolean DEFAULT false NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT goal_alerts_reason_check CHECK ((reason = ANY (ARRAY['behind'::text, 'owner_flagged'::text, 'silent'::text]))),
    CONSTRAINT goal_alerts_status_check CHECK ((status = ANY (ARRAY['proposed'::text, 'approved'::text, 'dismissed'::text])))
);

CREATE TABLE goal_cycles (
    id uuid NOT NULL,
    name text NOT NULL,
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    status text NOT NULL,
    update_every_days integer DEFAULT 14 NOT NULL,
    opened_by uuid,
    opened_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_by uuid,
    closed_at timestamp with time zone,
    CONSTRAINT goal_cycles_check CHECK ((ends_on > starts_on)),
    CONSTRAINT goal_cycles_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text]))),
    CONSTRAINT goal_cycles_update_every_days_check CHECK (((update_every_days >= 7) AND (update_every_days <= 60)))
);

CREATE TABLE goal_updates (
    id uuid NOT NULL,
    goal_id uuid NOT NULL,
    author_id uuid,
    progress integer NOT NULL,
    confidence text NOT NULL,
    comment text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT goal_updates_confidence_check CHECK ((confidence = ANY (ARRAY['on_track'::text, 'at_risk'::text, 'off_track'::text]))),
    CONSTRAINT goal_updates_progress_check CHECK (((progress >= 0) AND (progress <= 100)))
);

CREATE TABLE goals (
    id uuid NOT NULL,
    cycle_id uuid NOT NULL,
    team_id uuid,
    person_id uuid,
    owner_id uuid NOT NULL,
    approver_id uuid,
    status text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    measure text DEFAULT ''::text NOT NULL,
    why text DEFAULT ''::text NOT NULL,
    evidence jsonb DEFAULT '[]'::jsonb NOT NULL,
    written jsonb,
    development_plan_id uuid,
    progress integer DEFAULT 0 NOT NULL,
    confidence text,
    note text,
    draft_attempts integer DEFAULT 0 NOT NULL,
    drafted_at timestamp with time zone,
    leader_notified_at timestamp with time zone,
    next_update_on date,
    asked_at timestamp with time zone,
    missed_updates integer DEFAULT 0 NOT NULL,
    last_update_at timestamp with time zone,
    approved_by uuid,
    approved_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT goals_check CHECK (((team_id IS NULL) <> (person_id IS NULL))),
    CONSTRAINT goals_confidence_check CHECK ((confidence = ANY (ARRAY['on_track'::text, 'at_risk'::text, 'off_track'::text]))),
    CONSTRAINT goals_progress_check CHECK (((progress >= 0) AND (progress <= 100))),
    CONSTRAINT goals_status_check CHECK ((status = ANY (ARRAY['drafting'::text, 'to_approve'::text, 'active'::text, 'done'::text, 'dropped'::text])))
);

CREATE TABLE gupy_applications (
    id bigint NOT NULL,
    gupy_job_id bigint NOT NULL,
    candidate_gupy_id bigint,
    candidate_name text,
    candidate_email text,
    current_step text,
    status text,
    score numeric,
    created_at timestamp with time zone,
    updated_at timestamp with time zone,
    ended_at timestamp with time zone,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    manual_candidate boolean DEFAULT false NOT NULL,
    rejection_reason text,
    rejection_notes bytea,
    search_text text
);

CREATE TABLE gupy_imports (
    id uuid NOT NULL,
    status text NOT NULL,
    started_by uuid,
    jobs integer DEFAULT 0 NOT NULL,
    applications integer DEFAULT 0 NOT NULL,
    failed_jobs integer DEFAULT 0 NOT NULL,
    error text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    heartbeat_at timestamp with time zone DEFAULT now() NOT NULL,
    last_job_id bigint,
    CONSTRAINT gupy_imports_status_check CHECK ((status = ANY (ARRAY['running'::text, 'completed'::text, 'partial'::text, 'failed'::text])))
);

CREATE TABLE gupy_jobs (
    id bigint NOT NULL,
    code text,
    name text NOT NULL,
    status text,
    type text,
    num_vacancies integer,
    department_name text,
    role_name text,
    branch_name text,
    publication_type text,
    created_at timestamp with time zone,
    updated_at timestamp with time zone,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    description text,
    responsibilities text,
    prerequisites text,
    additional_information text,
    published_at timestamp with time zone,
    closed_at timestamp with time zone,
    workplace_type text,
    last_frozen_at timestamp with time zone
);

CREATE TABLE gupy_resumes (
    candidate_gupy_id bigint NOT NULL,
    application_id bigint NOT NULL,
    applied_at timestamp with time zone NOT NULL,
    content bytea,
    imported_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE insights_notes (
    id uuid NOT NULL,
    week date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    findings jsonb NOT NULL
);

CREATE TABLE learning_lesson_completions (
    person_id uuid NOT NULL,
    track_id text NOT NULL,
    lesson_id text NOT NULL,
    completed_at timestamp with time zone NOT NULL,
    first_try smallint,
    CONSTRAINT learning_lesson_completions_first_try_check CHECK ((first_try >= 0))
);

CREATE TABLE learning_reminders (
    person_id uuid NOT NULL,
    track_id text NOT NULL,
    lesson_id text NOT NULL,
    sent_by uuid,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE learning_security_questions (
    id uuid NOT NULL,
    question text NOT NULL,
    verdict text NOT NULL,
    asked_at timestamp with time zone NOT NULL,
    CONSTRAINT learning_security_questions_verdict_check CHECK ((verdict = ANY (ARRAY['safe'::text, 'suspicious'::text, 'likely_scam'::text])))
);

CREATE TABLE learning_survey_answers (
    person_id uuid NOT NULL,
    track_id text NOT NULL,
    lesson_id text NOT NULL,
    answers text NOT NULL,
    answered_at timestamp with time zone NOT NULL
);

CREATE TABLE learning_survey_themes (
    id uuid NOT NULL,
    track_id text NOT NULL,
    lesson_id text NOT NULL,
    answer_count integer NOT NULL,
    themes text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE learning_track_completions (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    track_id text NOT NULL,
    completed_at timestamp with time zone NOT NULL
);

CREATE TABLE learning_track_types (
    id text NOT NULL,
    name text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE learning_tracks (
    id text NOT NULL,
    content jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE learning_visits (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    track_id text NOT NULL,
    lesson_id text NOT NULL,
    opened_at timestamp with time zone NOT NULL,
    seen_at timestamp with time zone NOT NULL,
    seconds integer DEFAULT 0 NOT NULL,
    CONSTRAINT learning_visits_seconds_check CHECK ((seconds >= 0))
);

CREATE TABLE listening_channel_key (
    singleton boolean DEFAULT true NOT NULL,
    id uuid NOT NULL,
    public_key text NOT NULL,
    ciphertext text NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listening_channel_key_singleton_check CHECK (singleton)
);

CREATE TABLE listening_envelopes (
    subject_kind text NOT NULL,
    subject_id uuid NOT NULL,
    field text NOT NULL,
    holder_kind text NOT NULL,
    holder_id uuid NOT NULL,
    wrapped_key text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listening_envelopes_holder_kind_check CHECK ((holder_kind = ANY (ARRAY['recipient'::text, 'recovery'::text, 'reporter'::text, 'channel'::text]))),
    CONSTRAINT listening_envelopes_subject_kind_check CHECK ((subject_kind = ANY (ARRAY['report'::text, 'message'::text, 'case'::text, 'channel'::text, 'audio'::text])))
);

CREATE TABLE listening_intakes (
    id uuid NOT NULL,
    content text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE listening_key_wraps (
    id uuid NOT NULL,
    key_id uuid NOT NULL,
    mode text NOT NULL,
    credential_id text,
    prf_salt text,
    kdf jsonb NOT NULL,
    wrapped_key text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listening_key_wraps_check CHECK (((mode = 'passkey'::text) = ((credential_id IS NOT NULL) AND (prf_salt IS NOT NULL)))),
    CONSTRAINT listening_key_wraps_mode_check CHECK ((mode = ANY (ARRAY['passkey'::text, 'phrase'::text])))
);

CREATE TABLE listening_messages (
    id uuid NOT NULL,
    report_id uuid NOT NULL,
    author text NOT NULL,
    author_id uuid,
    content text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listening_messages_author_check CHECK ((author = ANY (ARRAY['reporter'::text, 'recipient'::text]))),
    CONSTRAINT listening_messages_check CHECK (((author = 'recipient'::text) = (author_id IS NOT NULL)))
);

CREATE TABLE listening_recipient_approvals (
    request_id uuid NOT NULL,
    admin_id uuid NOT NULL,
    approved_at timestamp with time zone NOT NULL
);

CREATE TABLE listening_recipient_changes (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    change text NOT NULL,
    changed_by uuid NOT NULL,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    approved_by uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    CONSTRAINT listening_recipient_changes_change_check CHECK ((change = ANY (ARRAY['added'::text, 'removed'::text])))
);

CREATE TABLE listening_recipient_keys (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    public_key text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE listening_recipient_requests (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    created_at timestamp with time zone NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    closed_by uuid,
    closed_at timestamp with time zone,
    kind text DEFAULT 'recipient'::text NOT NULL,
    CONSTRAINT listening_recipient_requests_check CHECK (((status = 'open'::text) = (closed_at IS NULL))),
    CONSTRAINT listening_recipient_requests_check1 CHECK (((closed_by IS NULL) = (closed_at IS NULL))),
    CONSTRAINT listening_recipient_requests_kind_check CHECK ((kind = ANY (ARRAY['recipient'::text, 'recovery_holder'::text]))),
    CONSTRAINT listening_recipient_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'approved'::text, 'refused'::text, 'cancelled'::text])))
);

CREATE TABLE listening_recovery_holder (
    singleton boolean DEFAULT true NOT NULL,
    person_id uuid NOT NULL,
    set_by uuid NOT NULL,
    set_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT listening_recovery_holder_singleton_check CHECK (singleton)
);

CREATE TABLE listening_recovery_keys (
    id uuid NOT NULL,
    holder_id uuid NOT NULL,
    public_key text NOT NULL,
    uses integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    retired_at timestamp with time zone
);

CREATE TABLE listening_recovery_requests (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    key_id uuid NOT NULL,
    public_key text NOT NULL,
    wrap jsonb NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    device text,
    CONSTRAINT listening_recovery_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'completed'::text, 'cancelled'::text])))
);

CREATE TABLE listening_report_people (
    report_id uuid NOT NULL,
    person_id uuid NOT NULL,
    added_by uuid,
    added_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE listening_reports (
    id uuid NOT NULL,
    protocol text NOT NULL,
    access_hash text NOT NULL,
    channel text NOT NULL,
    identified boolean NOT NULL,
    reporter text,
    content text NOT NULL,
    excluded text[] DEFAULT '{}'::text[] NOT NULL,
    status text DEFAULT 'received'::text NOT NULL,
    received_on date NOT NULL,
    closed_at timestamp with time zone,
    reporter_public_key text,
    CONSTRAINT listening_reports_channel_check CHECK ((channel = ANY (ARRAY['slack'::text, 'web'::text]))),
    CONSTRAINT listening_reports_check CHECK ((identified = (reporter IS NOT NULL))),
    CONSTRAINT listening_reports_status_check CHECK ((status = ANY (ARRAY['received'::text, 'in_review'::text, 'closed'::text])))
);

CREATE VIEW listening_sealed_items AS
 SELECT 'report'::text AS kind,
    r.id AS subject_id,
    'content'::text AS field,
    r.id AS report_id,
    r.excluded,
    true AS reporter_reads
   FROM listening_reports r
  WHERE (r.content ~~ 'e2e1.%'::text)
UNION ALL
 SELECT 'report'::text AS kind,
    r.id AS subject_id,
    'reporter'::text AS field,
    r.id AS report_id,
    r.excluded,
    false AS reporter_reads
   FROM listening_reports r
  WHERE (r.reporter ~~ 'e2e1.%'::text)
UNION ALL
 SELECT 'message'::text AS kind,
    m.id AS subject_id,
    'text'::text AS field,
    r.id AS report_id,
    r.excluded,
    true AS reporter_reads
   FROM (listening_messages m
     JOIN listening_reports r ON ((r.id = m.report_id)))
  WHERE (m.content ~~ 'e2e1.%'::text);

CREATE TABLE mcp_clients (
    id text NOT NULL,
    name text NOT NULL,
    redirect_uris text[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE mcp_grants (
    token_hash text NOT NULL,
    kind text NOT NULL,
    client_id text NOT NULL,
    person_id uuid NOT NULL,
    redirect_uri text,
    code_challenge text,
    scope text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mcp_grants_kind_check CHECK ((kind = ANY (ARRAY['code'::text, 'access'::text, 'refresh'::text])))
);

CREATE TABLE memory_notes (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    kind text NOT NULL,
    content text NOT NULL,
    source text NOT NULL,
    author_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    removed_at timestamp with time zone,
    removed_by uuid,
    CONSTRAINT memory_notes_kind_check CHECK ((kind = ANY (ARRAY['profile'::text, 'moment'::text, 'preference'::text, 'history'::text]))),
    CONSTRAINT memory_notes_source_check CHECK ((source = ANY (ARRAY['people_team'::text, 'person'::text, 'agent'::text])))
);

CREATE TABLE office_desks (
    id uuid NOT NULL,
    island_id uuid NOT NULL,
    grid_row integer NOT NULL,
    grid_column integer NOT NULL,
    label text NOT NULL,
    note text,
    CONSTRAINT office_desks_grid_column_check CHECK ((grid_column >= 0)),
    CONSTRAINT office_desks_grid_row_check CHECK ((grid_row >= '-1'::integer))
);

CREATE TABLE office_floors (
    id uuid NOT NULL,
    name text NOT NULL,
    sort_order integer NOT NULL,
    width integer NOT NULL,
    height integer NOT NULL,
    CONSTRAINT office_floors_height_check CHECK ((height > 0)),
    CONSTRAINT office_floors_width_check CHECK ((width > 0))
);

CREATE TABLE office_islands (
    id uuid NOT NULL,
    floor_id uuid NOT NULL,
    sort_order integer NOT NULL,
    team_name text DEFAULT ''::text NOT NULL,
    x integer NOT NULL,
    y integer NOT NULL,
    grid_rows integer NOT NULL,
    grid_columns integer NOT NULL,
    head_desk boolean DEFAULT false NOT NULL,
    CONSTRAINT office_islands_grid_columns_check CHECK ((grid_columns > 0)),
    CONSTRAINT office_islands_grid_rows_check CHECK ((grid_rows > 0))
);

CREATE TABLE office_plan (
    singleton boolean DEFAULT true NOT NULL,
    revision integer NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT office_plan_revision_check CHECK ((revision >= 0)),
    CONSTRAINT office_plan_singleton_check CHECK (singleton)
);

CREATE TABLE office_room_holds (
    event_id text NOT NULL,
    room_id uuid NOT NULL,
    person_id uuid NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    CONSTRAINT office_room_holds_check CHECK ((ends_at >= starts_at))
);

CREATE TABLE office_rooms (
    id uuid NOT NULL,
    floor_id uuid NOT NULL,
    sort_order integer NOT NULL,
    name text NOT NULL,
    capacity integer NOT NULL,
    equipment text[] DEFAULT '{}'::text[] NOT NULL,
    x integer NOT NULL,
    y integer NOT NULL,
    width integer NOT NULL,
    height integer NOT NULL,
    calendar_id text,
    CONSTRAINT office_rooms_capacity_check CHECK ((capacity > 0)),
    CONSTRAINT office_rooms_height_check CHECK ((height > 0)),
    CONSTRAINT office_rooms_width_check CHECK ((width > 0))
);

CREATE TABLE office_seats (
    desk_id uuid NOT NULL,
    person_id uuid NOT NULL
);

CREATE TABLE office_zones (
    id uuid NOT NULL,
    floor_id uuid NOT NULL,
    sort_order integer NOT NULL,
    kind text NOT NULL,
    label text,
    x integer NOT NULL,
    y integer NOT NULL,
    width integer NOT NULL,
    height integer NOT NULL,
    CONSTRAINT office_zones_height_check CHECK ((height > 0)),
    CONSTRAINT office_zones_kind_check CHECK ((kind = ANY (ARRAY['kitchen'::text, 'reception'::text, 'elevators'::text, 'restrooms'::text, 'stairs'::text, 'booths'::text, 'entrance'::text, 'area'::text]))),
    CONSTRAINT office_zones_width_check CHECK ((width > 0))
);

CREATE TABLE one_on_one_calendar (
    leader_id uuid NOT NULL,
    person_id uuid NOT NULL,
    met_at timestamp with time zone,
    checked_at timestamp with time zone NOT NULL
);

CREATE TABLE org_theme_images (
    theme_key text NOT NULL,
    slot text NOT NULL,
    content_type text NOT NULL,
    bytes bytea NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT org_theme_images_bytes_check CHECK ((octet_length(bytes) <= 262144)),
    CONSTRAINT org_theme_images_content_type_check CHECK ((content_type = ANY (ARRAY['image/png'::text, 'image/svg+xml'::text, 'image/webp'::text]))),
    CONSTRAINT org_theme_images_slot_check CHECK ((slot = ANY (ARRAY['logo_light'::text, 'logo_dark'::text, 'mark'::text])))
);

CREATE TABLE org_themes (
    key text DEFAULT 'default'::text NOT NULL,
    name text NOT NULL,
    primary_color text,
    accent_color text,
    neutral text,
    font text NOT NULL,
    display_font text NOT NULL,
    radius text NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    pair text DEFAULT 'indigo'::text NOT NULL,
    on_primary_color text,
    CONSTRAINT org_themes_accent_color_check CHECK ((accent_color ~ '^#[0-9A-F]{6}$'::text)),
    CONSTRAINT org_themes_key_check CHECK ((key ~ '^[a-z0-9-]{1,40}$'::text)),
    CONSTRAINT org_themes_name_check CHECK (((length(name) >= 1) AND (length(name) <= 80))),
    CONSTRAINT org_themes_neutral_check CHECK ((neutral = ANY (ARRAY['cool'::text, 'warm'::text, 'pure'::text]))),
    CONSTRAINT org_themes_on_primary_color_check CHECK ((on_primary_color ~ '^#[0-9A-F]{6}$'::text)),
    CONSTRAINT org_themes_pair_check CHECK ((pair = ANY (ARRAY['honey'::text, 'indigo'::text, 'grape'::text, 'wine'::text, 'petrol'::text, 'cocoa'::text, 'graphite'::text, 'orange'::text, 'sky'::text, 'lime'::text, 'rose'::text]))),
    CONSTRAINT org_themes_primary_color_check CHECK ((primary_color ~ '^#[0-9A-F]{6}$'::text)),
    CONSTRAINT org_themes_radius_check CHECK ((radius = ANY (ARRAY['sharp'::text, 'soft'::text, 'round'::text])))
);

CREATE TABLE past_feedbacks (
    id integer NOT NULL,
    giver_id uuid,
    giver_name text NOT NULL,
    receiver_id uuid,
    receiver_source_id integer NOT NULL,
    receiver_name text NOT NULL,
    kind text NOT NULL,
    anonymous boolean NOT NULL,
    given_on date NOT NULL,
    content text,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    hidden_from_receiver boolean DEFAULT false NOT NULL,
    CONSTRAINT past_feedbacks_kind_check CHECK ((kind = ANY (ARRAY['positive'::text, 'constructive'::text, 'other'::text])))
);

CREATE TABLE past_review_cycles (
    id integer NOT NULL,
    name text NOT NULL,
    starts_on date,
    ends_on date,
    imported_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE past_reviews (
    id integer NOT NULL,
    cycle_id integer NOT NULL,
    person_id uuid,
    person_source_id integer NOT NULL,
    person_name text NOT NULL,
    released boolean NOT NULL,
    content text NOT NULL,
    imported_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE past_surveys (
    id integer NOT NULL,
    name text NOT NULL,
    starts_on date,
    ends_on date,
    answered integer NOT NULL,
    content text NOT NULL,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT past_surveys_answered_check CHECK ((answered >= 5))
);

CREATE TABLE peer_feedback_suggestions (
    person_id uuid NOT NULL,
    suggested_at timestamp with time zone NOT NULL
);

CREATE TABLE peer_feedbacks (
    id uuid NOT NULL,
    receiver_id uuid NOT NULL,
    giver_id uuid NOT NULL,
    started_by uuid NOT NULL,
    topic text,
    status text DEFAULT 'pending'::text NOT NULL,
    draft text,
    content text,
    shared_with_leader boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    asked_at timestamp with time zone,
    delivered_at timestamp with time zone,
    discarded_at timestamp with time zone,
    CONSTRAINT peer_feedbacks_check CHECK ((receiver_id <> giver_id)),
    CONSTRAINT peer_feedbacks_check1 CHECK (((started_by = receiver_id) OR (started_by = giver_id))),
    CONSTRAINT peer_feedbacks_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'asked'::text, 'confirming'::text, 'delivered'::text, 'discarded'::text, 'unreachable'::text])))
);

CREATE TABLE people (
    id uuid NOT NULL,
    name text NOT NULL,
    preferred_name text,
    work_email text NOT NULL,
    position_id uuid,
    team_id uuid,
    leader_id uuid,
    status text NOT NULL,
    start_date date,
    end_date date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    seniority_id uuid,
    CONSTRAINT people_status_check CHECK ((status = ANY (ARRAY['candidate_hired'::text, 'onboarding'::text, 'active'::text, 'on_leave'::text, 'offboarded'::text])))
);

CREATE TABLE performance_reviews (
    id uuid NOT NULL,
    cycle_id uuid NOT NULL,
    person_id uuid NOT NULL,
    reviewer_id uuid,
    status text NOT NULL,
    excluded_reason text,
    draft text,
    content text,
    placement text,
    draft_attempts integer DEFAULT 0 NOT NULL,
    drafted_at timestamp with time zone,
    notified_at timestamp with time zone,
    signed_by uuid,
    signed_at timestamp with time zone,
    calibrated_by uuid,
    calibrated_at timestamp with time zone,
    closed_by uuid,
    closed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    chased_at timestamp with time zone,
    self_status text,
    self_draft text,
    self_content text,
    self_draft_attempts integer DEFAULT 0 NOT NULL,
    self_drafted_at timestamp with time zone,
    self_notified_at timestamp with time zone,
    self_chased_at timestamp with time zone,
    self_signed_at timestamp with time zone,
    CONSTRAINT performance_reviews_excluded_reason_check CHECK ((excluded_reason = ANY (ARRAY['too_new'::text, 'probation'::text, 'no_leader'::text]))),
    CONSTRAINT performance_reviews_self_status_check CHECK ((self_status = ANY (ARRAY['drafting'::text, 'to_sign'::text, 'signed'::text]))),
    CONSTRAINT performance_reviews_status_check CHECK ((status = ANY (ARRAY['excluded'::text, 'drafting'::text, 'to_sign'::text, 'signed'::text, 'closed'::text])))
);

CREATE TABLE person_fields (
    person_id uuid NOT NULL,
    field text NOT NULL,
    tier text NOT NULL,
    key_id text NOT NULL,
    ciphertext bytea NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT person_fields_tier_check CHECK ((tier = ANY (ARRAY['personal'::text, 'pay'::text, 'health'::text, 'self_declared'::text, 'development'::text, 'listening'::text])))
);

CREATE TABLE person_position_corrections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    person_id uuid NOT NULL,
    from_position_id uuid,
    to_position_id uuid,
    from_seniority_id uuid,
    to_seniority_id uuid,
    corrected_by uuid,
    corrected_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE person_roles (
    person_id uuid NOT NULL,
    role text NOT NULL,
    granted_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT person_roles_role_check CHECK ((role = ANY (ARRAY['people_team'::text, 'payroll'::text, 'listening_recipient'::text, 'admin'::text])))
);

CREATE TABLE phishing_campaigns (
    id uuid NOT NULL,
    name text NOT NULL,
    scenario_keys text[] NOT NULL,
    audience jsonb NOT NULL,
    plan jsonb NOT NULL,
    status text NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone NOT NULL,
    started_by uuid,
    started_at timestamp with time zone,
    round integer NOT NULL,
    next_round_at timestamp with time zone,
    track_id text,
    CONSTRAINT phishing_campaigns_round_check CHECK ((round >= 0)),
    CONSTRAINT phishing_campaigns_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'running'::text, 'paused'::text, 'finished'::text])))
);

CREATE TABLE phishing_events (
    id uuid NOT NULL,
    at timestamp with time zone NOT NULL,
    kind text NOT NULL,
    track_id text,
    scenario_key text,
    actor_id uuid,
    count integer,
    step_id text
);

CREATE TABLE phishing_outcomes (
    send_id uuid NOT NULL,
    kind text NOT NULL,
    at timestamp with time zone NOT NULL,
    CONSTRAINT phishing_outcomes_kind_check CHECK ((kind = ANY (ARRAY['clicked'::text, 'submitted'::text, 'reported'::text])))
);

CREATE TABLE phishing_sends (
    id uuid NOT NULL,
    campaign_id uuid,
    person_id uuid NOT NULL,
    scenario_key text,
    token text NOT NULL,
    scheduled_for timestamp with time zone NOT NULL,
    state text NOT NULL,
    sent_at timestamp with time zone,
    test boolean NOT NULL,
    step_id text,
    round integer,
    kind text DEFAULT 'bait'::text NOT NULL,
    review text,
    CONSTRAINT phishing_sends_bait_scenario CHECK (((kind = 'plain'::text) OR (scenario_key IS NOT NULL))),
    CONSTRAINT phishing_sends_kind_check CHECK ((kind = ANY (ARRAY['bait'::text, 'plain'::text]))),
    CONSTRAINT phishing_sends_review_check CHECK ((review = ANY (ARRAY['pending'::text, 'approved'::text]))),
    CONSTRAINT phishing_sends_round_check CHECK ((round >= 1)),
    CONSTRAINT phishing_sends_state_check CHECK ((state = ANY (ARRAY['scheduled'::text, 'sent'::text, 'failed'::text, 'canceled'::text])))
);

CREATE TABLE phishing_settings (
    id boolean DEFAULT true NOT NULL,
    paused boolean NOT NULL,
    review boolean NOT NULL,
    CONSTRAINT phishing_settings_id_check CHECK (id)
);

CREATE TABLE policies (
    id uuid NOT NULL,
    slug text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE policy_notices (
    id uuid NOT NULL,
    policy_id uuid NOT NULL,
    version integer NOT NULL,
    title text NOT NULL,
    audience text NOT NULL,
    message text NOT NULL,
    edited boolean DEFAULT false NOT NULL,
    recipients integer DEFAULT 0 NOT NULL,
    status text NOT NULL,
    sent integer DEFAULT 0 NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT policy_notices_audience_check CHECK ((audience = ANY (ARRAY['everyone'::text, 'leaders'::text]))),
    CONSTRAINT policy_notices_status_check CHECK ((status = ANY (ARRAY['proposed'::text, 'sent'::text, 'dismissed'::text])))
);

CREATE TABLE policy_questions (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    channel text NOT NULL,
    question text NOT NULL,
    topic text NOT NULL,
    answered boolean NOT NULL,
    asked_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT policy_questions_channel_check CHECK ((channel = ANY (ARRAY['slack'::text, 'web'::text])))
);

CREATE TABLE policy_topics (
    topic text NOT NULL,
    status text NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT policy_topics_status_check CHECK ((status = ANY (ARRAY['drafted'::text, 'dismissed'::text])))
);

CREATE TABLE policy_versions (
    policy_id uuid NOT NULL,
    version integer NOT NULL,
    title text NOT NULL,
    audience text NOT NULL,
    body text NOT NULL,
    ai_sections text[] DEFAULT '{}'::text[] NOT NULL,
    saved_by uuid,
    saved_at timestamp with time zone DEFAULT now() NOT NULL,
    published_by uuid,
    published_at timestamp with time zone,
    CONSTRAINT policy_versions_audience_check CHECK ((audience = ANY (ARRAY['everyone'::text, 'leaders'::text])))
);

CREATE TABLE position_merge_people (
    merge_id uuid NOT NULL,
    person_id uuid NOT NULL,
    from_position_id uuid NOT NULL,
    from_seniority_id uuid,
    to_seniority_id uuid
);

CREATE TABLE position_merges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    position_id uuid NOT NULL,
    changes jsonb NOT NULL,
    merged_by uuid,
    merged_at timestamp with time zone DEFAULT now() NOT NULL,
    undone_by uuid,
    undone_at timestamp with time zone
);

CREATE TABLE positions (
    id uuid NOT NULL,
    title text NOT NULL,
    level text,
    track text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    former_names jsonb DEFAULT '[]'::jsonb NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    merged_into uuid,
    merged_seniority_id uuid,
    CONSTRAINT positions_track_check CHECK ((track = ANY (ARRAY['individual'::text, 'leadership'::text])))
);

CREATE TABLE probation_checkins (
    id uuid NOT NULL,
    checkpoint_id uuid NOT NULL,
    respondent text NOT NULL,
    respondent_id uuid NOT NULL,
    asked_at timestamp with time zone,
    answer text,
    answered_at timestamp with time zone,
    CONSTRAINT probation_checkins_respondent_check CHECK ((respondent = ANY (ARRAY['person'::text, 'leader'::text])))
);

CREATE TABLE probation_checkpoints (
    id uuid NOT NULL,
    period_id uuid NOT NULL,
    day integer NOT NULL,
    ask_on date NOT NULL,
    read_on date NOT NULL,
    due_on date NOT NULL,
    status text DEFAULT 'scheduled'::text NOT NULL,
    reading text,
    read_at timestamp with time zone,
    read_attempts integer DEFAULT 0 NOT NULL,
    decision text,
    decision_note text,
    decided_by uuid,
    decided_at timestamp with time zone,
    called_at timestamp with time zone,
    overdue_called_at timestamp with time zone,
    CONSTRAINT probation_checkpoints_day_check CHECK (((day >= 1) AND (day <= 365))),
    CONSTRAINT probation_checkpoints_decision_check CHECK ((decision = ANY (ARRAY['continue'::text, 'end'::text]))),
    CONSTRAINT probation_checkpoints_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'asking'::text, 'ready'::text, 'decided'::text, 'missed'::text, 'closed'::text])))
);

CREATE TABLE probation_periods (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    start_date date NOT NULL,
    application_id uuid,
    partner_id uuid,
    source text NOT NULL,
    started_by uuid,
    status text DEFAULT 'open'::text NOT NULL,
    cancel_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    CONSTRAINT probation_periods_source_check CHECK ((source = ANY (ARRAY['admission'::text, 'people_team'::text]))),
    CONSTRAINT probation_periods_status_check CHECK ((status = ANY (ARRAY['open'::text, 'confirmed'::text, 'ended'::text, 'cancelled'::text])))
);

CREATE TABLE probation_question_drafts (
    only_row boolean DEFAULT true NOT NULL,
    person text[] NOT NULL,
    leader text[] NOT NULL,
    approved_at timestamp with time zone,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT probation_question_drafts_only_row_check CHECK (only_row)
);

CREATE TABLE probation_question_parts (
    respondent text NOT NULL,
    questions text[] NOT NULL,
    approved_at timestamp with time zone,
    last_approved_at timestamp with time zone,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT probation_question_parts_respondent_check CHECK ((respondent = ANY (ARRAY['person'::text, 'leader'::text])))
);

CREATE TABLE probation_questions (
    id uuid NOT NULL,
    respondent text NOT NULL,
    "position" integer NOT NULL,
    text text NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT probation_questions_respondent_check CHECK ((respondent = ANY (ARRAY['person'::text, 'leader'::text])))
);

CREATE TABLE pulse_answers (
    id uuid NOT NULL,
    survey_id uuid NOT NULL,
    team_id uuid,
    identified_person_id uuid,
    content text NOT NULL
);

CREATE TABLE pulse_invites (
    id uuid NOT NULL,
    survey_id uuid NOT NULL,
    person_id uuid NOT NULL,
    team_id uuid,
    status text DEFAULT 'pending'::text NOT NULL,
    batch integer DEFAULT 0 NOT NULL,
    follow_ups integer DEFAULT 0 NOT NULL,
    draft text,
    asked_at timestamp with time zone,
    answered_at timestamp with time zone,
    CONSTRAINT pulse_invites_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'unreachable'::text, 'asked'::text, 'answering'::text, 'confirming'::text, 'answered'::text, 'closed'::text])))
);

CREATE TABLE pulse_surveys (
    id uuid NOT NULL,
    kind text NOT NULL,
    name text NOT NULL,
    questions jsonb NOT NULL,
    team_ids uuid[],
    opens_on date NOT NULL,
    closes_on date NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    opened_at timestamp with time zone,
    closed_at timestamp with time zone,
    themes_at timestamp with time zone,
    CONSTRAINT pulse_surveys_check CHECK ((closes_on >= opens_on)),
    CONSTRAINT pulse_surveys_kind_check CHECK ((kind = ANY (ARRAY['survey'::text, 'pulse'::text]))),
    CONSTRAINT pulse_surveys_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'open'::text, 'closed'::text])))
);

CREATE TABLE pulse_themes (
    survey_id uuid NOT NULL,
    group_key text NOT NULL,
    answers integer NOT NULL,
    content text NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE quick_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    place text NOT NULL,
    title text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    url text NOT NULL,
    contracts text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT quick_links_place_check CHECK ((place = ANY (ARRAY['benefits'::text, 'journey'::text])))
);

CREATE TABLE read_audit (
    id bigint NOT NULL,
    viewer_id uuid,
    subject_id uuid NOT NULL,
    field text NOT NULL,
    tier text NOT NULL,
    purpose text NOT NULL,
    allowed boolean NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL,
    agent text,
    subject_kind text DEFAULT 'person'::text NOT NULL,
    CONSTRAINT read_audit_reader_check CHECK (((viewer_id IS NULL) <> (agent IS NULL)))
);

CREATE SEQUENCE read_audit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE read_audit_id_seq OWNED BY read_audit.id;

CREATE TABLE recruiting_application_events (
    id uuid NOT NULL,
    application_id uuid NOT NULL,
    type text NOT NULL,
    actor_id uuid,
    summary text NOT NULL,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE recruiting_applications (
    id uuid NOT NULL,
    opening_id uuid NOT NULL,
    candidate_id uuid NOT NULL,
    source text NOT NULL,
    resume_text text NOT NULL,
    assessment_answer text NOT NULL,
    stage text NOT NULL,
    status text NOT NULL,
    screened_at timestamp with time zone,
    score numeric(3,1),
    screening jsonb,
    rejected_at timestamp with time zone,
    rejected_stage text,
    rejection_reason text,
    rejected_by uuid,
    feedback text,
    feedback_status text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    taken_over_by uuid,
    taken_over_at timestamp with time zone,
    resume_file bytea,
    linkedin_url text,
    answers text,
    heard_from text,
    referred_by text,
    contact_consent_at timestamp with time zone,
    feedback_due_at timestamp with time zone,
    feedback_approved_by uuid,
    feedback_claimed_at timestamp with time zone,
    contact_name text,
    contact_phone text,
    contact_phone_index text,
    offered_name text,
    offered_phone text,
    offered_phone_index text,
    offered_at timestamp with time zone,
    CONSTRAINT recruiting_applications_feedback_status_check CHECK ((feedback_status = ANY (ARRAY['pending'::text, 'sent'::text]))),
    CONSTRAINT recruiting_applications_heard_from_check CHECK ((heard_from = ANY (ARRAY['linkedin'::text, 'referral'::text, 'instagram'::text, 'company_site'::text, 'job_board'::text, 'other'::text]))),
    CONSTRAINT recruiting_applications_score_check CHECK (((score >= (0)::numeric) AND (score <= (10)::numeric))),
    CONSTRAINT recruiting_applications_status_check CHECK ((status = ANY (ARRAY['active'::text, 'rejected'::text, 'hired'::text, 'withdrawn'::text]))),
    CONSTRAINT recruiting_applications_takeover_check CHECK (((taken_over_by IS NULL) = (taken_over_at IS NULL)))
);

CREATE TABLE recruiting_call_exercises (
    id uuid NOT NULL,
    title text NOT NULL,
    objective text NOT NULL,
    instructions text NOT NULL,
    section_title text,
    base_content text NOT NULL,
    cases jsonb NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_call_exercises_status_check CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text])))
);

CREATE TABLE recruiting_call_plans (
    opening_id uuid NOT NULL,
    scenario_ids jsonb NOT NULL,
    exercise_id uuid,
    pitch text,
    invite_days integer DEFAULT 7 NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_call_plans_invite_days_check CHECK (((invite_days >= 1) AND (invite_days <= 30))),
    CONSTRAINT recruiting_call_plans_scenario_ids_check CHECK ((jsonb_typeof(scenario_ids) = 'array'::text))
);

CREATE TABLE recruiting_call_scenarios (
    id uuid NOT NULL,
    title text NOT NULL,
    kind text NOT NULL,
    difficulty text NOT NULL,
    persona_name text NOT NULL,
    persona_role text NOT NULL,
    school_name text NOT NULL,
    persona jsonb NOT NULL,
    briefing jsonb NOT NULL,
    objective text NOT NULL,
    scorecard jsonb NOT NULL,
    eval_prompt text,
    voice_id text,
    estimated_minutes integer DEFAULT 5 NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_call_scenarios_difficulty_check CHECK ((difficulty = ANY (ARRAY['easy'::text, 'medium'::text, 'hard'::text]))),
    CONSTRAINT recruiting_call_scenarios_estimated_minutes_check CHECK ((estimated_minutes > 0)),
    CONSTRAINT recruiting_call_scenarios_kind_check CHECK ((kind = ANY (ARRAY['cold_call'::text, 'objection'::text, 'callback'::text]))),
    CONSTRAINT recruiting_call_scenarios_status_check CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text])))
);

CREATE TABLE recruiting_candidates (
    id uuid NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    phone text,
    city text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    email_index text,
    phone_index text
);

CREATE TABLE recruiting_coding_activity (
    id uuid NOT NULL,
    actor_id uuid NOT NULL,
    action text NOT NULL,
    target text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_coding_activity_action_check CHECK ((action = ANY (ARRAY['challenge_added'::text, 'challenge_imported'::text, 'challenge_changed'::text, 'challenge_published'::text, 'challenge_unpublished'::text, 'challenge_archived'::text, 'kit_saved'::text])))
);

CREATE TABLE recruiting_coding_agents (
    session_id uuid NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    recording text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    merged_at timestamp with time zone,
    closed_at timestamp with time zone,
    changes jsonb,
    CONSTRAINT recruiting_coding_agents_key_check CHECK ((key ~ '^agent-[0-9]{1,3}$'::text)),
    CONSTRAINT recruiting_coding_agents_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 40)))
);

CREATE TABLE recruiting_coding_ai_calls (
    id uuid NOT NULL,
    session_id uuid NOT NULL,
    model text NOT NULL,
    prompt text,
    response text,
    tools jsonb DEFAULT '[]'::jsonb NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    cost_usd numeric(10,4) DEFAULT 0 NOT NULL,
    status integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    agent_key text DEFAULT 'main'::text NOT NULL,
    CONSTRAINT recruiting_coding_ai_calls_cost_usd_check CHECK ((cost_usd >= (0)::numeric)),
    CONSTRAINT recruiting_coding_ai_calls_input_tokens_check CHECK ((input_tokens >= 0)),
    CONSTRAINT recruiting_coding_ai_calls_output_tokens_check CHECK ((output_tokens >= 0))
);

CREATE TABLE recruiting_coding_challenges (
    id uuid NOT NULL,
    title text NOT NULL,
    brief text NOT NULL,
    starter_files jsonb NOT NULL,
    setup_command text,
    hidden_files jsonb DEFAULT '[]'::jsonb NOT NULL,
    checks jsonb NOT NULL,
    rubric text NOT NULL,
    model text NOT NULL,
    duration_minutes integer DEFAULT 90 NOT NULL,
    budget_usd numeric(6,2) DEFAULT 5 NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    traps jsonb DEFAULT '[]'::jsonb NOT NULL,
    reference_files jsonb DEFAULT '[]'::jsonb NOT NULL,
    check_report jsonb,
    check_task_arn text,
    checked_at timestamp with time zone,
    visible_command text,
    area text,
    level text,
    kind text DEFAULT 'code'::text NOT NULL,
    CONSTRAINT recruiting_coding_challenges_budget_usd_check CHECK ((budget_usd > (0)::numeric)),
    CONSTRAINT recruiting_coding_challenges_duration_minutes_check CHECK (((duration_minutes >= 5) AND (duration_minutes <= 600))),
    CONSTRAINT recruiting_coding_challenges_kind_check CHECK ((kind = ANY (ARRAY['code'::text, 'screen'::text]))),
    CONSTRAINT recruiting_coding_challenges_level_check CHECK ((level = ANY (ARRAY['junior'::text, 'mid'::text, 'senior'::text]))),
    CONSTRAINT recruiting_coding_challenges_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'checking'::text, 'error'::text, 'active'::text, 'archived'::text])))
);

CREATE TABLE recruiting_coding_events (
    id uuid NOT NULL,
    session_id uuid NOT NULL,
    kind text NOT NULL,
    actor_id uuid,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_coding_events_kind_check CHECK ((kind = ANY (ARRAY['extend'::text, 'cut_ai'::text, 'end'::text, 'paste'::text, 'test_run'::text, 'file_open'::text, 'browse'::text, 'file_save'::text, 'agent_open'::text, 'agent_rename'::text, 'agent_merge'::text, 'agent_close'::text, 'restart'::text, 'browser_release'::text, 'browser_change'::text])))
);

CREATE TABLE recruiting_coding_prep_progress (
    trial_id uuid NOT NULL,
    sections_read text[] DEFAULT '{}'::text[] NOT NULL,
    opened_at timestamp with time zone NOT NULL,
    seen_at timestamp with time zone NOT NULL,
    steps_done text[] DEFAULT '{}'::text[] NOT NULL
);

CREATE TABLE recruiting_coding_recordings (
    session_id uuid NOT NULL,
    recording text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE recruiting_coding_remarks (
    id uuid NOT NULL,
    session_id uuid NOT NULL,
    kind text NOT NULL,
    author_id uuid NOT NULL,
    at_seconds integer NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_coding_remarks_at_seconds_check CHECK ((at_seconds >= 0)),
    CONSTRAINT recruiting_coding_remarks_kind_check CHECK ((kind = ANY (ARRAY['message'::text, 'note'::text])))
);

CREATE TABLE recruiting_coding_reviews (
    id uuid NOT NULL,
    session_id uuid NOT NULL,
    reviewer_id uuid NOT NULL,
    criteria jsonb DEFAULT '[]'::jsonb NOT NULL,
    traps jsonb DEFAULT '[]'::jsonb NOT NULL,
    comment text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE recruiting_coding_sessions (
    id uuid NOT NULL,
    trial_id uuid NOT NULL,
    challenge_id uuid,
    status text NOT NULL,
    task_arn text,
    sealed_task_arn text,
    agent_host text,
    gateway_key_hash text NOT NULL,
    budget_usd numeric(6,2) NOT NULL,
    spent_usd numeric(10,4) DEFAULT 0 NOT NULL,
    diff text,
    checks_result jsonb,
    evaluation jsonb,
    score numeric(3,1),
    error text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    deadline_at timestamp with time zone NOT NULL,
    submitted_at timestamp with time zone,
    finished_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    ai_cut_at timestamp with time zone,
    extra_minutes integer DEFAULT 0 NOT NULL,
    decision text,
    decided_by uuid,
    decided_at timestamp with time zone,
    "position" integer DEFAULT 0 NOT NULL,
    practice boolean DEFAULT false NOT NULL,
    defense text,
    restarted_at timestamp with time zone,
    browser_key_hash text,
    browser_released_at timestamp with time zone,
    CONSTRAINT recruiting_coding_sessions_budget_usd_check CHECK ((budget_usd > (0)::numeric)),
    CONSTRAINT recruiting_coding_sessions_challenge_check CHECK ((practice OR (challenge_id IS NOT NULL))),
    CONSTRAINT recruiting_coding_sessions_decision_check CHECK ((decision = ANY (ARRAY['advance'::text, 'talk'::text, 'reject'::text]))),
    CONSTRAINT recruiting_coding_sessions_extra_minutes_check CHECK (((extra_minutes >= 0) AND (extra_minutes <= 240))),
    CONSTRAINT recruiting_coding_sessions_position_check CHECK ((("position" >= 0) AND ("position" < 10))),
    CONSTRAINT recruiting_coding_sessions_score_check CHECK (((score >= (0)::numeric) AND (score <= (10)::numeric))),
    CONSTRAINT recruiting_coding_sessions_spent_usd_check CHECK ((spent_usd >= (0)::numeric)),
    CONSTRAINT recruiting_coding_sessions_status_check CHECK ((status = ANY (ARRAY['starting'::text, 'running'::text, 'grading'::text, 'done'::text, 'failed'::text])))
);

CREATE TABLE recruiting_coding_setups (
    trial_id uuid NOT NULL,
    setup text NOT NULL,
    installed jsonb,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    has_keys boolean DEFAULT false NOT NULL
);

CREATE TABLE recruiting_coding_snapshots (
    session_id uuid NOT NULL,
    snapshot text NOT NULL,
    taken_at timestamp with time zone NOT NULL
);

CREATE TABLE recruiting_contact_blocks (
    email_index text NOT NULL,
    blocked_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE recruiting_guidance (
    scope text NOT NULL,
    body text NOT NULL,
    updated_by uuid NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_guidance_scope_check CHECK (((scope = 'company'::text) OR (scope ~~ 'opening:%'::text)))
);

CREATE TABLE recruiting_internal_applicants (
    application_id uuid NOT NULL,
    person_id uuid NOT NULL,
    marked_by uuid,
    reading text,
    suggestion text,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_internal_applicants_suggestion_check CHECK ((suggestion = ANY (ARRAY['advance'::text, 'reject'::text, 'unsure'::text])))
);

CREATE TABLE recruiting_internal_checks (
    opening_id uuid NOT NULL,
    matched_at timestamp with time zone,
    pooled_at timestamp with time zone
);

CREATE TABLE recruiting_internal_matches (
    id uuid NOT NULL,
    opening_id uuid NOT NULL,
    person_id uuid NOT NULL,
    leader_id uuid,
    status text NOT NULL,
    reasons text NOT NULL,
    message text NOT NULL,
    leader_note text,
    message_edited boolean DEFAULT false NOT NULL,
    note_edited boolean DEFAULT false NOT NULL,
    sent_via text,
    leader_told boolean DEFAULT false NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    proposed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_internal_matches_sent_via_check CHECK ((sent_via = ANY (ARRAY['slack'::text, 'by_hand'::text]))),
    CONSTRAINT recruiting_internal_matches_status_check CHECK ((status = ANY (ARRAY['proposed'::text, 'invited'::text, 'dismissed'::text])))
);

CREATE TABLE recruiting_interview_recordings (
    interview_id uuid NOT NULL,
    bot_id text,
    status text NOT NULL,
    failure text,
    attempts integer DEFAULT 0 NOT NULL,
    object_key text,
    size_bytes bigint,
    chunk_bytes integer,
    file_key text,
    transcript text,
    reading text,
    duration_seconds integer,
    recorder_erased_at timestamp with time zone,
    dispatched_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT recruiting_interview_recordings_status_check CHECK ((status = ANY (ARRAY['waiting'::text, 'recording'::text, 'saving'::text, 'done'::text, 'failed'::text])))
);

CREATE TABLE recruiting_interviews (
    id uuid NOT NULL,
    application_id uuid NOT NULL,
    stage text NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    interviewer_ids uuid[] NOT NULL,
    calendar_event_id text NOT NULL,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    meeting_url text,
    CONSTRAINT recruiting_interviews_check CHECK ((ends_at > starts_at)),
    CONSTRAINT recruiting_interviews_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'cancelled'::text])))
);

CREATE TABLE recruiting_linkedin_accounts (
    person_id uuid NOT NULL,
    account text,
    status text NOT NULL,
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    connected_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_linkedin_accounts_status_check CHECK ((status = ANY (ARRAY['connecting'::text, 'active'::text, 'disconnected'::text])))
);

CREATE TABLE recruiting_mailboxes (
    person_id uuid NOT NULL,
    email text NOT NULL,
    refresh_token_cipher text NOT NULL,
    scopes text NOT NULL,
    connected_at timestamp with time zone DEFAULT now() NOT NULL,
    last_error text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE recruiting_messages (
    id uuid NOT NULL,
    application_id uuid NOT NULL,
    channel text NOT NULL,
    direction text NOT NULL,
    body text NOT NULL,
    external_id text,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_by uuid,
    CONSTRAINT recruiting_messages_channel_check CHECK ((channel = ANY (ARRAY['whatsapp'::text, 'email'::text]))),
    CONSTRAINT recruiting_messages_direction_check CHECK ((direction = ANY (ARRAY['outbound'::text, 'inbound'::text]))),
    CONSTRAINT recruiting_messages_sent_by_check CHECK (((sent_by IS NULL) OR (direction = 'outbound'::text)))
);

CREATE TABLE recruiting_openings (
    id uuid NOT NULL,
    slug text,
    status text NOT NULL,
    title text NOT NULL,
    team_id uuid,
    team_name text,
    hiring_manager_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    people_partner_id uuid,
    previous_opening_id uuid,
    request_text text NOT NULL,
    intake jsonb DEFAULT '{}'::jsonb NOT NULL,
    draft jsonb,
    stages jsonb NOT NULL,
    flow_template text NOT NULL,
    flow_version integer NOT NULL,
    headcount integer DEFAULT 1 NOT NULL,
    published_at timestamp with time zone,
    closed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    setup_draft jsonb,
    assessment_check jsonb,
    feedback_channel text DEFAULT 'email'::text NOT NULL,
    listed boolean DEFAULT true NOT NULL,
    application_questions jsonb DEFAULT '[]'::jsonb NOT NULL,
    outreach_approval boolean DEFAULT false NOT NULL,
    hire_contract text,
    hire_position_id uuid,
    hire_start_date date,
    writing_assessment_id uuid,
    agent_assessment jsonb,
    message_approval jsonb DEFAULT '{}'::jsonb NOT NULL,
    hire_seniority_id uuid,
    CONSTRAINT recruiting_openings_feedback_channel_check CHECK ((feedback_channel = ANY (ARRAY['email'::text, 'whatsapp_and_email'::text, 'whatsapp_or_email'::text]))),
    CONSTRAINT recruiting_openings_headcount_check CHECK ((headcount > 0)),
    CONSTRAINT recruiting_openings_hire_contract_check CHECK (((hire_contract IS NULL) OR (hire_contract = ANY (ARRAY['clt'::text, 'pj'::text, 'internship'::text, 'temporary'::text])))),
    CONSTRAINT recruiting_openings_status_check CHECK ((status = ANY (ARRAY['intake'::text, 'awaiting_approval'::text, 'changes_requested'::text, 'open'::text, 'closed'::text])))
);

CREATE TABLE recruiting_past_descriptions (
    id uuid NOT NULL,
    title text NOT NULL,
    team_name text,
    description text NOT NULL,
    source text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE recruiting_prep_kits (
    id text NOT NULL,
    kit jsonb NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_prep_kits_id_check CHECK ((id = 'default'::text))
);

CREATE TABLE recruiting_prospects (
    id uuid NOT NULL,
    opening_id uuid NOT NULL,
    name text NOT NULL,
    city text,
    headline text,
    profile_url text,
    found_via text NOT NULL,
    found_where text NOT NULL,
    why text NOT NULL,
    email text,
    email_index text,
    status text NOT NULL,
    outreach text,
    thread text,
    reply text,
    last_inbound_id text,
    added_by uuid,
    approved_by uuid,
    application_id uuid,
    contacted_at timestamp with time zone,
    reminded_at timestamp with time zone,
    replied_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    channel text,
    sender_id uuid,
    messaged_at timestamp with time zone,
    CONSTRAINT recruiting_prospects_channel_check CHECK ((channel = ANY (ARRAY['email'::text, 'linkedin'::text, 'by_hand'::text]))),
    CONSTRAINT recruiting_prospects_found_via_check CHECK ((found_via = ANY (ARRAY['web_search'::text, 'linkedin_search'::text, 'past_candidate'::text, 'manual'::text]))),
    CONSTRAINT recruiting_prospects_status_check CHECK ((status = ANY (ARRAY['found'::text, 'approved'::text, 'contacted'::text, 'interested'::text, 'applied'::text, 'declined'::text, 'opted_out'::text, 'discarded'::text, 'no_reply'::text])))
);

CREATE TABLE recruiting_referrals (
    id uuid NOT NULL,
    opening_id uuid NOT NULL,
    referrer_id uuid NOT NULL,
    candidate_id uuid NOT NULL,
    linkedin_url text,
    note text,
    token_hash text NOT NULL,
    application_id uuid,
    invited_at timestamp with time zone DEFAULT now() NOT NULL,
    link_sent_at timestamp with time zone,
    told_state text,
    told_at timestamp with time zone
);

CREATE TABLE recruiting_reply_drafts (
    id uuid NOT NULL,
    application_id uuid NOT NULL,
    stage text NOT NULL,
    body text NOT NULL,
    decision text NOT NULL,
    reason text NOT NULL,
    claimed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_reply_drafts_decision_check CHECK ((decision = ANY (ARRAY['continue'::text, 'advance'::text, 'reject'::text])))
);

CREATE TABLE recruiting_settings (
    key text NOT NULL,
    value jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE recruiting_trial_calls (
    id uuid NOT NULL,
    trial_id uuid NOT NULL,
    step integer NOT NULL,
    scenario_id uuid NOT NULL,
    status text NOT NULL,
    conversation_id text,
    transcript text,
    coaching jsonb,
    score numeric(3,1),
    duration_seconds integer,
    error text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    first_turn_at timestamp with time zone,
    last_turn_at timestamp with time zone,
    finished_at timestamp with time zone,
    CONSTRAINT recruiting_trial_calls_duration_seconds_check CHECK ((duration_seconds >= 0)),
    CONSTRAINT recruiting_trial_calls_score_check CHECK (((score >= (0)::numeric) AND (score <= (10)::numeric))),
    CONSTRAINT recruiting_trial_calls_status_check CHECK ((status = ANY (ARRAY['running'::text, 'grading'::text, 'done'::text, 'failed'::text]))),
    CONSTRAINT recruiting_trial_calls_step_check CHECK ((step > 0))
);

CREATE TABLE recruiting_trial_exercise_tests (
    id uuid NOT NULL,
    trial_id uuid NOT NULL,
    exercise_id uuid NOT NULL,
    test_no integer NOT NULL,
    content text NOT NULL,
    lines_added integer DEFAULT 0 NOT NULL,
    lines_removed integer DEFAULT 0 NOT NULL,
    status text NOT NULL,
    result jsonb,
    score numeric(3,1),
    delivered_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    cases_done integer DEFAULT 0 NOT NULL,
    CONSTRAINT recruiting_trial_exercise_tests_cases_done_check CHECK ((cases_done >= 0)),
    CONSTRAINT recruiting_trial_exercise_tests_score_check CHECK (((score >= (0)::numeric) AND (score <= (10)::numeric))),
    CONSTRAINT recruiting_trial_exercise_tests_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'running'::text, 'done'::text, 'failed'::text]))),
    CONSTRAINT recruiting_trial_exercise_tests_test_no_check CHECK ((test_no > 0))
);

CREATE TABLE recruiting_trials (
    id uuid NOT NULL,
    application_id uuid NOT NULL,
    stage text NOT NULL,
    kind text NOT NULL,
    external_id text NOT NULL,
    status text NOT NULL,
    score numeric(3,1),
    result jsonb,
    invited_at timestamp with time zone DEFAULT now() NOT NULL,
    link_sent_at timestamp with time zone,
    expires_at timestamp with time zone NOT NULL,
    completed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    consent_at timestamp with time zone,
    plan jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT recruiting_trials_kind_check CHECK ((kind = ANY (ARRAY['sales_call'::text, 'coding'::text]))),
    CONSTRAINT recruiting_trials_score_check CHECK (((score >= (0)::numeric) AND (score <= (10)::numeric))),
    CONSTRAINT recruiting_trials_status_check CHECK ((status = ANY (ARRAY['invited'::text, 'done'::text, 'failed'::text, 'expired'::text])))
);

CREATE TABLE recruiting_writing_assessments (
    id uuid NOT NULL,
    title text NOT NULL,
    case_text text NOT NULL,
    rubric jsonb NOT NULL,
    time_limit_minutes integer NOT NULL,
    max_chars integer NOT NULL,
    check_report jsonb,
    status text DEFAULT 'active'::text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recruiting_writing_assessments_case_text_check CHECK (((length(case_text) >= 1) AND (length(case_text) <= 4000))),
    CONSTRAINT recruiting_writing_assessments_max_chars_check CHECK (((max_chars >= 100) AND (max_chars <= 5000))),
    CONSTRAINT recruiting_writing_assessments_rubric_check CHECK ((jsonb_typeof(rubric) = 'array'::text)),
    CONSTRAINT recruiting_writing_assessments_status_check CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text]))),
    CONSTRAINT recruiting_writing_assessments_time_limit_minutes_check CHECK (((time_limit_minutes >= 5) AND (time_limit_minutes <= 120))),
    CONSTRAINT recruiting_writing_assessments_title_check CHECK (((length(title) >= 1) AND (length(title) <= 120)))
);

CREATE TABLE review_cycles (
    id uuid NOT NULL,
    name text NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    sign_by date NOT NULL,
    calibration_on date NOT NULL,
    conversations_by date NOT NULL,
    min_tenure_days integer DEFAULT 90 NOT NULL,
    model jsonb NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    opened_at timestamp with time zone,
    closed_at timestamp with time zone,
    self_review boolean DEFAULT false NOT NULL,
    CONSTRAINT review_cycles_check CHECK ((period_start < period_end)),
    CONSTRAINT review_cycles_min_tenure_days_check CHECK (((min_tenure_days >= 0) AND (min_tenure_days <= 365))),
    CONSTRAINT review_cycles_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'open'::text, 'closed'::text])))
);

CREATE TABLE security_keys (
    name text NOT NULL,
    tier text NOT NULL,
    sealed bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT security_keys_tier_check CHECK ((tier = ANY (ARRAY['personal'::text, 'pay'::text, 'health'::text, 'self_declared'::text, 'development'::text, 'listening'::text])))
);

CREATE TABLE seniorities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    rank integer NOT NULL,
    archived_at timestamp with time zone,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE sessions (
    token_hash text NOT NULL,
    person_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE slack_climate (
    week date NOT NULL,
    group_key text NOT NULL,
    team_id uuid,
    sentiment numeric(3,2) NOT NULL,
    themes text[] DEFAULT '{}'::text[] NOT NULL,
    authors integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT slack_climate_authors_check CHECK ((authors >= 5)),
    CONSTRAINT slack_climate_sentiment_check CHECK (((sentiment >= (1)::numeric) AND (sentiment <= (5)::numeric)))
);

CREATE TABLE slack_climate_notices (
    person_id uuid NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE slack_connections (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    slack_user_id text NOT NULL,
    slack_team_id text NOT NULL,
    scopes text NOT NULL,
    token_cipher text,
    connected_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone,
    CONSTRAINT slack_connections_check CHECK (((revoked_at IS NULL) = (token_cipher IS NOT NULL)))
);

CREATE TABLE slack_direct_climate (
    day date NOT NULL,
    group_key text NOT NULL,
    team_id uuid,
    sentiment numeric(3,2) NOT NULL,
    themes text[] DEFAULT '{}'::text[] NOT NULL,
    authors integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT slack_direct_climate_authors_check CHECK ((authors >= 5)),
    CONSTRAINT slack_direct_climate_sentiment_check CHECK (((sentiment >= (1)::numeric) AND (sentiment <= (5)::numeric)))
);

CREATE TABLE standout_readings (
    person_id uuid NOT NULL,
    stamp text NOT NULL,
    evidence_hash text NOT NULL,
    standing boolean NOT NULL,
    content text,
    read_at timestamp with time zone DEFAULT now() NOT NULL,
    answer text,
    answered_by uuid,
    answered_at timestamp with time zone,
    enough_records boolean DEFAULT true NOT NULL,
    CONSTRAINT standout_readings_answer_check CHECK ((answer = ANY (ARRAY['makes_sense'::text, 'does_not_hold'::text]))),
    CONSTRAINT standout_readings_check CHECK ((standing = (content IS NOT NULL)))
);

CREATE TABLE standout_settings (
    id boolean DEFAULT true NOT NULL,
    enabled boolean NOT NULL,
    criteria jsonb NOT NULL,
    minimum integer NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    changed_by uuid,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT standout_settings_id_check CHECK (id),
    CONSTRAINT standout_settings_minimum_check CHECK ((minimum > 0))
);

CREATE TABLE teams (
    id uuid NOT NULL,
    name text NOT NULL,
    parent_id uuid,
    lead_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE time_clock_adjustments (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    date date NOT NULL,
    kind text NOT NULL,
    status text NOT NULL,
    key_id text NOT NULL,
    sealed_details bytea NOT NULL,
    requested_at timestamp with time zone NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    punch_id uuid,
    CONSTRAINT time_clock_adjustments_check CHECK (((status = ANY (ARRAY['approved'::text, 'declined'::text])) = ((decided_by IS NOT NULL) AND (decided_at IS NOT NULL)))),
    CONSTRAINT time_clock_adjustments_check1 CHECK (((punch_id IS NULL) OR ((kind = 'missing_punch'::text) AND (status = 'approved'::text)))),
    CONSTRAINT time_clock_adjustments_kind_check CHECK ((kind = ANY (ARRAY['missing_punch'::text, 'excused_day'::text]))),
    CONSTRAINT time_clock_adjustments_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'declined'::text, 'cancelled'::text])))
);

CREATE TABLE time_clock_closings (
    month text NOT NULL,
    status text NOT NULL,
    closed_by uuid NOT NULL,
    closed_at timestamp with time zone NOT NULL,
    reopened_by uuid,
    reopened_at timestamp with time zone,
    CONSTRAINT time_clock_closings_check CHECK (((status = 'reopened'::text) = ((reopened_by IS NOT NULL) AND (reopened_at IS NOT NULL)))),
    CONSTRAINT time_clock_closings_month_check CHECK ((month ~ '^\d{4}-(0[1-9]|1[0-2])$'::text)),
    CONSTRAINT time_clock_closings_status_check CHECK ((status = ANY (ARRAY['closed'::text, 'reopened'::text])))
);

CREATE TABLE time_clock_people (
    person_id uuid NOT NULL,
    punches boolean,
    weekday_minutes integer[],
    updated_by uuid NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    CONSTRAINT time_clock_people_weekday_minutes_check CHECK (((weekday_minutes IS NULL) OR ((cardinality(weekday_minutes) = 7) AND (0 <= ALL (weekday_minutes)) AND (1440 >= ALL (weekday_minutes)))))
);

CREATE SEQUENCE time_clock_record_numbers
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE time_clock_settings (
    id boolean DEFAULT true NOT NULL,
    starts_on date,
    contract_types text[] DEFAULT '{}'::text[] NOT NULL,
    without_contract boolean DEFAULT false NOT NULL,
    weekday_minutes integer[] DEFAULT '{0,480,480,480,480,480,0}'::integer[] NOT NULL,
    tolerance_minutes integer DEFAULT 10 NOT NULL,
    minimum_break_minutes integer DEFAULT 60 NOT NULL,
    overtime text DEFAULT 'payroll'::text NOT NULL,
    employers jsonb DEFAULT '[]'::jsonb NOT NULL,
    software_registration text,
    updated_by uuid,
    updated_at timestamp with time zone,
    CONSTRAINT time_clock_settings_employers_check CHECK ((jsonb_typeof(employers) = 'array'::text)),
    CONSTRAINT time_clock_settings_id_check CHECK (id),
    CONSTRAINT time_clock_settings_minimum_break_minutes_check CHECK (((minimum_break_minutes >= 0) AND (minimum_break_minutes <= 240))),
    CONSTRAINT time_clock_settings_overtime_check CHECK ((overtime = ANY (ARRAY['payroll'::text, 'hour_bank'::text]))),
    CONSTRAINT time_clock_settings_tolerance_minutes_check CHECK (((tolerance_minutes >= 0) AND (tolerance_minutes <= 60))),
    CONSTRAINT time_clock_settings_weekday_minutes_check CHECK (((cardinality(weekday_minutes) = 7) AND (0 <= ALL (weekday_minutes)) AND (1440 >= ALL (weekday_minutes))))
);

CREATE TABLE time_leaves (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date,
    key_id text,
    sealed_reason bytea,
    source text NOT NULL,
    external_id text NOT NULL,
    CONSTRAINT time_leaves_check CHECK (((key_id IS NULL) = (sealed_reason IS NULL)))
);

CREATE TABLE time_off_accrual_periods (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    entitled_days numeric(6,2) NOT NULL,
    payroll_taken_days numeric(6,2) NOT NULL,
    concession_deadline date,
    origin text NOT NULL,
    base_date date,
    CONSTRAINT time_off_accrual_periods_check CHECK ((start_date <= end_date)),
    CONSTRAINT time_off_accrual_periods_entitled_days_check CHECK ((entitled_days >= (0)::numeric)),
    CONSTRAINT time_off_accrual_periods_origin_check CHECK ((origin = ANY (ARRAY['payroll'::text, 'calculated'::text]))),
    CONSTRAINT time_off_accrual_periods_payroll_taken_days_check CHECK ((payroll_taken_days >= (0)::numeric))
);

CREATE TABLE time_off_holidays (
    date date NOT NULL,
    name text
);

CREATE TABLE time_off_import_rows (
    source text NOT NULL,
    kind text NOT NULL,
    record_id text NOT NULL,
    fingerprint text NOT NULL,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT time_off_import_rows_kind_check CHECK ((kind = ANY (ARRAY['person'::text, 'accrual_period'::text, 'request'::text, 'holiday'::text, 'setting'::text])))
);

CREATE TABLE time_off_people (
    person_id uuid NOT NULL,
    employer text,
    contract_type text,
    active boolean NOT NULL,
    key_id text,
    sealed_payroll_code bytea,
    CONSTRAINT time_off_people_check CHECK (((key_id IS NULL) = (sealed_payroll_code IS NULL)))
);

CREATE TABLE time_off_requests (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    kind text NOT NULL,
    status text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    requested_start_date date NOT NULL,
    requested_end_date date NOT NULL,
    requested_by uuid NOT NULL,
    requested_at timestamp with time zone NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    accrual_period_id uuid,
    leader_id uuid,
    sent_to_accountant boolean DEFAULT false NOT NULL,
    sent_to_accountant_at timestamp with time zone,
    notes_key_id text,
    sealed_notes bytea,
    pay_key_id text,
    sealed_pay bytea,
    sent_to_payroll_at timestamp with time zone,
    sent_to_payroll_by uuid,
    sell_days boolean,
    thirteenth_advance boolean,
    sold_days smallint,
    CONSTRAINT time_off_requests_check CHECK ((start_date <= end_date)),
    CONSTRAINT time_off_requests_kind_check CHECK ((kind = ANY (ARRAY['vacation'::text, 'day_off'::text]))),
    CONSTRAINT time_off_requests_notes_sealed CHECK (((notes_key_id IS NULL) = (sealed_notes IS NULL))),
    CONSTRAINT time_off_requests_pay_sealed CHECK (((pay_key_id IS NULL) = (sealed_pay IS NULL))),
    CONSTRAINT time_off_requests_sold_days_check CHECK (((sold_days >= 0) AND (sold_days <= 30))),
    CONSTRAINT time_off_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'declined'::text, 'cancelled'::text])))
);

CREATE TABLE time_off_settings (
    name text NOT NULL,
    value jsonb NOT NULL,
    CONSTRAINT time_off_settings_name_check CHECK ((name = ANY (ARRAY['payroll_admins'::text, 'default_approver'::text, 'minimum_notice_days'::text])))
);

CREATE TABLE time_off_team_minimums (
    team_id uuid NOT NULL,
    minimum integer NOT NULL,
    CONSTRAINT time_off_team_minimums_minimum_check CHECK ((minimum >= 0))
);

CREATE TABLE time_punches (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    source text NOT NULL,
    external_id text NOT NULL,
    month text NOT NULL,
    key_id text NOT NULL,
    sealed_at bytea NOT NULL,
    channel text,
    record_number bigint,
    CONSTRAINT time_punches_channel_check CHECK ((channel = ANY (ARRAY['web'::text, 'slack'::text, 'adjustment'::text]))),
    CONSTRAINT time_punches_month_check CHECK ((month ~ '^\d{4}-\d{2}$'::text)),
    CONSTRAINT time_punches_own_record CHECK (((source = 'colmeia'::text) = ((record_number IS NOT NULL) AND (channel IS NOT NULL))))
);

CREATE TABLE time_sync_cursors (
    name text NOT NULL,
    value text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE timeline_events (
    id uuid NOT NULL,
    person_id uuid NOT NULL,
    type text NOT NULL,
    occurred_at timestamp with time zone NOT NULL,
    source text NOT NULL,
    tier text NOT NULL,
    summary text NOT NULL,
    ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY audit_copy_queue ALTER COLUMN id SET DEFAULT nextval('audit_copy_queue_id_seq'::regclass);

ALTER TABLE ONLY read_audit ALTER COLUMN id SET DEFAULT nextval('read_audit_id_seq'::regclass);

INSERT INTO audit_copy_sources (source, columns) VALUES ('agent_actions', '{id,agent,action,subject_ref,occurred_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('flow_approvals', '{id,flow,point,subject_ref,decision,decided_by,decided_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('person_roles', '{person_id,role,granted_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('access_grants', '{id,person_id,system_id,source,status,granted_at,revoked_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('access_revocation_approvals', '{person_id,approved_by,approved_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('recruiting_application_events', '{id,application_id,type,actor_id,occurred_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('listening_recipient_changes', '{id,person_id,change,changed_by,changed_at,approved_by}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('listening_recipient_approvals', '{request_id,admin_id,approved_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('read_audit', '{viewer_id,agent,subject_kind,subject_id,field,tier,purpose,allowed,read_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('listening_recipient_requests', '{id,kind,person_id,requested_by,created_at,status,closed_by,closed_at}');
INSERT INTO audit_copy_sources (source, columns) VALUES ('listening_recovery_holder', '{person_id,set_by,set_at}');

INSERT INTO audit_copy_state (only_row, active, started_at) VALUES (true, false, NULL);

INSERT INTO exit_reasons (decided_by, name) VALUES
  ('person', 'Outra oportunidade de trabalho'),
  ('person', 'Salário e benefícios'),
  ('person', 'Crescimento na carreira'),
  ('person', 'Relação com a liderança'),
  ('person', 'Carga de trabalho'),
  ('person', 'Mudança de área ou de carreira'),
  ('person', 'Estudos'),
  ('person', 'Motivos pessoais'),
  ('person', 'Outro motivo'),
  ('company', 'Desempenho'),
  ('company', 'Conduta'),
  ('company', 'Reestruturação do time'),
  ('company', 'Fim do projeto ou do contrato'),
  ('company', 'Outro motivo');

INSERT INTO seniorities (name, rank) VALUES ('Júnior', 1), ('Pleno', 2), ('Sênior', 3);

ALTER TABLE ONLY access_grants
    ADD CONSTRAINT access_grants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY access_outsiders
    ADD CONSTRAINT access_outsiders_pkey PRIMARY KEY (email);

ALTER TABLE ONLY access_own_packages
    ADD CONSTRAINT access_own_packages_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY access_package_items
    ADD CONSTRAINT access_package_items_pkey PRIMARY KEY (position_id, sort_order);

ALTER TABLE ONLY access_packages
    ADD CONSTRAINT access_packages_pkey PRIMARY KEY (position_id);

ALTER TABLE ONLY access_revocation_approvals
    ADD CONSTRAINT access_revocation_approvals_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY access_systems
    ADD CONSTRAINT access_systems_pkey PRIMARY KEY (id);

ALTER TABLE ONLY access_tasks
    ADD CONSTRAINT access_tasks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY agent_actions
    ADD CONSTRAINT agent_actions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY agent_launches
    ADD CONSTRAINT agent_launches_pkey PRIMARY KEY (key);

ALTER TABLE ONLY audit_copy_queue
    ADD CONSTRAINT audit_copy_queue_pkey PRIMARY KEY (id);

ALTER TABLE ONLY audit_copy_sources
    ADD CONSTRAINT audit_copy_sources_pkey PRIMARY KEY (source);

ALTER TABLE ONLY audit_copy_state
    ADD CONSTRAINT audit_copy_state_pkey PRIMARY KEY (only_row);

ALTER TABLE ONLY careers_page_versions
    ADD CONSTRAINT careers_page_versions_pkey PRIMARY KEY (page_key, version);

ALTER TABLE ONLY careers_pages
    ADD CONSTRAINT careers_pages_pkey PRIMARY KEY (page_key);

ALTER TABLE ONLY checkin_alerts
    ADD CONSTRAINT checkin_alerts_pkey PRIMARY KEY (survey_id, group_key);

ALTER TABLE ONLY checkin_surveys
    ADD CONSTRAINT checkin_surveys_pkey PRIMARY KEY (survey_id);

ALTER TABLE ONLY checkin_surveys
    ADD CONSTRAINT checkin_surveys_week_key UNIQUE (week);

ALTER TABLE ONLY climate_readings
    ADD CONSTRAINT climate_readings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY climate_readings
    ADD CONSTRAINT climate_readings_week_key UNIQUE (week);

ALTER TABLE ONLY climate_slack_channels
    ADD CONSTRAINT climate_slack_channels_pkey PRIMARY KEY (channel_id);

ALTER TABLE ONLY climate_slack_excluded_channels
    ADD CONSTRAINT climate_slack_excluded_channels_pkey PRIMARY KEY (channel_id);

ALTER TABLE ONLY conversation_climate
    ADD CONSTRAINT conversation_climate_pkey PRIMARY KEY (conversation_id);

ALTER TABLE ONLY conversation_feedbacks
    ADD CONSTRAINT conversation_feedbacks_conversation_id_position_key UNIQUE (conversation_id, "position");

ALTER TABLE ONLY conversation_feedbacks
    ADD CONSTRAINT conversation_feedbacks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY conversation_notes
    ADD CONSTRAINT conversation_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY conversation_notices
    ADD CONSTRAINT conversation_notices_pkey PRIMARY KEY (recipient_id, leader_id, person_id, since);

ALTER TABLE ONLY conversation_rubric_versions
    ADD CONSTRAINT conversation_rubric_versions_pkey PRIMARY KEY (version);

ALTER TABLE ONLY conversations
    ADD CONSTRAINT conversations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY conversations
    ADD CONSTRAINT conversations_source_external_id_key UNIQUE (source, external_id);

ALTER TABLE ONLY development_plans
    ADD CONSTRAINT development_plans_pkey PRIMARY KEY (id);

ALTER TABLE ONLY employer_brand_mentions
    ADD CONSTRAINT employer_brand_mentions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY employer_brand_mentions
    ADD CONSTRAINT employer_brand_mentions_url_key UNIQUE (url);

ALTER TABLE ONLY employer_brand_reviews
    ADD CONSTRAINT employer_brand_reviews_key_key UNIQUE (key);

ALTER TABLE ONLY employer_brand_reviews
    ADD CONSTRAINT employer_brand_reviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY employer_brand_runs
    ADD CONSTRAINT employer_brand_runs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY employer_brand_terms
    ADD CONSTRAINT employer_brand_terms_pkey PRIMARY KEY (id);

ALTER TABLE ONLY employer_brand_themes
    ADD CONSTRAINT employer_brand_themes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY evidence_sources
    ADD CONSTRAINT evidence_sources_pkey PRIMARY KEY (scope);

ALTER TABLE ONLY exit_asks
    ADD CONSTRAINT exit_asks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY exit_asks
    ADD CONSTRAINT exit_asks_request_id_asked_by_key UNIQUE (request_id, asked_by);

ALTER TABLE ONLY exit_contacts
    ADD CONSTRAINT exit_contacts_pkey PRIMARY KEY (request_id);

ALTER TABLE ONLY exit_reason_merges
    ADD CONSTRAINT exit_reason_merges_pkey PRIMARY KEY (key);

ALTER TABLE ONLY exit_reasons
    ADD CONSTRAINT exit_reasons_pkey PRIMARY KEY (id);

ALTER TABLE ONLY exit_settings
    ADD CONSTRAINT exit_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY exit_talks
    ADD CONSTRAINT exit_talks_pkey PRIMARY KEY (request_id);

ALTER TABLE ONLY flow_approvals
    ADD CONSTRAINT flow_approvals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY flow_lessons
    ADD CONSTRAINT flow_lessons_pkey PRIMARY KEY (id);

ALTER TABLE ONLY flow_requests
    ADD CONSTRAINT flow_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY flow_slack_threads
    ADD CONSTRAINT flow_slack_threads_channel_thread_ts_key UNIQUE (channel, thread_ts);

ALTER TABLE ONLY flow_slack_threads
    ADD CONSTRAINT flow_slack_threads_pkey PRIMARY KEY (subject_ref);

ALTER TABLE ONLY flow_steps
    ADD CONSTRAINT flow_steps_pkey PRIMARY KEY (id);

ALTER TABLE ONLY flow_steps
    ADD CONSTRAINT flow_steps_request_id_key_key UNIQUE (request_id, key);

ALTER TABLE ONLY flow_steps
    ADD CONSTRAINT flow_steps_request_id_position_key UNIQUE (request_id, "position");

ALTER TABLE ONLY flow_template_versions
    ADD CONSTRAINT flow_template_versions_pkey PRIMARY KEY (template_id, version);

ALTER TABLE ONLY flow_templates
    ADD CONSTRAINT flow_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY goal_alerts
    ADD CONSTRAINT goal_alerts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY goal_cycles
    ADD CONSTRAINT goal_cycles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY goal_updates
    ADD CONSTRAINT goal_updates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY gupy_applications
    ADD CONSTRAINT gupy_applications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY gupy_imports
    ADD CONSTRAINT gupy_imports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY gupy_jobs
    ADD CONSTRAINT gupy_jobs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY gupy_resumes
    ADD CONSTRAINT gupy_resumes_pkey PRIMARY KEY (candidate_gupy_id);

ALTER TABLE ONLY insights_notes
    ADD CONSTRAINT insights_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY insights_notes
    ADD CONSTRAINT insights_notes_week_key UNIQUE (week);

ALTER TABLE ONLY learning_lesson_completions
    ADD CONSTRAINT learning_lesson_completions_pkey PRIMARY KEY (person_id, track_id, lesson_id);

ALTER TABLE ONLY learning_reminders
    ADD CONSTRAINT learning_reminders_pkey PRIMARY KEY (person_id, track_id, lesson_id, sent_at);

ALTER TABLE ONLY learning_security_questions
    ADD CONSTRAINT learning_security_questions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY learning_survey_answers
    ADD CONSTRAINT learning_survey_answers_pkey PRIMARY KEY (person_id, track_id, lesson_id);

ALTER TABLE ONLY learning_survey_themes
    ADD CONSTRAINT learning_survey_themes_pkey PRIMARY KEY (track_id, lesson_id);

ALTER TABLE ONLY learning_track_completions
    ADD CONSTRAINT learning_track_completions_person_id_track_id_key UNIQUE (person_id, track_id);

ALTER TABLE ONLY learning_track_completions
    ADD CONSTRAINT learning_track_completions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY learning_track_types
    ADD CONSTRAINT learning_track_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY learning_tracks
    ADD CONSTRAINT learning_tracks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY learning_visits
    ADD CONSTRAINT learning_visits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_channel_key
    ADD CONSTRAINT listening_channel_key_id_key UNIQUE (id);

ALTER TABLE ONLY listening_channel_key
    ADD CONSTRAINT listening_channel_key_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY listening_envelopes
    ADD CONSTRAINT listening_envelopes_pkey PRIMARY KEY (subject_kind, subject_id, field, holder_kind, holder_id);

ALTER TABLE ONLY listening_intakes
    ADD CONSTRAINT listening_intakes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_key_wraps
    ADD CONSTRAINT listening_key_wraps_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_messages
    ADD CONSTRAINT listening_messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_recipient_approvals
    ADD CONSTRAINT listening_recipient_approvals_pkey PRIMARY KEY (request_id, admin_id);

ALTER TABLE ONLY listening_recipient_changes
    ADD CONSTRAINT listening_recipient_changes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_recipient_keys
    ADD CONSTRAINT listening_recipient_keys_person_id_key UNIQUE (person_id);

ALTER TABLE ONLY listening_recipient_keys
    ADD CONSTRAINT listening_recipient_keys_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_recipient_requests
    ADD CONSTRAINT listening_recipient_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_recovery_holder
    ADD CONSTRAINT listening_recovery_holder_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY listening_recovery_keys
    ADD CONSTRAINT listening_recovery_keys_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_recovery_requests
    ADD CONSTRAINT listening_recovery_requests_key_id_key UNIQUE (key_id);

ALTER TABLE ONLY listening_recovery_requests
    ADD CONSTRAINT listening_recovery_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_report_people
    ADD CONSTRAINT listening_report_people_pkey PRIMARY KEY (report_id, person_id);

ALTER TABLE ONLY listening_reports
    ADD CONSTRAINT listening_reports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listening_reports
    ADD CONSTRAINT listening_reports_protocol_key UNIQUE (protocol);

ALTER TABLE ONLY mcp_clients
    ADD CONSTRAINT mcp_clients_pkey PRIMARY KEY (id);

ALTER TABLE ONLY mcp_grants
    ADD CONSTRAINT mcp_grants_pkey PRIMARY KEY (token_hash);

ALTER TABLE ONLY memory_notes
    ADD CONSTRAINT memory_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY office_desks
    ADD CONSTRAINT office_desks_island_id_grid_row_grid_column_key UNIQUE (island_id, grid_row, grid_column);

ALTER TABLE ONLY office_desks
    ADD CONSTRAINT office_desks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY office_floors
    ADD CONSTRAINT office_floors_pkey PRIMARY KEY (id);

ALTER TABLE ONLY office_islands
    ADD CONSTRAINT office_islands_pkey PRIMARY KEY (id);

ALTER TABLE ONLY office_plan
    ADD CONSTRAINT office_plan_pkey PRIMARY KEY (singleton);

ALTER TABLE ONLY office_room_holds
    ADD CONSTRAINT office_room_holds_pkey PRIMARY KEY (event_id);

ALTER TABLE ONLY office_rooms
    ADD CONSTRAINT office_rooms_pkey PRIMARY KEY (id);

ALTER TABLE ONLY office_seats
    ADD CONSTRAINT office_seats_person_id_key UNIQUE (person_id);

ALTER TABLE ONLY office_seats
    ADD CONSTRAINT office_seats_pkey PRIMARY KEY (desk_id);

ALTER TABLE ONLY office_zones
    ADD CONSTRAINT office_zones_pkey PRIMARY KEY (id);

ALTER TABLE ONLY one_on_one_calendar
    ADD CONSTRAINT one_on_one_calendar_pkey PRIMARY KEY (leader_id, person_id);

ALTER TABLE ONLY org_theme_images
    ADD CONSTRAINT org_theme_images_pkey PRIMARY KEY (theme_key, slot);

ALTER TABLE ONLY org_themes
    ADD CONSTRAINT org_themes_pkey PRIMARY KEY (key);

ALTER TABLE ONLY past_feedbacks
    ADD CONSTRAINT past_feedbacks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY past_review_cycles
    ADD CONSTRAINT past_review_cycles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY past_reviews
    ADD CONSTRAINT past_reviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY past_surveys
    ADD CONSTRAINT past_surveys_pkey PRIMARY KEY (id);

ALTER TABLE ONLY peer_feedback_suggestions
    ADD CONSTRAINT peer_feedback_suggestions_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY peer_feedbacks
    ADD CONSTRAINT peer_feedbacks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people
    ADD CONSTRAINT people_pkey PRIMARY KEY (id);

ALTER TABLE ONLY people
    ADD CONSTRAINT people_work_email_key UNIQUE (work_email);

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_cycle_id_person_id_key UNIQUE (cycle_id, person_id);

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY person_fields
    ADD CONSTRAINT person_fields_pkey PRIMARY KEY (person_id, field);

ALTER TABLE ONLY person_position_corrections
    ADD CONSTRAINT person_position_corrections_pkey PRIMARY KEY (id);

ALTER TABLE ONLY person_roles
    ADD CONSTRAINT person_roles_pkey PRIMARY KEY (person_id, role);

ALTER TABLE ONLY phishing_campaigns
    ADD CONSTRAINT phishing_campaigns_pkey PRIMARY KEY (id);

ALTER TABLE ONLY phishing_events
    ADD CONSTRAINT phishing_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY phishing_outcomes
    ADD CONSTRAINT phishing_outcomes_pkey PRIMARY KEY (send_id, kind);

ALTER TABLE ONLY phishing_sends
    ADD CONSTRAINT phishing_sends_pkey PRIMARY KEY (id);

ALTER TABLE ONLY phishing_sends
    ADD CONSTRAINT phishing_sends_token_key UNIQUE (token);

ALTER TABLE ONLY phishing_settings
    ADD CONSTRAINT phishing_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY policies
    ADD CONSTRAINT policies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY policies
    ADD CONSTRAINT policies_slug_key UNIQUE (slug);

ALTER TABLE ONLY policy_notices
    ADD CONSTRAINT policy_notices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY policy_notices
    ADD CONSTRAINT policy_notices_policy_id_version_key UNIQUE (policy_id, version);

ALTER TABLE ONLY policy_questions
    ADD CONSTRAINT policy_questions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY policy_topics
    ADD CONSTRAINT policy_topics_pkey PRIMARY KEY (topic);

ALTER TABLE ONLY policy_versions
    ADD CONSTRAINT policy_versions_pkey PRIMARY KEY (policy_id, version);

ALTER TABLE ONLY position_merge_people
    ADD CONSTRAINT position_merge_people_pkey PRIMARY KEY (merge_id, person_id);

ALTER TABLE ONLY position_merges
    ADD CONSTRAINT position_merges_pkey PRIMARY KEY (id);

ALTER TABLE ONLY positions
    ADD CONSTRAINT positions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY probation_checkins
    ADD CONSTRAINT probation_checkins_checkpoint_id_respondent_key UNIQUE (checkpoint_id, respondent);

ALTER TABLE ONLY probation_checkins
    ADD CONSTRAINT probation_checkins_pkey PRIMARY KEY (id);

ALTER TABLE ONLY probation_checkpoints
    ADD CONSTRAINT probation_checkpoints_period_id_day_key UNIQUE (period_id, day);

ALTER TABLE ONLY probation_checkpoints
    ADD CONSTRAINT probation_checkpoints_pkey PRIMARY KEY (id);

ALTER TABLE ONLY probation_periods
    ADD CONSTRAINT probation_periods_pkey PRIMARY KEY (id);

ALTER TABLE ONLY probation_question_drafts
    ADD CONSTRAINT probation_question_drafts_pkey PRIMARY KEY (only_row);

ALTER TABLE ONLY probation_question_parts
    ADD CONSTRAINT probation_question_parts_pkey PRIMARY KEY (respondent);

ALTER TABLE ONLY probation_questions
    ADD CONSTRAINT probation_questions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY probation_questions
    ADD CONSTRAINT probation_questions_respondent_position_key UNIQUE (respondent, "position");

ALTER TABLE ONLY pulse_answers
    ADD CONSTRAINT pulse_answers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY pulse_invites
    ADD CONSTRAINT pulse_invites_pkey PRIMARY KEY (id);

ALTER TABLE ONLY pulse_invites
    ADD CONSTRAINT pulse_invites_survey_id_person_id_key UNIQUE (survey_id, person_id);

ALTER TABLE ONLY pulse_surveys
    ADD CONSTRAINT pulse_surveys_pkey PRIMARY KEY (id);

ALTER TABLE ONLY pulse_themes
    ADD CONSTRAINT pulse_themes_pkey PRIMARY KEY (survey_id, group_key);

ALTER TABLE ONLY quick_links
    ADD CONSTRAINT quick_links_pkey PRIMARY KEY (id);

ALTER TABLE ONLY read_audit
    ADD CONSTRAINT read_audit_pkey PRIMARY KEY (id);

ALTER TABLE read_audit
    ADD CONSTRAINT read_audit_subject_kind_check CHECK ((subject_kind = ANY (ARRAY['person'::text, 'candidate'::text, 'survey'::text, 'report'::text, 'prospect'::text, 'case'::text, 'security_question'::text]))) NOT VALID;

ALTER TABLE ONLY recruiting_application_events
    ADD CONSTRAINT recruiting_application_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_applications
    ADD CONSTRAINT recruiting_applications_opening_id_candidate_id_key UNIQUE (opening_id, candidate_id);

ALTER TABLE ONLY recruiting_applications
    ADD CONSTRAINT recruiting_applications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_call_exercises
    ADD CONSTRAINT recruiting_call_exercises_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_call_plans
    ADD CONSTRAINT recruiting_call_plans_pkey PRIMARY KEY (opening_id);

ALTER TABLE ONLY recruiting_call_scenarios
    ADD CONSTRAINT recruiting_call_scenarios_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_candidates
    ADD CONSTRAINT recruiting_candidates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_activity
    ADD CONSTRAINT recruiting_coding_activity_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_agents
    ADD CONSTRAINT recruiting_coding_agents_pkey PRIMARY KEY (session_id, key);

ALTER TABLE ONLY recruiting_coding_ai_calls
    ADD CONSTRAINT recruiting_coding_ai_calls_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_challenges
    ADD CONSTRAINT recruiting_coding_challenges_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_events
    ADD CONSTRAINT recruiting_coding_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_prep_progress
    ADD CONSTRAINT recruiting_coding_prep_progress_pkey PRIMARY KEY (trial_id);

ALTER TABLE ONLY recruiting_coding_recordings
    ADD CONSTRAINT recruiting_coding_recordings_pkey PRIMARY KEY (session_id);

ALTER TABLE ONLY recruiting_coding_remarks
    ADD CONSTRAINT recruiting_coding_remarks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_reviews
    ADD CONSTRAINT recruiting_coding_reviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_reviews
    ADD CONSTRAINT recruiting_coding_reviews_session_id_reviewer_id_key UNIQUE (session_id, reviewer_id);

ALTER TABLE ONLY recruiting_coding_sessions
    ADD CONSTRAINT recruiting_coding_sessions_gateway_key_hash_key UNIQUE (gateway_key_hash);

ALTER TABLE ONLY recruiting_coding_sessions
    ADD CONSTRAINT recruiting_coding_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_coding_setups
    ADD CONSTRAINT recruiting_coding_setups_pkey PRIMARY KEY (trial_id);

ALTER TABLE ONLY recruiting_coding_snapshots
    ADD CONSTRAINT recruiting_coding_snapshots_pkey PRIMARY KEY (session_id);

ALTER TABLE ONLY recruiting_contact_blocks
    ADD CONSTRAINT recruiting_contact_blocks_pkey PRIMARY KEY (email_index);

ALTER TABLE ONLY recruiting_guidance
    ADD CONSTRAINT recruiting_guidance_pkey PRIMARY KEY (scope);

ALTER TABLE ONLY recruiting_internal_applicants
    ADD CONSTRAINT recruiting_internal_applicants_pkey PRIMARY KEY (application_id);

ALTER TABLE ONLY recruiting_internal_checks
    ADD CONSTRAINT recruiting_internal_checks_pkey PRIMARY KEY (opening_id);

ALTER TABLE ONLY recruiting_internal_matches
    ADD CONSTRAINT recruiting_internal_matches_opening_id_person_id_key UNIQUE (opening_id, person_id);

ALTER TABLE ONLY recruiting_internal_matches
    ADD CONSTRAINT recruiting_internal_matches_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_interview_recordings
    ADD CONSTRAINT recruiting_interview_recordings_bot_id_key UNIQUE (bot_id);

ALTER TABLE ONLY recruiting_interview_recordings
    ADD CONSTRAINT recruiting_interview_recordings_pkey PRIMARY KEY (interview_id);

ALTER TABLE ONLY recruiting_interviews
    ADD CONSTRAINT recruiting_interviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_linkedin_accounts
    ADD CONSTRAINT recruiting_linkedin_accounts_account_key UNIQUE (account);

ALTER TABLE ONLY recruiting_linkedin_accounts
    ADD CONSTRAINT recruiting_linkedin_accounts_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY recruiting_mailboxes
    ADD CONSTRAINT recruiting_mailboxes_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY recruiting_messages
    ADD CONSTRAINT recruiting_messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_slug_key UNIQUE (slug);

ALTER TABLE ONLY recruiting_past_descriptions
    ADD CONSTRAINT recruiting_past_descriptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_prep_kits
    ADD CONSTRAINT recruiting_prep_kits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_prospects
    ADD CONSTRAINT recruiting_prospects_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_application_id_key UNIQUE (application_id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_opening_id_candidate_id_key UNIQUE (opening_id, candidate_id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_token_hash_key UNIQUE (token_hash);

ALTER TABLE ONLY recruiting_reply_drafts
    ADD CONSTRAINT recruiting_reply_drafts_application_id_key UNIQUE (application_id);

ALTER TABLE ONLY recruiting_reply_drafts
    ADD CONSTRAINT recruiting_reply_drafts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_settings
    ADD CONSTRAINT recruiting_settings_pkey PRIMARY KEY (key);

ALTER TABLE ONLY recruiting_trial_calls
    ADD CONSTRAINT recruiting_trial_calls_conversation_id_key UNIQUE (conversation_id);

ALTER TABLE ONLY recruiting_trial_calls
    ADD CONSTRAINT recruiting_trial_calls_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_trial_exercise_tests
    ADD CONSTRAINT recruiting_trial_exercise_tests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_trial_exercise_tests
    ADD CONSTRAINT recruiting_trial_exercise_tests_trial_id_test_no_key UNIQUE (trial_id, test_no);

ALTER TABLE ONLY recruiting_trials
    ADD CONSTRAINT recruiting_trials_application_id_stage_key UNIQUE (application_id, stage);

ALTER TABLE ONLY recruiting_trials
    ADD CONSTRAINT recruiting_trials_pkey PRIMARY KEY (id);

ALTER TABLE ONLY recruiting_writing_assessments
    ADD CONSTRAINT recruiting_writing_assessments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY review_cycles
    ADD CONSTRAINT review_cycles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY security_keys
    ADD CONSTRAINT security_keys_pkey PRIMARY KEY (name);

ALTER TABLE ONLY seniorities
    ADD CONSTRAINT seniorities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token_hash);

ALTER TABLE ONLY slack_climate_notices
    ADD CONSTRAINT slack_climate_notices_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY slack_climate
    ADD CONSTRAINT slack_climate_pkey PRIMARY KEY (week, group_key);

ALTER TABLE ONLY slack_connections
    ADD CONSTRAINT slack_connections_pkey PRIMARY KEY (id);

ALTER TABLE ONLY slack_direct_climate
    ADD CONSTRAINT slack_direct_climate_pkey PRIMARY KEY (day, group_key);

ALTER TABLE ONLY standout_readings
    ADD CONSTRAINT standout_readings_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY standout_settings
    ADD CONSTRAINT standout_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY teams
    ADD CONSTRAINT teams_pkey PRIMARY KEY (id);

ALTER TABLE ONLY time_clock_adjustments
    ADD CONSTRAINT time_clock_adjustments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY time_clock_closings
    ADD CONSTRAINT time_clock_closings_pkey PRIMARY KEY (month);

ALTER TABLE ONLY time_clock_people
    ADD CONSTRAINT time_clock_people_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY time_clock_settings
    ADD CONSTRAINT time_clock_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY time_leaves
    ADD CONSTRAINT time_leaves_pkey PRIMARY KEY (id);

ALTER TABLE ONLY time_leaves
    ADD CONSTRAINT time_leaves_source_external_id_key UNIQUE (source, external_id);

ALTER TABLE ONLY time_off_accrual_periods
    ADD CONSTRAINT time_off_accrual_periods_pkey PRIMARY KEY (id);

ALTER TABLE ONLY time_off_holidays
    ADD CONSTRAINT time_off_holidays_pkey PRIMARY KEY (date);

ALTER TABLE ONLY time_off_import_rows
    ADD CONSTRAINT time_off_import_rows_pkey PRIMARY KEY (source, kind, record_id);

ALTER TABLE ONLY time_off_people
    ADD CONSTRAINT time_off_people_pkey PRIMARY KEY (person_id);

ALTER TABLE ONLY time_off_requests
    ADD CONSTRAINT time_off_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY time_off_settings
    ADD CONSTRAINT time_off_settings_pkey PRIMARY KEY (name);

ALTER TABLE ONLY time_off_team_minimums
    ADD CONSTRAINT time_off_team_minimums_pkey PRIMARY KEY (team_id);

ALTER TABLE ONLY time_punches
    ADD CONSTRAINT time_punches_pkey PRIMARY KEY (id);

ALTER TABLE ONLY time_punches
    ADD CONSTRAINT time_punches_record_number_key UNIQUE (record_number);

ALTER TABLE ONLY time_punches
    ADD CONSTRAINT time_punches_source_external_id_key UNIQUE (source, external_id);

ALTER TABLE ONLY time_sync_cursors
    ADD CONSTRAINT time_sync_cursors_pkey PRIMARY KEY (name);

ALTER TABLE ONLY timeline_events
    ADD CONSTRAINT timeline_events_pkey PRIMARY KEY (id);

CREATE INDEX access_grants_person_idx ON access_grants USING btree (person_id);

CREATE INDEX access_tasks_open_idx ON access_tasks USING btree (created_at) WHERE (status = 'open'::text);

CREATE INDEX access_tasks_person_idx ON access_tasks USING btree (person_id, status);

CREATE INDEX agent_actions_subject_idx ON agent_actions USING btree (subject_ref, occurred_at DESC);

CREATE INDEX conversation_climate_held_idx ON conversation_climate USING btree (held_on DESC);

CREATE INDEX conversation_feedbacks_giver_idx ON conversation_feedbacks USING btree (giver_id, given_at DESC);

CREATE INDEX conversation_feedbacks_receiver_idx ON conversation_feedbacks USING btree (receiver_id, given_at DESC);

CREATE INDEX conversation_feedbacks_waiting_idx ON conversation_feedbacks USING btree (giver_id) WHERE (state = 'waiting'::text);

CREATE INDEX conversation_notes_held_with_idx ON conversation_notes USING btree (held_with, held_on DESC);

CREATE INDEX conversation_notes_person_idx ON conversation_notes USING btree (person_id, held_on DESC);

CREATE INDEX conversation_notices_pair_idx ON conversation_notices USING btree (leader_id, person_id, since);

CREATE INDEX conversations_held_idx ON conversations USING btree (held_at DESC);

CREATE INDEX conversations_leader_idx ON conversations USING btree (leader_id, held_at DESC);

CREATE INDEX conversations_participants_idx ON conversations USING gin (participant_ids);

CREATE INDEX development_plans_drafting_idx ON development_plans USING btree (status) WHERE (status = 'drafting'::text);

CREATE INDEX development_plans_leader_idx ON development_plans USING btree (leader_id);

CREATE UNIQUE INDEX development_plans_one_open_idx ON development_plans USING btree (person_id) WHERE (status <> 'closed'::text);

CREATE INDEX employer_brand_mentions_found_idx ON employer_brand_mentions USING btree (found_at DESC);

CREATE INDEX employer_brand_reviews_received_idx ON employer_brand_reviews USING btree (received_at DESC);

CREATE INDEX employer_brand_runs_kind_idx ON employer_brand_runs USING btree (kind, started_at DESC);

CREATE UNIQUE INDEX employer_brand_terms_term_idx ON employer_brand_terms USING btree (kind, lower(term));

CREATE INDEX exit_asks_person_idx ON exit_asks USING btree (person_id, asked_at DESC);

CREATE UNIQUE INDEX exit_reasons_name_idx ON exit_reasons USING btree (decided_by, lower(name));

CREATE INDEX flow_approvals_subject_idx ON flow_approvals USING btree (subject_ref, decided_at DESC);

CREATE INDEX flow_lessons_scope_idx ON flow_lessons USING btree (flow, step, scope_ref, created_at DESC);

CREATE UNIQUE INDEX flow_requests_open_subject_idx ON flow_requests USING btree (kind, subject_ref) WHERE (closed_at IS NULL);

CREATE INDEX flow_requests_person_idx ON flow_requests USING btree (person_id);

CREATE INDEX flow_requests_status_idx ON flow_requests USING btree (status, updated_at DESC);

CREATE INDEX flow_steps_wake_idx ON flow_steps USING btree (wake_at) WHERE ((status = 'waiting'::text) AND (wake_at IS NOT NULL));

CREATE UNIQUE INDEX flow_templates_name_idx ON flow_templates USING btree (kind, lower(name)) WHERE (archived_at IS NULL);

CREATE UNIQUE INDEX goal_alerts_one_proposed_idx ON goal_alerts USING btree (goal_id) WHERE (status = 'proposed'::text);

CREATE UNIQUE INDEX goal_cycles_one_open_idx ON goal_cycles USING btree ((true)) WHERE (status = 'open'::text);

CREATE INDEX goal_updates_goal_idx ON goal_updates USING btree (goal_id, created_at DESC);

CREATE INDEX goals_cycle_idx ON goals USING btree (cycle_id);

CREATE INDEX goals_drafting_idx ON goals USING btree (status) WHERE (status = 'drafting'::text);

CREATE INDEX goals_owner_idx ON goals USING btree (owner_id);

CREATE INDEX goals_person_idx ON goals USING btree (person_id) WHERE (person_id IS NOT NULL);

CREATE INDEX gupy_applications_candidate_idx ON gupy_applications USING btree (candidate_gupy_id);

CREATE INDEX gupy_applications_job_idx ON gupy_applications USING btree (gupy_job_id);

CREATE INDEX gupy_imports_started_idx ON gupy_imports USING btree (started_at DESC);

CREATE INDEX gupy_resumes_application_idx ON gupy_resumes USING btree (application_id);

CREATE INDEX gupy_resumes_applied_idx ON gupy_resumes USING btree (applied_at);

CREATE INDEX learning_security_questions_asked_idx ON learning_security_questions USING btree (asked_at DESC);

CREATE INDEX learning_survey_answers_lesson_idx ON learning_survey_answers USING btree (track_id, lesson_id);

CREATE INDEX learning_track_completions_track_idx ON learning_track_completions USING btree (track_id);

CREATE UNIQUE INDEX learning_track_types_name_idx ON learning_track_types USING btree (lower(name));

CREATE INDEX learning_visits_person_idx ON learning_visits USING btree (person_id);

CREATE INDEX learning_visits_track_idx ON learning_visits USING btree (track_id, person_id);

CREATE INDEX listening_envelopes_holder_idx ON listening_envelopes USING btree (holder_kind, holder_id);

CREATE UNIQUE INDEX listening_key_wraps_credential_idx ON listening_key_wraps USING btree (key_id, credential_id) WHERE (credential_id IS NOT NULL);

CREATE UNIQUE INDEX listening_key_wraps_phrase_idx ON listening_key_wraps USING btree (key_id) WHERE (mode = 'phrase'::text);

CREATE INDEX listening_messages_report_idx ON listening_messages USING btree (report_id, created_at);

CREATE UNIQUE INDEX listening_recipient_requests_open_idx ON listening_recipient_requests USING btree (kind, person_id) WHERE (status = 'open'::text);

CREATE UNIQUE INDEX listening_recovery_keys_active_idx ON listening_recovery_keys USING btree ((true)) WHERE (retired_at IS NULL);

CREATE UNIQUE INDEX listening_recovery_requests_open_idx ON listening_recovery_requests USING btree (person_id) WHERE (status = 'open'::text);

CREATE INDEX mcp_grants_expires_idx ON mcp_grants USING btree (expires_at);

CREATE INDEX mcp_grants_person_idx ON mcp_grants USING btree (person_id);

CREATE INDEX memory_notes_person_idx ON memory_notes USING btree (person_id, created_at) WHERE (removed_at IS NULL);

CREATE INDEX memory_notes_removed_idx ON memory_notes USING btree (removed_at) WHERE (removed_at IS NOT NULL);

CREATE INDEX office_islands_floor_idx ON office_islands USING btree (floor_id);

CREATE INDEX office_room_holds_ends_at_idx ON office_room_holds USING btree (ends_at);

CREATE INDEX office_rooms_floor_idx ON office_rooms USING btree (floor_id);

CREATE INDEX office_zones_floor_idx ON office_zones USING btree (floor_id);

CREATE INDEX past_feedbacks_giver_idx ON past_feedbacks USING btree (giver_id);

CREATE INDEX past_feedbacks_receiver_idx ON past_feedbacks USING btree (receiver_id);

CREATE INDEX past_reviews_cycle_idx ON past_reviews USING btree (cycle_id);

CREATE INDEX past_reviews_person_idx ON past_reviews USING btree (person_id);

CREATE INDEX peer_feedbacks_discarded_idx ON peer_feedbacks USING btree (discarded_at) WHERE ((status = 'discarded'::text) AND ((content IS NOT NULL) OR (draft IS NOT NULL)));

CREATE INDEX peer_feedbacks_giver_idx ON peer_feedbacks USING btree (giver_id, created_at DESC);

CREATE INDEX peer_feedbacks_pending_idx ON peer_feedbacks USING btree (created_at) WHERE (status = 'pending'::text);

CREATE INDEX peer_feedbacks_receiver_idx ON peer_feedbacks USING btree (receiver_id, created_at DESC);

CREATE INDEX performance_reviews_drafting_idx ON performance_reviews USING btree (status) WHERE (status = 'drafting'::text);

CREATE INDEX performance_reviews_person_idx ON performance_reviews USING btree (person_id);

CREATE INDEX performance_reviews_reviewer_idx ON performance_reviews USING btree (reviewer_id);

CREATE INDEX performance_reviews_self_drafting_idx ON performance_reviews USING btree (self_status) WHERE (self_status = 'drafting'::text);

CREATE INDEX person_position_corrections_person_idx ON person_position_corrections USING btree (person_id, corrected_at);

CREATE INDEX phishing_campaigns_track_idx ON phishing_campaigns USING btree (track_id, created_at);

CREATE INDEX phishing_events_at_idx ON phishing_events USING btree (at DESC);

CREATE INDEX phishing_sends_campaign_idx ON phishing_sends USING btree (campaign_id);

CREATE INDEX phishing_sends_person_idx ON phishing_sends USING btree (person_id);

CREATE UNIQUE INDEX phishing_sends_step_once_idx ON phishing_sends USING btree (campaign_id, round, step_id, person_id) WHERE (step_id IS NOT NULL);

CREATE INDEX policy_questions_asked_idx ON policy_questions USING btree (asked_at);

CREATE INDEX position_merges_position_idx ON position_merges USING btree (position_id, merged_at DESC);

CREATE INDEX probation_checkpoints_open_idx ON probation_checkpoints USING btree (status) WHERE (status = ANY (ARRAY['scheduled'::text, 'asking'::text, 'ready'::text]));

CREATE UNIQUE INDEX probation_periods_open_person_idx ON probation_periods USING btree (person_id) WHERE (status = 'open'::text);

CREATE INDEX pulse_answers_survey_idx ON pulse_answers USING btree (survey_id);

CREATE INDEX pulse_invites_survey_status_idx ON pulse_invites USING btree (survey_id, status);

CREATE INDEX pulse_surveys_open_idx ON pulse_surveys USING btree (status) WHERE (status = 'open'::text);

CREATE INDEX read_audit_subject_idx ON read_audit USING btree (subject_kind, subject_id, read_at DESC);

CREATE INDEX recruiting_application_events_idx ON recruiting_application_events USING btree (application_id, occurred_at);

CREATE INDEX recruiting_applications_contact_phone_index_idx ON recruiting_applications USING btree (contact_phone_index) WHERE (contact_phone_index IS NOT NULL);

CREATE INDEX recruiting_applications_feedback_claimed_idx ON recruiting_applications USING btree (feedback_claimed_at) WHERE (feedback_claimed_at IS NOT NULL);

CREATE INDEX recruiting_applications_feedback_due_idx ON recruiting_applications USING btree (feedback_due_at) WHERE (feedback_due_at IS NOT NULL);

CREATE INDEX recruiting_applications_opening_idx ON recruiting_applications USING btree (opening_id, status, stage);

CREATE INDEX recruiting_applications_pending_idx ON recruiting_applications USING btree (created_at) WHERE (screened_at IS NULL);

CREATE UNIQUE INDEX recruiting_candidates_email_index_idx ON recruiting_candidates USING btree (email_index);

CREATE INDEX recruiting_candidates_phone_index_idx ON recruiting_candidates USING btree (phone_index);

CREATE INDEX recruiting_coding_activity_created_idx ON recruiting_coding_activity USING btree (created_at DESC);

CREATE INDEX recruiting_coding_ai_calls_created_idx ON recruiting_coding_ai_calls USING btree (created_at);

CREATE INDEX recruiting_coding_ai_calls_session_idx ON recruiting_coding_ai_calls USING btree (session_id, created_at);

CREATE INDEX recruiting_coding_events_session_idx ON recruiting_coding_events USING btree (session_id, created_at);

CREATE INDEX recruiting_coding_remarks_session_idx ON recruiting_coding_remarks USING btree (session_id, at_seconds);

CREATE INDEX recruiting_coding_sessions_active_idx ON recruiting_coding_sessions USING btree (deadline_at) WHERE (status = ANY (ARRAY['starting'::text, 'running'::text, 'grading'::text]));

CREATE UNIQUE INDEX recruiting_coding_sessions_open_idx ON recruiting_coding_sessions USING btree (trial_id) WHERE (status = ANY (ARRAY['starting'::text, 'running'::text]));

CREATE UNIQUE INDEX recruiting_coding_sessions_position_open_idx ON recruiting_coding_sessions USING btree (trial_id, "position") WHERE (status = ANY (ARRAY['starting'::text, 'running'::text, 'grading'::text]));

CREATE INDEX recruiting_coding_sessions_trial_idx ON recruiting_coding_sessions USING btree (trial_id, started_at);

CREATE INDEX recruiting_coding_setups_keys_idx ON recruiting_coding_setups USING btree (trial_id) WHERE has_keys;

CREATE INDEX recruiting_internal_applicants_person_idx ON recruiting_internal_applicants USING btree (person_id);

CREATE INDEX recruiting_internal_matches_opening_idx ON recruiting_internal_matches USING btree (opening_id, status);

CREATE INDEX recruiting_interview_recordings_open_idx ON recruiting_interview_recordings USING btree (status) WHERE (status = ANY (ARRAY['waiting'::text, 'recording'::text, 'saving'::text]));

CREATE INDEX recruiting_interviews_application_idx ON recruiting_interviews USING btree (application_id, starts_at);

CREATE INDEX recruiting_messages_application_idx ON recruiting_messages USING btree (application_id, sent_at);

CREATE INDEX recruiting_openings_status_idx ON recruiting_openings USING btree (status, published_at DESC);

CREATE UNIQUE INDEX recruiting_prospects_email_idx ON recruiting_prospects USING btree (opening_id, email_index);

CREATE INDEX recruiting_prospects_opening_idx ON recruiting_prospects USING btree (opening_id, status);

CREATE INDEX recruiting_referrals_linked_idx ON recruiting_referrals USING btree (application_id) WHERE (application_id IS NOT NULL);

CREATE INDEX recruiting_referrals_referrer_idx ON recruiting_referrals USING btree (referrer_id, invited_at DESC);

CREATE INDEX recruiting_trial_calls_grading_idx ON recruiting_trial_calls USING btree (finished_at) WHERE (status = 'grading'::text);

CREATE INDEX recruiting_trial_calls_trial_idx ON recruiting_trial_calls USING btree (trial_id, step, started_at);

CREATE INDEX recruiting_trial_exercise_tests_queue_idx ON recruiting_trial_exercise_tests USING btree (created_at) WHERE (status = ANY (ARRAY['queued'::text, 'running'::text]));

CREATE INDEX recruiting_trials_waiting_idx ON recruiting_trials USING btree (invited_at) WHERE (status = 'invited'::text);

CREATE UNIQUE INDEX seniorities_name_idx ON seniorities USING btree (lower(name));

CREATE INDEX sessions_person_idx ON sessions USING btree (person_id);

CREATE UNIQUE INDEX slack_connections_one_active ON slack_connections USING btree (person_id) WHERE (revoked_at IS NULL);

CREATE INDEX standout_readings_waiting ON standout_readings USING btree (read_at) WHERE (standing AND (answer IS NULL));

CREATE INDEX time_clock_adjustments_pending_idx ON time_clock_adjustments USING btree (requested_at) WHERE (status = 'pending'::text);

CREATE INDEX time_clock_adjustments_person_idx ON time_clock_adjustments USING btree (person_id, date);

CREATE INDEX time_leaves_person_idx ON time_leaves USING btree (person_id, start_date);

CREATE INDEX time_off_accrual_periods_person_idx ON time_off_accrual_periods USING btree (person_id, start_date);

CREATE INDEX time_off_requests_approved_idx ON time_off_requests USING btree (start_date, end_date) WHERE (status = 'approved'::text);

CREATE INDEX time_off_requests_person_idx ON time_off_requests USING btree (person_id, start_date);

CREATE INDEX time_off_requests_unsent_idx ON time_off_requests USING btree (start_date) WHERE ((status = 'approved'::text) AND (sent_to_payroll_at IS NULL));

CREATE INDEX time_punches_person_month_idx ON time_punches USING btree (person_id, month);

CREATE INDEX timeline_events_person_idx ON timeline_events USING btree (person_id, occurred_at DESC);

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON access_grants FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON access_revocation_approvals FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON agent_actions FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON flow_approvals FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON listening_recipient_approvals FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON listening_recipient_changes FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON listening_recipient_requests FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON listening_recovery_holder FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON person_roles FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON read_audit FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_rows AFTER INSERT OR DELETE OR UPDATE ON recruiting_application_events FOR EACH ROW EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON access_grants FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON access_revocation_approvals FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON agent_actions FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON flow_approvals FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON listening_recipient_approvals FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON listening_recipient_changes FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON listening_recipient_requests FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON listening_recovery_holder FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON person_roles FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON read_audit FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

CREATE TRIGGER audit_copy_truncate AFTER TRUNCATE ON recruiting_application_events FOR EACH STATEMENT EXECUTE FUNCTION audit_copy_enqueue();

ALTER TABLE ONLY access_grants
    ADD CONSTRAINT access_grants_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY access_grants
    ADD CONSTRAINT access_grants_position_id_fkey FOREIGN KEY (position_id) REFERENCES positions(id);

ALTER TABLE ONLY access_grants
    ADD CONSTRAINT access_grants_system_id_fkey FOREIGN KEY (system_id) REFERENCES access_systems(id);

ALTER TABLE ONLY access_outsiders
    ADD CONSTRAINT access_outsiders_marked_by_fkey FOREIGN KEY (marked_by) REFERENCES people(id);

ALTER TABLE ONLY access_own_packages
    ADD CONSTRAINT access_own_packages_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY access_own_packages
    ADD CONSTRAINT access_own_packages_position_id_fkey FOREIGN KEY (position_id) REFERENCES positions(id);

ALTER TABLE ONLY access_package_items
    ADD CONSTRAINT access_package_items_position_id_fkey FOREIGN KEY (position_id) REFERENCES access_packages(position_id) ON DELETE CASCADE;

ALTER TABLE ONLY access_package_items
    ADD CONSTRAINT access_package_items_system_id_fkey FOREIGN KEY (system_id) REFERENCES access_systems(id);

ALTER TABLE ONLY access_packages
    ADD CONSTRAINT access_packages_position_id_fkey FOREIGN KEY (position_id) REFERENCES positions(id);

ALTER TABLE ONLY access_revocation_approvals
    ADD CONSTRAINT access_revocation_approvals_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES people(id);

ALTER TABLE ONLY access_revocation_approvals
    ADD CONSTRAINT access_revocation_approvals_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY access_tasks
    ADD CONSTRAINT access_tasks_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES people(id);

ALTER TABLE ONLY access_tasks
    ADD CONSTRAINT access_tasks_from_position_id_fkey FOREIGN KEY (from_position_id) REFERENCES positions(id);

ALTER TABLE ONLY access_tasks
    ADD CONSTRAINT access_tasks_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY access_tasks
    ADD CONSTRAINT access_tasks_system_id_fkey FOREIGN KEY (system_id) REFERENCES access_systems(id);

ALTER TABLE ONLY agent_launches
    ADD CONSTRAINT agent_launches_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY careers_page_versions
    ADD CONSTRAINT careers_page_versions_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY careers_pages
    ADD CONSTRAINT careers_pages_page_key_published_version_fkey FOREIGN KEY (page_key, published_version) REFERENCES careers_page_versions(page_key, version);

ALTER TABLE ONLY careers_pages
    ADD CONSTRAINT careers_pages_published_by_fkey FOREIGN KEY (published_by) REFERENCES people(id);

ALTER TABLE ONLY checkin_alerts
    ADD CONSTRAINT checkin_alerts_survey_id_fkey FOREIGN KEY (survey_id) REFERENCES pulse_surveys(id) ON DELETE CASCADE;

ALTER TABLE ONLY checkin_surveys
    ADD CONSTRAINT checkin_surveys_survey_id_fkey FOREIGN KEY (survey_id) REFERENCES pulse_surveys(id) ON DELETE CASCADE;

ALTER TABLE ONLY climate_slack_channels
    ADD CONSTRAINT climate_slack_channels_added_by_fkey FOREIGN KEY (added_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY climate_slack_excluded_channels
    ADD CONSTRAINT climate_slack_excluded_channels_added_by_fkey FOREIGN KEY (added_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY conversation_climate
    ADD CONSTRAINT conversation_climate_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE ONLY conversation_climate
    ADD CONSTRAINT conversation_climate_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

ALTER TABLE ONLY conversation_feedbacks
    ADD CONSTRAINT conversation_feedbacks_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE ONLY conversation_feedbacks
    ADD CONSTRAINT conversation_feedbacks_giver_id_fkey FOREIGN KEY (giver_id) REFERENCES people(id);

ALTER TABLE ONLY conversation_feedbacks
    ADD CONSTRAINT conversation_feedbacks_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES people(id);

ALTER TABLE ONLY conversation_notes
    ADD CONSTRAINT conversation_notes_held_with_fkey FOREIGN KEY (held_with) REFERENCES people(id);

ALTER TABLE ONLY conversation_notes
    ADD CONSTRAINT conversation_notes_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY conversation_notes
    ADD CONSTRAINT conversation_notes_written_by_fkey FOREIGN KEY (written_by) REFERENCES people(id);

ALTER TABLE ONLY conversation_notices
    ADD CONSTRAINT conversation_notices_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY conversation_notices
    ADD CONSTRAINT conversation_notices_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY conversation_notices
    ADD CONSTRAINT conversation_notices_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY conversation_rubric_versions
    ADD CONSTRAINT conversation_rubric_versions_published_by_fkey FOREIGN KEY (published_by) REFERENCES people(id);

ALTER TABLE ONLY conversation_rubric_versions
    ADD CONSTRAINT conversation_rubric_versions_saved_by_fkey FOREIGN KEY (saved_by) REFERENCES people(id);

ALTER TABLE ONLY conversations
    ADD CONSTRAINT conversations_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id);

ALTER TABLE ONLY conversations
    ADD CONSTRAINT conversations_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY conversations
    ADD CONSTRAINT conversations_rubric_version_fkey FOREIGN KEY (rubric_version) REFERENCES conversation_rubric_versions(version);

ALTER TABLE ONLY development_plans
    ADD CONSTRAINT development_plans_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES people(id);

ALTER TABLE ONLY development_plans
    ADD CONSTRAINT development_plans_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES people(id);

ALTER TABLE ONLY development_plans
    ADD CONSTRAINT development_plans_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY development_plans
    ADD CONSTRAINT development_plans_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id);

ALTER TABLE ONLY development_plans
    ADD CONSTRAINT development_plans_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY employer_brand_mentions
    ADD CONSTRAINT employer_brand_mentions_dismissed_by_fkey FOREIGN KEY (dismissed_by) REFERENCES people(id);

ALTER TABLE ONLY employer_brand_reviews
    ADD CONSTRAINT employer_brand_reviews_read_by_fkey FOREIGN KEY (read_by) REFERENCES people(id);

ALTER TABLE ONLY employer_brand_terms
    ADD CONSTRAINT employer_brand_terms_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY employer_brand_themes
    ADD CONSTRAINT employer_brand_themes_dismissed_by_fkey FOREIGN KEY (dismissed_by) REFERENCES people(id);

ALTER TABLE ONLY evidence_sources
    ADD CONSTRAINT evidence_sources_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY exit_asks
    ADD CONSTRAINT exit_asks_asked_by_fkey FOREIGN KEY (asked_by) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY exit_asks
    ADD CONSTRAINT exit_asks_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY exit_asks
    ADD CONSTRAINT exit_asks_request_id_fkey FOREIGN KEY (request_id) REFERENCES flow_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY exit_contacts
    ADD CONSTRAINT exit_contacts_confirmed_by_fkey FOREIGN KEY (confirmed_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY exit_contacts
    ADD CONSTRAINT exit_contacts_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY exit_contacts
    ADD CONSTRAINT exit_contacts_request_id_fkey FOREIGN KEY (request_id) REFERENCES flow_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY exit_reason_merges
    ADD CONSTRAINT exit_reason_merges_merged_by_fkey FOREIGN KEY (merged_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY exit_reason_merges
    ADD CONSTRAINT exit_reason_merges_reason_id_fkey FOREIGN KEY (reason_id) REFERENCES exit_reasons(id) ON DELETE CASCADE;

ALTER TABLE ONLY exit_reasons
    ADD CONSTRAINT exit_reasons_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY exit_settings
    ADD CONSTRAINT exit_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY exit_talks
    ADD CONSTRAINT exit_talks_held_by_fkey FOREIGN KEY (held_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY exit_talks
    ADD CONSTRAINT exit_talks_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY exit_talks
    ADD CONSTRAINT exit_talks_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY exit_talks
    ADD CONSTRAINT exit_talks_request_id_fkey FOREIGN KEY (request_id) REFERENCES flow_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY flow_approvals
    ADD CONSTRAINT flow_approvals_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY flow_lessons
    ADD CONSTRAINT flow_lessons_author_id_fkey FOREIGN KEY (author_id) REFERENCES people(id);

ALTER TABLE ONLY flow_requests
    ADD CONSTRAINT flow_requests_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY flow_requests
    ADD CONSTRAINT flow_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES people(id);

ALTER TABLE ONLY flow_requests
    ADD CONSTRAINT flow_requests_template_id_fkey FOREIGN KEY (template_id) REFERENCES flow_templates(id);

ALTER TABLE ONLY flow_requests
    ADD CONSTRAINT flow_requests_template_id_template_version_fkey FOREIGN KEY (template_id, template_version) REFERENCES flow_template_versions(template_id, version);

ALTER TABLE ONLY flow_slack_threads
    ADD CONSTRAINT flow_slack_threads_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY flow_steps
    ADD CONSTRAINT flow_steps_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES people(id);

ALTER TABLE ONLY flow_steps
    ADD CONSTRAINT flow_steps_request_id_fkey FOREIGN KEY (request_id) REFERENCES flow_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY flow_template_versions
    ADD CONSTRAINT flow_template_versions_published_by_fkey FOREIGN KEY (published_by) REFERENCES people(id);

ALTER TABLE ONLY flow_template_versions
    ADD CONSTRAINT flow_template_versions_saved_by_fkey FOREIGN KEY (saved_by) REFERENCES people(id);

ALTER TABLE ONLY flow_template_versions
    ADD CONSTRAINT flow_template_versions_template_id_fkey FOREIGN KEY (template_id) REFERENCES flow_templates(id);

ALTER TABLE ONLY flow_templates
    ADD CONSTRAINT flow_templates_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY goal_alerts
    ADD CONSTRAINT goal_alerts_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY goal_alerts
    ADD CONSTRAINT goal_alerts_goal_id_fkey FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE;

ALTER TABLE ONLY goal_alerts
    ADD CONSTRAINT goal_alerts_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id);

ALTER TABLE ONLY goal_cycles
    ADD CONSTRAINT goal_cycles_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES people(id);

ALTER TABLE ONLY goal_cycles
    ADD CONSTRAINT goal_cycles_opened_by_fkey FOREIGN KEY (opened_by) REFERENCES people(id);

ALTER TABLE ONLY goal_updates
    ADD CONSTRAINT goal_updates_author_id_fkey FOREIGN KEY (author_id) REFERENCES people(id);

ALTER TABLE ONLY goal_updates
    ADD CONSTRAINT goal_updates_goal_id_fkey FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE;

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES people(id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES people(id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_cycle_id_fkey FOREIGN KEY (cycle_id) REFERENCES goal_cycles(id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_development_plan_id_fkey FOREIGN KEY (development_plan_id) REFERENCES development_plans(id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES people(id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY goals
    ADD CONSTRAINT goals_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id);

ALTER TABLE ONLY gupy_applications
    ADD CONSTRAINT gupy_applications_gupy_job_id_fkey FOREIGN KEY (gupy_job_id) REFERENCES gupy_jobs(id);

ALTER TABLE ONLY gupy_imports
    ADD CONSTRAINT gupy_imports_started_by_fkey FOREIGN KEY (started_by) REFERENCES people(id);

ALTER TABLE ONLY gupy_resumes
    ADD CONSTRAINT gupy_resumes_application_id_fkey FOREIGN KEY (application_id) REFERENCES gupy_applications(id) ON DELETE CASCADE;

ALTER TABLE ONLY learning_lesson_completions
    ADD CONSTRAINT learning_lesson_completions_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY learning_reminders
    ADD CONSTRAINT learning_reminders_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY learning_reminders
    ADD CONSTRAINT learning_reminders_sent_by_fkey FOREIGN KEY (sent_by) REFERENCES people(id);

ALTER TABLE ONLY learning_survey_answers
    ADD CONSTRAINT learning_survey_answers_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY learning_track_completions
    ADD CONSTRAINT learning_track_completions_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY learning_track_types
    ADD CONSTRAINT learning_track_types_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY learning_visits
    ADD CONSTRAINT learning_visits_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY listening_channel_key
    ADD CONSTRAINT listening_channel_key_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY listening_key_wraps
    ADD CONSTRAINT listening_key_wraps_key_id_fkey FOREIGN KEY (key_id) REFERENCES listening_recipient_keys(id) ON DELETE CASCADE;

ALTER TABLE ONLY listening_messages
    ADD CONSTRAINT listening_messages_author_id_fkey FOREIGN KEY (author_id) REFERENCES people(id);

ALTER TABLE ONLY listening_messages
    ADD CONSTRAINT listening_messages_report_id_fkey FOREIGN KEY (report_id) REFERENCES listening_reports(id) ON DELETE CASCADE;

ALTER TABLE ONLY listening_recipient_approvals
    ADD CONSTRAINT listening_recipient_approvals_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES people(id);

ALTER TABLE ONLY listening_recipient_approvals
    ADD CONSTRAINT listening_recipient_approvals_request_id_fkey FOREIGN KEY (request_id) REFERENCES listening_recipient_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY listening_recipient_changes
    ADD CONSTRAINT listening_recipient_changes_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES people(id);

ALTER TABLE ONLY listening_recipient_changes
    ADD CONSTRAINT listening_recipient_changes_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY listening_recipient_keys
    ADD CONSTRAINT listening_recipient_keys_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY listening_recipient_requests
    ADD CONSTRAINT listening_recipient_requests_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES people(id);

ALTER TABLE ONLY listening_recipient_requests
    ADD CONSTRAINT listening_recipient_requests_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY listening_recipient_requests
    ADD CONSTRAINT listening_recipient_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES people(id);

ALTER TABLE ONLY listening_recovery_holder
    ADD CONSTRAINT listening_recovery_holder_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY listening_recovery_holder
    ADD CONSTRAINT listening_recovery_holder_set_by_fkey FOREIGN KEY (set_by) REFERENCES people(id);

ALTER TABLE ONLY listening_recovery_keys
    ADD CONSTRAINT listening_recovery_keys_holder_id_fkey FOREIGN KEY (holder_id) REFERENCES people(id);

ALTER TABLE ONLY listening_recovery_requests
    ADD CONSTRAINT listening_recovery_requests_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY listening_report_people
    ADD CONSTRAINT listening_report_people_added_by_fkey FOREIGN KEY (added_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY listening_report_people
    ADD CONSTRAINT listening_report_people_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY listening_report_people
    ADD CONSTRAINT listening_report_people_report_id_fkey FOREIGN KEY (report_id) REFERENCES listening_reports(id) ON DELETE CASCADE;

ALTER TABLE ONLY mcp_grants
    ADD CONSTRAINT mcp_grants_client_id_fkey FOREIGN KEY (client_id) REFERENCES mcp_clients(id) ON DELETE CASCADE;

ALTER TABLE ONLY mcp_grants
    ADD CONSTRAINT mcp_grants_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY memory_notes
    ADD CONSTRAINT memory_notes_author_id_fkey FOREIGN KEY (author_id) REFERENCES people(id);

ALTER TABLE ONLY memory_notes
    ADD CONSTRAINT memory_notes_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY memory_notes
    ADD CONSTRAINT memory_notes_removed_by_fkey FOREIGN KEY (removed_by) REFERENCES people(id);

ALTER TABLE ONLY office_desks
    ADD CONSTRAINT office_desks_island_id_fkey FOREIGN KEY (island_id) REFERENCES office_islands(id) ON DELETE CASCADE;

ALTER TABLE ONLY office_islands
    ADD CONSTRAINT office_islands_floor_id_fkey FOREIGN KEY (floor_id) REFERENCES office_floors(id) ON DELETE CASCADE;

ALTER TABLE ONLY office_plan
    ADD CONSTRAINT office_plan_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY office_room_holds
    ADD CONSTRAINT office_room_holds_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY office_rooms
    ADD CONSTRAINT office_rooms_floor_id_fkey FOREIGN KEY (floor_id) REFERENCES office_floors(id) ON DELETE CASCADE;

ALTER TABLE ONLY office_seats
    ADD CONSTRAINT office_seats_desk_id_fkey FOREIGN KEY (desk_id) REFERENCES office_desks(id) ON DELETE CASCADE;

ALTER TABLE ONLY office_seats
    ADD CONSTRAINT office_seats_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY office_zones
    ADD CONSTRAINT office_zones_floor_id_fkey FOREIGN KEY (floor_id) REFERENCES office_floors(id) ON DELETE CASCADE;

ALTER TABLE ONLY one_on_one_calendar
    ADD CONSTRAINT one_on_one_calendar_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY one_on_one_calendar
    ADD CONSTRAINT one_on_one_calendar_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY org_theme_images
    ADD CONSTRAINT org_theme_images_theme_key_fkey FOREIGN KEY (theme_key) REFERENCES org_themes(key) ON DELETE CASCADE;

ALTER TABLE ONLY org_themes
    ADD CONSTRAINT org_themes_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY past_feedbacks
    ADD CONSTRAINT past_feedbacks_giver_id_fkey FOREIGN KEY (giver_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY past_feedbacks
    ADD CONSTRAINT past_feedbacks_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY past_reviews
    ADD CONSTRAINT past_reviews_cycle_id_fkey FOREIGN KEY (cycle_id) REFERENCES past_review_cycles(id) ON DELETE CASCADE;

ALTER TABLE ONLY past_reviews
    ADD CONSTRAINT past_reviews_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY peer_feedback_suggestions
    ADD CONSTRAINT peer_feedback_suggestions_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY peer_feedbacks
    ADD CONSTRAINT peer_feedbacks_giver_id_fkey FOREIGN KEY (giver_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY peer_feedbacks
    ADD CONSTRAINT peer_feedbacks_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY peer_feedbacks
    ADD CONSTRAINT peer_feedbacks_started_by_fkey FOREIGN KEY (started_by) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY people
    ADD CONSTRAINT people_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id);

ALTER TABLE ONLY people
    ADD CONSTRAINT people_position_id_fkey FOREIGN KEY (position_id) REFERENCES positions(id);

ALTER TABLE ONLY people
    ADD CONSTRAINT people_seniority_id_fkey FOREIGN KEY (seniority_id) REFERENCES seniorities(id);

ALTER TABLE ONLY people
    ADD CONSTRAINT people_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id);

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_calibrated_by_fkey FOREIGN KEY (calibrated_by) REFERENCES people(id);

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES people(id);

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_cycle_id_fkey FOREIGN KEY (cycle_id) REFERENCES review_cycles(id) ON DELETE CASCADE;

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES people(id);

ALTER TABLE ONLY performance_reviews
    ADD CONSTRAINT performance_reviews_signed_by_fkey FOREIGN KEY (signed_by) REFERENCES people(id);

ALTER TABLE ONLY person_fields
    ADD CONSTRAINT person_fields_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY person_position_corrections
    ADD CONSTRAINT person_position_corrections_corrected_by_fkey FOREIGN KEY (corrected_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY person_position_corrections
    ADD CONSTRAINT person_position_corrections_from_position_id_fkey FOREIGN KEY (from_position_id) REFERENCES positions(id);

ALTER TABLE ONLY person_position_corrections
    ADD CONSTRAINT person_position_corrections_from_seniority_id_fkey FOREIGN KEY (from_seniority_id) REFERENCES seniorities(id);

ALTER TABLE ONLY person_position_corrections
    ADD CONSTRAINT person_position_corrections_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY person_position_corrections
    ADD CONSTRAINT person_position_corrections_to_position_id_fkey FOREIGN KEY (to_position_id) REFERENCES positions(id);

ALTER TABLE ONLY person_position_corrections
    ADD CONSTRAINT person_position_corrections_to_seniority_id_fkey FOREIGN KEY (to_seniority_id) REFERENCES seniorities(id);

ALTER TABLE ONLY person_roles
    ADD CONSTRAINT person_roles_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY phishing_campaigns
    ADD CONSTRAINT phishing_campaigns_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY phishing_campaigns
    ADD CONSTRAINT phishing_campaigns_started_by_fkey FOREIGN KEY (started_by) REFERENCES people(id);

ALTER TABLE ONLY phishing_events
    ADD CONSTRAINT phishing_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES people(id);

ALTER TABLE ONLY phishing_outcomes
    ADD CONSTRAINT phishing_outcomes_send_id_fkey FOREIGN KEY (send_id) REFERENCES phishing_sends(id);

ALTER TABLE ONLY phishing_sends
    ADD CONSTRAINT phishing_sends_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES phishing_campaigns(id);

ALTER TABLE ONLY phishing_sends
    ADD CONSTRAINT phishing_sends_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY policies
    ADD CONSTRAINT policies_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY policy_notices
    ADD CONSTRAINT policy_notices_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY policy_notices
    ADD CONSTRAINT policy_notices_policy_id_fkey FOREIGN KEY (policy_id) REFERENCES policies(id);

ALTER TABLE ONLY policy_questions
    ADD CONSTRAINT policy_questions_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY policy_topics
    ADD CONSTRAINT policy_topics_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY policy_versions
    ADD CONSTRAINT policy_versions_policy_id_fkey FOREIGN KEY (policy_id) REFERENCES policies(id);

ALTER TABLE ONLY policy_versions
    ADD CONSTRAINT policy_versions_published_by_fkey FOREIGN KEY (published_by) REFERENCES people(id);

ALTER TABLE ONLY policy_versions
    ADD CONSTRAINT policy_versions_saved_by_fkey FOREIGN KEY (saved_by) REFERENCES people(id);

ALTER TABLE ONLY position_merge_people
    ADD CONSTRAINT position_merge_people_from_position_id_fkey FOREIGN KEY (from_position_id) REFERENCES positions(id);

ALTER TABLE ONLY position_merge_people
    ADD CONSTRAINT position_merge_people_from_seniority_id_fkey FOREIGN KEY (from_seniority_id) REFERENCES seniorities(id);

ALTER TABLE ONLY position_merge_people
    ADD CONSTRAINT position_merge_people_merge_id_fkey FOREIGN KEY (merge_id) REFERENCES position_merges(id) ON DELETE CASCADE;

ALTER TABLE ONLY position_merge_people
    ADD CONSTRAINT position_merge_people_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY position_merge_people
    ADD CONSTRAINT position_merge_people_to_seniority_id_fkey FOREIGN KEY (to_seniority_id) REFERENCES seniorities(id);

ALTER TABLE ONLY position_merges
    ADD CONSTRAINT position_merges_merged_by_fkey FOREIGN KEY (merged_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY position_merges
    ADD CONSTRAINT position_merges_position_id_fkey FOREIGN KEY (position_id) REFERENCES positions(id);

ALTER TABLE ONLY position_merges
    ADD CONSTRAINT position_merges_undone_by_fkey FOREIGN KEY (undone_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY positions
    ADD CONSTRAINT positions_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES positions(id);

ALTER TABLE ONLY positions
    ADD CONSTRAINT positions_merged_seniority_id_fkey FOREIGN KEY (merged_seniority_id) REFERENCES seniorities(id);

ALTER TABLE ONLY positions
    ADD CONSTRAINT positions_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY probation_checkins
    ADD CONSTRAINT probation_checkins_checkpoint_id_fkey FOREIGN KEY (checkpoint_id) REFERENCES probation_checkpoints(id) ON DELETE CASCADE;

ALTER TABLE ONLY probation_checkins
    ADD CONSTRAINT probation_checkins_respondent_id_fkey FOREIGN KEY (respondent_id) REFERENCES people(id);

ALTER TABLE ONLY probation_checkpoints
    ADD CONSTRAINT probation_checkpoints_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY probation_checkpoints
    ADD CONSTRAINT probation_checkpoints_period_id_fkey FOREIGN KEY (period_id) REFERENCES probation_periods(id) ON DELETE CASCADE;

ALTER TABLE ONLY probation_periods
    ADD CONSTRAINT probation_periods_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES people(id);

ALTER TABLE ONLY probation_periods
    ADD CONSTRAINT probation_periods_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY probation_periods
    ADD CONSTRAINT probation_periods_started_by_fkey FOREIGN KEY (started_by) REFERENCES people(id);

ALTER TABLE ONLY probation_question_drafts
    ADD CONSTRAINT probation_question_drafts_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY probation_question_parts
    ADD CONSTRAINT probation_question_parts_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY probation_questions
    ADD CONSTRAINT probation_questions_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY pulse_answers
    ADD CONSTRAINT pulse_answers_identified_person_id_fkey FOREIGN KEY (identified_person_id) REFERENCES people(id);

ALTER TABLE ONLY pulse_answers
    ADD CONSTRAINT pulse_answers_survey_id_fkey FOREIGN KEY (survey_id) REFERENCES pulse_surveys(id) ON DELETE CASCADE;

ALTER TABLE ONLY pulse_invites
    ADD CONSTRAINT pulse_invites_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY pulse_invites
    ADD CONSTRAINT pulse_invites_survey_id_fkey FOREIGN KEY (survey_id) REFERENCES pulse_surveys(id) ON DELETE CASCADE;

ALTER TABLE ONLY pulse_surveys
    ADD CONSTRAINT pulse_surveys_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY pulse_themes
    ADD CONSTRAINT pulse_themes_survey_id_fkey FOREIGN KEY (survey_id) REFERENCES pulse_surveys(id) ON DELETE CASCADE;

ALTER TABLE ONLY quick_links
    ADD CONSTRAINT quick_links_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY recruiting_application_events
    ADD CONSTRAINT recruiting_application_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_application_events
    ADD CONSTRAINT recruiting_application_events_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_applications
    ADD CONSTRAINT recruiting_applications_candidate_id_fkey FOREIGN KEY (candidate_id) REFERENCES recruiting_candidates(id);

ALTER TABLE ONLY recruiting_applications
    ADD CONSTRAINT recruiting_applications_feedback_approved_by_fkey FOREIGN KEY (feedback_approved_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_applications
    ADD CONSTRAINT recruiting_applications_opening_id_fkey FOREIGN KEY (opening_id) REFERENCES recruiting_openings(id);

ALTER TABLE ONLY recruiting_applications
    ADD CONSTRAINT recruiting_applications_rejected_by_fkey FOREIGN KEY (rejected_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_applications
    ADD CONSTRAINT recruiting_applications_taken_over_by_fkey FOREIGN KEY (taken_over_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_call_plans
    ADD CONSTRAINT recruiting_call_plans_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES recruiting_call_exercises(id);

ALTER TABLE ONLY recruiting_call_plans
    ADD CONSTRAINT recruiting_call_plans_opening_id_fkey FOREIGN KEY (opening_id) REFERENCES recruiting_openings(id);

ALTER TABLE ONLY recruiting_call_plans
    ADD CONSTRAINT recruiting_call_plans_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_coding_activity
    ADD CONSTRAINT recruiting_coding_activity_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_coding_agents
    ADD CONSTRAINT recruiting_coding_agents_session_id_fkey FOREIGN KEY (session_id) REFERENCES recruiting_coding_sessions(id);

ALTER TABLE ONLY recruiting_coding_ai_calls
    ADD CONSTRAINT recruiting_coding_ai_calls_session_id_fkey FOREIGN KEY (session_id) REFERENCES recruiting_coding_sessions(id);

ALTER TABLE ONLY recruiting_coding_events
    ADD CONSTRAINT recruiting_coding_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_coding_events
    ADD CONSTRAINT recruiting_coding_events_session_id_fkey FOREIGN KEY (session_id) REFERENCES recruiting_coding_sessions(id);

ALTER TABLE ONLY recruiting_coding_prep_progress
    ADD CONSTRAINT recruiting_coding_prep_progress_trial_id_fkey FOREIGN KEY (trial_id) REFERENCES recruiting_trials(id);

ALTER TABLE ONLY recruiting_coding_recordings
    ADD CONSTRAINT recruiting_coding_recordings_session_id_fkey FOREIGN KEY (session_id) REFERENCES recruiting_coding_sessions(id);

ALTER TABLE ONLY recruiting_coding_remarks
    ADD CONSTRAINT recruiting_coding_remarks_author_id_fkey FOREIGN KEY (author_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_coding_remarks
    ADD CONSTRAINT recruiting_coding_remarks_session_id_fkey FOREIGN KEY (session_id) REFERENCES recruiting_coding_sessions(id);

ALTER TABLE ONLY recruiting_coding_reviews
    ADD CONSTRAINT recruiting_coding_reviews_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_coding_reviews
    ADD CONSTRAINT recruiting_coding_reviews_session_id_fkey FOREIGN KEY (session_id) REFERENCES recruiting_coding_sessions(id);

ALTER TABLE ONLY recruiting_coding_sessions
    ADD CONSTRAINT recruiting_coding_sessions_challenge_id_fkey FOREIGN KEY (challenge_id) REFERENCES recruiting_coding_challenges(id);

ALTER TABLE ONLY recruiting_coding_sessions
    ADD CONSTRAINT recruiting_coding_sessions_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_coding_sessions
    ADD CONSTRAINT recruiting_coding_sessions_trial_id_fkey FOREIGN KEY (trial_id) REFERENCES recruiting_trials(id);

ALTER TABLE ONLY recruiting_coding_setups
    ADD CONSTRAINT recruiting_coding_setups_trial_id_fkey FOREIGN KEY (trial_id) REFERENCES recruiting_trials(id);

ALTER TABLE ONLY recruiting_coding_snapshots
    ADD CONSTRAINT recruiting_coding_snapshots_session_id_fkey FOREIGN KEY (session_id) REFERENCES recruiting_coding_sessions(id);

ALTER TABLE ONLY recruiting_guidance
    ADD CONSTRAINT recruiting_guidance_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_internal_applicants
    ADD CONSTRAINT recruiting_internal_applicants_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_internal_applicants
    ADD CONSTRAINT recruiting_internal_applicants_marked_by_fkey FOREIGN KEY (marked_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_internal_applicants
    ADD CONSTRAINT recruiting_internal_applicants_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_internal_checks
    ADD CONSTRAINT recruiting_internal_checks_opening_id_fkey FOREIGN KEY (opening_id) REFERENCES recruiting_openings(id);

ALTER TABLE ONLY recruiting_internal_matches
    ADD CONSTRAINT recruiting_internal_matches_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_internal_matches
    ADD CONSTRAINT recruiting_internal_matches_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_internal_matches
    ADD CONSTRAINT recruiting_internal_matches_opening_id_fkey FOREIGN KEY (opening_id) REFERENCES recruiting_openings(id);

ALTER TABLE ONLY recruiting_internal_matches
    ADD CONSTRAINT recruiting_internal_matches_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_interview_recordings
    ADD CONSTRAINT recruiting_interview_recordings_interview_id_fkey FOREIGN KEY (interview_id) REFERENCES recruiting_interviews(id) ON DELETE CASCADE;

ALTER TABLE ONLY recruiting_interviews
    ADD CONSTRAINT recruiting_interviews_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_linkedin_accounts
    ADD CONSTRAINT recruiting_linkedin_accounts_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_mailboxes
    ADD CONSTRAINT recruiting_mailboxes_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_messages
    ADD CONSTRAINT recruiting_messages_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_messages
    ADD CONSTRAINT recruiting_messages_sent_by_fkey FOREIGN KEY (sent_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_hire_position_id_fkey FOREIGN KEY (hire_position_id) REFERENCES positions(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_hire_seniority_id_fkey FOREIGN KEY (hire_seniority_id) REFERENCES seniorities(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_hiring_manager_id_fkey FOREIGN KEY (hiring_manager_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_people_partner_id_fkey FOREIGN KEY (people_partner_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_previous_opening_id_fkey FOREIGN KEY (previous_opening_id) REFERENCES recruiting_openings(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id);

ALTER TABLE ONLY recruiting_openings
    ADD CONSTRAINT recruiting_openings_writing_assessment_id_fkey FOREIGN KEY (writing_assessment_id) REFERENCES recruiting_writing_assessments(id);

ALTER TABLE ONLY recruiting_prep_kits
    ADD CONSTRAINT recruiting_prep_kits_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_prospects
    ADD CONSTRAINT recruiting_prospects_added_by_fkey FOREIGN KEY (added_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_prospects
    ADD CONSTRAINT recruiting_prospects_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_prospects
    ADD CONSTRAINT recruiting_prospects_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES people(id);

ALTER TABLE ONLY recruiting_prospects
    ADD CONSTRAINT recruiting_prospects_opening_id_fkey FOREIGN KEY (opening_id) REFERENCES recruiting_openings(id);

ALTER TABLE ONLY recruiting_prospects
    ADD CONSTRAINT recruiting_prospects_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_candidate_id_fkey FOREIGN KEY (candidate_id) REFERENCES recruiting_candidates(id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_opening_id_fkey FOREIGN KEY (opening_id) REFERENCES recruiting_openings(id);

ALTER TABLE ONLY recruiting_referrals
    ADD CONSTRAINT recruiting_referrals_referrer_id_fkey FOREIGN KEY (referrer_id) REFERENCES people(id);

ALTER TABLE ONLY recruiting_reply_drafts
    ADD CONSTRAINT recruiting_reply_drafts_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_trial_calls
    ADD CONSTRAINT recruiting_trial_calls_scenario_id_fkey FOREIGN KEY (scenario_id) REFERENCES recruiting_call_scenarios(id);

ALTER TABLE ONLY recruiting_trial_calls
    ADD CONSTRAINT recruiting_trial_calls_trial_id_fkey FOREIGN KEY (trial_id) REFERENCES recruiting_trials(id);

ALTER TABLE ONLY recruiting_trial_exercise_tests
    ADD CONSTRAINT recruiting_trial_exercise_tests_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES recruiting_call_exercises(id);

ALTER TABLE ONLY recruiting_trial_exercise_tests
    ADD CONSTRAINT recruiting_trial_exercise_tests_trial_id_fkey FOREIGN KEY (trial_id) REFERENCES recruiting_trials(id);

ALTER TABLE ONLY recruiting_trials
    ADD CONSTRAINT recruiting_trials_application_id_fkey FOREIGN KEY (application_id) REFERENCES recruiting_applications(id);

ALTER TABLE ONLY recruiting_writing_assessments
    ADD CONSTRAINT recruiting_writing_assessments_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY review_cycles
    ADD CONSTRAINT review_cycles_created_by_fkey FOREIGN KEY (created_by) REFERENCES people(id);

ALTER TABLE ONLY seniorities
    ADD CONSTRAINT seniorities_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY sessions
    ADD CONSTRAINT sessions_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY slack_climate_notices
    ADD CONSTRAINT slack_climate_notices_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY slack_climate
    ADD CONSTRAINT slack_climate_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

ALTER TABLE ONLY slack_connections
    ADD CONSTRAINT slack_connections_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY slack_direct_climate
    ADD CONSTRAINT slack_direct_climate_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

ALTER TABLE ONLY standout_readings
    ADD CONSTRAINT standout_readings_answered_by_fkey FOREIGN KEY (answered_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY standout_readings
    ADD CONSTRAINT standout_readings_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE;

ALTER TABLE ONLY standout_settings
    ADD CONSTRAINT standout_settings_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES people(id) ON DELETE SET NULL;

ALTER TABLE ONLY teams
    ADD CONSTRAINT teams_lead_fk FOREIGN KEY (lead_id) REFERENCES people(id);

ALTER TABLE ONLY teams
    ADD CONSTRAINT teams_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES teams(id);

ALTER TABLE ONLY time_clock_adjustments
    ADD CONSTRAINT time_clock_adjustments_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY time_clock_adjustments
    ADD CONSTRAINT time_clock_adjustments_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY time_clock_adjustments
    ADD CONSTRAINT time_clock_adjustments_punch_id_fkey FOREIGN KEY (punch_id) REFERENCES time_punches(id);

ALTER TABLE ONLY time_clock_closings
    ADD CONSTRAINT time_clock_closings_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES people(id);

ALTER TABLE ONLY time_clock_closings
    ADD CONSTRAINT time_clock_closings_reopened_by_fkey FOREIGN KEY (reopened_by) REFERENCES people(id);

ALTER TABLE ONLY time_clock_people
    ADD CONSTRAINT time_clock_people_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY time_clock_people
    ADD CONSTRAINT time_clock_people_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY time_clock_settings
    ADD CONSTRAINT time_clock_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES people(id);

ALTER TABLE ONLY time_leaves
    ADD CONSTRAINT time_leaves_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY time_off_accrual_periods
    ADD CONSTRAINT time_off_accrual_periods_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY time_off_people
    ADD CONSTRAINT time_off_people_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY time_off_requests
    ADD CONSTRAINT time_off_requests_accrual_period_id_fkey FOREIGN KEY (accrual_period_id) REFERENCES time_off_accrual_periods(id);

ALTER TABLE ONLY time_off_requests
    ADD CONSTRAINT time_off_requests_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES people(id);

ALTER TABLE ONLY time_off_requests
    ADD CONSTRAINT time_off_requests_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES people(id);

ALTER TABLE ONLY time_off_requests
    ADD CONSTRAINT time_off_requests_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY time_off_requests
    ADD CONSTRAINT time_off_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES people(id);

ALTER TABLE ONLY time_off_requests
    ADD CONSTRAINT time_off_requests_sent_to_payroll_by_fkey FOREIGN KEY (sent_to_payroll_by) REFERENCES people(id);

ALTER TABLE ONLY time_off_team_minimums
    ADD CONSTRAINT time_off_team_minimums_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id);

ALTER TABLE ONLY time_punches
    ADD CONSTRAINT time_punches_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);

ALTER TABLE ONLY timeline_events
    ADD CONSTRAINT timeline_events_person_id_fkey FOREIGN KEY (person_id) REFERENCES people(id);
