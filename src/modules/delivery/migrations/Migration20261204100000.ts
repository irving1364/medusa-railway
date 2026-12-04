import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261204100000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "delivery_note" (
      "id" text not null,
      "number" text not null,
      "company" text check ("company" in ('fabmetal', 'karven')) not null,
      "status" text check ("status" in ('draft', 'delivered', 'cancelled')) not null default 'draft',
      "delivery_date" text not null,
      "customer_id" text null,
      "client_name" text not null,
      "client_ruc" text null,
      "place" text null,
      "quote_id" text null,
      "quote_number" text null,
      "work_order_id" text null,
      "work_order_number" text null,
      "customer_po" text null,
      "lines" jsonb not null,
      "scope" text check ("scope" in ('complete', 'partial')) not null default 'complete',
      "observations" text null,
      "delivered_by" text null,
      "received_by" text null,
      "received_at" timestamptz null,
      "signed_url" text null,
      "signed_file_id" text null,
      "actor_email" text null,
      "metadata" jsonb null,
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz null,
      constraint "delivery_note_pkey" primary key ("id")
    );`)
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_delivery_note_number_unique" ON "delivery_note" ("number") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_delivery_note_deleted_at" ON "delivery_note" ("deleted_at") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_delivery_note_customer_id" ON "delivery_note" ("customer_id") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_delivery_note_quote_id" ON "delivery_note" ("quote_id") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_delivery_note_work_order_id" ON "delivery_note" ("work_order_id") WHERE deleted_at IS NULL;`)

    this.addSql(`create table if not exists "delivery_profile" (
      "id" text not null,
      "company" text check ("company" in ('fabmetal', 'karven')) not null,
      "number_prefix" text not null default 'NE-',
      "next_number" integer not null default 1,
      "form_code" text not null default 'FM-NE-01',
      "form_rev" text not null default '01',
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz null,
      constraint "delivery_profile_pkey" primary key ("id")
    );`)
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_delivery_profile_company_unique" ON "delivery_profile" ("company") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_delivery_profile_deleted_at" ON "delivery_profile" ("deleted_at") WHERE deleted_at IS NULL;`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "delivery_note" cascade;`)
    this.addSql(`drop table if exists "delivery_profile" cascade;`)
  }
}
