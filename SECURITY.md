# Security policy

## Supported versions

The latest published minor version receives fixes.

## Reporting a vulnerability

Please report security problems privately through GitHub's "Report a vulnerability" button on the repository's Security tab (https://github.com/kwy404/stacktern/security/advisories/new). Do not open a public issue for them.

Include the input that triggers the problem and what happens. You will get an answer within a week.

## Scope

stacktern parses untrusted text. Inputs are processed line by line with linear time scanning and a small set of anchored regular expressions; an input that makes `parse`, `format` or `createSourceMapResolver` take super linear time or throw an unexpected error is a bug worth reporting.
