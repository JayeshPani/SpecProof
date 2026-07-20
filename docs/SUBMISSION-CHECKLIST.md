# SpecProof submission checklist

No credential value belongs in this file, a GitHub issue, a screenshot, a recording, or source
control. Complete authenticated steps only in the owner’s terminal or provider console.

## Repository and CI

- [ ] Confirm the repository is public and the submission commit is on protected `main`.
- [ ] Confirm tracked history and the final diff contain no credentials or `.superpowers` scratch
      files.
- [ ] Push the feature branch, open a pull request, and require the `verify` status check.
- [ ] Confirm formatting, PostgreSQL 17 migration/smoke, workspace verification, CDK synth,
      production fixture build, Playwright, dependency audit, and secret scan are green.
- [ ] Merge through the protected branch; do not bypass a failing required check.
- [ ] Confirm `SECURITY.md`, MIT license, setup instructions, limitations, roadmap, and fixture
      disclosure render correctly on GitHub.

## Vercel owner-authenticated setup

- [ ] Link the Vercel project from the repository root using the owner’s authenticated terminal.
- [ ] Set `SPECPROOF_RUNTIME_MODE=fixture` for preview and production targets.
- [ ] Set `SPECPROOF_ENVIRONMENT=staging` for the fixture-backed hackathon deployment.
- [ ] Set `APP_URL` to the final HTTPS deployment URL after it is known, then redeploy the same
      verified commit if necessary.
- [ ] Do not configure database, OpenAI, GitHub App, AWS, artifact-bucket, or state-machine secrets
      on the fixture project.
- [ ] Run `vercel build` locally after linking and confirm the root monorepo configuration is used.
- [ ] Deploy the exact CI-green commit and record it as `PUBLIC_DEMO_URL`.

## Remote smoke test

- [ ] `/api/health` returns only `status`, `runtimeMode`, `environment`, and `release`, with
      `Cache-Control: no-store`.
- [ ] Security headers are present; CSP has no production `unsafe-eval`.
- [ ] Start at `/` and complete all 14 canonical screens without a broken link.
- [ ] Confirm direct links guard future stages and completed-stage review remains readable.
- [ ] Confirm fixture creation, run retrieval, and resumable SSE replay behave as documented.
- [ ] Confirm dashboard, run header, report, and simulated PR screens disclose the demo workspace.
- [ ] Confirm the mobile results/report experience and desktop-only repair handoff.
- [ ] Confirm keyboard order, skip link, visible focus, reduced motion, and screen-reader labels.
- [ ] Confirm no request exposes a credential, private source, internal storage key, or stack
      identifier.

## Submission assets

- [ ] Capture three to five screenshots: intent review, `50%` partial results, repair/diff,
      `100%` verified report, and simulated PR outcome.
- [ ] Review screenshots for personal data, tokens, browser notifications, and misleading live
      claims.
- [ ] Record the 2–3 minute walkthrough from `docs/DEMO-SCRIPT.md`.
- [ ] Confirm the narration says “simulated” or “deterministic fixture” for GitHub, execution,
      repair, report signing, and PR publication.
- [ ] Add tagline, problem, solution, implementation, challenges, accomplishments, learning,
      roadmap, and judging instructions from `docs/DEVPOST.md`.
- [ ] Set `PUBLIC_REPOSITORY_URL` and `PUBLIC_DEMO_URL` to the tested public links in Devpost.
- [ ] Verify the Devpost project category, team/author details, license, thumbnail, screenshots,
      video, repository link, and demo link before submission.

## Release decision and rollback

- [ ] Re-run `pnpm format:check`, `pnpm verify`, PostgreSQL migration/smoke, CDK synth,
      Playwright, audit, secret scan, and `git diff --check` on the submitted commit.
- [ ] Record the Vercel deployment URL, Git commit SHA, CI run, and submission timestamp in the
      private owner release record.
- [ ] If the deployment health or guided journey fails, promote the last verified Vercel deployment
      or remove the failing alias; do not patch production outside source control.
- [ ] If disclosure is missing or any live credential appears on the fixture project, remove the
      deployment from judging, revoke the credential, remediate through a reviewed commit, and redeploy.
- [ ] Keep the previous verified deployment available until the replacement passes the remote
      smoke test.
