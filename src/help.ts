import { STATUSES } from './types.ts'
import { sources } from './feeds.ts'

const profile = '[--resume FILE.pdf|FILE.txt|FILE.md] [--name TEXT] [--email ADDRESS] [--phone NUMBER] [--keywords CSV] [--remote|--onsite] [--location TEXT] [--min-salary USD]'

const filters = '[--status STATUS] [--min-score 0..100] [--limit N] [--offset N]'

const commands = {
  init: [profile, 'Create a local profile. Existing fields are preserved unless supplied. Check inferred contact details.'],
  demo: ['', 'Load an offline fictional profile and eight jobs into an empty workspace.'],
  profile: [profile + ' [--full]', 'View or update the local profile. Add --full to include the résumé text.'],
  import: ['FILE.csv|FILE.txt|URL... [--skip-invalid] [--title TEXT] [--company TEXT] [--location TEXT] [--description TEXT] [--remote] [--salary-min USD] [--salary-max USD]', 'Save jobs locally. Direct URLs are bookmarked without fetching. CSV requires a url column. Add --skip-invalid to import valid rows and report the first 20 bad lines. Malformed CSV syntax stops the import.'],
  search: ['QUERY [--source NAME] [--board SLUG] [--limit 1..100] [--details] [--can-apply] [--live|--sandbox]', 'Search jobs and save results. The default source is the Tsenta jobs database, which needs an API key (openjobs cloud key-create or TSENTA_PARTNER_KEY). The first 100 jobs are free, then $5 per 1,000 from credit: each job returned counts once, and --details counts one more to read its description. --can-apply returns only jobs Tsenta can apply to. Greenhouse, Lever and Ashby search one company without a key and require --board. Only the source, query and board leave this computer.'],
  list: [filters, 'Rank up to 50 roles by default using local profile and résumé overlap. JSON total counts matches before pagination. workspaceTotal counts all jobs. Scores are heuristics.'],
  show: ['ID', 'View one job, including its description, match reasons and notes.'],
  track: ['ID STATUS [--notes TEXT]', 'Update the local tracker only. Supplied notes replace previous notes.'],
  prepare: ['ID [--out DIR]', 'Return drafts, résumé evidence and interview prompts. With --out, write Markdown files in DIR/ID and return null for resume, letter and description. No application is sent.'],
  export: ['[--format json|csv|text] [--out FILE] ' + filters, 'Export the tracker without the profile. Text shares at most five summaries and withholds ambiguous links. Review before sharing. Never overwrites an existing file.'],
  dashboard: ['[--port N]', 'Start the local dashboard. Open the printed URL in your browser.'],
  skill: ['install codex|claude|cursor|openclaw', 'Install OpenJobs instructions in the current agent workspace. Keeps existing edits.'],
  cloud: ['help', 'Use optional Tsenta-hosted services. Run openjobs cloud help for all operations.'],
  help: ['[COMMAND]', 'Show usage. Add --json for a machine-readable command index.'],
}

export function help(command?: string) {
  if (command && !Object.hasOwn(commands, command)) throw new Error('Unknown command. Run openjobs help.')
  const entries = Object.entries(commands).filter(([key]) => !command || key === command)
  return {
    usage: 'openjobs [--home PATH] [--json] <command> [options]',
    global: 'Local data lives in OPENJOBS_HOME or ~/.openjobs. Use --home to isolate projects.',
    commands: Object.fromEntries(entries.map(([name, [args, description]]) => [name, {usage: ('openjobs ' + name + ' ' + args).trim(), description}])),
    sources, statuses: STATUSES,
    examples: [
      'openjobs demo --home ./demo-data',
      'openjobs init --resume resume.pdf --keywords "React,TypeScript" --remote',
      'openjobs import jobs.csv',
      'openjobs search "product engineer" --limit 10',
      'openjobs list --json',
    ],
  }
}
