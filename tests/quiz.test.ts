import { describe, expect, it } from "vitest";
import { pl } from "@/i18n/pl";
import { BREAK_MINUTES, MOST_MISSES, VISIT_HOURS, missesLeft, visitUntil } from "@/lib/profiles";
import { QUESTION_IDS, answerTo, isPassed, makeQuiz, type Question } from "@/lib/quiz";
import { createRandom } from "@/lib/random";

const quizzes = Array.from({ length: 600 }, (_, seed) => makeQuiz(createRandom(seed + 1)));
const NOW = new Date("2027-01-02T08:00:00Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe("the questions for a grown-up", () => {
  it("have the answers one gets with a pencil", () => {
    const answers: [Question, number][] = [
      [{ id: "sale", numbers: [2400, 25, 10] }, 1980],
      [{ id: "before", numbers: [210, 30] }, 300],
      [{ id: "invoice", numbers: [615, 23] }, 500],
      [{ id: "savings", numbers: [10_000, 5] }, 11_025],
      [{ id: "speed", numbers: [90, 8] }, 200],
      [{ id: "salary", numbers: [5, 6000, 6500] }, 9000],
    ];
    expect(answers.map(([question]) => answerTo(question))).toEqual(answers.map(([, answer]) => answer));
    expect(answers.map(([{ id }]) => id).sort()).toEqual([...QUESTION_IDS].sort());
  });

  it("are two of different kinds, and all kinds come up", () => {
    for (const [first, second] of quizzes) expect(first.id).not.toBe(second.id);
    expect(new Set(quizzes.flat().map(({ id }) => id)).size).toBe(QUESTION_IDS.length);
  });

  it("have whole answers that are nowhere in the question and hard to guess", () => {
    const answers = new Map<string, Set<number>>();
    for (const question of quizzes.flat()) {
      const answer = answerTo(question);
      expect(Number.isInteger(answer), JSON.stringify(question)).toBe(true);
      expect(answer).toBeGreaterThanOrEqual(50);
      expect(question.numbers).not.toContain(answer);
      expect(question.numbers.every(Number.isInteger), JSON.stringify(question)).toBe(true);
      answers.set(question.id, (answers.get(question.id) ?? new Set()).add(answer));
    }
    for (const [id, known] of answers) expect(known.size, id).toBeGreaterThan(15);
  });

  it("have a text with a place for every number", () => {
    for (const { id, numbers } of quizzes.flat()) {
      const places = [...pl.profiles.quiz.questions[id].matchAll(/\{(\d)\}/g)].map(([, place]) => Number(place));
      expect([...new Set(places)].sort(), id).toEqual(numbers.map((_, i) => i));
    }
  });

  it("are passed only when everything is right", () => {
    for (const quiz of quizzes.slice(0, 50)) {
      const right = quiz.map(answerTo);
      expect(isPassed(quiz, right)).toBe(true);
      expect(isPassed(quiz, [right[0], right[1] + 1])).toBe(false);
      expect(isPassed(quiz, [right[0]])).toBe(false);
      expect(isPassed(quiz, right.map(String))).toBe(false);
    }
    for (const broken of [null, [], {}, [{}, {}], [{ id: "sale" }, { id: "x", numbers: [] }]]) {
      expect(isPassed(broken, [])).toBe(false);
      expect(isPassed(broken, [undefined, undefined])).toBe(false);
      expect(isPassed(broken, [null, null])).toBe(false);
    }
  });
});

describe("a guest", () => {
  it("who may play today can still do so at bedtime, but not the next morning at the same time", () => {
    const until = visitUntil(false, NOW)!;
    expect(until.getTime() - NOW.getTime()).toBe(VISIT_HOURS * 3_600_000);
    expect(VISIT_HOURS).toBeGreaterThanOrEqual(12);
    expect(VISIT_HOURS).toBeLessThan(24);
    expect(visitUntil(true, NOW)).toBeNull();
  });

  it("who guesses has to wait, and may then try again", () => {
    expect(missesLeft(MOST_MISSES, NOW, later(BREAK_MINUTES - 1))).toBe(MOST_MISSES);
    expect(missesLeft(MOST_MISSES, NOW, later(BREAK_MINUTES))).toBe(0);
  });
});
