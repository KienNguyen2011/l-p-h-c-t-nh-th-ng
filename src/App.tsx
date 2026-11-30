import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, Clock3, Heart, Pencil, RotateCcw, Sparkles, Trophy } from 'lucide-react'
import { siteConfig } from './config/site.config'
import { surveyQuestions, learningDifficultyOptions, validateQuestion, type SurveyQuestion } from './config/survey.config'
import { studyPlanOptions } from './config/study-plan.config'
import { scheduleOptions, undecidedScheduleLabel } from './config/schedule.config'
import { mathTopicGroups } from './config/math-topics.config'
import { getScoreFeedback } from './config/score-feedback.config'
import { clearSurvey, newSurvey, readCompleted, readDraft, readSubmitted, saveDraft, saveSubmitted } from './lib/storage'
import { getSurveySettings, submitSurvey, SurveyClosedError, DuplicateSurveyError } from './lib/survey-api'
import type { StudentSurvey } from './types'

const introCount = 3
const AdminApp = lazy(() => import('./AdminApp'))
const StudentApp = lazy(() => import('./StudentApp'))
const reviewStep = introCount + surveyQuestions.length
const completeStep = reviewStep + 1

function initialState() {
  const submitted = readSubmitted()
  if (submitted) return { survey: submitted, step: completeStep, returnToReview: false }
  const draft = readDraft()
  if (draft) return { ...draft, step: Math.min(draft.step, reviewStep) }
  // Giai đoạn 1 chỉ lưu trên thiết bị: mở lại ở bước xem lại để gửi thật.
  const legacyCompleted = readCompleted()
  if (legacyCompleted) return { survey: legacyCompleted, step: reviewStep, returnToReview: false }
  return { survey: newSurvey(), step: 0, returnToReview: false }
}

function toggleItem(items: string[], item: string) {
  return items.includes(item) ? items.filter((value) => value !== item) : [...items, item]
}

function ChoiceCard({ selected, onClick, children, className = '' }: { selected: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return <button type="button" aria-pressed={selected} onClick={onClick} className={`choice-card ${selected ? 'selected' : ''} ${className}`}>
    <span className="choice-content">{children}</span><span className="choice-check" aria-hidden="true">{selected && <Check size={17} strokeWidth={3} />}</span>
  </button>
}

function IntroPage({ step }: { step: number }) {
  if (step === 0) {
    const [before, after] = siteConfig.welcome.title.split(siteConfig.welcome.highlight)
    return <div className="hero-grid">
    <div className="hero-copy">
      <h1 className="display-title">{after === undefined ? siteConfig.welcome.title : <>{before}<span className="gradient-text">{siteConfig.welcome.highlight}</span>{after}</>}</h1>
      <p className="lead-copy">{siteConfig.welcome.body}</p>
    </div>
    <div className="hero-art" aria-hidden="true">
      <div className="art-orbit orbit-one">✦</div><div className="art-orbit orbit-two">π</div><div className="art-orbit orbit-three">x²</div>
      <div className="notebook"><div className="notebook-top"><span className="notebook-dots"><i /><i /><i /></span><span>TOÁN 9 · K12</span></div><div className="notebook-lines"><span>a² + b² = c²</span><span>√ 9 = 3</span><span>∞ <Heart size={22} fill="currentColor" /></span></div></div>
      <div className="floating-book"><BookOpen size={35} /></div><div className="floating-star">✳</div>
    </div>
  </div>
  }
  if (step === 1) return <div className="intro-content">
    <span className="eyebrow"><Sparkles size={15} />{siteConfig.purpose.eyebrow}</span>
    <h1 className="page-title">{siteConfig.purpose.title}</h1>
    <p className="intro-paragraph">{siteConfig.purpose.body}</p>
    <div className="section-kicker">SAU NÀY Ở ĐÂY SẼ CÓ</div>
    <div className="feature-grid">{siteConfig.purpose.futureFeatures.map((feature) => <div className="feature-card" key={feature.title}><div className="feature-emoji">{feature.emoji}</div><div><h2>{feature.title}</h2><p>{feature.description}</p></div></div>)}</div>
    <p className="small-note">Một chút nhìn trước về hành trình sắp tới ✨</p>
  </div>
  return <div className="intro-content teacher-layout">
    <span className="eyebrow"><Sparkles size={15} />{siteConfig.teacher.eyebrow}</span>
    <h1 className="page-title">{siteConfig.teacher.title}</h1>
    <div className="teacher-quote">{siteConfig.teacher.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
  </div>
}

function QuestionBody({ question, survey, update }: { question: SurveyQuestion; survey: StudentSurvey; update: (patch: Partial<StudentSurvey>) => void }) {
  switch (question.type) {
    case 'study-plan': return <div className="study-grid">{studyPlanOptions.map((option) => <ChoiceCard key={option.value} selected={survey.dailyStudyMinutes === option.value} onClick={() => update({ dailyStudyMinutes: option.value })} className="study-card"><span className="study-emoji">{option.emoji}</span><strong>{option.title}</strong><small>{option.description}</small></ChoiceCard>)}</div>
    case 'nickname': return <div className="field-wrap"><label className="sr-only" htmlFor="nickname">Nickname của em</label><input id="nickname" className="text-input nickname-input" type="text" autoComplete="nickname" maxLength={question.maxLength} placeholder={question.placeholder} value={survey.nickname} onChange={(event) => update({ nickname: event.target.value })} /></div>
    case 'score': {
      const feedback = survey.mathScore === null ? null : getScoreFeedback(survey.mathScore)
      return <div className="score-panel"><div className="score-display"><span className="score-number">{survey.mathScore === null ? '—' : survey.mathScore}</span><span className="score-denominator">/ 10</span></div><label htmlFor="math-score" className="sr-only">Điểm tự đánh giá môn Toán</label><input id="math-score" className="score-slider" type="range" min="0" max="10" step="0.5" value={survey.mathScore ?? 5} style={{ '--score-progress': `${(survey.mathScore ?? 5) * 10}%` } as CSSProperties} onChange={(event) => update({ mathScore: Number(event.target.value) })} onPointerUp={(event) => { if (survey.mathScore === null) update({ mathScore: Number(event.currentTarget.value) }) }} /><div className="slider-labels"><span>0 · Cần anh cíu</span><span>10 · Siêu tự tin</span></div><div className={`feedback-box ${feedback ? 'active' : ''}`}>{feedback ? <><span className="feedback-emoji">{feedback.emoji}</span><span>{feedback.text}</span></> : 'Kéo thanh điểm để anh biết em đang ở đâu nhé.'}</div></div>
    }
    case 'schedule': return <div><div className="selection-count"><CalendarDays size={18} /> {survey.scheduleUndecided ? 'Chưa sắp xếp được lịch' : `Đã chọn ${survey.availableDays.length} buổi`}</div><div className="schedule-grid">{scheduleOptions.map((slot) => <ChoiceCard key={slot.id} selected={survey.availableDays.includes(slot.id)} onClick={() => update({ availableDays: toggleItem(survey.availableDays, slot.id), scheduleUndecided: false })}><span className="slot-icon"><CalendarDays size={20} /></span><span className="slot-text"><strong>{slot.label}</strong><small><Clock3 size={15} />{slot.time}</small></span></ChoiceCard>)}</div><ChoiceCard selected={survey.scheduleUndecided} onClick={() => update({ scheduleUndecided: !survey.scheduleUndecided, availableDays: [] })} className="undecided-card"><span className="slot-icon">🗓️</span><strong>{undecidedScheduleLabel}</strong></ChoiceCard>{survey.scheduleUndecided && <div className="conditional-field"><label className="field-label" htmlFor="schedule-note">Thời gian nào hợp với em hơn?</label><textarea id="schedule-note" className="text-input" rows={3} maxLength={500} placeholder={question.placeholder} value={survey.scheduleNote} onChange={(event) => update({ scheduleNote: event.target.value })} /></div>}<p className="helper-text">Đây là thông tin khảo sát, chưa phải lịch học chính thức.</p></div>
    case 'topics': return <div className="topic-groups">{mathTopicGroups.map((group) => <section key={group.name} className="topic-group"><h2>{group.name}</h2><div className="chip-grid">{group.topics.map((topic) => <ChoiceCard key={topic} selected={survey.weakMathTopics.includes(topic)} onClick={() => update({ weakMathTopics: toggleItem(survey.weakMathTopics, topic), otherMathTopic: topic === 'Khác' && survey.weakMathTopics.includes('Khác') ? '' : survey.otherMathTopic })}>{topic}</ChoiceCard>)}</div></section>)}{survey.weakMathTopics.includes('Khác') && <div className="conditional-field"><label className="field-label" htmlFor="other-topic">Em muốn bổ sung phần nào?</label><input id="other-topic" className="text-input" maxLength={500} placeholder={question.placeholder} value={survey.otherMathTopic} onChange={(event) => update({ otherMathTopic: event.target.value })} /></div>}</div>
    case 'difficulties': return <div><div className="chip-grid difficulties-grid">{learningDifficultyOptions.map((item) => <ChoiceCard key={item} selected={survey.learningDifficulties.includes(item)} onClick={() => update({ learningDifficulties: toggleItem(survey.learningDifficulties, item), otherDifficulty: item === 'Khác' && survey.learningDifficulties.includes('Khác') ? '' : survey.otherDifficulty })}>{item}</ChoiceCard>)}</div>{survey.learningDifficulties.includes('Khác') && <div className="conditional-field"><label className="field-label" htmlFor="other-difficulty">Em muốn chia sẻ thêm điều gì?</label><input id="other-difficulty" className="text-input" maxLength={500} placeholder={question.placeholder} value={survey.otherDifficulty} onChange={(event) => update({ otherDifficulty: event.target.value })} /></div>}</div>
    case 'note': return <div className="field-wrap"><label className="field-label" htmlFor="additional-note">Chia sẻ của em</label><textarea id="additional-note" className="text-input large-textarea" rows={7} maxLength={question.maxLength} placeholder={question.placeholder} value={survey.additionalNote} onChange={(event) => update({ additionalNote: event.target.value })} /></div>
    case 'challenge': return <div className="challenge-body"><div className="challenge-decoration" aria-hidden="true"><Trophy size={44} /><span>✦</span><span>✦</span></div><p className="challenge-prompt">{question.prompt}</p><label className="sr-only" htmlFor="challenge-answer">Câu trả lời Final Challenge</label><textarea id="challenge-answer" className="text-input large-textarea challenge-input" rows={6} maxLength={question.maxLength} placeholder={question.placeholder} value={survey.recruitmentStatement} onChange={(event) => update({ recruitmentStatement: event.target.value })} /><div className="character-count">{survey.recruitmentStatement.length} / {question.maxLength} ký tự</div></div>
  }
}

function formatAnswer(question: SurveyQuestion, survey: StudentSurvey): string {
  switch (question.id) {
    case 'dailyStudyMinutes': return survey.dailyStudyMinutes === null ? '' : `${survey.dailyStudyMinutes} phút/ngày`
    case 'nickname': return survey.nickname.trim()
    case 'mathScore': return survey.mathScore === null ? '' : `${survey.mathScore} / 10`
    case 'availableDays': return survey.scheduleUndecided ? `${undecidedScheduleLabel}${survey.scheduleNote.trim() ? ` ${survey.scheduleNote.trim()}` : ''}` : survey.availableDays.map((id) => scheduleOptions.find((slot) => slot.id === id)?.label ?? id).join(', ')
    case 'weakMathTopics': return [...survey.weakMathTopics.filter((item) => item !== 'Khác'), ...(survey.weakMathTopics.includes('Khác') ? [`Khác${survey.otherMathTopic.trim() ? `: ${survey.otherMathTopic.trim()}` : ''}`] : [])].join(', ')
    case 'learningDifficulties': return [...survey.learningDifficulties.filter((item) => item !== 'Khác'), ...(survey.learningDifficulties.includes('Khác') ? [`Khác${survey.otherDifficulty.trim() ? `: ${survey.otherDifficulty.trim()}` : ''}`] : [])].join(', ')
    case 'additionalNote': return survey.additionalNote.trim()
    case 'recruitmentStatement': return survey.recruitmentStatement.trim()
  }
}

function ReviewPage({ survey, onEdit }: { survey: StudentSurvey; onEdit: (index: number) => void }) {
  return <div className="intro-content"><span className="eyebrow"><Check size={15} /> XEM LẠI CÂU TRẢ LỜI</span><h1 className="page-title">{siteConfig.review.title}</h1><p className="page-description">{siteConfig.review.description}</p><div className="review-grid">{surveyQuestions.map((question, index) => <div className="review-card" key={question.id}><div className="review-card-head"><span>CÂU {String(index + 1).padStart(2, '0')}</span><button type="button" onClick={() => onEdit(index)} aria-label={`Chỉnh sửa: ${question.title}`}><Pencil size={15} /> Sửa</button></div><h2>{question.title}</h2><p className={formatAnswer(question, survey) ? '' : 'empty-answer'}>{formatAnswer(question, survey) || 'Em chưa trả lời câu này'}</p></div>)}</div><div className="review-notice"><Heart size={18} /> Câu trả lời sẽ được gửi khi em nhấn nút bên dưới.</div></div>
}

function CompletePage({ survey, onRestart }: { survey: StudentSurvey; onRestart: () => void }) {
  return <div className="complete-page"><div className="confetti" aria-hidden="true">✦ <span>✳</span> ✦ <span>●</span> ✦</div><div className="complete-icon"><Check size={44} strokeWidth={3} /></div><span className="eyebrow"><Sparkles size={15} /> KHẢO SÁT HOÀN THÀNH</span><h1 className="page-title">{siteConfig.complete.titlePrefix} <span className="gradient-text">{survey.nickname.trim()}!</span> 🎉</h1><div className="complete-copy">{siteConfig.complete.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div><div className="completion-notice"><span>ℹ️</span><p>{siteConfig.complete.notice}</p></div><button type="button" className="secondary-button restart-button" onClick={onRestart}><RotateCcw size={18} />{siteConfig.complete.restartButton}</button></div>
}

function SurveyApp() {
  const [initial] = useState(initialState)
  const [survey, setSurvey] = useState(initial.survey)
  const [step, setStep] = useState(initial.step)
  const [returnToReview, setReturnToReview] = useState(initial.returnToReview)
  const [error, setError] = useState<string | null>(null)
  const [storageError, setStorageError] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLock = useRef(false)
  const [access, setAccess] = useState<{ status: 'loading' | 'open' | 'closed' | 'error'; message?: string }>({ status: 'loading' })
  const [accessRetry, setAccessRetry] = useState(0)
  const reducedMotion = useReducedMotion()
  const mainRef = useRef<HTMLElement>(null)
  const questionIndex = step - introCount
  const question = questionIndex >= 0 && questionIndex < surveyQuestions.length ? surveyQuestions[questionIndex] : null
  const isIntro = step < introCount
  const isReview = step === reviewStep
  const isComplete = step === completeStep

  useEffect(() => {
    if (step < completeStep) setStorageError(!saveDraft({ survey, step, returnToReview }))
  }, [survey, step, returnToReview])

  useEffect(() => {
    let active = true
    void getSurveySettings().then((settings) => {
      if (active) setAccess(settings.is_open ? { status: 'open' } : { status: 'closed', message: settings.closed_message })
    }).catch(() => {
      if (active) setAccess({ status: 'error' })
    })
    return () => { active = false }
  }, [accessRetry])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    mainRef.current?.focus({ preventScroll: true })
  }, [step])

  function update(patch: Partial<StudentSurvey>) {
    setSurvey((current) => ({ ...current, ...patch, updatedAt: new Date().toISOString() }))
    setError(null)
  }

  function goNext() {
    if (isSubmitting) return
    if (question) {
      const message = validateQuestion(question, survey)
      if (message) { setError(message); return }
    }
    setError(null)
    if (returnToReview && question) { setReturnToReview(false); setStep(reviewStep) }
    else setStep((current) => Math.min(current + 1, reviewStep))
  }

  function goBack() {
    if (isSubmitting) return
    setError(null)
    if (returnToReview && question) { setReturnToReview(false); setStep(reviewStep) }
    else setStep((current) => Math.max(0, current - 1))
  }

  async function finish() {
    if (submitLock.current) return
    const firstInvalid = surveyQuestions.findIndex((item) => validateQuestion(item, survey))
    if (firstInvalid >= 0) { setError(validateQuestion(surveyQuestions[firstInvalid], survey)); setStep(introCount + firstInvalid); return }
    const completed = { ...survey, nickname: survey.nickname.trim(), scheduleNote: survey.scheduleUndecided ? survey.scheduleNote : '', updatedAt: new Date().toISOString() }
    submitLock.current = true
    setError(null)
    setIsSubmitting(true)
    try {
      await submitSurvey(completed)
      setSurvey(completed)
      setStorageError(!saveSubmitted(completed))
      setStep(completeStep)
    } catch (submissionError) {
      if (submissionError instanceof SurveyClosedError) {
        setAccess({ status: 'closed', message: submissionError.message })
      } else if (submissionError instanceof DuplicateSurveyError) {
        setError(submissionError.message)
      } else {
        setError(navigator.onLine
          ? 'Chưa gửi được khảo sát. Bản nháp vẫn được giữ trên thiết bị; em kiểm tra kết nối rồi thử lại nhé.'
          : 'Thiết bị đang mất kết nối Internet. Bản nháp vẫn được giữ lại; em thử gửi lại khi có mạng nhé.')
      }
    } finally { submitLock.current = false; setIsSubmitting(false) }
  }

  function restart() {
    if (!window.confirm(siteConfig.complete.restartConfirm)) return
    clearSurvey()
    setSurvey(newSurvey())
    setStep(0)
    setReturnToReview(false)
    setError(null)
  }

  const nextLabel = isIntro ? [siteConfig.welcome.button, siteConfig.purpose.button, siteConfig.teacher.button][step] : returnToReview ? 'Lưu và xem lại →' : question?.nextLabel ?? 'Tiếp tục →'
  const progress = isComplete ? 100 : isReview ? 100 : isIntro ? (step / (reviewStep + 1)) * 100 : ((step + 1) / (reviewStep + 1)) * 100
  const isBlocked = access.status !== 'open' && !isComplete

  return <div className={`app-shell ${question?.type === 'challenge' ? 'challenge-shell' : ''}`}>
    <header className="site-header"><div className="header-inner"><div className="brand-mark"><BookOpen size={21} strokeWidth={2.4} /></div><div className="brand-text"><strong>{siteConfig.name}</strong></div><span className="course-badge">{siteConfig.course}</span></div></header>
    <div className="progress-track" role="progressbar" aria-label="Tiến độ khảo sát" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${progress}%` }} /></div>
    <main ref={mainRef} tabIndex={-1} className="main-content">{isBlocked ? <div className="access-screen"><div className="access-icon">{access.status === 'loading' ? '⏳' : access.status === 'closed' ? '💜' : '📶'}</div><h1>{access.status === 'loading' ? 'Anh đang kiểm tra đợt khảo sát...' : access.status === 'closed' ? 'Khảo sát hiện đang đóng' : 'Chưa kiểm tra được khảo sát'}</h1><p>{access.status === 'loading' ? 'Chờ một chút em nhé.' : access.status === 'closed' ? access.message || siteConfig.surveyClosedMessage : 'Website chưa kết nối được với Supabase. Em thử lại sau nhé.'}</p>{access.status === 'error' && <button type="button" className="primary-button" onClick={() => { setAccess({ status: 'loading' }); setAccessRetry((current) => current + 1) }}>Thử lại</button>}</div> : <AnimatePresence mode="wait"><motion.div key={step} initial={reducedMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={reducedMotion ? undefined : { opacity: 0, y: -12 }} transition={{ duration: reducedMotion ? 0 : 0.3 }} className="screen-content">
      {isIntro && <IntroPage step={step} />}
      {question && <div className={`question-page ${question.type === 'challenge' ? 'challenge-question' : ''}`}><div className="question-topline"><span className="eyebrow">{question.type === 'challenge' ? <><Trophy size={15} /> FINAL CHALLENGE 🏆</> : <>KHẢO SÁT ĐẦU VÀO · CÂU {String(questionIndex + 1).padStart(2, '0')} / {String(surveyQuestions.length).padStart(2, '0')}</>}</span><span className="requirement-tag">{question.required ? 'Bắt buộc' : 'Có thể bỏ qua'}</span></div><h1 className="page-title question-title">{question.title}</h1>{question.description && <p className="page-description">{question.description}</p>}<div className="question-body"><QuestionBody question={question} survey={survey} update={update} /></div></div>}
      {isReview && <ReviewPage survey={survey} onEdit={(index) => { setReturnToReview(true); setStep(introCount + index); setError(null) }} />}
      {isComplete && <CompletePage survey={survey} onRestart={restart} />}
    </motion.div></AnimatePresence>}
    {error && <div className="validation-error" role="alert">{error}</div>}
    {storageError && <div className="storage-error" role="alert">{isComplete ? 'Khảo sát đã gửi thành công, nhưng trình duyệt chưa lưu được dấu xác nhận trên thiết bị này.' : 'Trình duyệt chưa cho phép lưu bản nháp trên thiết bị. Câu trả lời có thể mất khi tải lại trang.'}</div>}
    {!isComplete && !isBlocked && <nav className="screen-nav" aria-label="Điều hướng"><button type="button" className="back-button" onClick={goBack} disabled={step === 0 || isSubmitting}><ArrowLeft size={18} /> Quay lại</button><span className="nav-step">{isReview ? 'Xem lại' : isIntro ? `${step + 1} / 3 · Giới thiệu` : `${questionIndex + 1} / ${surveyQuestions.length} · Khảo sát`}</span><button type="button" className="primary-button" onClick={isReview ? finish : goNext} disabled={isSubmitting}>{isSubmitting ? 'Đang gửi...' : isReview ? siteConfig.review.button : nextLabel}{!isReview && !isIntro && <ArrowRight className="button-arrow" size={18} />}</button></nav>}
    </main><footer className="site-footer"><span>Made with <Heart size={14} fill="currentColor" /> for K12</span><span>Mỗi ngày tiến bộ một chút</span></footer>
  </div>
}

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '')
  if (path === '/admin' || path.startsWith('/admin/')) return <Suspense fallback={<div role="status">Đang tải khu vực quản trị...</div>}><AdminApp /></Suspense>
  if (path === '/student' || path.startsWith('/student/')) return <Suspense fallback={<div role="status">Đang tải góc học tập...</div>}><StudentApp /></Suspense>
  return <SurveyApp />
}
