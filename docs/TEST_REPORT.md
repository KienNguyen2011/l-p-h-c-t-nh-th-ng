# Báo cáo kiểm thử K12 V2.0

**Ngày:** 08/12/2026. **Phạm vi:** mã local trên `feature/student-management-v2`, commit nền `6e63ffb` và bộ sửa đổi của phiên này. Không có dữ liệu học sinh thật trong kiểm thử.

## Kết quả theo môi trường

| Môi trường | Kiểm tra | Kết quả |
| --- | --- | --- |
| Local | `npm run build` | Đạt; TypeScript và Vite build. Còn cảnh báo chunk chính 624,08 kB sau minify, cần tách thêm khi V3 phát triển. |
| Local | `npm run lint` | Đạt. |
| Local/PGlite | `npm run test:db` | Đạt: schema và RLS V1. |
| Local/PGlite | `npm run test:v2-db` | Đạt: migration V2, duyệt, liên kết, khóa/mở, cô lập dữ liệu, giữ khảo sát, email mời cố định, chặn ngày tương lai. |
| Mock HTTP/local | `npm run test:v2-api` | **13/13 đạt**: quyền Admin, lời mời, email không khớp, lỗi gửi, gửi lại, đặt mật khẩu, tiến độ/múi giờ. |
| Mock UI/local | Playwright Chromium/Chrome, Vite chạy riêng | **12/12 đạt**, tiến trình kết thúc mã 0. Gồm khảo sát/Admin cũ, V2, email giả, lỗi lưu nhận xét, 320px. |
| Vercel Preview `645c9d0` | GET `/student/login`, `/api/student-invitations`, `/api/student-password` | Route học sinh trả HTML 200; **cả hai API cũng trả HTML 200**, không gọi Function. Dashboard Resources vẫn liệt kê đủ hai Function. Đã sửa rewrite local để loại `/api/*`; cần Preview mới để xác minh. |
| Production chỉ đọc | Supabase Data API/Auth settings/Dashboard | Khảo sát đang mở; `student_profiles` trả 404 `PGRST205` (chưa có trong Data API); `anon` GET `student_surveys` và `admin_users` bị 401 `42501`; Auth signup tắt, email bật. Không đọc hàng dữ liệu cá nhân hoặc ghi dữ liệu. |
| Staging | Migration, Auth, SMTP, Vercel Function, RLS | Chưa kiểm thử; project được cung cấp là production, chưa phải staging. |
| Production | Luồng tài khoản học sinh V2 | Chưa kiểm thử hoặc triển khai. |

## Lưu ý môi trường kiểm thử

`tsx` trên Node 26 của Windows sandbox gặp lỗi `uv_os_get_passwd ... ENOMEM` trước khi chạy test. Dùng shim **chỉ ở `.local-k12/node-userinfo-shim.cjs` (đã ignore)** để chạy test; không thay đổi code production. Lượt Playwright mặc định ghi đủ 12 ca đạt nhưng chờ dọn máy chủ Vite và phải dừng thủ công. Chạy lại với máy chủ Vite riêng và cấu hình tạm `.local-k12/playwright-manual.config.ts` cho kết quả 12/12, exit code 0. Hai vấn đề này thuộc runner trên máy, chưa phải bằng chứng về production.

Sau khi thêm chức năng sửa hồ sơ Admin, đã chạy lại `test:v2-db`, build, lint và **4/4 ca Playwright V2** (exit code 0). Bộ 12 ca đầy đủ ở dòng trên là kết quả trước bổ sung hồ sơ; phần thay đổi mới đã được kiểm tra bằng các ca tập trung.

## Rủi ro chưa được kiểm chứng

- PGlite không tương đương Supabase Local/production về Auth, PostgREST, trigger tích hợp và gửi email.
- API test mô phỏng HTTP, không xác minh Vercel runtime, secret, redirect allowlist hoặc SMTP thật.
- Preview hiện thiếu biến môi trường cho Preview (project Vercel chỉ liệt kê hai biến `VITE_*` ở Production), nên trang học sinh báo chưa cấu hình. Cấu hình rewrite cũ khiến GET Function nhận HTML. Bản sửa local cần redeploy để xác minh.
- Playwright dùng Supabase giả và Chrome local, không chứng minh RLS trên project thật hoặc quyền của học sinh ngoài test.
- Chưa thử mất mạng giữa nộp bài vì V3 chưa có chức năng nộp/chấm. Chưa có ngân hàng câu hỏi để kiểm chứng toán học.

## Điều kiện kiểm thử tiếp theo

Trên **staging riêng**: backup/restore thử; chạy migration; tài khoản Admin giả và ít nhất ba học sinh giả; kiểm tra email mời/xác nhận/khôi phục, tạm khóa phiên cũ, RLS giữa hai học sinh, ghi chú nội bộ, route refresh, kích thước 320/390px và Function thật. Chỉ dùng email thử do chủ dự án kiểm soát. Sau phê duyệt production mới kiểm tra smoke trên K12 production.
