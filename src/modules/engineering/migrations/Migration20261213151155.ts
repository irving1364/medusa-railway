import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261213151155 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "eng_template" drop constraint if exists "eng_template_name_unique";`);
    this.addSql(`alter table if exists "eng_dossier" drop constraint if exists "eng_dossier_product_id_unique";`);
    this.addSql(`create table if not exists "eng_dossier" ("id" text not null, "product_id" text not null, "product_title" text not null, "product_handle" text null, "thumbnail" text null, "line" text null, "code" text null, "status" text check ("status" in ('idea', 'development', 'prototype', 'review', 'approved', 'obsolete')) not null default 'development', "rev" text not null default '00', "owner" text null, "intended_use" text null, "purpose" text null, "need" text null, "environment" text null, "requirements" text null, "restrictions" text null, "design" jsonb null, "design_files" jsonb null, "custom" jsonb null, "sections" jsonb null, "files" jsonb null, "actor_email" text null, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_dossier_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_eng_dossier_product_id_unique" ON "eng_dossier" ("product_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_dossier_deleted_at" ON "eng_dossier" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_module" ("id" text not null, "dossier_id" text not null, "name" text not null, "template" text null, "fields" jsonb null, "notes" text null, "files" jsonb null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_module_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_module_dossier_id" ON "eng_module" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_module_deleted_at" ON "eng_module" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_note" ("id" text not null, "dossier_id" text not null, "type" text not null, "state" text not null default 'Pendiente', "title" text not null, "body" text null, "files" jsonb null, "actor_email" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_note_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_note_dossier_id" ON "eng_note" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_note_deleted_at" ON "eng_note" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_piece" ("id" text not null, "dossier_id" text not null, "module_id" text not null, "name" text not null, "code" text null, "location" text null, "material" text null, "quantity" integer not null default 1, "variant_ids" jsonb null, "cut" text null, "finished" text null, "bends" text null, "holes" text null, "join_method" text null, "tolerance" text null, "notes" text null, "fields" jsonb null, "files" jsonb null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_piece_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_piece_dossier_id" ON "eng_piece" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_piece_module_id" ON "eng_piece" ("module_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_piece_deleted_at" ON "eng_piece" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_template" ("id" text not null, "name" text not null, "fields" jsonb not null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_template_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_eng_template_name_unique" ON "eng_template" ("name") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_template_deleted_at" ON "eng_template" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "eng_dossier" cascade;`);

    this.addSql(`drop table if exists "eng_module" cascade;`);

    this.addSql(`drop table if exists "eng_note" cascade;`);

    this.addSql(`drop table if exists "eng_piece" cascade;`);

    this.addSql(`drop table if exists "eng_template" cascade;`);
  }

}
