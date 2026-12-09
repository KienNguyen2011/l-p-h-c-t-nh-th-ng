# Báo cáo kiểm thử K12

**09/12/2026.** Môi trường: nhánh feature; không ghi Production.

| Kiểm tra | Kết quả |
| --- | --- |
| Schema V1/V2 PGlite | Đạt trước thay đổi; giữ khảo sát V1 |
| Migration username PGlite | Đạt: trigger liên kết, username trùng, đổi lần đầu, RLS, session, reset, không mất khảo sát/Admin |
| API mock | 12/12 đạt: quyền Admin, create/reset, mật khẩu cũ, tiến độ |
| Build và lint | Đạt sau thay đổi username |
| Playwright toàn bộ UI | 12/12 kịch bản báo đạt trên Chrome khi chạy một worker, gồm khảo sát V1, Admin và V2; trình chạy trong sandbox còn treo khi đóng web server, chưa có exit code sạch |
| Docker laptop | CLI có; daemon không phản hồi ở npipe docker_engine |
| Supabase Auth/PostgREST thật | Chưa đạt cổng: workflow GitHub Actions mới được thêm, chờ chạy sau push feature |
| Vercel Dev/Preview Function thật | Chưa kiểm thử end to end; Preview không được dùng khóa Production |
| Học liệu A3 draft | 10 đáp án và 4 bài tập đạt kiểm tra điều kiện/giá trị biên độc lập; chưa duyệt xuất bản |

Các phép thử tích hợp được triển khai trong tests/local-supabase.test.ts và workflow .github/workflows/k12-local-integration.yml với dữ liệu giả. Cổng Production gồm kết quả CI xanh, backup/restore, kiểm tra cấu hình, phê duyệt migration và deploy riêng. Xem [hướng dẫn](./USERNAME_AUTH_AND_DEPLOYMENT.md).
