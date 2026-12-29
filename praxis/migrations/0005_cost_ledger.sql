ALTER TABLE task_runs
    ADD COLUMN cost_summary jsonb,
    ADD COLUMN cost_collection_fault text;

ALTER TABLE attempts
    ADD COLUMN cost_status text NOT NULL DEFAULT 'pending_aggregation'
        CHECK (cost_status IN ('pending_aggregation', 'measured', 'estimated', 'missing')),
    ADD COLUMN cost_summary jsonb;

CREATE TABLE cost_usage_events (
    usage_event_id         text        PRIMARY KEY,
    run_id                 text        NOT NULL,
    attempt_id             text        NOT NULL,
    call_kind              text        NOT NULL CHECK (call_kind IN ('model', 'tool')),
    model_call_id          text        REFERENCES model_calls (model_call_id),
    tool_call_id           text,
    tool_sequence          integer,
    call_sequence          integer    NOT NULL CHECK (call_sequence >= 1),
    candidate_id           text        NOT NULL,
    model_id               text,
    tool_name              text,
    tool_version           text,
    call_status            text        NOT NULL,
    occurred_at            timestamptz NOT NULL,
    provider_request_id    text,
    price_snapshot_id      text        NOT NULL,
    price_snapshot_version text        NOT NULL,
    price_snapshot_hash    text        NOT NULL,
    raw_usage              jsonb,
    usage_source           text        NOT NULL CHECK (usage_source IN ('provider', 'estimated', 'missing')),
    cost_status            text        NOT NULL CHECK (cost_status IN ('measured', 'estimated', 'missing')),
    input_tokens           integer,
    output_tokens          integer,
    standardized_cost_usd  double precision,
    price_source           jsonb       NOT NULL,
    error                  text,
    FOREIGN KEY (run_id, attempt_id) REFERENCES attempts (run_id, attempt_id),
    FOREIGN KEY (attempt_id, tool_sequence) REFERENCES tool_calls (attempt_id, sequence),
    CHECK (
        (call_kind = 'model' AND model_call_id IS NOT NULL AND tool_sequence IS NULL) OR
        (call_kind = 'tool' AND tool_sequence IS NOT NULL AND model_call_id IS NULL)
    )
);

CREATE INDEX cost_usage_events_run_id_idx ON cost_usage_events (run_id, attempt_id);
CREATE INDEX cost_usage_events_run_kind_idx ON cost_usage_events (run_id, call_kind);

CREATE FUNCTION reject_cost_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'cost_usage_events is append-only';
END;
$$;

CREATE TRIGGER cost_usage_events_append_only
    BEFORE UPDATE OR DELETE ON cost_usage_events
    FOR EACH ROW EXECUTE FUNCTION reject_cost_ledger_mutation();
