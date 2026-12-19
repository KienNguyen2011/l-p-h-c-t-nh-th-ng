# Hệ thống học tập K12 V3 (nhánh feature)

**Trạng thái 19/12/2026:** nhánh V3 đã nhận bản vá V2; Production chưa có migration V3 hoặc học liệu xuất bản. Không dùng dữ liệu học sinh thật trong kiểm thử.

## Luồng dành cho giáo viên

Trang `/admin/content` cho phép tạo chuyên đề, bài giảng ngắn, flashcard, câu hỏi trắc nghiệm bốn lựa chọn, bài luyện 10/15/20 phút và giao bài cho học sinh đang hoạt động. Tất cả nội dung mới mặc định `draft`. Giáo viên xem lại toán học, nguồn, điều kiện, đáp án và lời giải trước khi duyệt. Nút duyệt câu hỏi yêu cầu xác nhận đã giải độc lập; database kiểm bốn lựa chọn khác nhau và sự hiện diện của khóa đáp án. Bài luyện chỉ xuất bản khi có câu đã duyệt cùng chuyên đề. Câu hỏi và khóa đáp án đã xuất bản không được sửa nội dung; nếu có lỗi, tạo phiên bản câu mới và xử lý bài cũ có kiểm soát.

Tab **Giao bài** cho phép chọn một học sinh, nhiều học sinh hoặc toàn bộ hồ sơ đang hoạt động. Một lượt gửi tạo các bản giao riêng và giữ nguyên bài đã giao trước đó; RLS kiểm quyền giáo viên và trigger database kiểm bài đã xuất bản.

CMS cũng có tab **Bài tập** để soạn đề tự luận ngắn và lời giải tham khảo ở bảng riêng, tab **Chấm bài** để giáo viên chấm điểm và viết nhận xét cho từng bài nộp. Hệ thống không tự chấm lời giải tự luận.

Tab **Nhập JSON** nhận một gói học liệu đã kiểm chứng độc lập, cho xem trước bài giảng/câu hỏi/đáp án, báo mục trùng và chỉ tạo bản nháp. Bản nháp từng lưu dở có thể tải lại để điền khóa đáp án hoặc mục bài luyện còn thiếu. Các thao tác lưu chạy theo từng bản ghi; nếu kết nối gián đoạn, giáo viên cần tải lại gói và kiểm tra mục đã lưu. Gói A3 cũ có đáp án lộ trong Git bị từ chối. Chưa nhập các gói vào Supabase Production.

Các gói A1, A3, A4, A6, A7, S1 và S2 trong `content/drafts/` vẫn local, bị `.gitignore` loại trừ và **không tự đưa vào database**. A3 q1–q10 đã lộ đáp án trong lịch sử Git công khai, không dùng cho bài giao hoặc kiểm tra. Các gói mới chưa có phê duyệt của giáo viên. Không sao chép PDF gốc hay hàng loạt câu hỏi từ ToanMath. Danh sách gói mới để giáo viên xem trước: [A4](./V3_CONTENT_BATCH_A4.md), [A6](./V3_CONTENT_BATCH_A6.md), [A7](./V3_CONTENT_BATCH_A7.md).

## Luồng dành cho học sinh

Trang `/student/learning` hiển thị chuyên đề → bài học → flashcard → bài luyện đã duyệt. KaTeX render công thức với `trust: false`; văn bản thường do React escape. Học sinh chỉ vào khi Auth V2, mật khẩu đã đổi, trạng thái active và phiên hợp lệ. Thẻ được tự đánh dấu `chưa nhớ`, `cần ôn`, `đã nhớ`, với lịch ôn 1/3/7 ngày. Đây là tự đánh giá trí nhớ, không phải điểm năng lực.

Bài luyện cho phép bỏ qua câu. Hàm `start_learning_quiz` tạo hoặc tiếp tục bài chưa nộp; `submit_learning_quiz` chấm tại database trong một transaction, lưu câu trả lời và cập nhật sổ tay lỗi sai. Nộp lặp trả điểm đã lưu, không chấm lại. `learning_quiz_review` và `learning_mistake_review` chỉ trả đáp án/lời giải sau khi học sinh đã nộp câu liên quan. Giáo viên xem điểm, bài giao và lỗi sai từng em trong hồ sơ, tab **Bài luyện & lỗi sai**. Thời gian mở trang không tự tính là thời gian học.

Bài tập tự luận cho học sinh viết bước giải, nộp qua `submit_learning_exercise` với mã idempotency. Sau khi nộp, em xem lời giải tham khảo; điểm và nhận xét xuất hiện khi giáo viên chấm. Bản nháp, khóa lời giải và bài nộp của học sinh khác không đọc được qua Data API.

Trang chủ và trang **Tiến độ** hiển thị kết quả bài đã nộp của chính học sinh: số bài trắc nghiệm, số câu đúng/tổng câu (gồm cả câu bỏ qua), điểm gần nhất, số bài tự luận đã nộp/đã chấm và số câu sai chưa cải thiện. Nhật ký thời gian do giáo viên ghi được trình bày riêng; không cộng thời gian mở trang hoặc điểm tự đánh giá khảo sát vào kết quả luyện tập.

Migration V3 `20261209000006_lesson_progress.sql` lưu trạng thái bài học theo từng hồ sơ. Học sinh chỉ đánh dấu một bài đã xuất bản của chính mình là đang học, đã hoàn thành hoặc cần ôn lại; bài chưa mở có nhãn chưa học. Trang học tập đưa em trở lại bài đang học/cần ôn. Đây là tự báo cáo đã đọc bài, không phải điểm hoặc số phút học thật.

## Giới hạn và cổng tiếp theo

- Sáu gói A1/A4/A6/A7/S1/S2 có thể đưa vào quy trình giáo viên duyệt, gồm **6 bài học, 36 flashcard, 58 câu trắc nghiệm và 18 bài tự luận**, tất cả còn là nháp. Gói A3 riêng có 10 câu từng lộ đáp án, không tính vào ngân hàng câu hỏi. Chưa đủ đích 15–20 bài, 100 câu, 30 bài tự luận, ba bài cuối chuyên đề và một đánh giá đầu vào.
- Đã triển khai trắc nghiệm bốn đáp án và bài tập tự luận/chấm tay. Câu đúng/sai, trả lời ngắn, đánh giá đầu vào và giao bài tự động theo quy tắc vẫn chưa có.
- Nội dung trong CMS phải được giáo viên K12 duyệt riêng; kiểm tra tự động không thay thế xác minh toán học và bản quyền.
- Các lượt CI Supabase Local trước đây đã đạt cho trắc nghiệm, bài tập tự luận và RLS với dữ liệu giả. Migration 06, tab nhập JSON và tiến độ bài học cần CI của commit mới xác nhận. Build, lint và PGlite local chưa chứng minh triển khai cloud.
- Migration V3 là bổ sung nhưng chỉ chạy trên Production sau sao lưu, xác nhận khôi phục và phê duyệt riêng. Không merge main hoặc deploy Production trong giai đoạn này.
