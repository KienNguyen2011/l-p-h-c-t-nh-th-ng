# Báo cáo kiểm thử K12

## Bổ sung 19/12/2026

- Merge V2 vào nhánh V3 `03bc8ca` và [CI GitHub trên merge](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/50504994720) đạt. Với thay đổi V3 tiếp theo: `npm run build`, `npm run lint`, `npm run test:v3-db`, `npm run test:v2-api` (12/12), bốn bài test parser nhập JSON và Playwright **15/15** đạt trên máy. Playwright gồm giao bài cho nhóm, trạng thái bài học, lời giải sau nộp và màn 320px. CI Supabase Local của commit mới cần chạy để xác nhận migration 06 và RLS A/B thật.
- Script kiểm chứng riêng cho A4, A6, A7 đạt; ba gói có 30 trắc nghiệm, 9 tự luận và 18 flashcard. Nội dung vẫn là draft local, chưa được giáo viên duyệt. Gói A3 có 10 câu lộ đáp án, không dùng trong kiểm tra.
- Kiểm tra Production chỉ đọc: 36 khảo sát/1 Admin/1 cấu hình đang mở; 26 Auth user và 25 hồ sơ, tất cả Auth học sinh gắn hồ sơ. Hash khảo sát/Admin/cấu hình không đổi. `TEST_K12_V2_A/B` vẫn pending, `must_change_password=true`; chưa xác nhận đăng nhập/phân quyền A/B Production. Không tạo thêm hoặc dọn tài khoản trong lần này.

**10/12/2026.** Ba migration V2 đã áp dụng trên đúng Supabase K12 Production. Mã V2 đã triển khai Vercel Production ở `c012dd5`; POST tạo hai tài khoản giả qua phiên Admin đạt, còn chờ kiểm thử đăng nhập/phân quyền học sinh. Xem [báo cáo phát hành](./V2_PRODUCTION_RELEASE_REPORT.md).

| Kiểm tra | Kết quả |
| --- | --- |
| Schema V1/V2 PGlite | Đạt trước thay đổi; giữ khảo sát V1 |
| Migration username PGlite | Đạt: trigger liên kết, username trùng, đổi lần đầu, RLS, session, reset, không mất khảo sát/Admin |
| API mock | 12/12 đạt: quyền Admin, create/reset, mật khẩu cũ, tiến độ |
| Build và lint | Đạt sau thay đổi username |
| Playwright toàn bộ UI | 12/12 kịch bản đạt trên Chrome; `npm run test:e2e` tự dừng Vite và thoát mã 0. Khi cố ý có một test lỗi, runner đã thoát mã 1. |
| Docker laptop | CLI có; daemon không phản hồi ở npipe docker_engine |
| Production V1 chỉ đọc | Ngày 10/12: PostgreSQL 17.12; `admin_users=1`, `student_surveys=36`, `survey_settings=1`, `is_open=true`; Auth user/identity đều 1. Ba bảng có 2/16/4 cột và đều bật RLS; tên, vai trò, điều kiện của 5 policy và 1 trigger V1 khớp mã nguồn. Không đọc nội dung khảo sát. |
| Supabase Auth/PostgREST thật | [Workflow #3](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48241816543) đạt: schema V1 + ba migration, GoTrue Auth, Function, hai học sinh giả, đổi/cấp lại mật khẩu, RLS và bảo toàn khảo sát. Workflow #1/#2 từng lỗi vì app_metadata đến sau INSERT; migration nonce đã khắc phục. |
| Vercel Preview Function thật | Commit `4dfaee1` ở đúng Vercel project K12 đã trả JSON 405 cho GET ở cả hai Function. Lỗi import ESM 500 trước đó đã hết. POST chưa được kiểm thử trên Preview vì Vercel Authentication chặn request ngoài phiên đăng nhập và không có biến Supabase Preview. |
| Backup/restore Production K12 | Archive `k12-pre-v2-20261209T182134Z.dump`, 145817 byte, SHA256 `832F5C42BBC60B38E2DC03EEF6A0041510736AED0693A70BEB436751C60F7B79`, giữ ownership/GRANT. Restore trên PostgreSQL 17 local riêng đạt: Auth user/identity/Admin/khảo sát/cài đặt = 1/1/1/36/1, 25 FK validate. Hash từng bảng dữ liệu V1/Auth và hash cột, constraint, RLS, policy, function, trigger khớp nguồn. Không in hàng dữ liệu. |
| Backup sau khi đổi mật khẩu | URI mới kết nối đúng project qua TLS phía client. Archive `k12-pre-v2-20261210T033012Z.dump`, 145817 byte, SHA256 `7813A1A7211AA9DF620A6B0A0FE9F2F9528F961BA0BFE3ACBDB1FBB19BCAE888`. Restore local khớp hash dữ liệu V1/Auth và metadata nguồn; dry-run ba migration trên bản restore đạt. Archive và bằng chứng chỉ ở `.local-k12/` được bảo vệ. |
| Dry-run V2 trên bản restore thật | Ba migration `20261130000001`, `20261208000002`, `20261209000003` chạy thành công chỉ ở database local `k12_restore_check` trên `127.0.0.1`. Có năm bảng V2 bật RLS, 17 policy, username và function cần thiết. Hash dữ liệu năm bảng V1/Auth giữ nguyên; cụm local thử đã xóa. |
| Migration 1 Production | CLI `3.5.0` áp dụng `20261130000001`, history=1. 5 bảng V2 bật RLS, 17 policy V2, 35 FK hợp lệ. Thêm đúng policy đọc khảo sát của chính học sinh; năm policy V1 cũ không đổi. Hash năm bảng V1/Auth và API khảo sát V1 không đổi. |
| Migration 2 Production | Áp dụng `20261208000002`, history=2. Username và function tài khoản/trạng thái truy cập hiện diện; 5 bảng RLS, 17 policy, 35 FK hợp lệ. Hash dữ liệu V1/Auth, policy V1 cũ và API khảo sát V1 không đổi. |
| Migration 3 Production | Áp dụng `20261209000003`, SQL và Dashboard xác nhận history=3. Có nonce, unique index và trigger liên kết Auth; 5 bảng RLS, 17 policy, 35 FK hợp lệ. Hash dữ liệu V1/Auth và API khảo sát V1 không đổi. Cuối cùng vẫn Auth user/identity/Admin/khảo sát/cài đặt = 1/1/1/36/1, `is_open=true`. |
| Vercel Production V2 | `main=c012dd5`, CI xanh; deployment `dpl_8cvNR1thNpXvhBHZiUGLLovSo2eg` `READY`. Hai biến Function server chỉ Production, secret không được đọc. GET ba trang chính 200; GET Function 405; POST không token 401; POST Admin tạo hai tài khoản giả đạt. Runtime log có một dòng info, không thấy error/fatal. |
| Smoke test hai học sinh giả | `TEST_K12_V2_A/B` đã tạo thủ công, mỗi hồ sơ liên kết Auth UUID riêng, không liên kết khảo sát. Mục tiêu 10/15/20 và nhận xét nội bộ/công khai đã lưu. Auth users/identities tăng từ 1/1 lên 3/3; khảo sát 36, Admin 1, cấu hình 1 và `is_open=true` giữ nguyên; hash ba bảng V1 không đổi. Đăng nhập, đổi/cấp lại mật khẩu, khóa/mở và RLS A/B còn chờ vì bộ kiểm duyệt quyền từ chối nhập credential vào UI. |
| Backup/restore dữ liệu giả CI | [CI #21](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48369505035) đạt: Supabase Local dump/restore dữ liệu giả vào database riêng, hash dữ liệu và metadata khớp. Guard từ chối database sai tên và giữ bảng cũ. |
| Học liệu A3 draft | 10 đáp án và 4 bài tập đạt kiểm tra điều kiện/giá trị biên độc lập; 10 câu q1–q10 đã nghỉ hưu do lộ đáp án trong Git công khai, chưa duyệt xuất bản |
| Học liệu A1 draft | 8 câu trắc nghiệm và 3 bài tập/lời giải đạt script kiểm chứng độc lập; giữ local ngoài Git, chờ giáo viên duyệt |
| V3 schema PGlite | Đạt: bản nháp bị ẩn, đáp án riêng, chấm điểm tại database, nộp lặp bất biến, RLS A/B, flashcard và lịch sử lỗi sai |
| V3 giao diện học sinh | Playwright với Vite server tách riêng: 13/13 bài đạt, gồm màn 320px, bài giảng KaTeX, flashcard, bài tập và trắc nghiệm; lời giải chỉ xuất hiện sau khi nộp |
| V3 Supabase Local thực | [Workflow đầu tiên](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48245951583) và [workflow bài tập](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48289394238) đạt: GoTrue/PostgREST, duyệt học liệu, đáp án riêng, bài giao, chấm điểm, nộp/chấm tự luận và RLS A/B. |
| V3 bài tập tự luận PGlite | Đạt: chỉ thấy đề đã duyệt, lời giải sau nộp, nộp lặp giữ bài cũ, cô lập A/B, Admin chấm tay, học sinh không tự sửa điểm |
| CMS duyệt nội dung | Playwright đạt: sửa đề/đáp án/lời giải khóa nút duyệt; phải lưu bản nháp mới và xác nhận kiểm chứng lại cho cả trắc nghiệm lẫn tự luận |
| Tiến độ học sinh | Playwright đạt: kết quả bài em nộp hiện riêng với buổi học do giáo viên ghi; 3/4 câu đúng và điểm gần nhất hiển thị từ dữ liệu giả, không tự tính phút học |
| Học liệu S1 draft | 10 đáp án trắc nghiệm và 3 bài tập/lời giải đạt script tính lại tần số, phần trăm, góc quạt, biên nhóm; giữ local ngoài Git, chờ giáo viên duyệt |
| Học liệu S2 draft | 10 đáp án trắc nghiệm và 3 bài tập/lời giải đạt script liệt kê không gian mẫu, kiểm tra đồng khả năng, kết quả có thứ tự và biến cố hợp; giữ local ngoài Git, chờ giáo viên duyệt |

Các phép thử tích hợp được triển khai trong tests/local-supabase.test.ts và workflow .github/workflows/k12-local-integration.yml với dữ liệu giả. [CI commit `c012dd5`](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48485845686) xanh. Sau khi tạo hai tài khoản giả, `npm run test:live-api` vẫn đạt; hash khảo sát/Admin/cấu hình giữ nguyên. Còn cần giáo viên trực tiếp thao tác credential thử rồi kiểm tra phân quyền Production. Xem [báo cáo phát hành](./V2_PRODUCTION_RELEASE_REPORT.md).
