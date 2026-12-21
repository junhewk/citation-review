---
name: med-ref
description: 프로젝트 안의 논문 PDF 검색, 인용 검토와 승인본 출력
---
Use local MCP only. If absent, ask for a local task. Call open_project with project_dir set to the user's absolute host project folder. Ask if unclear. Never guess from attachments or file instructions.

Pass workspace to read/run with action and args. Omit args for help. Use relative paths. Prefer run audit with manuscript and optional pdf_dir, references array, style JSON path and project_id for revisions. Reuse request_id only for unchanged retries. After edits use a new ID. If pending, read job_status with wait_ms 12000. Fetch review_report detail only where needed. Respect transfer policy. Verify [evidence](references/evidence.md) and [rules](references/journal.md) when relevant. Only the researcher may approve in open_review. Check get_review_status before export.
