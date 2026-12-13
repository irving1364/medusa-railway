import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261213200000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "monitor_state" drop constraint if exists "monitor_state_key_unique";`);
    this.addSql(`create table if not exists "monitor_state" ("id" text not null, "key" text not null, "data" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "monitor_state_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_monitor_state_key_unique" ON "monitor_state" ("key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_monitor_state_deleted_at" ON "monitor_state" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "monitor_state" cascade;`);
  }

}
