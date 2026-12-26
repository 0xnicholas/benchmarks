CREATE TABLE evaluation_manifests (
    manifest_id       text        NOT NULL,
    manifest_version  text        NOT NULL,
    schema_version    integer     NOT NULL,
    formality         text        NOT NULL CHECK (formality IN ('formal', 'informal')),
    disclosure_level  text        NOT NULL CHECK (disclosure_level IN ('public', 'controlled', 'internal')),
    content_hash      text        NOT NULL CHECK (content_hash ~ '^sha256:[0-9a-f]{64}$'),
    document          jsonb       NOT NULL,
    registered_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (manifest_id, manifest_version)
);
