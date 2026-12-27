CREATE TABLE run_evidence_seals (
    run_id          text        PRIMARY KEY REFERENCES task_runs (run_id),
    schema_version  integer     NOT NULL CHECK (schema_version = 1),
    manifest_sha256 text        NOT NULL CHECK (manifest_sha256 ~ '^sha256:[0-9a-f]{64}$'),
    events_sha256   text        NOT NULL CHECK (events_sha256 ~ '^sha256:[0-9a-f]{64}$'),
    trace_sha256    text        NOT NULL CHECK (trace_sha256 ~ '^sha256:[0-9a-f]{64}$'),
    sealed_at       timestamptz NOT NULL
);

CREATE FUNCTION reject_run_evidence_seal_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'run_evidence_seals is immutable';
END;
$$;

CREATE TRIGGER run_evidence_seals_immutable
    BEFORE UPDATE OR DELETE ON run_evidence_seals
    FOR EACH ROW EXECUTE FUNCTION reject_run_evidence_seal_mutation();

CREATE TRIGGER model_calls_append_only
    BEFORE UPDATE OR DELETE ON model_calls
    FOR EACH ROW EXECUTE FUNCTION reject_run_event_mutation();

CREATE TRIGGER attempt_deliverables_append_only
    BEFORE UPDATE OR DELETE ON attempt_deliverables
    FOR EACH ROW EXECUTE FUNCTION reject_run_event_mutation();

CREATE TRIGGER attempt_sandbox_outcomes_append_only
    BEFORE UPDATE OR DELETE ON attempt_sandbox_outcomes
    FOR EACH ROW EXECUTE FUNCTION reject_run_event_mutation();
