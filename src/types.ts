export type BackrollOptions = {
	help?: boolean | string
	version?: boolean | string
	v?: boolean | string
	'keep-daily'?: string | boolean
	'keep-weekly'?: string | boolean
	'day-of-week'?: string | boolean
	'keep-monthly'?: string | boolean
	'day-of-month'?: string | boolean
	clean?: string | boolean
	s3?: boolean | string
	'dry-run'?: boolean | string
}

export type BackrollArgs = {
	options: BackrollOptions
	files?: string[]
	dest?: string
}
