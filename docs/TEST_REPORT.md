# Báo cáo kiểm thử K12

**09/12/2026.** Môi trường: nhánh feature; không ghi Production.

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
| Backup/restore | [CI #21](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48369505035) đạt: Supabase Local dump/restore dữ liệu giả trên database riêng, hash dữ liệu, schema, FK, RLS, policy, function và trigger khớp. Archive giữ ownership/GRANT gốc; đích restore thử bỏ qua chúng. PostgreSQL 17 portable chính thức đã kiểm tra SHA256; restore archive giả trên laptop đạt với Auth/identity, Admin, survey, FK, RLS, policy, function. Guard từ chối database sai tên và giữ bảng cũ. Backup Production chưa chạy vì file connection string còn rỗng. |
| Học liệu A3 draft | 10 đáp án và 4 bài tập đạt kiểm tra điều kiện/giá trị biên độc lập; 10 câu q1–q10 đã nghỉ hưu do lộ đáp án trong Git công khai, chưa duyệt xuất bản |
| Học liệu A1 draft | 8 câu trắc nghiệm và 3 bài tập/lời giải đạt script kiểm chứng độc lập; giữ local ngoài Git, chờ giáo viên duyệt |

Các phép thử tích hợp được triển khai trong tests/local-supabase.test.ts và workflow .github/workflows/k12-local-integration.yml với dữ liệu giả. Cổng Production gồm kết quả CI xanh, backup/restore, kiểm tra cấu hình, phê duyệt migration và deploy riêng. Xem [hướng dẫn](./USERNAME_AUTH_AND_DEPLOYMENT.md).
