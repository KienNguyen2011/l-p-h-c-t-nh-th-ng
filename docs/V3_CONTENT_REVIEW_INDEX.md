# Danh mục kiểm chứng học liệu K12 V3

**Cập nhật 21/12/2026.** Cả 15 gói dưới đây đã được nhập và xuất bản trên K12 Production theo phê duyệt của chủ dự án sau 16 script kiểm chứng độc lập và kiểm tra qua CMS. Tệp gốc `content/drafts/` chỉ ở máy K12, không nằm trong Git. Mỗi gói có bài giảng, ví dụ từng bước, đáp án/lời giải riêng và gợi ý 10/15/20 phút. Những phần chưa soạn được liệt kê bên dưới.

Mười lăm JSON bài học đã qua `parseDraftPackage` và `lessonBodyOf` của trình nhập CMS. Thời gian dự kiến, phiên bản và lỗi sai thường gặp được giữ khi nhập. Trên Production đã đối chiếu 10 chuyên đề, 15 bài, 90 thẻ, 138 câu + khóa đáp án, 40 tự luận + khóa lời giải và 15 quiz luyện tập; sau khi duyệt có thêm bốn quiz đánh giá.

**Tổng hợp chất lượng:** 10 chuyên đề: N0, A1–A7, S1, S2; 15 bài giảng gồm 54 phần lý thuyết, 90 flashcard, 138 câu trắc nghiệm (CB 41, TH 67, VD 30), 40 bài tự luận (TH 17, VD 23). Không có câu `NC` trong bộ đầu tiên. 52 biểu thức KaTeX qua kiểm cú pháp; parser, kiểm tra trùng đề và 16 script độc lập đều đạt. Giao diện học sinh Production đã kiểm tra trên Chrome 390 px.

**Chưa phủ:** G1–G5, M1, E1 chưa có gói; N0 mới có bài phân số/tỉ lệ, chưa đủ các tiên quyết hình học và đại số trong [bản đồ chương trình](./CURRICULUM.md). A3 chưa có bài căn bậc ba. A5 có hình parabol nguyên bản; chưa có bài hình học G1–G5 để kiểm tra hình vẽ chứng minh. Bốn blueprint đã thành quiz trắc nghiệm 8 câu/bài, nhưng bài tự luận tham chiếu vẫn cần giao riêng.

| Gói | Bài học | Flashcard | Trắc nghiệm | Tự luận | Mức độ | Kiểm chứng | Duyệt |
| --- | --- | ---: | ---: | ---: | --- | --- | --- |
| A1-01 | Đặt ẩn và lập phương trình, hệ phương trình | 6 | 8 | 3 | CB–VD | `verify-a1.mjs` đạt | Đã xuất bản |
| A1-02 | Giải và kiểm tra hệ phương trình bậc nhất hai ẩn | 6 | 10 | 3 | CB–VD | `verify-a1-02.mjs` đạt | Đã xuất bản |
| A1-03 | Phương trình có ẩn ở mẫu: điều kiện và nghiệm bị loại | 6 | 8 | 2 | CB–VD | `verify-a1-03.mjs` đạt | Đã xuất bản |
| A2-01 | Bất phương trình bậc nhất và đổi chiều dấu | 6 | 8 | 2 | CB–VD | `verify-a2-01.mjs` đạt | Đã xuất bản |
| A3-02 | Căn bậc hai: miền xác định và phép biến đổi an toàn | 6 | 10 | 3 | CB–VD | `verify-a3-02.mjs` đạt; câu khác A3-01 | Đã xuất bản |
| A4-01 | Rút gọn căn thức mà không quên điều kiện | 6 | 10 | 3 | CB–VD | `verify-a4.mjs` đạt | Đã xuất bản |
| A4-02 | Tính giá trị biểu thức sau khi rút gọn | 6 | 10 | 3 | CB–VD | `verify-a4-02.mjs` đạt | Đã xuất bản |
| A5-01 | Đọc đồ thị hàm số y=ax² | 6 | 8 | 2 | CB–VD | `verify-a5-01.mjs` đạt | Đã xuất bản |
| A6-01 | Giải phương trình bậc hai và thử nghiệm | 6 | 10 | 3 | CB–VD | `verify-a6.mjs` đạt | Đã xuất bản |
| A7-01 | Viète: tổng, tích và kiểm tra nghiệm | 6 | 10 | 3 | CB–VD | `verify-a7.mjs` đạt | Đã xuất bản |
| N0-01 | Nền tảng phân số, tỉ lệ và phần trăm | 6 | 8 | 2 | CB–VD | `verify-n0-01.mjs` đạt | Đã xuất bản |
| S1-01 | Tần số, tần số tương đối và đọc bảng số liệu | 6 | 10 | 3 | CB–VD | `verify-s1.mjs` đạt | Đã xuất bản |
| S1-02 | Đọc bảng và biểu đồ dữ liệu ghép nhóm | 6 | 10 | 3 | CB–VD | `verify-s1-02.mjs` đạt | Đã xuất bản |
| S2-01 | Xác suất với các kết quả đồng khả năng | 6 | 10 | 3 | CB–VD | `verify-s2.mjs` đạt | Đã xuất bản |
| S2-02 | Đếm kết quả khi thứ tự có hoặc không có ý nghĩa | 6 | 8 | 2 | CB–VD | `verify-s2-02.mjs` đạt | Đã xuất bản |
| **Tổng** | **15 bài** | **90** | **138** | **40** | | | **15 đã xuất bản** |

Gói A3-01 chứa 10 câu từng công khai đáp án nên **nghỉ hưu**, không tính trong bảng và không nhập Production. A3-02 được biên soạn mới và đã xuất bản. `assessment-blueprints-01.json` tham chiếu mã câu cho **một đánh giá đầu vào N0 và ba bài cuối A1/A4/S1**. Bốn quiz đã được tạo và xuất bản sau khi 8/8 câu tham chiếu mỗi bài có trạng thái duyệt; chưa giao đại trà cho học sinh. Mỗi blueprint còn một bài tự luận tham chiếu cần giao riêng. Thời lượng N0/A1/A4 là 15 phút, S1 là 10 phút; số phút ước tính của câu lần lượt là 13/12/11/6. Script `verify-assessment-blueprints-01.mjs` xác nhận mã tham chiếu và không có đáp án trong blueprint.

Tóm tắt kiểm chứng và nguồn theo gói: [A1-02/A3-02](./V3_CONTENT_BATCH_A1_A3_02.md), [A1-03/S2-02/A5-01](./V3_CONTENT_BATCH_A1_S2_A5_SHORT.md), [A2/N0 và bốn blueprint](./V3_CONTENT_BATCH_N0_A2_BLUEPRINTS.md), [A4-01](./V3_CONTENT_BATCH_A4.md), [A4-02/S1-02](./V3_CONTENT_BATCH_A4_S1_02.md), [A6](./V3_CONTENT_BATCH_A6.md), [A7](./V3_CONTENT_BATCH_A7.md), [danh mục 13 PDF](./CONTENT_SOURCES.md). Gói A1-01/S1-01/S2-01 và phương pháp kiểm chứng được mô tả trong [báo cáo kiểm thử](./TEST_REPORT.md).

Quy trình thêm gói sau này: mở tab **Nhập JSON** trong [CMS Production](https://lophoctinhthuong.vercel.app/admin/content), xem toàn bộ bài, công thức, đáp án, lời giải và nguồn; lưu dưới dạng nháp, mở lại để kiểm tra rồi mới duyệt trọn gói. Việc nhập không tự xuất bản. Gói/câu chưa qua kiểm chứng phải giữ draft với lý do cụ thể. Kết quả phát hành và backup/restore ở [biên bản Production V3](./V3_PRODUCTION_DEPLOYMENT_LOG.md).
