import { creditsForCost } from "@/lib/credit-cost";

// Size limits of one chat request. models.reserve_credits is worked out from
// these, so run `pnpm models:seed` again after changing them.
export const MAX_INPUT_TOKENS = 32_000;
export const MAX_OUTPUT_TOKENS = 16_000;

// Rough size of a token; low on purpose so the estimate stays on the safe side
const CHARS_PER_TOKEN = 3;

export const MAX_HISTORY_CHARS = MAX_INPUT_TOKENS * CHARS_PER_TOKEN;
export const MAX_MESSAGE_CHARS = MAX_HISTORY_CHARS / 2;

// Highest credits one request can cost at these limits (prices in USD per token)
export function maxRequestCredits(promptPrice: number, outputPrice: number) {
  return creditsForCost(
    MAX_INPUT_TOKENS * promptPrice + MAX_OUTPUT_TOKENS * outputPrice,
  );
}
