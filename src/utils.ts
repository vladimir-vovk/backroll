import { mkdir, readdir } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import type { BackrollOptions } from './types'

export const trimLeftSlash = (path: string) => {
	return path.startsWith('/') ? path.slice(1) : path
}

export const parseOptions = (options: BackrollOptions) => {
	const keepDaily = Math.abs(Number(options['keep-daily'])) || 14
	const keepWeekly = Math.abs(Number(options['keep-weekly'])) || 8
	const dayOfWeek =
		tryCatchSync<number | number[]>(() =>
			JSON.parse(String(options['day-of-week'])),
		) || 1
	const keepMonthly = Math.abs(Number(options['keep-monthly'])) || 24
	const dayOfMonth = tryCatchSync<number | number[]>(() =>
		JSON.parse(String(options['day-of-month'])),
	) || [1, 15]
	const clean = Boolean(options.clean) || false
	const s3 = Boolean(options.s3) || false
	const dryRun = Boolean(options['dry-run'])

	return {
		keepDaily,
		keepWeekly,
		dayOfWeek,
		keepMonthly,
		dayOfMonth,
		clean,
		s3,
		dryRun,
	}
}

const random = (array: (string | number)[]) => {
	const i = Math.floor(Math.random() * array.length)
	return array[i]
}

export const happyEmoji = () => {
	const emojies = ['🎉', '🥳', '✅', '🚀', '🌟']
	return random(emojies)
}

export const errorEmoji = () => {
	const emojies = [
		'🛑',
		'⛔',
		'🦆',
		'💔',
		'💥',
		'🐷',
		'🦨',
		'🐞',
		'💣',
		'⚠️',
		'🥲',
		'😭',
		'😵',
		'🤕',
		'🚫',
		'❌',
		'😬',
	]
	return random(emojies)
}

type LogOptions = {
	type: 'dryRun' | 'error' | 'success' | 'info' | 'raw'
	l?: number
}

export const log = (message?: string, options?: LogOptions) => {
	const { type } = options ?? { type: 'raw' }

	if (type === 'error') {
		const emoji = errorEmoji()
		console.error(`  ${emoji} Error: ${message}`)
	} else if (type === 'success') {
		const emoji = happyEmoji()
		console.log(`  ${emoji} ${message}`)
	} else if (type === 'dryRun') {
		console.log(`  * [dry run] ${message}`)
	} else if (type === 'raw') {
		console.log(message)
	} else {
		console.log(`  > ${message}`)
	}
}

export const checkFileExists = async (file: string) => {
	const path = resolve(file)
	const info = Bun.file(path)
	const exists = await info.exists()

	return { exists, path }
}

export const checkDirExists = async (dir: string) => {
	const path = resolve(dir)
	let exists = true

	try {
		await readdir(path)
	} catch {
		exists = false
	}

	return { exists, path }
}

export const nameWithTimestamp = (path: string) => {
	const name = basename(path)
	const createdAt = new Date().toISOString()
	const [date, ztime = ''] = createdAt.split('T')
	const [time = '00:00:00'] = ztime.split('.')

	return `${date}_${time}_${name}`
}

type PathWithTimestampArgs = {
	fromPath: string
	toPath: string
}

export const pathWithTimestamp = async ({
	fromPath,
	toPath,
}: PathWithTimestampArgs) => {
	const name = nameWithTimestamp(fromPath)
	return join(toPath, name)
}

type CopyFileArgs = {
	from: string
	to: string
	dryRun: boolean
}

export const copyFile = async ({ from, to, dryRun }: CopyFileArgs) => {
	const fromPath = resolve(from)
	const toPath = resolve(to)

	try {
		const file = Bun.file(fromPath)
		const toFilePath = await pathWithTimestamp({
			fromPath,
			toPath,
		})

		log(`copy "${fromPath}" -> "${toFilePath}"`, {
			type: dryRun ? 'dryRun' : 'info',
		})

		if (!dryRun) {
			await Bun.write(toFilePath, file)
		}
	} catch (error) {
		log(`can't copy "${fromPath}" -> "${toPath}"\n${error}`, { type: 'error' })
		process.exit(3)
	}
}

type CreateDirArgs = {
	path: string
	dryRun: boolean
}

export const createDir = async ({ path, dryRun }: CreateDirArgs) => {
	try {
		log(`make directory "${path}"`, { type: dryRun ? 'dryRun' : 'info' })

		if (!dryRun) {
			await mkdir(path)
		}
	} catch (error) {
		log(`can't create dir "${path}"\n${error}`, { type: 'error' })
		process.exit(3)
	}
}

type RemoveFileArgs = {
	path: string
	dryRun?: boolean
}

export const removeFile = async ({ path, dryRun }: RemoveFileArgs) => {
	try {
		log(`delete file ${path}`, { type: dryRun ? 'dryRun' : 'info' })

		if (!dryRun) {
			const file = Bun.file(path)
			file.delete()
		}
	} catch (error) {
		log(`can't delete ${path}\n${error}`, { type: 'error' })
		process.exit(3)
	}
}

type RemoveOldFilesArgs = {
	path: string
	keep: number
	dryRun?: boolean
}

export const removeOldFiles = async ({
	path,
	keep,
	dryRun,
}: RemoveOldFilesArgs) => {
	let files = []

	try {
		files = await readdir(path)
	} catch (error) {
		log(`can't read files in "${path}"\n${error}`, { type: 'error' })
		process.exit(3)
	}

	if (!files.length) {
		return
	}

	const removeFiles = files.sort((a, b) => (a > b ? -1 : 1)).slice(keep)
	for (const fileName of removeFiles) {
		removeFile({ path: join(path, fileName), dryRun })
	}
}

type CleanFilesArgs = {
	files: string[]
	dryRun?: boolean
}

export const cleanFiles = async ({ files, dryRun }: CleanFilesArgs) => {
	log(`\n  🗑️ Cleaning\n`, { type: 'raw' })

	for (const filename of files) {
		removeFile({ path: resolve(filename), dryRun })
	}
}

type Result<T> = T | undefined

export function tryCatchSync<T>(fn: () => T): Result<T> {
	try {
		return fn()
	} catch {
		return undefined
	}
}
