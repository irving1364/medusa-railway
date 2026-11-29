import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261129100000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "finish" (
      "id" text not null,
      "group" text check ("group" in ('structure', 'upholstery')) not null,
      "name" text not null,
      "code" text null,
      "hex" text not null,
      "metallic" boolean not null default false,
      "description" text null,
      "extra_cost" boolean not null default false,
      "active" boolean not null default true,
      "sort_order" integer not null default 0,
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz null,
      constraint "finish_pkey" primary key ("id")
    );`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_finish_deleted_at" ON "finish" ("deleted_at") WHERE deleted_at IS NULL;`)

    // Starting palette sent by the client (structure: RAL powder coat + bare stainless; upholstery: 5 colours)
    const seed: [string, string, string | null, string, boolean, string | null][] = [
      ["structure", "Blanco", "RAL 9016", "#f1f0eb", false, null],
      ["structure", "Gris claro", "RAL 7035", "#cbd0cc", false, null],
      ["structure", "Antracita", "RAL 7016", "#393e42", false, null],
      ["structure", "Acero inoxidable sin pintar", null, "#c4c8cb", true, null],
      ["upholstery", "Azul Navy", null, "#1b2c3e", false, "Institucional y atemporal."],
      ["upholstery", "Azul petróleo", null, "#2c5978", false, "Moderno y distintivo."],
      ["upholstery", "Gris pizarra", null, "#5c6971", false, "Neutro y sofisticado."],
      ["upholstery", "Beige arena", null, "#ddc49b", false, "Cálido y elegante."],
      ["upholstery", "Borgoña", null, "#701f28", false, "Distinguido y con personalidad."],
    ]
    const q = (v: string | null) => (v === null ? "null" : `'${v.replace(/'/g, "''")}'`)
    seed.forEach(([group, name, code, hex, metallic, description], i) => {
      this.addSql(`insert into "finish" ("id", "group", "name", "code", "hex", "metallic", "description", "sort_order") select 'fin_seed_${i + 1}', '${group}', ${q(name)}, ${q(code)}, '${hex}', ${metallic}, ${q(description)}, ${(i + 1) * 10} where not exists (select 1 from "finish" where "id" = 'fin_seed_${i + 1}');`)
    })
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "finish" cascade;`)
  }
}
