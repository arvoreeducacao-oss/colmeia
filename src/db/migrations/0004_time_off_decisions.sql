ALTER TABLE time_off_requests
    ADD COLUMN decline_key_id text,
    ADD COLUMN sealed_decline_reason bytea,
    ADD COLUMN held_decision text,
    ADD COLUMN held_by uuid REFERENCES people(id),
    ADD COLUMN held_until timestamp with time zone,
    ADD COLUMN held_start_date date,
    ADD COLUMN held_end_date date,
    ADD CONSTRAINT time_off_requests_decline_sealed CHECK ((decline_key_id IS NULL) = (sealed_decline_reason IS NULL)),
    ADD CONSTRAINT time_off_requests_held_decision_check CHECK (held_decision IN ('approved', 'declined')),
    ADD CONSTRAINT time_off_requests_held_check CHECK (
        (held_decision IS NULL) = (held_by IS NULL) AND (held_decision IS NULL) = (held_until IS NULL)
    ),
    ADD CONSTRAINT time_off_requests_held_dates_check CHECK (
        (held_start_date IS NULL) = (held_end_date IS NULL)
        AND (held_start_date IS NULL OR (held_decision IS NOT NULL AND held_decision = 'approved' AND held_start_date <= held_end_date))
    );

CREATE INDEX time_off_requests_held_idx ON time_off_requests (held_until) WHERE held_until IS NOT NULL;
