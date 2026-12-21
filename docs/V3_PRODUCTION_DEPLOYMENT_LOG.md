# Biên bản phát hành K12 V3 Production

**21/12/2026 — đã phát hành.** Đích duy nhất: Supabase K12 `aefwauddlaywblmnthhg`, Vercel K12 `prj_EI2bgQK1r6UA7hg2Odqt9Wa39ALu`, repository `KienNguyen2011/l-p-h-c-t-nh-th-ng`. K11 không được truy cập hoặc thay đổi.

## Cổng an toàn và migration

- Commit ứng dụng `5f95aa5` có [CI thành công](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/50638892967). Trước phát hành Production còn ở V2 `c012dd5`; Supabase có đúng ba migration V2, 36 khảo sát, một Admin, 29 Auth user/identity, 28 hồ sơ và khảo sát đang mở.
- Hai tài khoản giả `TEST_K12_V2_A/B` đăng nhập được, đổi mật khẩu qua Function Production rồi đăng nhập lại; Auth UUID khác nhau, RLS hồ sơ/mục tiêu chỉ trả dữ liệu chính mình. Mật khẩu mới chỉ lưu ở `.local-k12/v2-prod-test-credentials.json` bị Git ignore; mật khẩu cũ từng xuất hiện trong chat đã hết hiệu lực.
- Backup sát lúc migration: `.local-k12/backups/k12-pre-v3-20261221T083334Z.dump`, 226.704 byte, SHA256 `D743B84EE71713D809B2823EE00716CDBE8B94AB0B9902C4EF59F4FBA4E404EB`. Restore vào PostgreSQL riêng và fingerprint Auth/V1/V2 trùng nguồn. Bảy file migration dry run tuần tự trên bản restore đạt. Mốc rollback **website** V2 là deployment `dpl_8cvNR1thNpXvhBHZiUGLLovSo2eg` (`READY`).

Áp dụng đúng thứ tự bảy migration sau trên Production. Sau **mỗi file**: dry run chỉ có một file chờ, history tăng một, fingerprint Auth/V1/V2 không đổi, 36 khảo sát/một Admin/trạng thái mở không đổi, FK đều validate và các bảng học tập mới bật RLS.

| Thứ tự | Migration | Kết quả |
| ---: | --- | --- |
| 1 | `20261209000004_learning_platform.sql` | Đạt |
| 2 | `20261209000005_learning_exercises.sql` | Đạt |
| 3 | `20261209000006_lesson_progress.sql` | Đạt |
| 4 | `20261209000007_true_false_questions.sql` | Đạt |
| 5 | `20261209000008_learning_package_approval.sql` | Đạt |
| 6 | `20261209000009_quiz_kind.sql` | Đạt |
| 7 | `20261209000010_exercise_response_type.sql` | Đạt |

Kết thúc có **10 bản ghi history** (3 V2 + 7 V3), 19 bảng học tập gồm hai bảng V2 bật RLS, 0 FK chưa validate và 55 policy `public`. Không reset hoặc restore đè Production.

## Git, Vercel và Functions

- Fast-forward nhánh V3 vào `main`, push thường `c012dd5..5f95aa5`, không force push. Vercel Production deployment `dpl_6ZkqJRmmoXvwKnYEJkubTnUpHuDH` `READY`, alias chính [lophoctinhthuong.vercel.app](https://lophoctinhthuong.vercel.app), source SHA `5f95aa59a1e6a8cf24a6256f8480be5b201f8890` từ đúng repository/nhánh `main`.
- `/`, `/admin`, `/admin/content`, `/student/login`, `/student/learning` trả HTML 200. Hai Function tài khoản trả JSON 405 với GET; POST đổi mật khẩu bằng phiên giả thành công. Runtime log lỗi/fatal trong cửa sổ 15 phút kiểm tra không có bản ghi; Vercel Hobby lưu log trong thời gian ngắn.
- Khảo sát V1 trên domain thật vẫn hiển thị lời chào và bước đầu, trạng thái đang mở; không gửi khảo sát giả vào 36 bản thật.

## Học liệu

16 script kiểm chứng độc lập, parser CMS, kiểm tra trùng câu và 52 công thức KaTeX đạt. Nhập 15 JSON nguyên bản từ `content/drafts/` dưới dạng draft, đối chiếu khóa đáp án rồi duyệt từng gói theo phê duyệt xuất bản của chủ dự án. Bốn blueprint N0/A1/A4/S1 chỉ được tạo thành quiz sau khi đủ **8/8 câu tham chiếu đã duyệt** mỗi đề; lưu nháp rồi duyệt trong CMS. Mỗi blueprint còn tham chiếu một bài tự luận cần giao riêng.

| Mục | Đã xuất bản |
| --- | ---: |
| Gói / chuyên đề / bài giảng | 15 / 10 / 15 |
| Flashcard | 90 |
| Câu trắc nghiệm / khóa đáp án riêng | 138 / 138 |
| Bài tự luận / khóa lời giải riêng | 40 / 40 |
| Quiz luyện tập + đánh giá | 15 + 4 = 19 |
| Mục câu trong quiz | 138 + 32 = 170 |

**0 gói nhập còn draft.** `a3-can-bac-hai-01` và 10 câu A3-01 từng lộ đáp án bị loại khỏi đợt nhập, không dùng trong đề. 13 PDF, JSON chứa đáp án và dữ liệu xác thực chỉ ở thư mục local bị Git/Vercel ignore. Chưa có gói G1–G5, M1, E1; N0 và A3 chưa phủ hết chương trình.

## Kiểm thử Production và dọn dữ liệu giả

- A/B đăng nhập Auth thật và giao diện website bằng Chrome 390 px. Mở trực tiếp `/student/learning`, refresh, chọn chuyên đề, đọc bài, hiển thị KaTeX, lật flashcard, xem bài tập/trắc nghiệm/sổ tay lỗi sai và trang tiến độ; không tràn ngang. CMS Admin mở trực tiếp và refresh được ở 390 px.
- A nộp bài đánh giá N0 8 câu qua RPC Production, server chấm 1/8 đúng = 1,25/10. Trước nộp không lấy được lời giải; sau nộp nhận đủ tám lời giải; nộp lặp không đổi điểm. B không xem được bài/lời giải của A. A không sửa được điểm hoặc đọc bảng khóa đáp án.
- A đánh dấu học theo trình tự bắt đầu → hoàn thành, ôn flashcard, nộp một bài tự luận giả. B không xem được tiến độ/bài của A; A không tự chấm. Admin chấm tay 0/10 có nhãn TEST, xem kết quả trắc nghiệm/lỗi sai và giao một bài 10 phút cho A qua CMS.
- ID thử lưu trong `.local-k12/v3-prod-smoke-cleanup-manifest.json`, ngoài Git. Backup trước dọn `.local-k12/backups/k12-v3-pre-test-cleanup-20261221T085953Z.dump`, SHA256 `DA4C42D616A2F8F46CDB24F6AF26A5AADCD8CAF99F66694B25F7D60B20E33A7B`, restore riêng đạt. Giao dịch có guard chỉ dọn 8 câu trả lời, 7 lỗi sai, một attempt, một bài tự luận, một bài giao, một tiến độ bài, một lượt ôn thẻ của **A**. Tài khoản A/B và dữ liệu V2 giữ nguyên.
- Backup trạng thái cuối `.local-k12/backups/k12-v3-final-20261221T090617Z.dump`, 469.554 byte, SHA256 `1F3BD7AB49C4122C6331ADF7F444D60848A2E91908BDC2F3BA8D29F934C7EA4A`; restore riêng đạt: 29 Auth user/identity, một Admin, 36 khảo sát, 68 FK validate, 41 bảng RLS, 55 policy. Production cuối: 36 khảo sát, một Admin, khảo sát mở, 29 Auth user, 28 hồ sơ; 15 gói và 19 quiz đã xuất bản; 0 attempt/submission/assignment/progress/mistake/card review V3 từ ca thử.

## Sử dụng

- [Website](https://lophoctinhthuong.vercel.app) · [Admin](https://lophoctinhthuong.vercel.app/admin) · [Đăng nhập học sinh](https://lophoctinhthuong.vercel.app/student/login) · [Quản lý học liệu](https://lophoctinhthuong.vercel.app/admin/content).
- Tạo học sinh: Admin → Quản lý học sinh → chọn khảo sát phù hợp để tạo tài khoản, hoặc thêm thủ công. Gửi username/mật khẩu tạm qua kênh riêng; cấp lại trong hồ sơ khi cần. Không yêu cầu email học sinh.
- Giao bài: Admin → Học liệu Toán 9 → Giao bài; chọn một em/nhóm/cả lớp và quiz đã duyệt. Xem kết quả trong hồ sơ → Bài luyện & lỗi sai; chấm tự luận ở tab Chấm bài. Ghi buổi học thực tế ở tab Tiến độ sau khi buổi học diễn ra. Mốc 10/15/20 phút chỉ là gợi ý, không tự tính giờ từ tab mở.
- Thêm học liệu: Admin → Học liệu Toán 9 → Nhập JSON, lưu draft, xem lại nội dung/đáp án/lời giải/nguồn, rồi duyệt khi đạt kiểm tra. Nội dung mới chưa đạt giữ draft. Không đưa đáp án đề thật vào Git/frontend.
- Supabase Free, Vercel Hobby; không phát sinh dịch vụ trả phí. Khi có lỗi nghiêm trọng, rollback **website** về deployment V2, không restore đè database hoặc đảo migration vội. Các phần nội dung chưa có ghi tại [danh mục kiểm duyệt](./V3_CONTENT_REVIEW_INDEX.md).
