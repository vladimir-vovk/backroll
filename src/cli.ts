#!/usr/bin/env bun
import { parseArgs } from 'node:util'
import { backupFiles } from './files'
import { backupS3 } from './s3'
import type { BackrollArgs } from './types'
import { log } from './utils'

const getArgs = (): BackrollArgs => {
	let args: ReturnType<typeof parseArgs>

	try {
		args = parseArgs({
			args: Bun.argv,
			options: {
				help: {
					type: 'boolean',
					short: 'h',
				},
				version: {
					type: 'boolean',
					short: 'v',
				},
				'keep-daily': {
					type: 'string',
					default: '14',
				},
				'keep-weekly': {
					type: 'string',
					default: '8',
				},
				'day-of-week': {
					type: 'string',
					default: '1',
				},
				'keep-monthly': {
					type: 'string',
					default: '12',
				},
				'day-of-month': {
					type: 'string',
					default: '[1, 17]',
				},
				clean: {
					type: 'boolean',
					default: false,
				},
				s3: {
					type: 'boolean',
					default: false,
				},
				'dry-run': {
					type: 'boolean',
					default: false,
				},
			},
			strict: true,
			allowPositionals: true,
		})
	} catch (error) {
		const message =
			(error as Error)?.message?.split('.')?.[0] || 'Unknown option'
		log(message, { type: 'error' })
		process.exit(1)
	}

	const { values, positionals } = args
	const isEnoughArgs = positionals.length >= 4
	const dest = isEnoughArgs ? positionals.pop() : undefined
	const files = isEnoughArgs ? positionals.slice(2) : undefined

	return {
		options: values,
		files,
		dest,
	}
}

const printHelp = () => {
	const help = `Usage: backroll [options] <files...> <dest>

Backups rolling utility using the GFS rotation scheme.

  Grandfather-father-son backup (GFS) is a common rotation scheme for
  backup media with three cycles: daily, weekly, and monthly.

  By default, backroll will copy "<files...>" into the "<dest>/daily" folder
  and keep the last 14 files (2 weeks). It will also copy "<files...>" into the
  "<dest>/weekly" on every Monday and keep the last 8 files (2 months).  And it
  will copy "<files...>" into "<dest>/monthly" on the 1st and 15th and
  keep the last 24 files (1 year).

Arguments:
  files   one or more files to back up
  dest    destination folder (will have daily, weekly, and monthly sub-folders)

Options:
  -v, --version   print version
  -h, --help      print help
  --dry-run       simulate what would happen (do not copy anything)
  --keep-daily    how many daily files to keep (default 14)
  --keep-weekly   how many weekly files to keep (default 8)
  --day-of-week   day for weekly backup: 0 - Sun, 1 - Mon, ... (default Mon)
  --keep-monthly  how many monthly files to keep (default 24)
  --day-of-month  day for monthly backup (default 1 and 15)
  --clean         remove original files
  --s3            store backups to S3 compatible service
                  (uses env vars: S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY,
                  S3_BUCKET, S3_REGION, S3_ENDPOINT)

Hint:
  Use array to select several days of week: --day-of-week '[1, 3, 5]'
  Or several days for monthly backups: --day-of-month '[1, 10, 20]'

Examples:
  $ bunx backroll db.dump /srv/backups

  $ bunx backroll --s3 --clean db.dump /backups
`
	console.log(help)
}

const main = async () => {
	const args = getArgs()

	if (args.options.v || args.options.version) {
		const version = '1.2.1'
		console.log(`backroll ${version}`)
		process.exit(0)
	}

	if (!args.dest) {
		printHelp()
		process.exit(1)
	}

	if (args.options.help) {
		printHelp()
		process.exit(0)
	}

	if (args.options.s3) {
		await backupS3(args)
	} else {
		await backupFiles(args)
	}
}

main()
