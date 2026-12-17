-- Runs once on an empty Compose volume, after schema creation.
\getenv app_user DB_USERNAME
\getenv app_password DB_PASSWORD
SELECT :'app_user' <> current_user AS separate_role \gset
\if :separate_role
    BEGIN;
    CREATE ROLE :"app_user" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
    GRANT USAGE ON SCHEMA public TO :"app_user";
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"app_user";
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"app_user";
    COMMIT;
\else
    \echo 'Use a distinct DB_USERNAME to avoid running the application as the bootstrap superuser.'
\endif
