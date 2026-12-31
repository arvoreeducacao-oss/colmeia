CREATE TABLE access_account_links (
    id uuid PRIMARY KEY,
    system_id text NOT NULL,
    account_id text NOT NULL,
    person_id uuid NOT NULL REFERENCES people(id),
    linked_by uuid NOT NULL REFERENCES people(id),
    linked_at timestamp with time zone NOT NULL,
    unlinked_by uuid REFERENCES people(id),
    unlinked_at timestamp with time zone,
    CONSTRAINT access_account_links_unlinked_check CHECK ((unlinked_by IS NULL) = (unlinked_at IS NULL))
);

CREATE UNIQUE INDEX access_account_links_current_key ON access_account_links (system_id, account_id) WHERE unlinked_at IS NULL;
