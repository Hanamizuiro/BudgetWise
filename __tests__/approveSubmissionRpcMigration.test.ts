import fs from "fs";
import path from "path";

const migrationPath = path.resolve(
  __dirname,
  "../database-datas/migrations/015_add_approve_submission_rpc.sql",
);

describe("approve submission rpc migration", () => {
  it("includes recovery logic for already-created dining spots", () => {
    const sql = fs.readFileSync(migrationPath, "utf8");

    expect(sql).toContain("EXCEPTION WHEN unique_violation THEN");
    expect(sql).toContain("SELECT id");
    expect(sql).toContain("FROM dining_spots");
    expect(sql).toContain("WHERE lower(name) = lower(v_submission.name)");
    expect(sql).toContain("UPDATE restaurant_submissions");
    expect(sql).toContain("dining_spot_id = v_dining_spot_id");
  });
});
