import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261213155059 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "eng_bom_line" ("id" text not null, "dossier_id" text not null, "item_id" text null, "name" text not null, "unit" text not null default 'Unidades', "quantity" numeric not null default 1, "waste_pct" numeric null, "variant_ids" jsonb null, "use" text null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_bom_line_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_bom_line_dossier_id" ON "eng_bom_line" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_bom_line_deleted_at" ON "eng_bom_line" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_process" ("id" text not null, "dossier_id" text not null, "name" text not null, "body" text null, "hours" numeric null, "tools" text null, "files" jsonb null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_process_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_process_dossier_id" ON "eng_process" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_process_deleted_at" ON "eng_process" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "eng_test" ("id" text not null, "dossier_id" text not null, "name" text not null, "method" text null, "criterion" text null, "result" text null, "state" text check ("state" in ('pending', 'pass', 'fail', 'na')) not null default 'pending', "owner" text null, "tested_on" text null, "files" jsonb null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "eng_test_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_test_dossier_id" ON "eng_test" ("dossier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_eng_test_deleted_at" ON "eng_test" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "eng_bom_line" cascade;`);

    this.addSql(`drop table if exists "eng_process" cascade;`);

    this.addSql(`drop table if exists "eng_test" cascade;`);
  }

}
