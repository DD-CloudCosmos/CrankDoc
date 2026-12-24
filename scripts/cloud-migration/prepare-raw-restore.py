#!/usr/bin/env python3
"""Prepare reviewed pg_dump output for the new, empty native PostgreSQL target.

This is deliberately scoped to CrankDoc's 11 known application tables, not a
portable arbitrary SQL sanitizer. Review the dump DDL as part of the transfer.
The original dump and output must stay private; never commit them or print rows.
"""
import argparse
import json
import pathlib
import re
import os

TABLES = {'motorcycles','diagnostic_trees','dtc_codes','service_intervals',
          'technical_documents','motorcycle_images','recalls','glossary_terms',
          'document_sources','document_chunks','extraction_jobs'}


def prepare(schema: str, data: str, manifest: list) -> tuple:
    entries = {item['name']: item for item in manifest}
    if len(entries) != len(manifest) or set(entries) != TABLES | {'auth.users'} or entries['auth.users']['rows'] != 0:
        raise ValueError('Unexpected source inventory or authenticated accounts')
    for name in TABLES:
        row=entries[name]
        if type(row['rows']) is not int or row['rows'] < 0 or not re.fullmatch('[a-f0-9]{64}', row['sha256']):
            raise ValueError('Invalid source manifest')
    keep, removed = [], 0
    for line in schema.splitlines(keepends=True):
        if line.startswith(('CREATE POLICY ', 'GRANT ', 'REVOKE ', 'ALTER DEFAULT PRIVILEGES ')) or re.match(r'^ALTER (SCHEMA|TABLE|FUNCTION).* OWNER TO ',line) or re.match(r'^ALTER TABLE .* ENABLE ROW LEVEL SECURITY;',line):
            if not line.rstrip().endswith(';'):
                raise ValueError('Unhandled multi-line privilege statement')
            removed += 1
            continue
        keep.append(line)
    filtered=''.join(keep)
    if re.search(r'(?im)^\s*(create policy|grant |alter default privileges|revoke |alter (?:schema|table|function).* owner to)',filtered) or re.search(r'(?i)"?(auth|storage|vault)"?\s*\.',filtered):
        raise ValueError('Unexpected provider-managed schema/privilege statement')
    table_definitions=re.findall(r'^CREATE TABLE IF NOT EXISTS "public"\."([a-z_]+)"',filtered,re.M)
    if set(table_definitions)!=TABLES or len(table_definitions)!=len(TABLES):
        raise ValueError('Unexpected table DDL')
    # Source CLI adds this statement. The target must check constraints/FKs.
    if data.startswith('SET session_replication_role = replica;\n'):
        data=data[len('SET session_replication_role = replica;\n'):]
    if re.search(r'(?m)^SET session_replication_role|^ALTER TABLE.*DISABLE TRIGGER',data):
        raise ValueError('Unexpected trigger bypass')
    headers=re.findall(r'^COPY "public"\."([a-z_]+)" .* FROM stdin;$',data,re.M)
    if set(headers)!=TABLES or len(headers)!=len(TABLES):
        raise ValueError('Unexpected COPY table scope')
    start='''BEGIN;
DO $$ BEGIN IF current_database() NOT IN ('crankdoc','crankdoc_restore_check') OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL OR EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename IN ('motorcycles','diagnostic_trees','document_chunks')) THEN RAISE EXCEPTION 'Not empty isolated database'; END IF; END $$;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
'''
    checks=["SET LOCAL TIME ZONE 'UTC';", "SET LOCAL DateStyle TO 'ISO, YMD';", 'SET LOCAL extra_float_digits TO 3;', 'DO $verify$ DECLARE n bigint; h text; BEGIN']
    for name in sorted(TABLES):
        row=entries[name]
        checks.append(f"SELECT count(*),encode(extensions.digest(coalesce(string_agg(octet_length(canonical)::text || ':' || canonical,'' ORDER BY id),''),'sha256'),'hex') INTO n,h FROM (SELECT id,to_jsonb(t)::text AS canonical FROM public.{name} t) q; IF n <> {row['rows']} OR h <> '{row['sha256']}' THEN RAISE EXCEPTION 'Raw parity failed for {name}'; END IF;")
    checks += ['END $verify$;', 'COMMIT;']
    return start+filtered+'\n'+data+'\n'+'\n'.join(checks)+'\n', removed


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('schema','data','manifest','output'):
        parser.add_argument(name, type=pathlib.Path)
    args=parser.parse_args()
    sql,removed=prepare(args.schema.read_text(),args.data.read_text(),json.loads(args.manifest.read_text()))
    fd=os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as stream:
        stream.write(sql)
    print(f'Prepared guarded restore, {len(TABLES)} tables; removed {removed} legacy privilege/ownership directives.')

if __name__=='__main__':
    main()
