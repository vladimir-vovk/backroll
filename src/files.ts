import type { BackrollArgs } from './types'
import {
	checkDirExists,
	checkFileExists,
	cleanFiles,
	copyFile,
	createDir,
	log,
	parseOptions,
	removeOldFiles,
} from './utils'

export const checkFilesExists = async (files: string[]) => {
	for (const file of files) {
		const { exists, path } = await checkFileExists(file)

		if (!exists) {
			log(`file "${path}" does not exist`, { type: 'error' })
			process.exit(2)
		}
	}
}

const checkDestExists = async (dest: string) => {
	const { exists, path } = await checkDirExists(dest)

	if (!exists) {
		log(`<dest> folder "${path}" does not exist`, { type: 'error' })
		process.exit(2)
	}
}

type DailyArgs = {
	files: string[]
	dest: string
	keep: number
	dryRun: boolean
}

const daily = async ({ files, dest, keep, dryRun }: DailyArgs) => {
	log('  📅 Daily\n', { type: 'raw' })

	const { exists, path } = await checkDirExists(`${dest}/daily`)
	if (!exists) {
		await createDir({ path, dryRun })
	}

	for (const file of files) {
		await copyFile({ from: file, to: path, dryRun })
	}

	await removeOldFiles({ path, keep, dryRun })
}

type WeeklyArgs = DailyArgs & {
	dayOfWeek: number | number[]
}

const weekly = async ({ files, dest, keep, dayOfWeek, dryRun }: WeeklyArgs) => {
	const todayDay = new Date().getDay()
	const dayOfWeekArray = Array.isArray(dayOfWeek) ? dayOfWeek : [dayOfWeek]
	const { exists, path } = await checkDirExists(`${dest}/weekly`)

	// First time copy files anyway
	if (!dayOfWeekArray.includes(todayDay) && exists) {
		return
	}

	log('\n  🗓️ Weekly\n', { type: 'raw' })

	if (!exists) {
		await createDir({ path, dryRun })
	}

	for (const file of files) {
		await copyFile({ from: file, to: path, dryRun })
	}

	await removeOldFiles({ path, keep, dryRun })
}

type MonthlyArgs = DailyArgs & {
	dayOfMonth: number | number[]
}

const monthly = async ({
	files,
	dest,
	keep,
	dayOfMonth,
	dryRun,
}: MonthlyArgs) => {
	const todayDate = new Date().getDate()
	const dayOfMonthArray = Array.isArray(dayOfMonth) ? dayOfMonth : [dayOfMonth]
	const { exists, path } = await checkDirExists(`${dest}/monthly`)

	// First time copy files anyway
	if (!dayOfMonthArray.includes(todayDate) && exists) {
		return
	}

	log('\n  🈷️ Monthly\n', { type: 'raw' })

	if (!exists) {
		await createDir({ path, dryRun })
	}

	for (const file of files) {
		await copyFile({ from: file, to: path, dryRun })
	}

	await removeOldFiles({ path, keep, dryRun })
}

export const backupFiles = async ({
	options,
	files = [],
	dest = '',
}: BackrollArgs) => {
	const {
		keepDaily,
		keepWeekly,
		dayOfWeek,
		keepMonthly,
		dayOfMonth,
		clean,
		dryRun,
	} = parseOptions(options)

	await checkFilesExists(files)
	await checkDestExists(dest)

	await daily({ files, dest, keep: keepDaily, dryRun })
	await weekly({ files, dest, keep: keepWeekly, dayOfWeek, dryRun })
	await monthly({ files, dest, keep: keepMonthly, dayOfMonth, dryRun })

	if (clean) {
		await cleanFiles({ files, dryRun })
	}

	log('', { type: 'raw' })
	log('Done!\n', { type: 'success' })
}
