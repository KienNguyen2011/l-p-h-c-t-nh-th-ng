# Hệ thống học tập K12 V3 (nhánh feature)

**Trạng thái 09/12/2026:** mã nguồn đang kiểm thử; Production chưa có migration V3 hoặc học liệu xuất bản. Không dùng dữ liệu học sinh thật trong kiểm thử.

## Luồng dành cho giáo viên

Trang `/admin/content` cho phép tạo chuyên đề, bài giảng ngắn, flashcard, câu hỏi trắc nghiệm bốn lựa chọn, bài luyện 10/15/20 phút và giao bài cho học sinh đang hoạt động. Tất cả nội dung mới mặc định `draft`. Giáo viên xem lại toán học, nguồn, điều kiện, đáp án và lời giải trước khi duyệt. Nút duyệt câu hỏi yêu cầu xác nhận đã giải độc lập; database kiểm bốn lựa chọn khác nhau và sự hiện diện của khóa đáp án. Bài luyện chỉ xuất bản khi có câu đã duyệt cùng chuyên đề. Câu hỏi và khóa đáp án đã xuất bản không được sửa nội dung; nếu có lỗi, tạo phiên bản câu mới và xử lý bài cũ có kiểm soát.

CMS cũng có tab **Bài tập** để soạn đề tự luận ngắn và lời giải tham khảo ở bảng riêng, tab **Chấm bài** để giáo viên chấm điểm và viết nhận xét cho từng bài nộp. Hệ thống không tự chấm lời giải tự luận.

Các gói A1, A3, S1 và S2 trong `content/drafts/` vẫn local, bị `.gitignore` loại trừ và **không tự đưa vào database**. A3 q1–q10 đã lộ đáp án trong lịch sử Git công khai, không dùng cho bài giao hoặc kiểm tra. A1, S1 và S2 chưa có phê duyệt của giáo viên. Không sao chép PDF gốc hay hàng loạt câu hỏi từ ToanMath.

## Luồng dành cho học sinh

Trang `/student/learning` hiển thị chuyên đề → bài học → flashcard → bài luyện đã duyệt. KaTeX render công thức với `trust: false`; văn bản thường do React escape. Học sinh chỉ vào khi Auth V2, mật khẩu đã đổi, trạng thái active và phiên hợp lệ. Thẻ được tự đánh dấu `chưa nhớ`, `cần ôn`, `đã nhớ`, với lịch ôn 1/3/7 ngày. Đây là tự đánh giá trí nhớ, không phải điểm năng lực.

Bài luyện cho phép bỏ qua câu. Hàm `start_learning_quiz` tạo hoặc tiếp tục bài chưa nộp; `submit_learning_quiz` chấm tại database trong một transaction, lưu câu trả lời và cập nhật sổ tay lỗi sai. Nộp lặp trả điểm đã lưu, không chấm lại. `learning_quiz_review` và `learning_mistake_review` chỉ trả đáp án/lời giải sau khi học sinh đã nộp câu liên quan. Giáo viên xem điểm, bài giao và lỗi sai từng em trong hồ sơ, tab **Bài luyện & lỗi sai**. Thời gian mở trang không tự tính là thời gian học.

Bài tập tự luận cho học sinh viết bước giải, nộp qua `submit_learning_exercise` với mã idempotency. Sau khi nộp, em xem lời giải tham khảo; điểm và nhận xét xuất hiện khi giáo viên chấm. Bản nháp, khóa lời giải và bài nộp của học sinh khác không đọc được qua Data API.

Trang chủ và trang **Tiến độ** hiển thị kết quả bài đã nộp của chính học sinh: số bài trắc nghiệm, số câu đúng/tổng câu (gồm cả câu bỏ qua), điểm gần nhất, số bài tự luận đã nộp/đã chấm và số câu sai chưa cải thiện. Nhật ký thời gian do giáo viên ghi được trình bày riêng; không cộng thời gian mở trang hoặc điểm tự đánh giá khảo sát vào kết quả luyện tập.

## Giới hạn và cổng tiếp theo

- Đã triển khai trắc nghiệm bốn đáp án và bài tập tự luận/chấm tay. Câu đúng/sai, trả lời ngắn, đánh giá đầu vào và giao bài tự động theo quy tắc vẫn chưa có.
- Nội dung trong CMS phải được giáo viên K12 duyệt riêng; kiểm tra tự động không thay thế xác minh toán học và bản quyền.
- Hai lượt CI Supabase Local của V3 đã đạt cho trắc nghiệm, bài tập tự luận và RLS với dữ liệu giả; build, lint, PGlite và CI local chưa chứng minh triển khai cloud.
- Migration V3 là bổ sung nhưng chỉ chạy trên Production sau sao lưu, xác nhận khôi phục và phê duyệt riêng. Không merge main hoặc deploy Production trong giai đoạn này.
