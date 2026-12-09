# Hệ thống học tập K12 V3 (nhánh feature)

**Trạng thái 09/12/2026:** mã nguồn đang kiểm thử; Production chưa có migration V3 hoặc học liệu xuất bản. Không dùng dữ liệu học sinh thật trong kiểm thử.

## Luồng dành cho giáo viên

Trang `/admin/content` cho phép tạo chuyên đề, bài giảng ngắn, flashcard, câu hỏi trắc nghiệm bốn lựa chọn, bài luyện 10/15/20 phút và giao bài cho học sinh đang hoạt động. Tất cả nội dung mới mặc định `draft`. Giáo viên xem lại toán học, nguồn, điều kiện, đáp án và lời giải trước khi duyệt. Nút duyệt câu hỏi yêu cầu xác nhận đã giải độc lập; database kiểm bốn lựa chọn khác nhau và sự hiện diện của khóa đáp án. Bài luyện chỉ xuất bản khi có câu đã duyệt cùng chuyên đề. Câu hỏi và khóa đáp án đã xuất bản không được sửa nội dung; nếu có lỗi, tạo phiên bản câu mới và xử lý bài cũ có kiểm soát.

Các gói A1 và A3 trong `content/drafts/` vẫn local, bị `.gitignore` loại trừ và **không tự đưa vào database**. A3 q1–q10 đã lộ đáp án trong lịch sử Git công khai, không dùng cho bài giao hoặc kiểm tra. A1 chưa có phê duyệt của giáo viên. Không sao chép PDF gốc hay hàng loạt câu hỏi từ ToanMath.

## Luồng dành cho học sinh

Trang `/student/learning` hiển thị chuyên đề → bài học → flashcard → bài luyện đã duyệt. KaTeX render công thức với `trust: false`; văn bản thường do React escape. Học sinh chỉ vào khi Auth V2, mật khẩu đã đổi, trạng thái active và phiên hợp lệ. Thẻ được tự đánh dấu `chưa nhớ`, `cần ôn`, `đã nhớ`, với lịch ôn 1/3/7 ngày. Đây là tự đánh giá trí nhớ, không phải điểm năng lực.

Bài luyện cho phép bỏ qua câu. Hàm `start_learning_quiz` tạo hoặc tiếp tục bài chưa nộp; `submit_learning_quiz` chấm tại database trong một transaction, lưu câu trả lời và cập nhật sổ tay lỗi sai. Nộp lặp trả điểm đã lưu, không chấm lại. `learning_quiz_review` và `learning_mistake_review` chỉ trả đáp án/lời giải sau khi học sinh đã nộp câu liên quan. Giáo viên xem điểm, bài giao và lỗi sai từng em trong hồ sơ, tab **Bài luyện & lỗi sai**. Thời gian mở trang không tự tính là thời gian học.

## Giới hạn và cổng tiếp theo

- Đã triển khai loại câu trắc nghiệm bốn đáp án. Đúng/sai, trả lời ngắn, tự luận/chấm tay, đánh giá đầu vào và giao bài tự động theo quy tắc vẫn chưa có.
- Nội dung trong CMS phải được giáo viên K12 duyệt riêng; kiểm tra tự động không thay thế xác minh toán học và bản quyền.
- Cần Supabase Local CI thật cho migration V3 và PostgREST/RLS; build, lint và PGlite không chứng minh triển khai cloud.
- Migration V3 là bổ sung nhưng chỉ chạy trên Production sau sao lưu, xác nhận khôi phục và phê duyệt riêng. Không merge main hoặc deploy Production trong giai đoạn này.
