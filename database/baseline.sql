CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory" (
    "MigrationId" character varying(150) NOT NULL,
    "ProductVersion" character varying(32) NOT NULL,
    CONSTRAINT "PK___EFMigrationsHistory" PRIMARY KEY ("MigrationId")
);

-- ============================================================
--  Code First baseline
--  استخدم هذا الملف مرة واحدة لتعليم EF Core بأن الـ migration
--  الأول (InitialCreate) مطبق بالفعل على قاعدة بيانات Supabase
--  التي أُنشئت عبر schema.sql — لتجنب إعادة إنشاء الجداول.
--  شغّله في: Supabase → SQL Editor → New query
-- ============================================================

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261206221823_InitialCreate', '10.0.0')
ON CONFLICT ("MigrationId") DO NOTHING;

-- تحقق:
-- SELECT * FROM "__EFMigrationsHistory";
