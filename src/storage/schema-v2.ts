// Schema v2 adds addressable evidence and append-only history on top of v1.
// v1 tables stay as they are. A new database gets v1 and then this.
export const upgradeV2 = `
  CREATE UNIQUE INDEX citation_slot ON citations(audit_id, marker_index, claim_index, ref_index);
  CREATE UNIQUE INDEX citation_no ON citations(audit_id, ordinal);
  CREATE UNIQUE INDEX citation_target ON citations(id, version_id, blob_hash);

  -- Every source record as it was seen. records keeps only the current projection.
  CREATE TABLE observations (
    id INTEGER PRIMARY KEY,
    version_id TEXT NOT NULL REFERENCES versions(id),
    source TEXT NOT NULL,
    source_key TEXT NOT NULL,
    observed INTEGER NOT NULL,
    origin TEXT NOT NULL CHECK(origin IN ('source','legacy_snapshot')),
    body TEXT NOT NULL CHECK(json_valid(body)),
    digest TEXT NOT NULL
  ) STRICT;
  CREATE INDEX observation_key ON observations(source, source_key, id);
  CREATE INDEX observation_version ON observations(version_id, id);

  -- What one finished review was based on. generation counts committed judgments.
  CREATE TABLE snapshots (
    audit_id TEXT PRIMARY KEY REFERENCES audits(id),
    run TEXT NOT NULL UNIQUE,
    inputs TEXT NOT NULL CHECK(json_valid(inputs)),
    digest TEXT NOT NULL,
    generation INTEGER NOT NULL DEFAULT 0 CHECK(generation >= 0)
  ) STRICT;

  CREATE TABLE searches_v2 (
    id INTEGER PRIMARY KEY,
    citation_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    blob_hash TEXT NOT NULL,
    at INTEGER NOT NULL,
    origin TEXT NOT NULL CHECK(origin IN ('server_index','agent_pdf')),
    scope TEXT NOT NULL CHECK(json_valid(scope) AND json_type(scope) = 'object'),
    FOREIGN KEY(citation_id, version_id, blob_hash) REFERENCES citations(id, version_id, blob_hash),
    UNIQUE(id, citation_id)
  ) STRICT;

  -- server_index: issued by the server. agent_pdf: read by the agent in the PDF.
  CREATE TABLE passages (
    id INTEGER PRIMARY KEY,
    citation_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    blob_hash TEXT NOT NULL,
    origin TEXT NOT NULL CHECK(origin IN ('server_index','agent_pdf')),
    page INTEGER NOT NULL CHECK(page > 0),
    label TEXT,
    quote TEXT NOT NULL CHECK(length(trim(quote)) BETWEEN 1 AND 1200),
    section TEXT NOT NULL CHECK(section IN
      ('abstract','methods','results','discussion','table_figure','other','unknown')),
    layout TEXT NOT NULL,
    issued INTEGER NOT NULL,
    verification TEXT NOT NULL CHECK(verification IN ('text_verified','not_text_verified')),
    cause TEXT CHECK(cause IS NULL OR cause IN
      ('no_text','unavailable_extraction','poor_text','table_or_figure')),
    extractor TEXT,
    page_hash TEXT,
    lo INTEGER,
    hi INTEGER,
    CHECK(
      (verification = 'text_verified' AND cause IS NULL AND extractor IS NOT NULL
        AND page_hash IS NOT NULL AND lo IS NOT NULL AND hi IS NOT NULL AND lo >= 0 AND hi > lo)
      OR (verification = 'not_text_verified' AND origin = 'agent_pdf' AND cause IS NOT NULL
        AND lo IS NULL AND hi IS NULL)
    ),
    FOREIGN KEY(citation_id, version_id, blob_hash) REFERENCES citations(id, version_id, blob_hash),
    UNIQUE(id, citation_id)
  ) STRICT;
  CREATE INDEX passages_citation ON passages(citation_id, id);

  -- Append only. actor 'carry' is an earlier agent judgment that passed the reuse checks.
  CREATE TABLE assessments (
    id INTEGER PRIMARY KEY,
    citation_id TEXT NOT NULL REFERENCES citations(id),
    seq INTEGER NOT NULL CHECK(seq > 0),
    at INTEGER NOT NULL,
    actor TEXT NOT NULL CHECK(actor IN ('agent','carry')),
    prior INTEGER REFERENCES assessments(id),
    verdict TEXT NOT NULL CHECK(verdict IN
      ('supports','partial','contradicts','not_found','uncertain')),
    reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 1500),
    issues TEXT NOT NULL CHECK(json_valid(issues) AND json_type(issues) = 'array'),
    purpose TEXT CHECK(purpose IS NULL OR purpose IN
      ('background','method','result','comparison','other')),
    coverage TEXT NOT NULL CHECK(coverage IN
      ('none','abstract_only','selected_passages','document_search','visual_unverified')),
    search_id INTEGER,
    generation INTEGER NOT NULL,
    CHECK((actor = 'carry') = (prior IS NOT NULL)),
    CHECK(verdict <> 'not_found' OR search_id IS NOT NULL),
    FOREIGN KEY(search_id, citation_id) REFERENCES searches_v2(id, citation_id),
    UNIQUE(id, citation_id),
    UNIQUE(citation_id, seq)
  ) STRICT;

  CREATE TABLE assessment_spans (
    assessment_id INTEGER NOT NULL,
    citation_id TEXT NOT NULL,
    passage_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('for','against','context')),
    PRIMARY KEY(assessment_id, passage_id),
    FOREIGN KEY(assessment_id, citation_id) REFERENCES assessments(id, citation_id),
    FOREIGN KEY(passage_id, citation_id) REFERENCES passages(id, citation_id)
  ) STRICT;

  -- What the agent reports the user said in chat. Never a human approval.
  CREATE TABLE chat_notes (
    id INTEGER PRIMARY KEY,
    citation_id TEXT NOT NULL REFERENCES citations(id),
    at INTEGER NOT NULL,
    message TEXT NOT NULL CHECK(length(trim(message)) BETWEEN 1 AND 1500),
    UNIQUE(citation_id, message)
  ) STRICT;

  ALTER TABLE exports RENAME TO exports_v1;
  CREATE TABLE exports (
    id TEXT PRIMARY KEY,
    audit_id TEXT NOT NULL REFERENCES snapshots(audit_id),
    grant_id TEXT NOT NULL REFERENCES grants(id),
    created INTEGER NOT NULL,
    generation INTEGER NOT NULL,
    fingerprint TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('staging','exported','failed')),
    manifest TEXT NOT NULL CHECK(json_valid(manifest)),
    error TEXT
  ) STRICT;
`;
