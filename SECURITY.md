# Security policy

## Report a vulnerability privately

Please use [GitHub private vulnerability reporting](https://github.com/JayeshPani/SpecProof/security/advisories/new)
for suspected vulnerabilities. This creates a private advisory that repository maintainers can
review without exposing details publicly.

Do not open a public issue for a vulnerability. Never include credentials, access tokens, private
repository source, customer data, complete logs, or exploit payloads containing sensitive material
in any GitHub issue. Revoke a credential immediately through its provider if it may have been
exposed.

Include only the minimum safe information needed to reproduce the issue: affected revision,
surface, impact, sanitized steps, and suggested mitigation if known. Maintainers will acknowledge a
complete report as soon as practical and coordinate disclosure after a fix is available.

## Supported surface

The public hackathon deployment is an explicitly fixture-backed prototype. Reports about the
documented absence of live GitHub, OpenAI, AWS execution, KMS signing, or real PR publication are
not security vulnerabilities. Security issues in the prototype, repository, dependency graph, or
production architecture are in scope.
