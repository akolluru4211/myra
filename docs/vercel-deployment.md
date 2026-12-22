# Vercel deployment

The GitHub Actions workflow builds, tests and stages a release in the existing
EdWorld `myra` Vercel project. The staged release uses the project's production
environment settings and a unique URL. It runs a public EdThon content check
before promoting the same release to the production domains. Production
application environment variables remain in Vercel.

Pushes to `staging` stage a release without promotion. Pushes to `main` promote
after the test matrix and staged check succeed. Pull requests run tests without
deployment credentials. Automatic Vercel Git deployments are disabled in
`vercel.json` so they cannot publish ahead of the checks.

## Credentials

The repository Actions secrets must contain `VERCEL_TOKEN`, `VERCEL_ORG_ID` and
`VERCEL_PROJECT_ID`. The two project identifiers are configured for the existing
EdWorld project. A team owner must create a Vercel token scoped to `myra` and save
it directly as the repository Actions secret `VERCEL_TOKEN`. Never commit the
token, put it in frontend variables, or paste it into chat. Rotate it before its
configured expiration and revoke it when no longer needed.

The current desktop app cannot create Vercel tokens. Create the token in Vercel
account settings, then add it at the repository's Settings → Secrets and
variables → Actions. Rerun the failed workflow after adding it.

## Verification and recovery

The workflow parses the Vercel CLI JSON result and rejects unexpected deployment
hosts. Both staged and live checks require successful HTTP responses and the
EdThon registration, challenges, free-entry and rewards content. The check uses
the identifiable `EdWorld-Release-Verification/1.0` user agent. Application
authentication and firewall rules remain enabled. Vercel CLI handles platform
deployment protection through its authenticated deployment access.

The production job records the previous release before promotion. If the live
check fails after successful promotion, it runs `vercel rollback` to that release
and leaves the job failed for investigation. A staged check failure prevents
promotion. Rollback does not undo database changes.

Production database migrations require a separately reviewed application step.
This workflow verifies migration replay against local Supabase and does not
claim to apply all migrations to production. Preserve GitHub environment
reviewers and branch restrictions configured for `staging` and `production`.

See [Vercel's external pipeline documentation](https://vercel.com/docs/git/external-pipelines).
