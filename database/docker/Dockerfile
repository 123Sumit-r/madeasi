FROM postgres:17-alpine@sha256:af0fdbc877fc571fd90e131fc083cd84b6ab35e2123a34192592c016cffb8428 AS prepared
# The official entrypoint needs gosu only when it starts as root.
RUN unlink /usr/local/bin/gosu
# Copy the prepared filesystem without shipping the inherited gosu layer.
FROM scratch
COPY --from=prepared / /
ENV LANG=en_US.utf8 PG_MAJOR=17 PG_VERSION=17.12 PGDATA=/var/lib/postgresql/data
USER postgres
VOLUME /var/lib/postgresql/data
EXPOSE 5432
STOPSIGNAL SIGINT
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["postgres"]
