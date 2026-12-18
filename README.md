# OpenJobs

**Turn a résumé and a messy list of jobs into a shortlist you can act on.** Search public feeds, understand why a role fits, draft a letter and track progress from a terminal, a local board, or your AI assistant.

The local workflow runs without a Tsenta account or a model subscription. An optional Tsenta connection can submit applications, handle verification mail and report outcomes. The hosted submission service is separate from this MIT-licensed project.

## Try the demo

Use Node 24 (minimum 22.18). If you have the package archive, start in a new folder next to it. The explicit prefix also works inside a larger npm workspace.

```sh
mkdir openjobs-demo
cd openjobs-demo
npm init -y
npm install --prefix . ../tsenta-openjobs-0.1.0.tgz
./node_modules/.bin/openjobs demo --home ./demo-data
./node_modules/.bin/openjobs list --home ./demo-data --limit 3
./node_modules/.bin/openjobs dashboard --home ./demo-data
```

From a source checkout, use Bun to install dependencies and compile the CLI.

```sh
bun install --frozen-lockfile
bun run build
node dist/cli.js demo --home ./demo-data
node dist/cli.js list --home ./demo-data --json
node dist/cli.js dashboard --home ./demo-data
```

The demo creates a fictional profile and eight jobs in an empty folder. Some demo jobs are already shortlisted, prepared, or applied so you can explore the full board. Keep the dashboard URL private. The source checkout includes the examples directly. With a local npm install find them in `node_modules/@tsenta/openjobs/examples/`. Open the URL printed by the dashboard command on this computer. Press Ctrl+C to stop it. Every step is also available from the terminal.

For a portable install run `npm pack` and install the resulting archive with `npm install -g ./tsenta-openjobs-0.1.0.tgz`. In any project with a local installation, replace `openjobs` below with `./node_modules/.bin/openjobs`. From source, use `node dist/cli.js`.

## Your first shortlist

Use a private directory outside your repository. Keep separate homes for different candidates and for practice.

```sh
export OPENJOBS_HOME="$HOME/.openjobs"
openjobs init --resume ./resume.pdf --keywords "TypeScript,React,SQL" --remote
openjobs profile
openjobs import ./jobs.csv
openjobs list --limit 5
```

Check the inferred fields with `profile`. Use `profile --name "Riley Chen"` to correct a value. Text PDFs, Markdown and plain text work. Scans need OCR first. Import a CSV with a `url` column (see [example](examples/jobs.csv)), a text file of links, or a URL with `--title`, `--company` and `--description`. A URL alone is a bookmark and is never fetched automatically.

### Find more jobs

```sh
openjobs search "software engineer" --limit 10
openjobs search "data scientist" --limit 10 --details
openjobs search "engineer" --source greenhouse --board stripe --limit 10
openjobs list --min-score 50 --json
```

The default source is the Tsenta jobs database: active postings from many employers, classified by role, seniority, location, pay and visa sponsorship. It needs a Tsenta API key with jobs database access (see [Cloud commands](CLOUD.md), or set `TSENTA_PARTNER_KEY`). It uses the live key when this workspace has one, else the sandbox key; choose with `--live` or `--sandbox`. Each job returned uses one unit of jobs quota, and `--details` uses one more per job to read the full description, which improves matching. Without a key, the Greenhouse, Lever and Ashby public feeds search one company by its board slug. Search sends only the search terms and board, never your résumé or profile. Respect each publisher's terms and rate limits. Check the original posting before relying on pay, location or opening status.

### Prepare and track

Substitute a real job ID from your list for `JOB_ID`.

```sh
openjobs show JOB_ID
openjobs track JOB_ID shortlisted --notes "Check timezone overlap"
openjobs prepare JOB_ID --out ./private-drafts
openjobs export --format csv --status shortlisted --out ./shortlist.csv
openjobs export --format text --limit 3
```

The match score describes overlap with your preferences and résumé. It cannot predict hiring odds. Inspect the evidence before using a draft. Preparation produces editable Markdown. It leaves the tracker status unchanged. Use `openjobs track JOB_ID prepared` once you finish editing. You can use your preferred assistant to refine the writing and practice interviews.

## Give the task to an agent

Run one command from your agent workspace with the installed binary on PATH. Choose your client.

```sh
openjobs skill install codex
openjobs skill install claude
openjobs skill install cursor
openjobs skill install openclaw
```

Each command installs a project-local instruction file and preserves your edits. Start a new session to load it. Use the [skill](skills/openjobs/SKILL.md) with [Claude Code, Codex, OpenClaw or another assistant](COMPATIBILITY.md). Try this in a checkout.

> Using OpenJobs, load an offline demo in a new private folder. Rank the top three jobs and explain one gap for each. Shortlist the strongest match and prepare a letter. Export the shortlist and stop before contacting anyone.

Use `openjobs help --json`, `openjobs help prepare --json` and `openjobs cloud help --json` to discover commands. Results go to stdout. Errors go to stderr with a nonzero exit code.

## Apply with Tsenta

[Cloud guide](CLOUD.md) · [Application API](https://docs.tsenta.com/api/apply/) · [Pricing](https://docs.tsenta.com/api/credits/)

An authorized agent can verify a mailbox, create an organization, provision a key and manage an application over HTTPS. The default is sandbox. Use `--live` explicitly for each live operation. Preview first and get the candidate's permission. A live draft can share information with an employer. Review mode stops before final submission. Never retry a review refusal by switching it off without authorization.

Eligible live organizations can use 25 standard applications for one candidate. The first top-up ends the trial. Paid add-ons and job database access have separate terms. A buyer completes any card payment through a hosted link.

## Privacy and development

Local files include your résumé, tracker, notes and exports. Keep them in a private folder on an encrypted disk. Your assistant's data policy still applies to anything it reads. Never commit your workspace, private links or credentials. Public feed queries and cloud actions leave the machine. Only use them with permission.

Run `bun run typecheck`, `bun run test` and `bun run build` before contributing. See [Contributing](CONTRIBUTING.md) and the [MIT license](LICENSE).
