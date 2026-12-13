import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261213182209 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "eng_approver" drop constraint if exists "eng_approver_user_id_unique";`);
    this.addSql(`create table if not exists "eng_approver" ("id" text not null, "user_id" text not null, "email" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_approver_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_eng_approver_user_id_unique" ON "eng_approver" ("user_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_approver_deleted_at" ON "eng_approver" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_event" ("id" text not null, "dossier_id" text not null, "action" text not null, "rev" text null, "note" text null, "actor_email" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_event_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_event_dossier_id" ON "eng_event" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_event_deleted_at" ON "eng_event" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_revision" ("id" text not null, "dossier_id" text not null, "rev" text not null, "reason" text null, "snapshot" jsonb not null, "submitted_by" text null, "submitted_at" timestamptz null, "approved_by" text null, "approved_at" timestamptz not null, "note" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_revision_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_revision_dossier_id" ON "eng_revision" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_revision_deleted_at" ON "eng_revision" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "eng_approver" cascade;`);

    this.addSql(`drop table if exists "eng_event" cascade;`);

    this.addSql(`drop table if exists "eng_revision" cascade;`);
  }

}
