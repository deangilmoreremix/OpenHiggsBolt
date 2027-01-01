'use client'

import { useEffect, useRef, type FocusEvent } from 'react'
import { Button } from 'antd'
import { CheckOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons'
import type { AssistantInputRequest } from '~/types/assistant-api'
import type { AssistantSessionStore } from '~/utils/assistant/assistantSessionStore'
import { useAssistantQuestionDrafts } from '~/hooks/assistant/useAssistantQuestionDrafts'
import { assistantAnswerComplete, assistantAnswerRequestsPause, assistantAnswerValue, assistantQuestionEditable, emptyAssistantAnswer, toggleAssistantOption } from '~/utils/assistant/assistantQuestions'

export function AssistantQuestionDeck({ input, store, busy, conversational = false, presentation, waitForAutosaveOnSubmit = false }: { input: AssistantInputRequest; store: AssistantSessionStore; busy: boolean; conversational?: boolean; presentation?: 'canvas'; waitForAutosaveOnSubmit?: boolean }) {
  const canvas = presentation === 'canvas'
  const ui = (part: string) => canvas ? `canvas-question-${part}` : `assistant-question-${part}`
  const revealAnswer = canvas ? (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined
  const draft = useAssistantQuestionDrafts(input, store)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const index = Math.max(0, input.questions.findIndex((question) => question.id === draft.cursor))
  const question = input.questions[index]
  const answer = question ? draft.answers[question.id] || emptyAssistantAnswer(question.id) : null
  const requestsPause = Boolean(canvas && question && answer && assistantAnswerRequestsPause(question, answer))
  const editable = draft.writable && assistantQuestionEditable(input) && !busy && !draft.acting && !draft.suspendPending
  const retryingPause = requestsPause && draft.suspendPending
  const pauseBlocked = retryingPause
    ? busy || draft.acting || draft.saving || !!draft.conflicts.length || !draft.writable || !draft.suspendRetryReady
    : !editable || draft.saving || !!draft.conflicts.length || !!store.getSnapshot().pendingCommand
  const requiredUnanswered = input.questions.filter((item) => item.required && !assistantAnswerComplete(item, draft.answers[item.id] || emptyAssistantAnswer(item.id))).length
  const unanswered = input.questions.filter((item) => !assistantAnswerComplete(item, draft.answers[item.id] || emptyAssistantAnswer(item.id))).length

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true })
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [draft.cursor])
  if (!question || !answer) return <p role="status">Questions unavailable, please refresh the session.</p>

  const nextQuestionPending = input.questions.slice(index + 1).find((item) => !assistantAnswerComplete(item, draft.answers[item.id] || emptyAssistantAnswer(item.id)))
    || input.questions.find((item) => item.id !== question.id && item.required && !assistantAnswerComplete(item, draft.answers[item.id] || emptyAssistantAnswer(item.id)))
  const continueAnswer = () => {
    if (nextQuestionPending) void draft.move(nextQuestionPending.id)
    else void draft.submit()
  }
  if (conversational) return <section data-canvas-question-id={canvas ? question.id : undefined} className={ui('deck')} aria-label="Answer creative questions" aria-busy={draft.acting || draft.saving}>
    <div className={ui('heading')}>
      {canvas ? <span className="canvas-question-eyebrow">{question.kind === 'multi' ? 'Multiple choices allowed' : question.required ? 'Add creative detail' : 'Optional creative detail'}</span> : <h3 ref={titleRef} tabIndex={-1}>{question.title}</h3>}
      {input.questions.length > 1 ? <nav className={ui('navigation')} aria-label="Question navigation">
        <Button type="text" aria-label="Previous question" icon={<LeftOutlined />} disabled={busy || index === 0 || draft.acting || draft.saving || draft.suspendPending} onClick={() => void draft.move(input.questions[index - 1].id)} />
        <span>{index + 1}/{input.questions.length}</span>
        <Button type="text" aria-label="Next question" icon={<RightOutlined />} disabled={busy || index === input.questions.length - 1 || draft.acting || draft.saving || draft.suspendPending} onClick={() => void draft.move(input.questions[index + 1].id)} />
      </nav> : null}
    </div>
    {canvas ? <h3 ref={titleRef} tabIndex={-1}>{question.title}</h3> : null}
    <div ref={bodyRef} className={ui('body')} tabIndex={0} aria-label="Options and notes">
    {question.description ? <p className={ui('description')}>{question.description}</p> : null}
    <fieldset disabled={!editable} className={ui('choices')}>
      <legend className="sr-only">{question.title}{question.required ? ' (required)' : ''}</legend>
      {question.options?.map((option, optionIndex) => <label key={option.id} className={`${ui('option')}${answer.selectedOptionIds.includes(option.id) ? ' is-selected' : ''}`}>
        <input type={question.kind === 'multi' ? 'checkbox' : 'radio'} className={canvas ? 'canvas-question-input' : 'assistant-option-input'} name={`assistant-${input.requestId}-${question.id}`} checked={answer.selectedOptionIds.includes(option.id)} onChange={() => draft.edit(toggleAssistantOption(question, answer, option.id))} />
        <span className={canvas ? 'canvas-question-number' : 'assistant-option-number'} aria-hidden>{canvas && answer.selectedOptionIds.includes(option.id) ? <CheckOutlined /> : optionIndex + 1}</span>
        <span className={canvas ? 'canvas-question-copy' : 'assistant-option-copy'}>{option.label}{option.description ? <small>{option.description}</small> : null}</span>
      </label>)}
      {question.allowFreeText || ['text', 'textarea', 'number'].includes(question.kind) ? <label className={ui('free-text')}>
        <span>{question.options?.length ? 'Other, please type' : 'Your answer'}</span>
        {question.kind === 'number' ? <input onFocus={revealAnswer} type="number" min={question.min} max={question.max} value={answer.freeText} className={canvas ? `canvas-question-answer${question.options?.length ? ' is-supplement' : ''}` : 'assistant-field'} onChange={(event) => draft.edit(assistantAnswerValue(question, answer, { freeText: event.target.value }))} />
          : <textarea onFocus={revealAnswer} placeholder={canvas ? "Write your thoughts…" : undefined} rows={canvas ? question.options?.length ? 1 : 3 : 2} maxLength={question.maxLength} value={answer.freeText} className={canvas ? `canvas-question-answer${question.options?.length ? ' is-supplement' : ''}` : 'assistant-field'} onChange={(event) => draft.edit(assistantAnswerValue(question, answer, { freeText: event.target.value }))} />}
      </label> : null}
    </fieldset>
    {draft.conflicts.includes(question.id) ? <div className={ui('conflict')} role="alert">
      <p>This question was updated in another page; choose which answer to keep.</p>
      <p>Saved: {draft.serverAnswers[question.id]?.freeText || question.options?.filter((option) => draft.serverAnswers[question.id]?.selectedOptionIds.includes(option.id)).map((option) => option.label).join(', ') || 'Not answered'}</p>
      <div><Button size="small" onClick={() => draft.resolveConflict(question.id, false)}>Use saved answer</Button><Button size="small" onClick={() => draft.resolveConflict(question.id, true)}>Keep current answer</Button></div>
    </div> : null}
    {draft.error ? <p className="assistant-inline-error" role="alert">{draft.error}</p> : null}
    </div>
    <div className={ui('footer')}>
      <span className={ui('sync')} role="status">{draft.saving ? <span className={canvas ? 'canvas-assistant-status-shimmer' : undefined}>Saving…</span> : draft.suspendPending ? 'Pause pending sync' : canvas ? question.kind === 'multi' ? 'Multi-select' : 'Answers save automatically' : ''}</span>
      {input.status === 'SUSPENDED' ? <Button disabled={busy || !store.getSnapshot().snapshot?.activeRun?.allowedActions.includes('RESUME')} onClick={() => void store.control('resume')}>Continue answering</Button> : assistantQuestionEditable(input) ? <>
        {!requestsPause ? <Button type="text" disabled={busy || draft.saving || draft.acting || !draft.writable || !draft.suspendPending && !!draft.conflicts.length} onClick={() => { if (draft.suspendPending || question.required) void draft.suspend(); else { draft.edit(assistantAnswerValue(question, answer, { selectedOptionIds: [], freeText: '' })); continueAnswer() } }}>{draft.suspendPending ? 'Retry pause' : question.required ? 'Skip for now' : 'Ignore'}</Button> : null}
        <Button type="primary" loading={waitForAutosaveOnSubmit && draft.acting} aria-busy={waitForAutosaveOnSubmit ? draft.acting : undefined} disabled={requestsPause ? pauseBlocked : !editable || (!waitForAutosaveOnSubmit && draft.saving) || !!draft.conflicts.length || question.required && !assistantAnswerComplete(question, answer)} onClick={requestsPause ? () => void (retryingPause ? draft.retrySuspend() : draft.suspend()) : continueAnswer}>{retryingPause ? 'Verify and retry pause' : requestsPause ? 'Pause and keep progress' : nextQuestionPending ? 'Next question' : 'Submit'}</Button>
      </> : <span>{['SUBMITTED', 'CONSUMED'].includes(input.status) ? 'Answered' : 'Question updated'}</span>}
    </div>
  </section>

  return (
    <section className="assistant-card flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--studio-ui-border,rgba(255,255,255,0.15))] bg-[var(--studio-ui-surface,rgba(255,255,255,0.05))] p-4" aria-label="Add creative information">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">
        <span>Asking · {input.questions.length - unanswered}  done · {unanswered}  to complete</span>
        <span role="status">{draft.suspendPending ? 'Pause pending sync' : draft.saving ? 'Saving…' : draft.conflicts.length ? 'Answer conflict' : draft.dirtyCount ? 'Pending sync' : 'Saved'}</span>
      </div>
      <div className="assistant-question-heading">
        <h3 ref={titleRef} tabIndex={-1} className="m-0 text-sm font-medium leading-6 outline-none">{question.title}{question.required ? ' *' : ''}</h3>
        <nav className="assistant-question-navigation" aria-label="Question navigation">
          <Button type="text" aria-label="Previous question" icon={<LeftOutlined />} disabled={busy || index === 0 || draft.acting || draft.saving || draft.suspendPending} onClick={() => void draft.move(input.questions[index - 1].id)} />
          <span>{index + 1}/{input.questions.length}</span>
          <Button type="text" aria-label="Next question" icon={<RightOutlined />} disabled={busy || index === input.questions.length - 1 || draft.acting || draft.saving || draft.suspendPending} onClick={() => void draft.move(input.questions[index + 1].id)} />
        </nav>
      </div>
      {input.questions.length > 1 ? <nav className="assistant-question-progress" aria-label="Question progress">{input.questions.map((item, itemIndex) => {
        const complete = assistantAnswerComplete(item, draft.answers[item.id] || emptyAssistantAnswer(item.id))
        return <Button key={item.id} size="small" type={item.id === question.id ? 'primary' : 'text'} aria-current={item.id === question.id ? 'step' : undefined} aria-label={`Question ${itemIndex + 1}, ${complete ? 'done' : 'incomplete'}`} disabled={busy || draft.acting || draft.saving || draft.suspendPending} onClick={() => void draft.move(item.id)}>{itemIndex + 1} · {complete ? 'Done' : 'Incomplete'}</Button>
      })}</nav> : null}
      {requiredUnanswered > 0 ? <p className="m-0 text-xs">Of these,  {requiredUnanswered}  required questions are unanswered; partial drafts can be saved.</p> : null}
      {(answer.selectedOptionIds.length > 0 || !!answer.freeText.trim()) && !assistantAnswerComplete(question, answer) ? <p role="status" className="m-0 text-xs">This question is partly filled; you can keep saving the draft.</p> : null}
      {question.description ? <p className="m-0 text-xs leading-5 text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">{question.description}</p> : null}
      <fieldset disabled={!editable} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="sr-only">{question.title}</legend>
        {question.options?.map((option, optionIndex) => (
          <label key={option.id} className="assistant-question-option flex min-h-10 cursor-pointer items-start gap-2 rounded-lg border border-[var(--studio-ui-border,rgba(255,255,255,0.15))] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--home-cyan)]">
            <span className="assistant-option-number" aria-hidden>{optionIndex + 1}</span><input type={question.kind === 'multi' ? 'checkbox' : 'radio'} className="assistant-option-input mt-1 shrink-0"
              name={`assistant-${input.requestId}-${question.id}`} checked={answer.selectedOptionIds.includes(option.id)}
              onChange={() => draft.edit(toggleAssistantOption(question, answer, option.id))} />
            <span className="min-w-0 break-words text-sm leading-5">{option.label}{option.description ? <small className="assistant-option-description mt-1 block text-xs text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">{option.description}</small> : null}</span>
          </label>
        ))}
        {question.allowFreeText || question.kind === 'text' || question.kind === 'textarea' || question.kind === 'number' ? (
          <label className="flex min-w-0 flex-col gap-1 text-xs text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">
            {question.options?.length ? 'Free-form note' : 'Your answer'}
            {question.kind === 'number' ? (
              <input type="number" value={answer.freeText} min={question.min} max={question.max}
                onChange={(event) => draft.edit(assistantAnswerValue(question, answer, { freeText: event.target.value }))}
                className="assistant-field min-h-10 w-full min-w-0 rounded-lg border border-[var(--studio-ui-border,rgba(255,255,255,0.2))] bg-transparent px-3 text-sm text-[var(--studio-ui-text,#fff)] focus:outline-none focus:ring-2 focus:ring-[var(--home-cyan)]" />
            ) : (
              <textarea rows={3} value={answer.freeText} maxLength={question.maxLength}
                onChange={(event) => draft.edit(assistantAnswerValue(question, answer, { freeText: event.target.value }))}
                className="assistant-field w-full min-w-0 resize-y rounded-lg border border-[var(--studio-ui-border,rgba(255,255,255,0.2))] bg-transparent px-3 py-2 text-sm leading-6 text-[var(--studio-ui-text,#fff)] focus:outline-none focus:ring-2 focus:ring-[var(--home-cyan)]" />
            )}
          </label>
        ) : null}
      </fieldset>
      {editable && (answer.freeText || answer.selectedOptionIds.length) ? <Button size="small" className="self-start" onClick={() => draft.edit(assistantAnswerValue(question, answer, { selectedOptionIds: [], freeText: '' }))}>Clear question</Button> : null}
      {draft.conflicts.includes(question.id) ? (
        <div className="assistant-card assistant-card-compact flex flex-col gap-2 rounded-lg border border-amber-300/40 p-3 text-xs" role="alert">
          <span>This answer was updated elsewhere. Local content is kept; choose which one to use.</span>
          <p className="m-0 whitespace-pre-wrap break-words">Server answer: {draft.serverAnswers[question.id]?.freeText || question.options?.filter((option) => draft.serverAnswers[question.id]?.selectedOptionIds.includes(option.id)).map((option) => option.label).join(', ') || 'Unanswered'}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="small" onClick={() => draft.resolveConflict(question.id, false)}>Use server answer</Button>
            <Button size="small" onClick={() => draft.resolveConflict(question.id, true)}>Keep local and save again</Button>
          </div>
        </div>
      ) : null}
      {draft.error ? <p className="m-0 text-xs leading-5 text-[var(--studio-danger,#fde68a)]" role="alert">{draft.error}</p> : null}
      {input.status === 'SUSPENDED' ? (
        <Button disabled={busy || !store.getSnapshot().snapshot?.activeRun?.allowedActions.includes('RESUME')} onClick={() => void store.control('resume')}>Continue answering</Button>
      ) : assistantQuestionEditable(input) ? (
        <div className="assistant-card-actions flex flex-wrap gap-2 border-t border-[var(--studio-ui-border,rgba(255,255,255,0.1))] pt-3">
          {!requestsPause ? <Button disabled={busy || draft.saving || draft.acting} onClick={() => void draft.suspend()}>{draft.suspendPending ? 'Retry pause' : 'Cancel questions'}</Button> : null}
          <Button disabled={!editable || draft.saving || !draft.dirtyCount} onClick={() => void draft.flush()}>Save draft</Button>
          <Button type="primary" loading={waitForAutosaveOnSubmit && draft.acting} aria-busy={waitForAutosaveOnSubmit ? draft.acting : undefined} disabled={requestsPause ? pauseBlocked : !editable || (!waitForAutosaveOnSubmit && draft.saving) || !!draft.conflicts.length || question.required && !assistantAnswerComplete(question, answer)} onClick={() => {
            if (requestsPause) { void (retryingPause ? draft.retrySuspend() : draft.suspend()); return }
            const nextQuestion = input.questions.slice(index + 1).find((item) => !assistantAnswerComplete(item, draft.answers[item.id] || emptyAssistantAnswer(item.id)))
            if (nextQuestion) void draft.move(nextQuestion.id)
            else if (requiredUnanswered > 0) {
              const remainingQuestion = input.questions.find((item) => item.required && !assistantAnswerComplete(item, draft.answers[item.id] || emptyAssistantAnswer(item.id)))
              if (remainingQuestion) void draft.move(remainingQuestion.id)
            } else void draft.submit()
          }}>{retryingPause ? 'Verify and retry pause' : requestsPause ? 'Pause and keep progress' : requiredUnanswered > (question.required ? 1 : 0) || index < input.questions.length - 1 ? 'Continue' : 'Submit answers'}</Button>
        </div>
      ) : <p className="m-0 text-xs text-[var(--studio-ui-muted,rgba(255,255,255,0.7))]">{input.status === 'SUBMITTED' || input.status === 'CONSUMED' ? 'Answers submitted' : 'This question is no longer valid; see the latest one'}</p>}
    </section>
  )
}
