const { PGlite } = require("@electric-sql/pglite"),
  fs = require("fs"),
  assert = require("node:assert/strict");
(async () => {
  const db = new PGlite();
  await db.exec(
    `create role authenticated;create role service_role;create schema auth;
create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
create table reviewers(user_id uuid primary key);insert into reviewers values(auth.uid());
create function public.can_review(text) returns boolean language sql as $$ select $1='it' $$;`,
  );
  for (const name of ["rankings", "final"]) {
    await db.exec(fs.readFileSync("supabase/" + name + ".sql", "utf8"));
  }
  await db.exec("set role authenticated");
  const sql =
    `insert into clip_rankings(clip_id,locale,shown,ranks,phase) values ('E08-c1','it',array['v-it-2','v-it-5','v-it-7'],'{"v-it-2":1,"v-it-5":2,"v-it-7":3}','final')`;
  await db.exec(sql);
  for (
    const bad of [
      sql.replace("'it'", "'th'"),
      sql.replace("final", "pilot"),
      sql.replace(":1", ":4"),
      sql.replace("v-it-2", "p-it-1"),
    ]
  ) await assert.rejects(db.exec(bad), /row-level/);
  console.log("SQL scenarios passed");
  await db.close();
})();
