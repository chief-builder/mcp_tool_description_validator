# 001 · Share engineering state across assistants

Adopted locally on December 12, 2026. The project already has Claude commands and a TypeScript CI workflow. Keep one repository-owned workflow and short root instructions for Codex and Claude. This preserves existing commands, avoids a dependency on the Gateway checkout and lets contributors follow the process with Git and Node alone. No personal assistant configuration is needed.

The cost is maintaining consistency across entry points. The workflow check compares the principle and validates local references. If a future assistant needs its own command, it should link to these files.
