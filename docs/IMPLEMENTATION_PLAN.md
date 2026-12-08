# Kế hoạch triển khai K12

**Cập nhật:** 08/12/2026. Thực hiện theo thứ tự phụ thuộc; dữ liệu khảo sát V1 và giao diện hiện có được giữ nguyên.

| Giai đoạn | Việc thực hiện | Điều kiện hoàn tất |
| --- | --- | --- |
| V2.0 local | Rà schema, Auth, RLS, API, Admin/Student; sửa lỗi; build, lint, DB, API, UI mock. | Các bài kiểm thử local đạt; giới hạn và rủi ro được ghi rõ. **Đã đạt ở mức local.** |
| V2.0 staging | Sao chép schema/dữ liệu giả vào Supabase thử; chạy migration, cấu hình redirect/SMTP; Vercel Preview và test email, hai học sinh tách biệt, khóa/mở, refresh route. | Có bằng chứng staging, backup/restore và không dùng dữ liệu học sinh production. **Chưa thực hiện.** |
| V2.0 production | Sau phê duyệt: backup, migration K12, cấu hình secret bằng kênh bảo mật, deploy, test smoke, theo dõi lỗi. | Luồng tài khoản học sinh và khảo sát cũ hoạt động thật; kế hoạch rollback sẵn. **Chưa thực hiện.** |
| V3.0 | Nhánh `feature/learning-platform-v3`; migration nội dung versioned, CMS giáo viên, LaTeX, bài học, flashcard, ngân hàng câu hỏi, nộp/chấm ở backend, lời giải sau nộp. | RLS chặn nội dung nháp/đáp án sớm; bài được giáo viên duyệt; bài kiểm thử ứng dụng và học liệu đạt. |
| V3.1 | Đánh giá đầu vào, lộ trình rule-based, giao bài 10/15/20 phút, sổ lỗi sai, thời gian học có kiểm soát, độ thành thạo có số mẫu. | Không suy năng lực từ một câu/khảo sát; điểm và tiến độ có thể giải thích và truy vết. |
| V4.0 | Hoàn thiện các nhánh kiến thức, luyện đề theo địa phương và năm đã xác minh, báo cáo giáo viên. | Chương trình và đề được giáo viên rà; tính chính xác, bản quyền, bảo mật và hiệu năng được kiểm tra. |

## Chuỗi biên soạn học liệu

1. Dùng [CURRICULUM.md](./CURRICULUM.md) để chọn chuyên đề, dạng bài, độ khó và tiên quyết. Dùng [CONTENT_SOURCES.md](./CONTENT_SOURCES.md) để tìm nguồn tham khảo; không nhập PDF gốc vào Git, Vercel hoặc Supabase.
2. Soạn lý thuyết, ví dụ, flashcard, câu hỏi và lời giải độc lập. Mỗi câu có nguồn tham khảo, tác giả K12, phiên bản, trạng thái `draft` và ghi chú điều kiện áp dụng.
3. Giải lại và kiểm tra điều kiện xác định, trường hợp biên, đáp án duy nhất, phương án nhiễu, đơn vị, hình vẽ và LaTeX trên 320px. Ghi kết quả kiểm tra; giáo viên duyệt trước `published`.
4. Bắt đầu bằng căn thức/rút gọn, phương trình/hệ, phương trình bậc hai/Viète. Chỉ mở rộng khi từng nhóm đủ chiều sâu; số lượng dự kiến không thay tiêu chuẩn chất lượng.

## Quyết định kiến trúc

- Giữ Supabase Auth và RLS làm ranh giới quyền; Vercel Function chỉ dùng secret trên server và xác minh người gọi.
- Chấm điểm và phát hành lời giải ở backend/database function; frontend không nhận đáp án trước khi nộp.
- Lưu phiên bản câu hỏi hoặc snapshot trong lượt làm để lịch sử không đổi khi giáo viên sửa nội dung.
- Phân trang dữ liệu; không tải toàn bộ ngân hàng câu hỏi hoặc tất cả bài giảng vào một route.
- Không dùng API AI trả phí cho lộ trình ban đầu. Quy tắc gợi ý phải nêu được vì sao chọn bài.
