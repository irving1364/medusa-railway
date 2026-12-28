import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/** Colours belong to companies: each web only offers its own. Existing colours were KARVEN's (the only web so far). */
export class Migration20261228100000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`alter table if exists "finish" add column if not exists "companies" jsonb null default '["karven"]';`)
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "finish" drop column if exists "companies";`)
  }
}
