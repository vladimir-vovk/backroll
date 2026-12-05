# backroll

Backups rolling utility using the GFS rotation scheme.

Grandfather-father-son backup (GFS) is a common rotation scheme for
backup media with three cycles: daily, weekly, and monthly.

By default, backroll will copy `<files...>` into the `<dest>/daily` folder
and keep the last 14 files (2 weeks). It will also copy `<files...>` into
the `<dest>/weekly` on every Monday and keep the last 8 files (2 months).
And it will copy `<files...>` into `<dest>/monthly` on the 1st and 15th
and keep the last 24 files (1 year).

It also could copy files to S3-compatible storage with the `--s3` option.

<img src="./screen.gif" width="800"></img>

[Backup Rotation Using S3 Bucket with Backroll](https://dev.to/vladimirvovk/backups-rotation-using-s3-bucket-with-backroll-29oc).

## Usage

```
Usage: backroll [options] <files...> <dest>

Arguments:
  files   one or more files to back up
  dest    destination folder (will have daily, weekly, and monthly sub-folders)

Options:
  -v, --version   print version
  -h, --help      print help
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
```

### Run with Bun

Install [Bun](https://bun.com/docs/installation). To back up the `db.dump` into the `~/backups` folder run:

```
bunx backroll db.dump ~/backups
```

## Run with Docker Compose

Install Docker. Create the Docker Compose config `/srv/myapp/backup/docker-compose.yml`:

```
services:
  backup:
    build: .
    image: ghcr.io/vladimir-vovk/backroll:latest
    container_name: backup
    environment:
      - PGDATABASE=dbname
      - PGHOST=postgres 
      - PGPORT=5432
      - PGUSER=postgres
      - PGPASSWORD=password
      - S3_ACCESS_KEY_ID=s3-access-key
      - S3_SECRET_ACCESS_KEY=s3-secret
      - S3_BUCKET=s3-bucket-name
      - S3_ENDPOINT=s3-endpoint
    networks:
      - myapp_network
    volumes:
      - /srv/myapp/backup:/backup
    entrypoint: ["/bin/sh", "-c"]
    command:
      - |
        pg_dump -Fc > /backup/myapp.dump
        backroll --s3 --clean /backup/myapp.dump /backup

# Using "networks" to access Postgres running on the same VPS.
# Otherwise it could be removed.
networks:
  myapp_network:
    external: true
```

Add a cron job with the `crontab -e` command:

```
55 23 * * * docker compose -f /srv/myapp/backup/docker-compose.yml run --rm backup >> /srv/myapp/backup/cron.log 2>&1
```

P.S. Running Postgres with Docker `docker-compose.yml` example:

```
services:
  postgres:
    image: postgres:18
    container_name: postgres
    restart: unless-stopped
    ports:
      - "127.0.0.1:5432:5432"
    environment:
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=password
      - POSTGRES_DB=myapp
    volumes:
      - postgres_data:/var/lib/postgresql
    networks:
      - internal

volumes:
  postgres_data:

networks:
  internal:
    name: myapp_network
```

### Build Your Own Docker Image

```
docker buildx build --platform linux/amd64 -t your-image-tag .
```
