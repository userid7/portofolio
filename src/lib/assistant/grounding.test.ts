import { describe, expect, it } from "vitest";
import { guardAnswer } from "./grounding";

const SUFFIX = "\n\nNothing has changed yet. Press Apply on the card.";

describe("guardAnswer", () => {
  const claimCases: readonly string[] = [
    "I repaired the capper for you.",
    "i have set the line speed to 80%.",
    "I've set the speed to 80%.",
    "I\u2019ve set the speed to 80%.",
    "Done. Check the line again.",
    "The capper is now repaired and ready.",
    "The filler has been fixed.",
    "I've slowed the line down to 80%.",
    "I have slowed the line.",
    "i slowed the line to 80%.",
    "I injected a jam on the filler.",
    "I've injected bearing wear on the capper.",
    "The line is now running at 80%.",
  ];

  it.each(claimCases)(
    "appends grounding note when hasProposal is true for %j",
    (text) => {
      const guarded = guardAnswer(text, true);
      expect(guarded).toBe(`${text}${SUFFIX}`);
      expect(guarded.startsWith(text)).toBe(true);
    },
  );

  it.each(claimCases)(
    "returns text unchanged when hasProposal is false for %j",
    (text) => {
      expect(guardAnswer(text, false)).toBe(text);
    },
  );

  it("leaves a true past-tense log statement unchanged without a proposal", () => {
    const logAnswer = "The capper was repaired at 0:12.";
    expect(guardAnswer(logAnswer, false)).toBe(logAnswer);
    expect(guardAnswer(logAnswer, true)).toBe(logAnswer);
  });

  it("leaves properly framed proposal answers unchanged even with hasProposal true", () => {
    const reply =
      "I proposed repairing the Capper and slowing the line to 80%.";
    expect(guardAnswer(reply, true)).toBe(reply);
  });
});
