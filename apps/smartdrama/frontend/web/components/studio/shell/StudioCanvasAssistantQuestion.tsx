'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeftOutlined, ArrowRightOutlined, CheckOutlined } from '@ant-design/icons'
import type { AssistantInputRequest } from '@/types/assistant-api'
import type { AssistantSessionStore } from '@/utils/assistant/assistantSessionStore'
import { useAssistantQuestionDrafts } from '@/hooks/assistant/useAssistantQuestionDrafts'
import { assistantAnswerComplete, assistantAnswerRequestsPause, assistantAnswerValue, assistantQuestionEditable, emptyAssistantAnswer, toggleAssistantOption } from '@/utils/assistant/assistantQuestions'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioCanvasAssistantAction, StudioCanvasAssistantTurn } from './StudioCanvasAssistantTurn'

/** 对话只呈现当前问题；草稿、冲突、暂停和完整提交仍由统一会话控制器负责。 */
export function StudioCanvasAssistantQuestion({ input, store, busy }: { input: AssistantInputRequest; store: AssistantSessionStore; busy: boolean }) {
  const draft = useAssistantQuestionDrafts(input, store)
  const heading = useRef<HTMLHeadingElement>(null)
  const [expandedQuestion, setExpandedQuestion] = useState('')
  const index = Math.max(0, input.questions.findIndex(item => item.id === draft.cursor))
  const question = input.questions[index]
  const answer = question ? draft.answers[question.id] || emptyAssistantAnswer(question.id) : null
  const requestsPause = Boolean(question && answer && assistantAnswerRequestsPause(question, answer))
  const editable = draft.writable && assistantQuestionEditable(input) && !busy && !draft.acting && !draft.suspendPending
  const retryingPause = requestsPause && draft.suspendPending
  const pauseBlocked = retryingPause
    ? busy || draft.acting || draft.saving || !!draft.conflicts.length || !draft.writable || !draft.suspendRetryReady
    : !editable || draft.saving || !!draft.conflicts.length || !!store.getSnapshot().pendingCommand
  const suspended = input.status === 'SUSPENDED'
  const complete = (id: string) => {
    const item = input.questions.find(row => row.id === id)!
    return assistantAnswerComplete(item, draft.answers[id] || emptyAssistantAnswer(id))
  }
  const remaining = input.questions.find(item => item.required && !complete(item.id))
  const next = input.questions.slice(index + 1).find(item => !complete(item.id))
  const blocked = requestsPause ? pauseBlocked : !editable || draft.saving || !!draft.conflicts.length || !!(question?.required && answer && !assistantAnswerComplete(question, answer))
  const reason = draft.conflicts.length ? 'Resolve the answer conflict first' : draft.saving ? 'Saving answer' : !editable ? 'This question can\'t be edited now' : blocked ? 'Complete the required items first' : undefined
  const advance = () => {
    if (blocked) return
    if (requestsPause) { void (retryingPause ? draft.retrySuspend() : draft.suspend()); return }
    if (next) void draft.move(next.id)
    else if (remaining) void draft.move(remaining.id)
    else void draft.submit()
  }
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [draft.cursor])
  if (!question || !answer) return <p role="status">Questions unavailable, please refresh the session.</p>
  const choice = Boolean(question.options?.length)
  const freeTextVisible = !choice || Boolean(answer.freeText) || expandedQuestion === question.id
  return <StudioCanvasAssistantTurn label="Add creative information" className="canvas-assistant-question">
    <div className="canvas-assistant-question__meta"><span>Settle a few creative details first</span><span>{index + 1} / {input.questions.length}</span></div>
    <div className="canvas-assistant-question__progress" aria-label={`Question ${index + 1} of ${input.questions.length}`}>{input.questions.map(item => <span key={item.id} className={item.id === question.id ? 'is-current' : complete(item.id) ? 'is-done' : ''} />)}</div>
    <h3 ref={heading} tabIndex={-1}>{question.title}</h3>
    {question.description ? <p className="canvas-assistant-muted">{question.description}</p> : null}
    <fieldset disabled={!editable} className="canvas-assistant-question__answers"><legend className="sr-only">{question.title}</legend>
      {question.options?.map((option, optionIndex) => <label key={option.id} className={`canvas-assistant-choice${answer.selectedOptionIds.includes(option.id) ? ' is-selected' : ''}`}>
        <input type={question.kind === 'multi' ? 'checkbox' : 'radio'} name={`canvas-${input.requestId}-${question.id}`} checked={answer.selectedOptionIds.includes(option.id)} onChange={() => draft.edit(toggleAssistantOption(question, answer, option.id))} />
        <span className="canvas-assistant-choice__key" aria-hidden>{answer.selectedOptionIds.includes(option.id) ? <CheckOutlined /> : String.fromCharCode(65 + optionIndex)}</span>
        <span className="canvas-assistant-choice__text">{option.label}{option.description ? <small>{option.description}</small> : null}</span>
      </label>)}
      {question.allowFreeText || ['text', 'textarea', 'number'].includes(question.kind) ? freeTextVisible ? <label className="canvas-assistant-answer-text"><span>{choice ? 'Add your thoughts' : 'Your answer'}{question.required && !choice ? ' · required' : ''}</span>
        {question.kind === 'number' ? <input type="number" value={answer.freeText} min={question.min} max={question.max} onChange={event => draft.edit(assistantAnswerValue(question, answer, { freeText: event.target.value }))} />
          : <textarea rows={3} value={answer.freeText} maxLength={question.maxLength} placeholder={choice ? 'Or describe it in your own words…' : 'Write your thoughts…'} onChange={event => draft.edit(assistantAnswerValue(question, answer, { freeText: event.target.value }))} />}
      </label> : <button type="button" className="canvas-assistant-text-link" onClick={() => setExpandedQuestion(question.id)}>Enter other ideas</button> : null}
    </fieldset>
    {draft.conflicts.includes(question.id) ? <div className="canvas-assistant-feedback" role="alert"><p>Answer updated elsewhere; local content kept.</p><p>Saved answer: {draft.serverAnswers[question.id]?.freeText || question.options?.filter(option => draft.serverAnswers[question.id]?.selectedOptionIds.includes(option.id)).map(option => option.label).join('、') || 'Unanswered'}</p><div className="canvas-assistant-actions"><StudioCanvasAssistantAction onClick={() => draft.resolveConflict(question.id, false)}>Use saved answer</StudioCanvasAssistantAction><StudioCanvasAssistantAction onClick={() => draft.resolveConflict(question.id, true)}>Keep my answer</StudioCanvasAssistantAction></div></div> : null}
    {draft.error ? <div className="canvas-assistant-feedback" role="alert"><p>{draft.error}</p><StudioCanvasAssistantAction disabled={!editable || draft.saving || !draft.dirtyCount} onClick={() => void draft.flush()}>Retry save</StudioCanvasAssistantAction></div> : null}
    <div className="canvas-assistant-question__footer">
      <div className="canvas-assistant-question__secondary">
        {index > 0 ? <StudioCanvasTooltip title="Previous question"><button type="button" aria-label="Previous question" className="canvas-assistant-back" disabled={busy || draft.acting || draft.saving || draft.suspendPending} onClick={() => void draft.move(input.questions[index - 1].id)}><ArrowLeftOutlined aria-hidden /></button></StudioCanvasTooltip> : null}
        <span role="status">{draft.suspendPending ? 'Pause pending sync' : draft.saving ? 'Saving…' : draft.dirtyCount ? 'Kept locally' : !draft.writable ? 'Restoring draft' : answer.revision > 0 ? 'Saved' : 'Auto saved after answering'}{question.kind === 'multi' ? ' · multiple' : !question.required ? ' · skippable' : ''}</span>
      </div>
      {suspended ? <StudioCanvasAssistantAction primary disabled={busy || !store.getSnapshot().snapshot?.activeRun?.allowedActions.includes('RESUME')} reason={busy ? 'Syncing session' : undefined} onClick={() => void store.control('resume')}>Continue answering <ArrowRightOutlined aria-hidden /></StudioCanvasAssistantAction>
        : <StudioCanvasAssistantAction primary disabled={blocked} reason={reason} onClick={advance}>{retryingPause ? 'Verify and retry pause' : requestsPause ? 'Pause and keep progress' : next || remaining && remaining.id !== question.id ? 'Next' : 'Submit answers'} {!requestsPause ? <ArrowRightOutlined aria-hidden /> : null}</StudioCanvasAssistantAction>}
    </div>
    {!suspended ? <details className="canvas-assistant-question__more"><summary>Change answer</summary><div className="canvas-assistant-actions"><StudioCanvasAssistantAction disabled={!editable} onClick={() => draft.edit(assistantAnswerValue(question, answer, { selectedOptionIds: [], freeText: '' }))}>Clear question</StudioCanvasAssistantAction>{!requestsPause ? <StudioCanvasAssistantAction disabled={busy || draft.saving || draft.acting} onClick={() => void draft.suspend()}>{draft.suspendPending ? 'Retry pause' : 'Answer later'}</StudioCanvasAssistantAction> : null}</div><nav aria-label="Question navigation">{input.questions.map((item, itemIndex) => <button type="button" key={item.id} aria-current={item.id === question.id ? 'step' : undefined} disabled={busy || draft.acting || draft.saving || draft.suspendPending} onClick={() => void draft.move(item.id)}>{itemIndex + 1}. {item.title}{complete(item.id) ? ' · done' : ''}</button>)}</nav></details> : null}
  </StudioCanvasAssistantTurn>
}
