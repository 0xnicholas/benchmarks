CREATE TABLE task_runs (
    run_id                 text        PRIMARY KEY,
    plan_id                text        NOT NULL,
    plan_position          integer     NOT NULL,
    manifest_id            text        NOT NULL,
    manifest_version       text        NOT NULL,
    manifest_content_hash  text        NOT NULL,
    task_id                text        NOT NULL,
    public_code            text        NOT NULL,
    world_id               text        NOT NULL,
    candidate_id           text        NOT NULL,
    blinded_candidate_id   text        NOT NULL,
    repetition             integer     NOT NULL,
    wave                   integer     NOT NULL,
    stratum                integer     NOT NULL,
    common_config_id       text        NOT NULL,
    common_config_version  text        NOT NULL,
    common_config_hash     text        NOT NULL,
    price_snapshot_id      text        NOT NULL,
    price_snapshot_version text        NOT NULL,
    price_snapshot_hash    text        NOT NULL,
    formality              text        NOT NULL CHECK (formality IN ('formal', 'informal')),
    execution_status       text        NOT NULL CHECK (execution_status IN ('running', 'succeeded', 'failed')),
    validity_status        text        NOT NULL CHECK (validity_status IN ('valid', 'pending_approval', 'invalid')),
    scoring_status         text        NOT NULL CHECK (scoring_status IN ('pending', 'scored')),
    cost_status            text        NOT NULL CHECK (cost_status IN ('pending_aggregation', 'measured', 'estimated', 'missing')),
    stop_reason            text,
    failure                jsonb,
    started_at             timestamptz NOT NULL,
    finished_at            timestamptz,
    FOREIGN KEY (manifest_id, manifest_version) REFERENCES evaluation_manifests (manifest_id, manifest_version)
);

CREATE TABLE attempts (
    attempt_id                     text        PRIMARY KEY,
    run_id                         text        NOT NULL REFERENCES task_runs (run_id),
    attempt_number                 integer     NOT NULL CHECK (attempt_number >= 1),
    execution_status               text        NOT NULL CHECK (execution_status IN ('running', 'succeeded', 'failed')),
    stop_reason                    text,
    failure                        jsonb,
    adapter_kind                   text        NOT NULL,
    adapter_version                text        NOT NULL,
    expected_version_fingerprint   text        NOT NULL,
    reported_version_fingerprint   text,
    started_at                     timestamptz NOT NULL,
    finished_at                    timestamptz,
    UNIQUE (run_id, attempt_number),
    UNIQUE (run_id, attempt_id)
);

CREATE TABLE model_calls (
    model_call_id       text        PRIMARY KEY,
    run_id              text        NOT NULL,
    attempt_id          text        NOT NULL,
    turn_number         integer     NOT NULL CHECK (turn_number >= 1),
    model_id            text        NOT NULL,
    version_fingerprint text,
    provider_request_id text,
    status              text        NOT NULL CHECK (status IN ('succeeded', 'transport_error')),
    request_messages    jsonb       NOT NULL,
    response_content    text,
    usage               jsonb,
    error               jsonb,
    created_at          timestamptz NOT NULL,
    FOREIGN KEY (run_id, attempt_id) REFERENCES attempts (run_id, attempt_id),
    UNIQUE (attempt_id, turn_number)
);

CREATE TABLE attempt_deliverables (
    deliverable_id    text        PRIMARY KEY,
    run_id            text        NOT NULL,
    attempt_id        text        NOT NULL,
    model_call_id     text        NOT NULL REFERENCES model_calls (model_call_id),
    deliverable_index integer     NOT NULL CHECK (deliverable_index >= 0),
    name              text        NOT NULL,
    media_type        text        NOT NULL,
    content           text        NOT NULL,
    content_sha256    text        NOT NULL CHECK (content_sha256 ~ '^sha256:[0-9a-f]{64}$'),
    formality         text        NOT NULL CHECK (formality = 'informal'),
    notice            text        NOT NULL,
    created_at        timestamptz NOT NULL,
    FOREIGN KEY (run_id, attempt_id) REFERENCES attempts (run_id, attempt_id),
    UNIQUE (attempt_id, deliverable_index)
);

CREATE TABLE run_events (
    run_id         text        NOT NULL REFERENCES task_runs (run_id),
    sequence       integer     NOT NULL CHECK (sequence >= 1),
    attempt_id     text,
    event_type     text        NOT NULL,
    schema_version integer     NOT NULL DEFAULT 1 CHECK (schema_version = 1),
    occurred_at    timestamptz NOT NULL,
    data           jsonb       NOT NULL,
    PRIMARY KEY (run_id, sequence),
    FOREIGN KEY (run_id, attempt_id) REFERENCES attempts (run_id, attempt_id)
);

CREATE FUNCTION reject_run_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'run_events is append-only';
END;
$$;

CREATE TRIGGER run_events_append_only
    BEFORE UPDATE OR DELETE ON run_events
    FOR EACH ROW EXECUTE FUNCTION reject_run_event_mutation();
