import {
  pgTable,
  serial,
  integer,
  real,
  text,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

// Stores a keyed hash of the requester address, never the raw IP or password.
export const loginAttempts = pgTable(
  "login_attempts",
  {
    sourceHash: text("source_hash").primaryKey(),
    attempts: integer("attempts").notNull(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("login_attempts_window_started_idx").on(table.windowStartedAt)],
);

export const stravaTokens = pgTable(
  "strava_tokens",
  {
    id: serial("id").primaryKey(),
    athleteId: text("athlete_id").notNull(),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("strava_tokens_athlete_id_idx").on(table.athleteId)],
);

export const activities = pgTable(
  "activities",
  {
    id: serial("id").primaryKey(),
    stravaId: text("strava_id").notNull(),
    name: text("name"),
    type: text("type"),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    distanceM: real("distance_m"),
    movingTimeS: integer("moving_time_s"),
    elapsedTimeS: integer("elapsed_time_s"),
    elevationGainM: real("elevation_gain_m"),
    avgHeartRate: real("avg_heart_rate"),
    maxHeartRate: real("max_heart_rate"),
    avgPaceMinPerKm: real("avg_pace_min_per_km"),
    avgCadence: real("avg_cadence"),
    sufferScore: real("suffer_score"),
    // Manual correction of the race/training classification: "race" or "not_race". Never touched by the Strava sync.
    kindOverride: text("kind_override"),
    raw: jsonb("raw"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("activities_strava_id_idx").on(table.stravaId)],
);

export const healthMetrics = pgTable(
  "health_metrics",
  {
    id: serial("id").primaryKey(),
    date: date("date").notNull(),
    restingHeartRate: real("resting_heart_rate"),
    hrvMs: real("hrv_ms"),
    cardioRecovery1m: real("cardio_recovery_1m"),
    walkingHeartRateAverage: real("walking_heart_rate_average"),
    vo2Max: real("vo2_max"),
    sleepHours: real("sleep_hours"),
    sleepScore: real("sleep_score"),
    steps: real("steps"),
    activeEnergyKcal: real("active_energy_kcal"),
    weightKg: real("weight_kg"),
    oxygenSaturationPct: real("oxygen_saturation_pct"),
    respiratoryRate: real("respiratory_rate"),
    exerciseMinutes: real("exercise_minutes"),
    daylightMinutes: real("daylight_minutes"),
    walkingSpeedKmh: real("walking_speed_kmh"),
    walkingSteadinessPct: real("walking_steadiness_pct"),
    sixMinuteWalkDistanceM: real("six_minute_walk_distance_m"),
    runningPowerW: real("running_power_w"),
    runningStrideLengthM: real("running_stride_length_m"),
    runningVerticalOscillationCm: real("running_vertical_oscillation_cm"),
    runningGroundContactTimeMs: real("running_ground_contact_time_ms"),
    raw: jsonb("raw"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("health_metrics_date_idx").on(table.date)],
);

// Single-user goal. Keep the target separate from imported Strava/Health history.
export const trainingGoals = pgTable(
  "training_goals",
  {
    id: integer("id").primaryKey(),
    distanceM: integer("distance_m").notNull(),
    raceDate: date("race_date").notNull(),
    targetPaceSecPerKm: integer("target_pace_sec_per_km").notNull(),
    // Total target time as typed; NULL for races saved before this existed (then pace × distance).
    targetTimeS: integer("target_time_s"),
    // Optional event name ("Venloop", "NN Zandvoort Halve") so the calendar shows which races you are registered for.
    name: text("name"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("training_goals_id_idx").on(table.id)],
);
