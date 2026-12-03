FROM alpine:3.24
RUN apk add --no-cache age rclone sqlite tzdata \
 && adduser -D -u 1000 backup \
 && mkdir /data /backups && chown backup:backup /data /backups
COPY infra/backup/*.sh /usr/local/bin/
RUN chmod 755 /usr/local/bin/*.sh
USER backup
ENV TZ=Europe/Chisinau
# Unhealthy when there has been no good copy for two days
HEALTHCHECK --interval=5m --timeout=5s --start-period=24h \
  CMD find /data/last-backup -mmin -2880 | grep -q .
CMD ["schedule.sh"]
