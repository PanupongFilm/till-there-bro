"use client";

import { useGame } from "./game-context";

/** This round's questions, on the page they were written on. */
export function QuestionList() {
  const { game } = useGame();
  if (game.questions.length === 0) return null;
  return (
    <ol className="paper text-lg">
      {game.questions.map((question) => (
        <li key={question.id}>
          {question.text}
          {question.wordCount !== null && <span className="whitespace-nowrap text-ink/65"> (ใบ้ {question.wordCount} คำ)</span>}
        </li>
      ))}
    </ol>
  );
}
