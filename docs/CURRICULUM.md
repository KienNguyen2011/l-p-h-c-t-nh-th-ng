# Bản đồ chương trình Toán 9 K12 và ôn thi vào lớp 10

**Cập nhật:** 08/12/2026. **Trạng thái:** thiết kế học thuật để xây dựng học liệu; chưa phải danh sách bài đã xuất bản hoặc kết quả kiểm chứng câu hỏi.

## Căn cứ và cách tổ chức

- Nền tảng là [Chương trình giáo dục phổ thông môn Toán ban hành kèm Thông tư 32/2018/TT-BGDĐT, phần lớp 9 trang 71–78](https://storage-vnportal.vnpt.vn/edu-vtu/4803/2023/Thongtu32/3.-chuong-trinh-mon-toan.pdf). [Văn bản hợp nhất trên cổng Bộ GDĐT](https://moet.gov.vn/content/vanban/Lists/VBPQ/Attachments/1483/vbhn-ttu-322018-202021-132022-ttbgddt.pdf) là điểm kiểm tra hiệu lực quy định. Trước mỗi năm học, giáo viên đối chiếu thông báo hiện hành của Bộ và địa phương.
- [Danh mục ToanMath ôn thi lớp 10](https://thcs.toanmath.com/tai-lieu-toan-on-thi-vao-lop-10) cùng 13 PDF local chỉ dùng để nhận diện cách phân dạng, lỗi thường gặp và mức độ. Mã `S01`–`S13` tra ở [CONTENT_SOURCES.md](./CONTENT_SOURCES.md). Tài liệu Toán chuyên là **mở rộng tùy chọn**.
- Chương trình chính thức nêu thêm **căn bậc ba, đa giác đều và phép quay, tần số tương đối/ghép nhóm, xác suất qua không gian mẫu, hình trụ–nón–cầu**. Các mục này cần có bài riêng dù danh sách 14 chuyên đề ban đầu của Master Prompt chưa nêu hết. Gói A3 đầu tiên đã có ở `content/drafts/`, chưa duyệt để xuất bản.
- Không mặc định mọi địa phương thi cùng một định dạng. Luyện đề chỉ chốt cấu trúc, thời lượng và tiêu chí chấm sau khi có thông báo/đề chính thức của Sở GDĐT liên quan.

## Bốn mức độ và cấu trúc một chuyên đề

| Mức | Kết quả mong đợi | Dạng kiểm tra |
| --- | --- | --- |
| `CB` Cơ bản | Nhận biết khái niệm, điều kiện và công thức; thực hiện trực tiếp | Chọn đáp án, điền bước, tính một phép |
| `TH` Thông hiểu | Giải thích, đổi biểu diễn, kết nối hai mệnh đề | Đúng/sai kèm lý do, bài hai bước |
| `VD` Vận dụng | Chọn phương pháp và giải bài có ngữ cảnh, kiểm tra đáp số | Tự luận ngắn, bài thực tế |
| `NC` Nâng cao | Kết hợp nhiều ý hoặc xử lý tham số/cấu hình lạ | Bài tự luận dài, **chỉ giao khi đã vững tiên quyết** |

Mỗi chuyên đề sau khi biên soạn cần có mục tiêu rõ, bài học ngắn, kiến thức tiên quyết, lý thuyết bằng lời K12, công thức/flashcard tự viết, ví dụ mới, câu hỏi `CB`–`VD`, bài `NC` khi phù hợp, bài kiểm tra cuối chuyên đề, lời giải độc lập, lỗi sai thường gặp và liên kết nguồn. Chuyên đề chưa đủ học liệu hoặc chưa được giáo viên duyệt vẫn để **nháp**.

## Các chuyên đề và quan hệ tiên quyết

| Mã / mạch | Mục tiêu và bài học nhỏ dự kiến | Cần học trước | Dạng bài, mức phù hợp | Tham khảo |
| --- | --- | --- | --- | --- |
| `N0` Nền tảng lớp 6–8 | Phân số, tỉ lệ, số thực; biến đổi đa thức; phân tích nhân tử; phương trình bậc nhất; tam giác đồng dạng, Pythagore; biểu đồ đơn giản | Không | Tính đúng, giải thích phép biến đổi; CB–TH | Chương trình Toán 6–8, khảo sát K12 |
| `A1` Phương trình và hệ | Phương trình tích, ẩn ở mẫu; phương trình bậc nhất hai ẩn; giải hệ bằng thế/cộng; đặt ẩn có điều kiện | N0 | Giải, thử nghiệm, toán chữ số/năng suất/phần trăm; CB–VD | S01, S02, S10 |
| `A2` Bất đẳng thức và bất phương trình | Thứ tự số thực; cộng/nhân bất đẳng thức; giải bất phương trình bậc nhất; biểu diễn tập nghiệm | N0 | Đổi chiều khi nhân số âm, nghiệm nguyên theo khoảng; CB–VD | S01, S05; S11–S12 chỉ NC |
| `A3` Căn bậc hai và căn bậc ba | Căn số thực; căn biểu thức; căn của bình phương/tích/thương; điều kiện xác định | N0 | Giá trị, rút thừa số, so sánh căn; CB–TH | S01, S05 |
| `A4` Biến đổi và rút gọn biểu thức | Trục căn thức ở mẫu; quy đồng, rút gọn; tính giá trị sau rút gọn; điều kiện mẫu khác 0 | A3, N0 | Biến đổi đúng miền xác định, tìm giá trị tham số; TH–VD, NC tùy chọn | S05 |
| `A5` Hàm số và đồ thị | Ôn tọa độ; lập bảng giá trị, vẽ và nhận trục đối xứng của `y=ax²`, `a≠0`; ứng dụng | N0 | Đọc/vẽ đồ thị, điểm thuộc đồ thị; CB–VD | S01, S10 |
| `A6` Phương trình bậc hai | Dạng chuẩn; nghiệm và điều kiện; giải, kiểm tra nghiệm; mô hình thực tế | N0, A5 | Giải, xác định số nghiệm, bài toán diện tích/chuyển động; CB–VD | S01, S10 |
| `A7` Định lí Viète | Tổng và tích nghiệm; tính nhẩm; tìm hai số; biểu thức đối xứng; tham số sau khi xác nhận hai nghiệm tồn tại | A6 | Tính tổng/tích, lập phương trình, điều kiện dấu; TH–VD, NC tùy chọn | S08, S10 |
| `G1` Hệ thức lượng tam giác vuông | Sin, cos, tan, cot; góc đặc biệt; hệ thức cạnh–góc; đo đạc thực tế | N0, Pythagore/đồng dạng | Giải tam giác, khoảng cách/chiều cao; CB–VD | S01, S09 |
| `G2` Đường tròn cơ sở | Dây, đường kính, tiếp tuyến; vị trí tương đối đường thẳng và hai đường tròn; góc ở tâm, góc nội tiếp | N0, G1 khi cần đo đạc | Nhận biết, chứng minh tiếp tuyến, tính góc; CB–VD | S01, S03, S09 |
| `G3` Tứ giác nội tiếp và chứng minh | Ngoại tiếp/nội tiếp tam giác; tứ giác nội tiếp; cung, hình quạt, vành khuyên; chứng minh góc, đồng dạng, thẳng hàng | G2, N0 | Dựng hình, chứng minh từng bước; TH–VD, NC tùy chọn | S03, S09, S10; S13 chỉ NC |
| `G4` Đa giác đều và phép quay | Nhận dạng đa giác đều; trục/tâm đối xứng; phép quay giữ hình | N0, G2 | Nhận dạng và giải thích biến đổi hình; CB–TH | Chương trình Toán 9 chính thức |
| `G5` Hình trụ, nón, cầu | Các yếu tố của khối; diện tích xung quanh/mặt cầu; thể tích; đổi đơn vị | N0, G1 khi cần tính độ dài | Mô hình vật thể, diện tích vật liệu, dung tích; CB–VD | S01, S04, S10 |
| `S1` Thống kê | Bảng/biểu đồ; tần số, tần số tương đối; dữ liệu ghép nhóm; đọc sai số liệu | N0, tỉ số/phần trăm | Lập bảng, đổi biểu đồ, diễn giải dữ liệu; CB–VD | S01, S06, S10 |
| `S2` Xác suất | Phép thử, không gian mẫu; kiểm đếm kết quả đồng khả năng và thuận lợi | N0, S1 không bắt buộc | Liệt kê có hệ thống, xác suất biến cố đơn giản; CB–VD | S01, S06, S10 |
| `M1` Toán thực tế | Đọc dữ kiện, đặt ẩn/đơn vị/điều kiện, chọn mô hình và kiểm tra đáp số | A1, A2, A5–A7 hoặc G1/G5 tùy bài | Năng suất, tỉ lệ, hình học, tối ưu đơn giản; TH–VD | S02, S07 |
| `E1` Tổng ôn và luyện đề | Ôn xoáy ốc theo lỗi sai; phân bổ thời gian; trình bày tự luận; đề theo địa phương sau xác minh | Các chuyên đề liên quan | Bài hỗn hợp, đề thử nguyên bản; CB–VD, NC tùy mục tiêu | S01–S10; đề chính thức địa phương cần bổ sung |
| `X1` Bồi dưỡng Toán chuyên | Bất đẳng thức và cấu hình hình học nâng cao | A2/A7/G3 thành thạo | NC, giáo viên giao riêng | S11–S13 |

Các cạnh tiên quyết chủ yếu: `N0 → A1/A2/A3/A5/G1/G2/G4/G5/S1/S2`; `A3 → A4`; `A5 → A6 → A7`; `G2 → G3`; `A1/A2/A5/A6/A7/G1/G5 → M1`; `các nhánh đã học → E1`. Học sinh có thể học nhánh song song; không lấy thứ tự sách hoặc thứ tự PDF làm điều kiện cứng.

## Ưu tiên biên soạn và mẫu gói học liệu

Theo Master Prompt, bản phát hành học liệu đầu tiên tập trung **A3–A4**, **A1** và **A6–A7**. Mục tiêu dự kiến là 15–20 bài học, 30 flashcard, 100 câu trắc nghiệm **nguyên bản**, 30 bài vận dụng, 3 bài kiểm tra cuối nhóm và 1 đánh giá đầu vào. Số lượng chỉ là ngưỡng hoạch định; không xuất bản nội dung sơ sài để đạt chỉ tiêu.

| Nhóm ưu tiên | Bài học đầu tiên nên biên soạn | Flashcard tự soạn | Dạng câu hỏi cần có | Lỗi sai cần chẩn đoán |
| --- | --- | --- | --- | --- |
| A3–A4 | Điều kiện căn; `√(a²)=|a|`; phép biến đổi căn; rút gọn kèm miền xác định | Miền xác định, quy tắc căn, liên hợp | Tính, giải thích phép biến đổi, rút gọn và thế giá trị | Bỏ điều kiện, nhầm `√(a²)=a`, chia cho 0 |
| A1 | Phương trình tích; ẩn ở mẫu; hệ bậc nhất; đặt ẩn và kiểm tra điều kiện | Nghiệm phương trình/hệ, quy tắc biến đổi | Giải, phát hiện nghiệm ngoại lai, mô hình ngữ cảnh mới | Quên điều kiện, thế sai dấu, không kiểm đáp số |
| A6–A7 | Giải bậc hai; số nghiệm; Viète; tổng/tích nghiệm | Điều kiện `a≠0`, tổng và tích nghiệm | Giải, tìm hai số, lập phương trình, áp dụng có kiểm tra nghiệm | Dùng Viète khi chưa có hai nghiệm phù hợp, sai dấu `-b/a` |

Mỗi bài theo cấu trúc: mục tiêu → chẩn đoán 1–2 câu → lý thuyết ngắn → ví dụ mới có bước giải → flashcard → luyện tập từ CB đến VD → nộp bài → lời giải và lý do các phương án sai → ôn lại câu sai. Bài `NC` do giáo viên chọn; không bắt buộc cho học sinh đang củng cố nền.

## Cổng kiểm chứng trước khi vào ngân hàng câu hỏi

1. Gắn chuyên đề, dạng, mức độ, tiên quyết, tác giả K12, nguồn tham khảo và phiên bản nội dung. Mọi câu bắt đầu ở trạng thái nháp.
2. Giải độc lập, kiểm tra điều kiện xác định, trường hợp biên, đáp án và lời giải. Dùng phép thế, tính số hoặc kiểm tra đại số bằng công cụ khi thích hợp; hình học cần kiểm lập luận và hình vẽ, không dùng công cụ thay chứng minh.
3. Với câu chọn một, xác nhận chỉ **một** lựa chọn đúng và các lựa chọn khác khác nhau; với đúng/sai hoặc trả lời ngắn, định rõ thang điểm, sai số, đơn vị và quy tắc làm tròn. Xem công thức trên giao diện điện thoại để bắt lỗi LaTeX.
4. Một người kiểm tra nội dung và giáo viên K12 duyệt cuối. Chỉ nội dung đã duyệt mới được xuất bản; lưu lịch sử phiên bản, sửa sai và thu hồi nếu phát hiện lỗi. Chưa có câu hỏi nào được xác nhận đã qua quy trình này ở thời điểm lập tài liệu.
