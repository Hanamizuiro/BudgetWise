import fs from "fs";
import path from "path";

const migrationsDir = path.resolve(__dirname, "../database-datas/migrations");

const getLatestNotificationTriggerMigration = (): string => {
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) =>
      /\d+_.*new_restaurant_notification_trigger.*\.sql$/i.test(file),
    )
    .sort((left, right) => {
      const leftVersion = Number.parseInt(left.split("_")[0] ?? "0", 10);
      const rightVersion = Number.parseInt(right.split("_")[0] ?? "0", 10);
      return rightVersion - leftVersion;
    });

  if (migrationFiles.length === 0) {
    throw new Error(
      "Expected at least one new restaurant notification trigger migration",
    );
  }

  return fs.readFileSync(path.join(migrationsDir, migrationFiles[0]), "utf8");
};

describe("new restaurant notification trigger migration", () => {
  it("uses the current user_notifications columns", () => {
    const sql = getLatestNotificationTriggerMigration();
    const match = sql.match(
      /INSERT INTO\s+user_notifications\s*\(([^)]*)\)\s*VALUES/is,
    );

    expect(match?.[1]).toBeDefined();

    const columns = match![1]
      .split(",")
      .map((column) => column.replace(/--.*$/gim, "").trim())
      .filter(Boolean);

    expect(columns).toEqual(
      expect.arrayContaining([
        "user_id",
        "restaurant_id",
        "restaurant_name",
        "notification_type",
        "type",
        "image_url",
        "metadata",
      ]),
    );

    expect(columns).not.toEqual(
      expect.arrayContaining(["title", "message", "restaurant_image"]),
    );
  });
});
