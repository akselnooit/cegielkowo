/**
 * Two questions that only a grown-up can answer. A child of twelve has not learnt this yet, and a grown-up needs a
 * minute and perhaps the calculator of the phone. Every answer is a whole number that has to be typed, so there is
 * nothing to choose from and guessing leads nowhere. The words are in `src/i18n/pl.ts`.
 */

import { fieldsOf } from "@/lib/values";

export type QuestionId = "sale" | "before" | "invoice" | "savings" | "speed" | "salary";

export interface Question {
  id: QuestionId;
  /** What is put into the text, in this order. */
  numbers: number[];
}

type Random = () => number;
const between = (random: Random, low: number, high: number) => low + Math.floor(random() * (high - low + 1));
const oneOf = (random: Random, choices: readonly number[]) => choices[between(random, 0, choices.length - 1)];

/** The tax on almost everything one buys in Poland, in percent. */
const TAX = 23;

const KINDS: Record<QuestionId, { ask: (random: Random) => number[]; answer: (...numbers: number[]) => number }> = {
  /** A price that goes down and up again. */
  sale: {
    ask: (random) => [between(random, 3, 14) * 200, oneOf(random, [10, 20, 25, 30, 40]), oneOf(random, [10, 20])],
    answer: (price, down, up) => (price * (100 - down) * (100 + up)) / 10_000,
  },
  /** What something had cost before it became cheaper. */
  before: {
    ask: (random) => {
      const [price, down] = [between(random, 6, 30) * 20, oneOf(random, [15, 20, 25, 30, 35, 40])];
      return [(price * (100 - down)) / 100, down];
    },
    answer: (paid, down) => (paid * 100) / (100 - down),
  },
  /** An invoice without the tax. */
  invoice: {
    ask: (random) => [between(random, 3, 29) * (100 + TAX), TAX],
    answer: (paid, tax) => (paid * 100) / (100 + tax),
  },
  /** Two years in a bank, with interest on the interest. */
  savings: {
    ask: (random) => [between(random, 1, 12) * 2000, oneOf(random, [5, 10])],
    answer: (amount, rate) => (amount * (100 + rate) ** 2) / 10_000,
  },
  /** How many metres a car drives in a few seconds. */
  speed: {
    ask: (random) => [between(random, 3, 7) * 18, between(random, 6, 14)],
    answer: (speed, seconds) => (speed * seconds * 10) / 36,
  },
  /** What the new one earns when the average goes up. */
  salary: {
    ask: (random) => {
      const average = between(random, 10, 18) * 500;
      return [between(random, 4, 9), average, average + between(random, 1, 5) * 100];
    },
    answer: (people, average, next) => next * (people + 1) - average * people,
  },
};
export const QUESTION_IDS = Object.keys(KINDS) as QuestionId[];
const QUESTIONS = 2;

/** Some questions, each of another kind. */
export function makeQuiz(random: Random): Question[] {
  const bag = [...QUESTION_IDS];
  return Array.from({ length: QUESTIONS }, () => {
    const [id] = bag.splice(between(random, 0, bag.length - 1), 1);
    return { id, numbers: KINDS[id].ask(random) };
  });
}

export function answerTo({ id, numbers }: Question): number {
  // What the numbers of a computer leave behind the point is not a part of the answer.
  return Math.round(KINDS[id].answer(...numbers) * 1000) / 1000;
}

/** Whether all answers are right. A quiz that makes no sense cannot be passed. */
export function isPassed(quiz: unknown, answers: unknown): boolean {
  if (!Array.isArray(quiz) || !Array.isArray(answers) || quiz.length !== QUESTIONS || answers.length !== QUESTIONS) return false;
  return quiz.every((question, i) => {
    const { id, numbers } = fieldsOf(question);
    return QUESTION_IDS.includes(id as QuestionId) && Array.isArray(numbers) && answers[i] === answerTo({ id: id as QuestionId, numbers });
  });
}
