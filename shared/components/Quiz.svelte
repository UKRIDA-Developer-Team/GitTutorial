<script lang="ts">
  import type { Question, Quiz } from '@shared/renderers/types';
  import { gradeQuestion, gradeQuiz } from '@shared/quiz/grade';
  import type { Answer, QuestionResult, QuizResult } from '@shared/quiz/types';
  import { emptyAnswer } from '@shared/quiz/types';
  import { readQuiz, writeQuiz } from '@shared/quiz/storage';
  import { wordCount } from '@shared/quiz/normalize';
  import { onMount } from 'svelte';

  let { quiz }: { quiz: Quiz } = $props();

  let phase = $state<'intro' | 'run' | 'results'>('intro');
  let index = $state(0);
  let answers = $state<Record<string, Answer>>({});
  let checked = $state<Record<string, boolean>>({});
  let result = $state<QuizResult | null>(null);
  let saved = $state(false);

  const total = $derived(quiz.questions.length);
  const current = $derived(quiz.questions[index]);
  const isChecked = $derived(current ? !!checked[current.id] : false);
  const answered = $derived(current ? isAnswered(current) : false);
  const feedback = $derived(
    current && isChecked ? gradeQuestion(current, answers[current.id]) : null,
  );
  const isEssay = $derived(current?.type === 'short-essay' || current?.type === 'essay');
  const multiAnswer = $derived((current?.answers?.length ?? 0) > 1);
  const percent = $derived(
    result && result.max > 0 ? Math.round((result.awarded / result.max) * 100) : 0,
  );

  onMount(() => {
    const stored = readQuiz(quiz.course, quiz.id);
    if (stored) {
      answers = stored.answers;
      saved = true;
    }
  });

  function blankAnswers(): Record<string, Answer> {
    const next: Record<string, Answer> = {};
    for (const question of quiz.questions) {
      next[question.id] = emptyAnswer(question);
    }
    return next;
  }

  function start() {
    answers = blankAnswers();
    checked = {};
    index = 0;
    result = null;
    phase = 'run';
  }

  function resume() {
    result = gradeQuiz(quiz, answers);
    phase = 'results';
  }

  function persist() {
    const graded = gradeQuiz(quiz, answers);
    writeQuiz({
      course: quiz.course,
      quizId: quiz.id,
      lesson: quiz.lesson,
      answers: $state.snapshot(answers) as Record<string, Answer>,
      awarded: graded.awarded,
      max: graded.max,
      pending: graded.pending,
      completedAt: new Date().toISOString(),
    });
    saved = true;
  }

  function check() {
    if (!current) return;
    checked[current.id] = true;
  }

  function next() {
    if (index < total - 1) {
      index += 1;
    } else {
      finish();
    }
  }

  function previous() {
    if (index > 0) index -= 1;
  }

  function finish() {
    result = gradeQuiz(quiz, answers);
    phase = 'results';
    persist();
  }

  function retry() {
    start();
  }

  function isAnswered(question: Question): boolean {
    const answer = answers[question.id];
    if (!answer) return false;
    switch (answer.type) {
      case 'multiple-choice':
        return answer.selected.length > 0;
      case 'true-false':
        return answer.value !== null;
      case 'fill-blank':
        return answer.values.some((value) => value.trim().length > 0);
      default:
        return answer.text.trim().length > 0;
    }
  }

  function selectOption(question: Question, option: number) {
    const answer = answers[question.id];
    if (answer?.type !== 'multiple-choice') return;
    const multi = (question.answers?.length ?? 0) > 1;
    if (multi) {
      answer.selected = answer.selected.includes(option)
        ? answer.selected.filter((value) => value !== option)
        : [...answer.selected, option];
    } else {
      answer.selected = [option];
    }
  }

  function optionSelected(question: Question, option: number): boolean {
    const answer = answers[question.id];
    return answer?.type === 'multiple-choice' && answer.selected.includes(option);
  }

  function setBoolean(question: Question, value: boolean) {
    const answer = answers[question.id];
    if (answer?.type === 'true-false') answer.value = value;
  }

  function booleanValue(question: Question): boolean | null {
    const answer = answers[question.id];
    return answer?.type === 'true-false' ? answer.value : null;
  }

  function blankValue(question: Question, blank: number): string {
    const answer = answers[question.id];
    return answer?.type === 'fill-blank' ? (answer.values[blank] ?? '') : '';
  }

  function setBlank(question: Question, blank: number, value: string) {
    const answer = answers[question.id];
    if (answer?.type === 'fill-blank') answer.values[blank] = value;
  }

  function textValue(question: Question): string {
    const answer = answers[question.id];
    return answer && 'text' in answer ? answer.text : '';
  }

  function setText(question: Question, value: string) {
    const answer = answers[question.id];
    if (answer && 'text' in answer) answer.text = value;
  }

  function rubricTicked(question: Question, item: number): boolean {
    const answer = answers[question.id];
    return answer && 'rubric' in answer ? !!answer.rubric[item] : false;
  }

  function toggleRubric(question: Question, item: number) {
    const answer = answers[question.id];
    if (answer && 'rubric' in answer) answer.rubric[item] = !answer.rubric[item];
  }

  function reviewPrompt(question: Question): string {
    return question.type === 'fill-blank'
      ? question.prompt.replace(/\{\{\d+\}\}/g, '_____')
      : question.prompt;
  }

  function promptParts(prompt: string): Array<{ text?: string; blank?: number }> {
    const parts: Array<{ text?: string; blank?: number }> = [];
    const pattern = /\{\{(\d+)\}\}/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(prompt)) !== null) {
      if (match.index > last) parts.push({ text: prompt.slice(last, match.index) });
      parts.push({ blank: Number(match[1]) - 1 });
      last = match.index + match[0].length;
    }
    if (last < prompt.length) parts.push({ text: prompt.slice(last) });
    return parts;
  }

  function answerText(question: Question): string {
    const answer = answers[question.id];
    if (!answer) return 'Not answered';
    switch (answer.type) {
      case 'multiple-choice':
        return answer.selected.length === 0
          ? 'Not answered'
          : answer.selected.map((value) => question.options?.[value] ?? `#${value}`).join('; ');
      case 'true-false':
        return answer.value === null ? 'Not answered' : answer.value ? 'True' : 'False';
      case 'fill-blank':
        return answer.values.some((value) => value.trim())
          ? answer.values.map((value) => value || '—').join(' · ')
          : 'Not answered';
      default:
        return answer.text.trim() || 'Not answered';
    }
  }

  function correctText(question: Question): string {
    switch (question.type) {
      case 'multiple-choice':
        return (question.answers ?? [])
          .map((value) => question.options?.[value] ?? `#${value}`)
          .join('; ');
      case 'true-false':
        return question.answer ? 'True' : 'False';
      case 'fill-blank':
        return (question.blanks ?? []).map((blank) => blank.accept[0] ?? '').join(' · ');
      case 'short-answer':
        return (question.accept ?? []).join(' / ');
      default:
        return question.model ?? '';
    }
  }

  function statusLabel(status: QuestionResult['status']): string {
    switch (status) {
      case 'correct':
        return 'Correct';
      case 'partial':
        return 'Partly correct';
      case 'incorrect':
        return 'Not yet';
      case 'self':
        return 'Self-assessed';
      case 'pending':
        return 'Awaiting review';
      default:
        return 'Not answered';
    }
  }

  function statusClass(status: QuestionResult['status']): string {
    return `status status-${status}`;
  }
</script>

<section class="quiz" aria-live="polite">
  {#if phase === 'intro'}
    <div class="quiz-intro">
      <p class="eyebrow">Practice</p>
      <h2>{quiz.title}</h2>
      <p class="quiz-meta">
        {total} question{total === 1 ? '' : 's'} · {quiz.mode === 'exam' ? 'Exam mode' : 'Practice mode'}
      </p>
      <p>
        {quiz.mode === 'exam'
          ? 'Answers are scored at the end, and explanations appear in the review.'
          : 'Check each answer as you go. Every question includes an explanation.'}
      </p>
      <div class="quiz-actions">
        <button class="primary" onclick={start}>{saved ? 'Start over' : 'Start quiz'}</button>
        {#if saved}
          <button class="secondary" onclick={resume}>Review last attempt</button>
        {/if}
      </div>
    </div>
  {:else if phase === 'run' && current}
    <div class="quiz-progress" aria-hidden="true">
      <div class="quiz-progress-fill" style={`width: ${((index + 1) / total) * 100}%`}></div>
    </div>
    <p class="quiz-counter">Question {index + 1} of {total}</p>

    <article class="question">
      {#if current.type !== 'fill-blank'}
        <h2 class="question-prompt">{current.prompt}</h2>
      {/if}

      {#if current.type === 'multiple-choice'}
        <ul class="options">
          {#each current.options ?? [] as option, optionIndex}
            <li>
              <label class:selected={optionSelected(current, optionIndex)} class="option">
                <input
                  type={multiAnswer ? 'checkbox' : 'radio'}
                  name={current.id}
                  checked={optionSelected(current, optionIndex)}
                  onchange={() => selectOption(current, optionIndex)}
                />
                <span>{option}</span>
              </label>
            </li>
          {/each}
        </ul>
        {#if multiAnswer}
          <p class="hint">Select every answer that applies.</p>
        {/if}
      {:else if current.type === 'true-false'}
        <div class="boolean">
          <button
            class:selected={booleanValue(current) === true}
            onclick={() => setBoolean(current, true)}>True</button
          >
          <button
            class:selected={booleanValue(current) === false}
            onclick={() => setBoolean(current, false)}>False</button
          >
        </div>
      {:else if current.type === 'fill-blank'}
        <p class="fill-blank question-prompt">
          {#each promptParts(current.prompt) as part}
            {#if part.text !== undefined}
              <span>{part.text}</span>
            {:else if part.blank !== undefined}
              <input
                class="blank"
                type="text"
                aria-label={`Blank ${part.blank + 1}`}
                value={blankValue(current, part.blank)}
                oninput={(event) => setBlank(current, part.blank ?? 0, event.currentTarget.value)}
              />
            {/if}
          {/each}
        </p>
      {:else if current.type === 'short-answer'}
        <input
          class="text-input"
          type="text"
          placeholder="Type your answer"
          value={textValue(current)}
          oninput={(event) => setText(current, event.currentTarget.value)}
        />
      {:else}
        <textarea
          class="essay"
          rows="6"
          placeholder="Write your answer"
          value={textValue(current)}
          oninput={(event) => setText(current, event.currentTarget.value)}
        ></textarea>
        <p class="hint">
          {wordCount(textValue(current))} word{wordCount(textValue(current)) === 1 ? '' : 's'}
          {#if current.minWords}· {current.minWords} recommended{/if}
        </p>
      {/if}

      {#if isChecked && feedback}
        <div class={statusClass(feedback.status)}>
          <p class="status-title">
            {statusLabel(feedback.status)}
            {#if feedback.status !== 'pending' && feedback.status !== 'blank'}
              <span class="points">{feedback.awarded.toFixed(1)} / {feedback.max}</span>
            {/if}
          </p>
          {#if current.explanation}
            <p>{current.explanation}</p>
          {/if}
          {#if isEssay}
            <div class="model">
              <p class="model-title">Model answer</p>
              <p>{current.model}</p>
            </div>
            {#if current.rubric && current.rubric.length > 0}
              <div class="rubric">
                <p class="model-title">
                  {current.grading === 'self' ? 'Tick what your answer covered' : 'Your answer should'}
                </p>
                {#each current.rubric as item, itemIndex}
                  <label class="rubric-item">
                    <input
                      type="checkbox"
                      checked={rubricTicked(current, itemIndex)}
                      disabled={current.grading !== 'self'}
                      onchange={() => toggleRubric(current, itemIndex)}
                    />
                    <span>{item}</span>
                  </label>
                {/each}
              </div>
            {/if}
          {/if}
        </div>
      {/if}
    </article>

    <div class="quiz-actions">
      <button class="secondary" onclick={previous} disabled={index === 0}>Previous</button>
      {#if quiz.mode === 'practice' && !isChecked}
        <button class="primary" onclick={check} disabled={!answered}>Check answer</button>
        <button class="ghost" onclick={next}>Skip</button>
      {:else}
        <button class="primary" onclick={next}>
          {index === total - 1 ? 'See results' : 'Next question'}
        </button>
      {/if}
    </div>
  {:else if phase === 'results' && result}
    <div class="quiz-results">
      <p class="eyebrow">Result</p>
      <h2>{percent}%</h2>
      <p class="quiz-meta">
        {result.awarded.toFixed(1)} of {result.max} points · {result.completed} of {result.total}
        answered
      </p>
      {#if result.pending.length > 0}
        <p class="pending">
          {result.pending.length} response{result.pending.length === 1 ? '' : 's'} awaiting
          review. They are saved on this device.
        </p>
      {/if}
      <div class="quiz-actions">
        <button class="primary" onclick={retry}>Try again</button>
      </div>

      <ol class="review">
        {#each quiz.questions as question, questionIndex}
          {@const item = result.results[questionIndex]}
          <li class="review-item">
            <p class="review-prompt">{reviewPrompt(question)}</p>
            <p class={statusClass(item.status)}>
              {statusLabel(item.status)}
              {#if item.status !== 'pending' && item.status !== 'blank'}
                <span class="points">{item.awarded.toFixed(1)} / {item.max}</span>
              {/if}
            </p>
            <p class="review-line"><strong>Your answer:</strong> {answerText(question)}</p>
            {#if question.type !== 'short-essay' && question.type !== 'essay'}
              <p class="review-line"><strong>Answer:</strong> {correctText(question)}</p>
            {:else}
              <p class="review-line"><strong>Model answer:</strong> {correctText(question)}</p>
            {/if}
            {#if question.explanation}
              <p class="review-explanation">{question.explanation}</p>
            {/if}
          </li>
        {/each}
      </ol>
    </div>
  {/if}
</section>

<style>
  .quiz {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .eyebrow {
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-size: 0.75rem;
    color: var(--muted, #6b7280);
  }

  .quiz h2 {
    margin: 0;
  }

  .quiz-intro,
  .quiz-results {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .quiz-meta,
  .hint,
  .quiz-counter {
    margin: 0;
    color: var(--muted, #6b7280);
    font-size: 0.9rem;
  }

  .quiz-progress {
    height: 6px;
    border-radius: 999px;
    background: var(--track, #e5e7eb);
    overflow: hidden;
  }

  .quiz-progress-fill {
    height: 100%;
    background: var(--accent, #2563eb);
    transition: width 160ms ease;
  }

  .question {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .question-prompt {
    font-size: 1.25rem;
    line-height: 1.4;
  }

  .options,
  .review {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .option {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    padding: 0.7rem 0.9rem;
    border: 1px solid var(--border, #d1d5db);
    border-radius: 0.6rem;
    cursor: pointer;
  }

  .option.selected {
    border-color: var(--accent, #2563eb);
    background: color-mix(in srgb, var(--accent, #2563eb) 8%, transparent);
  }

  .boolean {
    display: flex;
    gap: 0.75rem;
  }

  .boolean button {
    flex: 1;
    padding: 0.8rem;
    border: 1px solid var(--border, #d1d5db);
    border-radius: 0.6rem;
    background: transparent;
    cursor: pointer;
    font: inherit;
  }

  .boolean button.selected {
    border-color: var(--accent, #2563eb);
    background: color-mix(in srgb, var(--accent, #2563eb) 10%, transparent);
    font-weight: 600;
  }

  .fill-blank {
    line-height: 2.2;
  }

  .blank {
    width: 9rem;
    padding: 0.3rem 0.5rem;
    border: 1px solid var(--border, #d1d5db);
    border-radius: 0.4rem;
    font: inherit;
  }

  .text-input,
  .essay {
    width: 100%;
    padding: 0.7rem;
    border: 1px solid var(--border, #d1d5db);
    border-radius: 0.6rem;
    font: inherit;
    resize: vertical;
  }

  .status {
    padding: 0.8rem 1rem;
    border-radius: 0.6rem;
    border: 1px solid var(--border, #d1d5db);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .status-correct {
    border-color: #16a34a;
    background: color-mix(in srgb, #16a34a 8%, transparent);
  }

  .status-incorrect {
    border-color: #dc2626;
    background: color-mix(in srgb, #dc2626 8%, transparent);
  }

  .status-partial,
  .status-self {
    border-color: #d97706;
    background: color-mix(in srgb, #d97706 8%, transparent);
  }

  .status-pending {
    border-color: #6366f1;
    background: color-mix(in srgb, #6366f1 8%, transparent);
  }

  .status-title {
    margin: 0;
    font-weight: 600;
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }

  .status p {
    margin: 0;
  }

  .points {
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .model {
    padding-top: 0.5rem;
    border-top: 1px dashed var(--border, #d1d5db);
  }

  .model-title {
    margin: 0 0 0.25rem;
    font-weight: 600;
  }

  .rubric {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .rubric-item {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
  }

  .quiz-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
  }

  .quiz-actions button {
    padding: 0.6rem 1.1rem;
    border-radius: 0.6rem;
    font: inherit;
    cursor: pointer;
    border: 1px solid transparent;
  }

  .quiz-actions button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .primary {
    background: var(--accent, #2563eb);
    color: #fff;
  }

  .secondary {
    background: transparent;
    border-color: var(--border, #d1d5db);
  }

  .ghost {
    background: transparent;
    color: var(--muted, #6b7280);
  }

  .pending {
    margin: 0;
    padding: 0.6rem 0.8rem;
    border-radius: 0.5rem;
    background: color-mix(in srgb, #6366f1 10%, transparent);
  }

  .review-item {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--border, #e5e7eb);
    border-radius: 0.6rem;
  }

  .review-prompt {
    margin: 0;
    font-weight: 600;
  }

  .review-line {
    margin: 0;
    font-size: 0.95rem;
  }

  .review-explanation {
    margin: 0;
    font-size: 0.9rem;
    color: var(--muted, #6b7280);
  }

  .review .status {
    align-self: flex-start;
    padding: 0.15rem 0.5rem;
    font-size: 0.8rem;
  }

  .review .status .points {
    margin-left: 0.5rem;
  }
</style>
