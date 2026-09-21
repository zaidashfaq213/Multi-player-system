
-- AlterTable
ALTER TABLE "clubs" ADD COLUMN     "captain_id" UUID;

-- AlterTable
ALTER TABLE "competition_clubs" ADD COLUMN     "is_participating" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "seed" INTEGER;

-- AlterTable
ALTER TABLE "competitions" ADD COLUMN     "allow_partial_rosters" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "knockout_seeding" VARCHAR(20) NOT NULL DEFAULT 'alphabetical',
ADD COLUMN     "legs" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "round_interval_minutes" INTEGER NOT NULL DEFAULT 1440;

-- CreateIndex
CREATE UNIQUE INDEX "clubs_captain_id_key" ON "clubs"("captain_id");

-- AddForeignKey
ALTER TABLE "clubs" ADD CONSTRAINT "clubs_captain_id_fkey" FOREIGN KEY ("captain_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Guard rails for the new format settings.
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_legs_range" CHECK ("legs" BETWEEN 1 AND 2);
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_round_interval_positive" CHECK ("round_interval_minutes" > 0);
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_knockout_seeding_values" CHECK ("knockout_seeding" IN ('alphabetical', 'random'));
