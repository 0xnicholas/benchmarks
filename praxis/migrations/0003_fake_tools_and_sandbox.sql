CREATE TABLE tool_calls (
    tool_call_id   text              NOT NULL,
    run_id         text              NOT NULL,
    attempt_id     text              NOT NULL,
    model_call_id  text              REFERENCES model_calls (model_call_id),
    turn_number    integer           NOT NULL CHECK (turn_number >= 1),
    sequence       integer           NOT NULL CHECK (sequence >= 1),
    name           text              NOT NULL,
    version        text              NOT NULL,
    status         text              NOT NULL CHECK (status IN ('succeeded', 'failed', 'denied')),
    input          jsonb             NOT NULL,
    output         jsonb,
    artifacts      jsonb             NOT NULL DEFAULT '[]'::jsonb,
    error          jsonb,
    duration_ms    double precision  NOT NULL CHECK (duration_ms >= 0),
    created_at     timestamptz       NOT NULL,
    PRIMARY KEY (attempt_id, sequence),
    UNIQUE (attempt_id, tool_call_id),
    FOREIGN KEY (run_id, attempt_id) REFERENCES attempts (run_id, attempt_id)
);

CREATE INDEX tool_calls_run_id_idx ON tool_calls (run_id);

CREATE TRIGGER tool_calls_append_only
    BEFORE UPDATE OR DELETE ON tool_calls
    FOR EACH ROW EXECUTE FUNCTION reject_run_event_mutation();

CREATE TABLE attempt_sandbox_outcomes (
    attempt_id      text          PRIMARY KEY,
    run_id          text          NOT NULL,
    sandbox_id      text          NOT NULL,
    world_id        text          NOT NULL,
    snapshot_hash   text          NOT NULL,
    business_state  jsonb         NOT NULL,
    resources       jsonb         NOT NULL,
    collected_at    timestamptz   NOT NULL,
    FOREIGN KEY (run_id, attempt_id) REFERENCES attempts (run_id, attempt_id)
);

ALTER TABLE attempt_deliverables ALTER COLUMN model_call_id DROP NOT NULL;
ALTER TABLE attempt_deliverables ADD COLUMN source text NOT NULL DEFAULT 'model_response'
    CHECK (source IN ('model_response', 'sandbox'));
ALTER TABLE attempt_deliverables ADD COLUMN source_path text;
