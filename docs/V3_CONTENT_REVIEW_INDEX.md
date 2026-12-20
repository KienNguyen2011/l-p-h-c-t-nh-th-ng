# Danh mục học liệu nháp V3 để giáo viên duyệt

**20/12/2026.** Tất cả gói dưới đây ở `content/drafts/` trên máy K12, không có trong Git hoặc Supabase Production. Mỗi gói có bài giảng, ví dụ từng bước, đáp án/lời giải riêng và lộ trình 10/15/20 phút. Trạng thái kiểm chứng là kiểm tra độc lập bằng script; **chưa phải phê duyệt của giáo viên**.

Mười lăm JSON bài học đã qua `parseDraftPackage` và `lessonBodyOf` của trình nhập CMS. Thời gian dự kiến, phiên bản và lỗi sai thường gặp của từng câu được giữ khi nhập. Ngày 20/12 đã nhập đủ 15 gói vào **Supabase Local** bằng CMS thật, đối chiếu số lượng và xác nhận tất cả ban đầu là `draft`; chưa nhập Production. Để thử trải nghiệm học sinh, chỉ ở Local đã mô phỏng giáo viên duyệt riêng gói A4-01 sau bước kiểm tra toàn bộ nháp.

**Tổng hợp chất lượng:** 10 chuyên đề có học liệu: N0, A1–A7, S1, S2; 15 bài giảng gồm 54 phần lý thuyết, 90 flashcard, 138 câu trắc nghiệm (CB 41, TH 67, VD 30), 40 bài tự luận (TH 17, VD 23). Không có câu `NC` trong bộ đầu tiên. Cả 15 gói có công thức mới; tổng 52 biểu thức KaTeX được kiểm cú pháp, và gói A4 đã xem trực tiếp trên Chrome màn 390 px. Script kiểm chứng độc lập và kiểm tra trùng đề giữa các gói đều đạt; giáo viên vẫn phải rà lại từng gói trước xuất bản.

**Chưa phủ:** G1–G5, M1, E1 chưa có gói; N0 mới có bài phân số/tỉ lệ, chưa đủ các tiên quyết hình học và đại số trong [bản đồ chương trình](./CURRICULUM.md). A3 chưa có bài căn bậc ba. A5 đã có hình parabol nguyên bản và đã xem trước trên Chrome 390 px; chưa có bài hình học G1–G5 để kiểm tra hình vẽ chứng minh. Bốn blueprint bên dưới chưa phải bài kiểm tra trong CMS.

| Gói | Bài học | Flashcard | Trắc nghiệm | Tự luận | Mức độ | Kiểm chứng | Duyệt |
| --- | --- | ---: | ---: | ---: | --- | --- | --- |
| A1-01 | Đặt ẩn và lập phương trình, hệ phương trình | 6 | 8 | 3 | CB–VD | `verify-a1.mjs` đạt | Nháp |
| A1-02 | Giải và kiểm tra hệ phương trình bậc nhất hai ẩn | 6 | 10 | 3 | CB–VD | `verify-a1-02.mjs` đạt | Nháp |
| A1-03 | Phương trình có ẩn ở mẫu: điều kiện và nghiệm bị loại | 6 | 8 | 2 | CB–VD | `verify-a1-03.mjs` đạt | Nháp |
| A2-01 | Bất phương trình bậc nhất và đổi chiều dấu | 6 | 8 | 2 | CB–VD | `verify-a2-01.mjs` đạt | Nháp |
| A3-02 | Căn bậc hai: miền xác định và phép biến đổi an toàn | 6 | 10 | 3 | CB–VD | `verify-a3-02.mjs` đạt; câu khác A3-01 | Nháp |
| A4-01 | Rút gọn căn thức mà không quên điều kiện | 6 | 10 | 3 | CB–VD | `verify-a4.mjs` đạt | Nháp |
| A4-02 | Tính giá trị biểu thức sau khi rút gọn | 6 | 10 | 3 | CB–VD | `verify-a4-02.mjs` đạt | Nháp |
| A5-01 | Đọc đồ thị hàm số y=ax² | 6 | 8 | 2 | CB–VD | `verify-a5-01.mjs` đạt | Nháp |
| A6-01 | Giải phương trình bậc hai và thử nghiệm | 6 | 10 | 3 | CB–VD | `verify-a6.mjs` đạt | Nháp |
| A7-01 | Viète: tổng, tích và kiểm tra nghiệm | 6 | 10 | 3 | CB–VD | `verify-a7.mjs` đạt | Nháp |
| N0-01 | Nền tảng phân số, tỉ lệ và phần trăm | 6 | 8 | 2 | CB–VD | `verify-n0-01.mjs` đạt | Nháp |
| S1-01 | Tần số, tần số tương đối và đọc bảng số liệu | 6 | 10 | 3 | CB–VD | `verify-s1.mjs` đạt | Nháp |
| S1-02 | Đọc bảng và biểu đồ dữ liệu ghép nhóm | 6 | 10 | 3 | CB–VD | `verify-s1-02.mjs` đạt | Nháp |
| S2-01 | Xác suất với các kết quả đồng khả năng | 6 | 10 | 3 | CB–VD | `verify-s2.mjs` đạt | Nháp |
| S2-02 | Đếm kết quả khi thứ tự có hoặc không có ý nghĩa | 6 | 8 | 2 | CB–VD | `verify-s2-02.mjs` đạt | Nháp |
| **Tổng** | **15 bài** | **90** | **138** | **40** | | | **0 đã duyệt** |

Gói A3-01 chứa 10 câu từng công khai đáp án nên **nghỉ hưu**, không tính trong bảng và bị chặn ở CMS. Bản nháp A3-02 được biên soạn mới. `assessment-blueprints-01.json` chỉ tham chiếu mã câu để giáo viên chuẩn bị **một đánh giá đầu vào N0 và ba bài cuối A1/A4/S1**; bốn bài này chưa có trong database, chưa duyệt hoặc giao học sinh. Mỗi blueprint có 8 câu gồm CB/TH/VD và một bài tự luận tham chiếu để giao riêng. Thời lượng quiz N0/A1/A4 là 15 phút, S1 là 10 phút; số phút ước tính của câu lần lượt là 13/12/11/6. Script `verify-assessment-blueprints-01.mjs` xác nhận mã tham chiếu và không có đáp án trong blueprint. Chỉ tạo đề từ câu đã được giáo viên duyệt.

Tóm tắt kiểm chứng và nguồn theo gói: [A1-02/A3-02](./V3_CONTENT_BATCH_A1_A3_02.md), [A1-03/S2-02/A5-01](./V3_CONTENT_BATCH_A1_S2_A5_SHORT.md), [A2/N0 và bốn blueprint](./V3_CONTENT_BATCH_N0_A2_BLUEPRINTS.md), [A4-01](./V3_CONTENT_BATCH_A4.md), [A4-02/S1-02](./V3_CONTENT_BATCH_A4_S1_02.md), [A6](./V3_CONTENT_BATCH_A6.md), [A7](./V3_CONTENT_BATCH_A7.md), [danh mục 13 PDF](./CONTENT_SOURCES.md). Gói A1-01/S1-01/S2-01 và phương pháp kiểm chứng được mô tả trong [báo cáo kiểm thử](./TEST_REPORT.md).

Quy trình xem xét: mở bản nháp local trong tab **Nhập JSON** của CMS V3 sau khi V3 được triển khai theo phê duyệt riêng; xem toàn bộ nội dung, công thức, đáp án và lời giải; nhập dưới dạng nháp; mở lại gói đã lưu và xác nhận duyệt trọn gói. Việc xem trước hoặc nhập không tự xuất bản. Nếu có bản nháp dở do lỗi kết nối, Admin phải xử lý riêng trước khi nhập lại. Chưa dùng trình nhập trên Production vì V3 chưa được phát hành. Kết quả backup/restore và thứ tự phát hành ở [cổng Production V3](./V3_PRODUCTION_GATE.md).
