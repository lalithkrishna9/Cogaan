import {
  evaluateAutomaticScore,
  checkRangesOverlap,
  validateRuleSetOverlap,
  compareAttempts,
  calculateBestScoresPerGame,
} from "../src/services/scoring-service";
import { normalizeRollNumber, sanitizeExcelString } from "../src/lib/utils";
import { ScoreAttempt, ScoringRule } from "../src/types/database";
import { pinVerificationSchema, playerSchema } from "../src/lib/validation/schemas";
import { hashPin, verifyAdminPin, verifyPinHash, verifyVolunteerPin } from "../src/lib/auth/pin";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

function assertThrows(action: () => unknown, message: string) {
  let didThrow = false;
  try {
    action();
  } catch {
    didThrow = true;
  }
  assert(didThrow, message);
}

console.log("\n=======================================================");
console.log("RUNNING COGAAN EVENTS AUTOMATED UNIT TESTS");
console.log("=======================================================\n");

// 1. ROLL NUMBER NORMALIZATION TESTS
console.log("Test Suite 1: University Roll Number Normalization");
assert(normalizeRollNumber("  2026cse001  ") === "2026CSE001", "Trims whitespace and converts to uppercase");
assert(normalizeRollNumber("2026 cse 002") === "2026CSE002", "Removes internal whitespace");
assert(normalizeRollNumber("2026AIML045") === "2026AIML045", "Preserves valid uppercase roll numbers");

// 2. EXCEL FORMULA INJECTION SANITIZATION TESTS
console.log("\nTest Suite 2: Formula Injection Sanitization");
assert(sanitizeExcelString("=SUM(A1:A10)") === "'=SUM(A1:A10)", "Escapes leading '=' with apostrophe");
assert(sanitizeExcelString("+123456") === "'+123456", "Escapes leading '+'");
assert(sanitizeExcelString("-500") === "'-500", "Escapes leading '-'");
assert(sanitizeExcelString("@special") === "'@special", "Escapes leading '@'");
assert(sanitizeExcelString("Normal Text") === "Normal Text", "Leaves benign text untouched");

// 3. OVERLAPPING RANGE COLLISION TESTS
console.log("\nTest Suite 3: Overlapping Score Ranges Detection");
const rangeA = { minimum_score: 5000, maximum_score: 10000 };
const rangeOverlap = { minimum_score: 8000, maximum_score: 15000 };
const rangeSeparate = { minimum_score: 10001, maximum_score: 20000 };

assert(checkRangesOverlap(rangeA, rangeOverlap) === true, "Detects overlapping ranges [5000-10000] and [8000-15000]");
assert(checkRangesOverlap(rangeA, rangeSeparate) === false, "Permits non-overlapping ranges [5000-10000] and [10001-20000]");

const ruleOverlapValidation = validateRuleSetOverlap([
  { minimum_score: 0, maximum_score: 4999 },
  { minimum_score: 5000, maximum_score: 9999 },
  { minimum_score: 9000, maximum_score: 15000 },
]);
assert(ruleOverlapValidation.isValid === false, "Rejects rule set containing overlapping ranges");

// 4. AUTOMATIC SCORING EVALUATION TESTS
console.log("\nTest Suite 4: Automatic Score-to-Points Calculation");
const testRules: ScoringRule[] = [
  {
    id: "r1",
    game_id: "g1",
    rule_version: 1,
    minimum_score: 1000,
    maximum_score: 4999,
    points_awarded: 20,
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "r2",
    game_id: "g1",
    rule_version: 1,
    minimum_score: 5000,
    maximum_score: 9999,
    points_awarded: 50,
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "r3",
    game_id: "g1",
    rule_version: 1,
    minimum_score: 10000,
    maximum_score: 50000,
    points_awarded: 80,
    is_active: true,
    created_at: new Date().toISOString(),
  },
];

const res1 = evaluateAutomaticScore(5000, testRules);
assert(res1.success === true && res1.points === 50, "Raw score 5000 awards exactly 50 points (range 5000-9999)");

const res2 = evaluateAutomaticScore(12500, testRules);
assert(res2.success === true && res2.points === 80, "Raw score 12500 awards exactly 80 points (range 10000-50000)");

const resUnmatched = evaluateAutomaticScore(500, testRules);
assert(resUnmatched.success === false, "Rejects score 500 below minimum configured range");

const resNoRules = evaluateAutomaticScore(5000, []);
assert(
  Boolean(
    resNoRules.success === false &&
      resNoRules.errorMessage?.includes("No score-to-points logic configured")
  ),
  "Displays temporary prompt to use Manual Mode when no rules are configured"
);

// 5. BEST-SCORE HIERARCHY & TIE-BREAKER TESTS
console.log("\nTest Suite 5: Best-Score Priority Hierarchy & Tie-Breakers");
const attemptLowerPoints: Pick<ScoreAttempt, "awarded_points" | "raw_score" | "created_at"> = {
  awarded_points: 30,
  raw_score: 25000,
  created_at: "2026-10-10T10:00:00Z",
};
const attemptHigherPoints: Pick<ScoreAttempt, "awarded_points" | "raw_score" | "created_at"> = {
  awarded_points: 50,
  raw_score: 15000,
  created_at: "2026-10-10T11:00:00Z",
};

assert(
  compareAttempts(attemptHigherPoints, attemptLowerPoints) < 0,
  "Priority 1: Higher awarded points wins over higher raw score (50 pts > 30 pts)"
);

const attemptTiedPtsLowerRaw: Pick<ScoreAttempt, "awarded_points" | "raw_score" | "created_at"> = {
  awarded_points: 50,
  raw_score: 15000,
  created_at: "2026-10-10T10:00:00Z",
};
const attemptTiedPtsHigherRaw: Pick<ScoreAttempt, "awarded_points" | "raw_score" | "created_at"> = {
  awarded_points: 50,
  raw_score: 18000,
  created_at: "2026-10-10T11:00:00Z",
};

assert(
  compareAttempts(attemptTiedPtsHigherRaw, attemptTiedPtsLowerRaw) < 0,
  "Priority 2: If points are tied, highest raw score wins (18000 > 15000)"
);

const attemptEarlier: Pick<ScoreAttempt, "awarded_points" | "raw_score" | "created_at"> = {
  awarded_points: 50,
  raw_score: 18000,
  created_at: "2026-10-10T10:00:00Z",
};
const attemptLater: Pick<ScoreAttempt, "awarded_points" | "raw_score" | "created_at"> = {
  awarded_points: 50,
  raw_score: 18000,
  created_at: "2026-10-10T12:00:00Z",
};

assert(
  compareAttempts(attemptEarlier, attemptLater) < 0,
  "Priority 3: If points & raw score are tied, earliest accepted attempt wins"
);

// 6. OVERALL LEADERBOARD: REPLAY PROTECTION
console.log("\nTest Suite 6: Overall Points & Replay Summation Protection");
const mockPlayerAttempts: ScoreAttempt[] = [
  {
    id: "1",
    event_id: "evt-1",
    player_id: "p1",
    game_id: "tetris",
    volunteer_id: "v1",
    scoring_method: "automatic",
    raw_score: 10000,
    awarded_points: 25,
    scoring_rule_id: null,
    rule_version: 1,
    idempotency_key: null,
    status: "accepted",
    created_at: "2026-10-10T10:00:00Z",
    updated_at: "2026-10-10T10:00:00Z",
  },
  {
    id: "2",
    event_id: "evt-1",
    player_id: "p1",
    game_id: "tetris",
    volunteer_id: "v1",
    scoring_method: "automatic",
    raw_score: 25000,
    awarded_points: 50,
    scoring_rule_id: null,
    rule_version: 1,
    idempotency_key: null,
    status: "accepted",
    created_at: "2026-10-10T11:00:00Z",
    updated_at: "2026-10-10T11:00:00Z",
  },
  {
    id: "3",
    event_id: "evt-1",
    player_id: "p1",
    game_id: "pacman",
    volunteer_id: "v1",
    scoring_method: "automatic",
    raw_score: 15000,
    awarded_points: 35,
    scoring_rule_id: null,
    rule_version: 1,
    idempotency_key: null,
    status: "accepted",
    created_at: "2026-10-10T12:00:00Z",
    updated_at: "2026-10-10T12:00:00Z",
  },
];

const bestScores = calculateBestScoresPerGame(mockPlayerAttempts);
assert(bestScores.size === 2, "Evaluates exactly 2 distinct games");
assert(bestScores.get("tetris")?.awarded_points === 50, "Selects best attempt (50 pts) for Tetris");
assert(bestScores.get("pacman")?.awarded_points === 35, "Selects best attempt (35 pts) for Pac-Man");

let totalOverall = 0;
for (const att of Array.from(bestScores.values())) {
  totalOverall += att.awarded_points;
}
assert(
  totalOverall === 85,
  "Overall points is sum of best games (50 + 35 = 85), ignoring lower replay attempt of 25"
);

// 7. PLAYER REGISTRATION VALIDATION (OPTIONAL DISCOVERY SOURCE)
console.log("\nTest Suite 7: Player Registration Contact Alternatives & Optional Discovery Source");
const testEmailOnly = playerSchema.safeParse({
  full_name: "Kavya Rao",
  university_roll_number: "2026CSE099",
  university_email: "kavya.r@gmail.com",
  mobile_number: "",
});
assert(testEmailOnly.success === true, "Validates registration with email only and omitted discovery_source");

const testPhoneOnly = playerSchema.safeParse({
  full_name: "Manoj Varma",
  university_roll_number: "2026ECE012",
  university_email: "",
  mobile_number: "9876543210",
  discovery_source: "",
});
assert(testPhoneOnly.success === true, "Validates registration with phone only and empty discovery_source");

const testBothEmpty = playerSchema.safeParse({
  full_name: "Incomplete User",
  university_roll_number: "2026MECH001",
  university_email: "",
  mobile_number: "",
});
assert(
  testBothEmpty.success === false &&
    testBothEmpty.error?.issues.some((i) => i.message.includes("At least one contact method")),
  "Rejects registration when both email and phone are empty"
);

const testInvalidPhone = playerSchema.safeParse({
  full_name: "Bad Phone User",
  university_roll_number: "2026CIVIL001",
  university_email: "valid@gmail.com",
  mobile_number: "not-a-number",
});
assert(testInvalidPhone.success === false, "Rejects registration when provided phone number is invalid");

// 8. SALTED SCRYPT PIN HASHING & VERIFICATION
console.log("\nTest Suite 8: Salted Scrypt PIN Hashing & Verification");
const testAdminPin = "654321";
const testVolunteerPin = "4321";
const adminHash = hashPin(testAdminPin);
const adminHash2 = hashPin(testAdminPin);
const volHash = hashPin(testVolunteerPin);

assert(adminHash.startsWith("scrypt$"), "hashPin outputs scrypt$<salt>$<hash> format");
assert(adminHash !== adminHash2, "hashPin uses a random salt each call");
assert(verifyPinHash(testAdminPin, adminHash) === true, "verifyPinHash accepts matching PIN");
assert(verifyPinHash("000000", adminHash) === false, "verifyPinHash rejects wrong PIN");
assert(verifyPinHash(testAdminPin, testAdminPin) === false, "verifyPinHash rejects plain-text PIN");

process.env.ADMIN_PIN_HASH = adminHash;
assert(verifyAdminPin(testAdminPin) === true, "verifyAdminPin accepts matching 6-digit PIN");
assert(verifyAdminPin("123456") === false, "verifyAdminPin rejects wrong 6-digit PIN");
assert(verifyAdminPin("4321") === false, "verifyAdminPin rejects 4-digit PIN");
process.env.ADMIN_PIN_HASH = "a".repeat(64);
assertThrows(
  () => verifyAdminPin(testAdminPin),
  "verifyAdminPin rejects non-scrypt admin hash configuration"
);

delete process.env.ADMIN_PIN_HASH;
process.env.EVENT_ADMIN_PIN_HASH = adminHash;
assert(verifyAdminPin(testAdminPin) === true, "verifyAdminPin supports the legacy environment-variable name");
delete process.env.EVENT_ADMIN_PIN_HASH;
assertThrows(
  () => verifyAdminPin(testAdminPin),
  "verifyAdminPin rejects a missing admin hash configuration"
);
process.env.ADMIN_PIN_HASH = adminHash;

assert(verifyVolunteerPin(testVolunteerPin, volHash) === true, "verifyVolunteerPin accepts matching 4-digit PIN");
assert(verifyVolunteerPin("9999", volHash) === false, "verifyVolunteerPin rejects wrong 4-digit PIN");
assert(verifyVolunteerPin(testVolunteerPin, null) === false, "verifyVolunteerPin denies login when hash is null");
assert(verifyVolunteerPin(testAdminPin, volHash) === false, "verifyVolunteerPin rejects 6-digit PIN");

const adminCleanPayload = pinVerificationSchema.safeParse({ role: "admin", pin: "654321" });
assert(adminCleanPayload.success === true, "Validates clean admin PIN payload");

const volunteerValidPayload = pinVerificationSchema.safeParse({
  role: "volunteer",
  pin: "4321",
  eventSlug: "demo-event",
  volunteerName: "Tanuj",
  volunteerCode: "VOL-01",
});
assert(volunteerValidPayload.success === true, "Validates volunteer PIN payload with eventSlug");

// 9. MISSING SUPABASE ENV ERROR
console.log("\nTest Suite 9: Supabase Env Guard (No In-Memory Fallback)");
(async () => {
  const savedUrl = process.env.SUPABASE_URL;
  const savedKey = process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SECRET_KEY;

  const { createAdminClient } = await import("../src/lib/supabase/server");
  let threwClearError = false;
  try {
    createAdminClient();
  } catch (err: unknown) {
    threwClearError = err instanceof Error && err.message.includes("Missing Supabase environment variables");
  }
  assert(threwClearError === true, "Throws clear error when Supabase env vars are missing");

  if (savedUrl) process.env.SUPABASE_URL = savedUrl;
  if (savedKey) process.env.SUPABASE_SECRET_KEY = savedKey;

  console.log("\n=======================================================");
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log("=======================================================\n");

  process.exit(failed > 0 ? 1 : 0);
})().catch((err) => {
  console.error("Async test failure:", err);
  process.exit(1);
});
