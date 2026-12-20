import { requireSupabase } from './supabase'

export interface LearningTopic { id: string; code: string; title: string; summary: string; prerequisites: string[]; sort_order: number }
export interface LearningLesson { id: string; topic_id: string; title: string; summary: string; body: string; estimated_minutes: number; sort_order: number }
export interface LessonProgress { profile_id: string; lesson_id: string; status: 'in_progress' | 'completed' | 'review'; started_at: string; completed_at: string | null; updated_at: string }
export interface LearningFlashcard { id: string; lesson_id: string; front: string; back: string; sort_order: number }
export type ExerciseResponseType = 'essay' | 'short_answer'
export const exerciseResponseLabels: Record<ExerciseResponseType, string> = {
  essay: 'Tự luận', short_answer: 'Trả lời ngắn',
}
export interface LearningExercise { id: string; lesson_id: string; title: string; problem: string; response_type: ExerciseResponseType; difficulty: 'CB' | 'TH' | 'VD' | 'NC' }
export interface ExerciseSubmission { id: string; profile_id: string; exercise_id: string; answer_text: string; submitted_at: string; score: number | null; teacher_feedback: string | null }
export interface ExerciseReview { problem: string; answer_text: string; solution: string; score: number | null; teacher_feedback: string | null; submitted_at: string }
export type QuizKind = 'practice' | 'topic_test' | 'diagnostic'
export const quizKindLabels: Record<QuizKind, string> = {
  practice: 'Luyện tập', topic_test: 'Kiểm tra cuối chuyên đề', diagnostic: 'Đánh giá đầu vào',
}
export interface LearningQuiz { id: string; topic_id: string; title: string; quiz_kind: QuizKind; recommended_minutes: 10 | 15 | 20 }
export interface LearningQuestion { id: string; topic_id: string; stem: string; options: string[]; question_type: 'multiple_choice' | 'true_false'; difficulty: 'CB' | 'TH' | 'VD' | 'NC' }
export interface LearningAssignment { id: string; profile_id: string; quiz_id: string; due_at: string | null; teacher_note: string; created_at: string }
export interface LearningAttempt { id: string; profile_id: string; quiz_id: string; status: 'in_progress' | 'submitted'; score: number | null; correct_count: number | null; total_count: number | null; started_at: string; submitted_at: string | null }
export interface StudentMistake { profile_id: string; question_id: string; wrong_count: number; next_review_at: string | null; improved_at: string | null }
export interface FlashcardReview { card_id: string; recall_level: 'again' | 'review' | 'remembered'; next_review_at: string; review_count: number }
export interface QuizReview { question_id: string; stem: string; options: string[]; selected_index: number | null; correct_index: number; explanation: string; is_correct: boolean }
export interface MistakeReview { stem: string; options: string[]; correct_index: number; explanation: string; wrong_count: number; next_review_at: string | null; improved_at: string | null }
export interface QuizResult { score: number; correct: number; total: number; alreadySubmitted: boolean }

export async function getLearningCatalog(profileId: string) {
  const client = requireSupabase()
  const [topics, lessons, lessonProgress, cards, exercises, exerciseSubmissions, quizzes, assignments, attempts, mistakes, cardReviews] = await Promise.all([
    client.from('learning_topics').select('id,code,title,summary,prerequisites,sort_order').order('sort_order').order('code'),
    client.from('learning_lessons').select('id,topic_id,title,summary,body,estimated_minutes,sort_order').order('sort_order'),
    client.from('lesson_progress').select('profile_id,lesson_id,status,started_at,completed_at,updated_at').eq('profile_id', profileId),
    client.from('learning_flashcards').select('id,lesson_id,front,back,sort_order').order('sort_order'),
    client.from('learning_exercises').select('id,lesson_id,title,problem,response_type,difficulty').order('created_at'),
    client.from('learning_exercise_submissions').select('id,profile_id,exercise_id,answer_text,submitted_at,score,teacher_feedback').eq('profile_id', profileId).order('submitted_at', { ascending: false }),
    client.from('learning_quizzes').select('id,topic_id,title,quiz_kind,recommended_minutes').order('created_at'),
    client.from('learning_assignments').select('id,profile_id,quiz_id,due_at,teacher_note,created_at').eq('profile_id', profileId).order('created_at', { ascending: false }),
    client.from('learning_attempts').select('id,profile_id,quiz_id,status,score,correct_count,total_count,started_at,submitted_at').eq('profile_id', profileId).order('started_at', { ascending: false }),
    client.from('student_mistakes').select('profile_id,question_id,wrong_count,next_review_at,improved_at').eq('profile_id', profileId),
    client.from('flashcard_reviews').select('card_id,recall_level,next_review_at,review_count').eq('profile_id', profileId),
  ])
  for (const response of [topics, lessons, lessonProgress, cards, exercises, exerciseSubmissions, quizzes, assignments, attempts, mistakes, cardReviews]) {
    if (response.error) throw response.error
  }
  return {
    topics: (topics.data ?? []) as LearningTopic[],
    lessons: (lessons.data ?? []) as LearningLesson[],
    lessonProgress: (lessonProgress.data ?? []) as LessonProgress[],
    cards: (cards.data ?? []) as LearningFlashcard[],
    exercises: (exercises.data ?? []) as LearningExercise[],
    exerciseSubmissions: (exerciseSubmissions.data ?? []) as ExerciseSubmission[],
    quizzes: (quizzes.data ?? []) as LearningQuiz[],
    assignments: (assignments.data ?? []) as LearningAssignment[],
    attempts: (attempts.data ?? []) as LearningAttempt[],
    mistakes: (mistakes.data ?? []) as StudentMistake[],
    cardReviews: (cardReviews.data ?? []) as FlashcardReview[],
  }
}

export async function setLessonProgress(lessonId: string, status: LessonProgress['status']) {
  const { error } = await requireSupabase().rpc('set_lesson_progress', { p_lesson_id: lessonId, p_status: status })
  if (error) throw error
}

export async function getQuizQuestions(quizId: string): Promise<LearningQuestion[]> {
  const client = requireSupabase()
  const { data: items, error: itemError } = await client.from('learning_quiz_items')
    .select('question_id,position').eq('quiz_id', quizId).order('position')
  if (itemError) throw itemError
  if (!items?.length) throw new Error('Bài luyện tập chưa có câu hỏi đã duyệt.')
  const { data: questions, error: questionError } = await client.from('learning_questions')
    .select('id,topic_id,stem,options,question_type,difficulty').in('id', items.map((item) => item.question_id))
  if (questionError) throw questionError
  const byId = new Map((questions ?? []).map((question) => [question.id, question as LearningQuestion]))
  const ordered = items.map((item) => byId.get(item.question_id))
  if (ordered.some((question) => !question)) throw new Error('Một câu hỏi chưa được duyệt. Em báo anh nhé.')
  return ordered as LearningQuestion[]
}

export async function startLearningQuiz(quizId: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('start_learning_quiz', { p_quiz_id: quizId })
  if (error || !data) throw error ?? new Error('Chưa bắt đầu được bài luyện tập.')
  return data as string
}

export async function submitLearningQuiz(attemptId: string, answers: Record<string, number>): Promise<QuizResult> {
  const { data, error } = await requireSupabase().rpc('submit_learning_quiz', {
    p_attempt_id: attemptId, p_answers: answers,
  })
  if (error || !data) throw error ?? new Error('Chưa nộp được bài.')
  return data as QuizResult
}

export async function getQuizReview(attemptId: string): Promise<QuizReview[]> {
  const { data, error } = await requireSupabase().rpc('learning_quiz_review', { p_attempt_id: attemptId })
  if (error) throw error
  return (data ?? []) as QuizReview[]
}

export async function reviewFlashcard(cardId: string, level: 'again' | 'review' | 'remembered') {
  const { error } = await requireSupabase().rpc('review_flashcard', { p_card_id: cardId, p_level: level })
  if (error) throw error
}

export async function getMistakeReview(questionId: string): Promise<MistakeReview | null> {
  const { data, error } = await requireSupabase().rpc('learning_mistake_review', { p_question_id: questionId })
  if (error) throw error
  return (data?.[0] ?? null) as MistakeReview | null
}

export async function submitLearningExercise(exerciseId: string, answer: string, requestId: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('submit_learning_exercise', {
    p_exercise_id: exerciseId, p_answer: answer, p_request_id: requestId,
  })
  if (error || !data) throw error ?? new Error('Chưa nộp được bài tập.')
  return data as string
}

export async function getExerciseReview(submissionId: string): Promise<ExerciseReview | null> {
  const { data, error } = await requireSupabase().rpc('learning_exercise_review', {
    p_submission_id: submissionId,
  })
  if (error) throw error
  return (data?.[0] ?? null) as ExerciseReview | null
}
