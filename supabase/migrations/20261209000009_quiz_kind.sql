-- V3: phân loại mục đích của bài luyện; các bài hiện có giữ loại luyện thường.
alter table public.learning_quizzes
  add column quiz_kind text not null default 'practice'
  constraint learning_quizzes_kind_check
  check (quiz_kind in ('practice', 'topic_test', 'diagnostic'));

-- Giáo viên chọn loại khi tạo bản nháp. Bài đã duyệt không thể đổi loại qua API.
grant insert (quiz_kind) on public.learning_quizzes to authenticated;
