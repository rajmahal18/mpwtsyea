ALTER TABLE "Station"
  DROP CONSTRAINT "Station_brain_range",
  DROP CONSTRAINT "Station_brawn_range",
  ADD CONSTRAINT "Station_brain_range" CHECK ("brain" BETWEEN 0 AND 10),
  ADD CONSTRAINT "Station_brawn_range" CHECK ("brawn" BETWEEN 0 AND 10);
