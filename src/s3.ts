import { resolve } from 'node:path'
import { S3Client } from 'bun'
import { checkFilesExists } from './files'
import type { BackrollArgs } from './types'
import {
	cleanFiles,
	log,
	nameWithTimestamp,
	parseOptions,
	trimLeftSlash,
} from './utils'

let s3Client: S3Client | undefined

const getS3Client = () => {
	if (s3Client) {
		return s3Client
	}

	try {
		s3Client = new S3Client({
			accessKeyId: process.env.S3_ACCESS_KEY_ID,
			secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
			bucket: process.env.S3_BUCKET,
			region: process.env.S3_REGION,
			endpoint: process.env.S3_ENDPOINT,
		})
	} catch (error) {
		log(`can't create S3 client\n${error}`, { type: 'error' })
		process.exit(2)
	}

	return s3Client
}

const checkS3Credentials = () => {
	const creds = [
		'S3_ACCESS_KEY_ID',
		'S3_SECRET_ACCESS_KEY',
		'S3_BUCKET',
		'S3_ENDPOINT',
	]
	const errors = []

	for (const cred of creds) {
		if (!process.env[cred]) {
			errors.push(cred)
		}
	}

	if (errors.length) {
		log(
			`Please set environment variables or create ".env" before using S3:\n  ${errors.join(', ')}`,
			{ type: 'error' },
		)
		process.exit(2)
	}
}

type CopyFileArgs = {
	from: string
	to: string
	dryRun: boolean
}

export const copyFileS3 = async ({ from, to, dryRun }: CopyFileArgs) => {
	const s3 = getS3Client()

	const fromPath = resolve(from)
	const name = nameWithTimestamp(fromPath)
	const s3Path = `${to}/${name}`

	try {
		const file = Bun.file(fromPath)
		log(`s3 copy "${fromPath}" -> "${s3Path}"`, {
			type: dryRun ? 'dryRun' : 'info',
		})

		if (!dryRun) {
			await s3?.write(s3Path, file)
		}
	} catch (error) {
		log(`can't copy to s3 "${fromPath}" -> "${s3Path}"\n${error}`, {
			type: 'error',
		})
		process.exit(3)
	}
}

type RemoveFileArgs = {
	path: string
	dryRun?: boolean
}

export const removeFileS3 = async ({ path, dryRun }: RemoveFileArgs) => {
	const s3 = getS3Client()

	try {
		log(`s3 delete file ${path}`, { type: dryRun ? 'dryRun' : 'info' })

		if (!dryRun) {
			s3.delete(path)
		}
	} catch (error) {
		log(`s3 can't delete ${path}\n${error}`, { type: 'error' })
		process.exit(3)
	}
}

type RemoveOldFilesArgs = {
	path: string
	keep: number
	dryRun?: boolean
}

export const removeOldFilesS3 = async ({
	path,
	keep,
	dryRun,
}: RemoveOldFilesArgs) => {
	const s3 = getS3Client()
	const files = []

	try {
		const result = await s3.list({ prefix: path })
		for (const object of result.contents ?? []) {
			files.push(object.key)
		}
	} catch (error) {
		log(`can't read files in "${path}"\n${error}`, { type: 'error' })
		process.exit(3)
	}

	if (!files.length) {
		return
	}

	const removeFiles = files.sort((a, b) => (a > b ? -1 : 1)).slice(keep)
	for (const path of removeFiles) {
		removeFileS3({ path, dryRun })
	}
}

const isS3PrefixExists = async (path: string) => {
	const s3 = getS3Client()
	const prefix = path.endsWith('/') ? path : `${path}/`
	const result = await s3.list({
		prefix,
		maxKeys: 1,
	})

	return (result.contents?.length ?? 0) > 0
}

type DailyArgs = {
	files: string[]
	dest: string
	keep: number
	dryRun: boolean
}

const daily = async ({ files, dest, keep, dryRun }: DailyArgs) => {
	log('  📅 Daily\n', { type: 'raw' })
	const to = `${trimLeftSlash(dest)}/daily`

	for (const file of files) {
		await copyFileS3({ from: file, to, dryRun })
	}

	await removeOldFilesS3({ path: to, keep, dryRun })
}

type WeeklyArgs = DailyArgs & {
	dayOfWeek: number | number[]
}

const weekly = async ({ files, dest, keep, dayOfWeek, dryRun }: WeeklyArgs) => {
	const todayDay = new Date().getDay()
	const dayOfWeekArray = Array.isArray(dayOfWeek) ? dayOfWeek : [dayOfWeek]

	const to = `${trimLeftSlash(dest)}/weekly`
	const exists = await isS3PrefixExists(to)

	// First time copy files anyway
	if (!dayOfWeekArray.includes(todayDay) && exists) {
		return
	}

	log('\n  🗓️ Weekly\n', { type: 'raw' })

	for (const file of files) {
		await copyFileS3({ from: file, to, dryRun })
	}

	await removeOldFilesS3({ path: to, keep, dryRun })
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

	const to = `${trimLeftSlash(dest)}/monthly`
	const exists = await isS3PrefixExists(to)

	// First time copy files anyway
	if (!dayOfMonthArray.includes(todayDate) && exists) {
		return
	}

	log('\n  🈷️ Monthly\n', { type: 'raw' })

	for (const file of files) {
		await copyFileS3({ from: file, to, dryRun })
	}

	await removeOldFilesS3({ path: to, keep, dryRun })
}

export const backupS3 = async ({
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

	checkS3Credentials()
	await checkFilesExists(files)

	await daily({ files, dest, keep: keepDaily, dryRun })
	await weekly({ files, dest, keep: keepWeekly, dayOfWeek, dryRun })
	await monthly({ files, dest, keep: keepMonthly, dayOfMonth, dryRun })

	if (clean) {
		await cleanFiles({ files, dryRun })
	}

	log('', { type: 'raw' })
	log('Done!\n', { type: 'success' })
}
