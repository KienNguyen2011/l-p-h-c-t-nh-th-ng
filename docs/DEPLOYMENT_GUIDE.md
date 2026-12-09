# Triển khai K12 V2

Chưa được phép chạy migration hoặc deploy Production. Quy trình phê duyệt, sao lưu, migration, kiểm thử bằng tài khoản giả và rollback được ghi tại [USERNAME_AUTH_AND_DEPLOYMENT.md](./USERNAME_AUTH_AND_DEPLOYMENT.md).

## Môi trường miễn phí

- Supabase Local là ưu tiên. Docker CLI/Desktop có trên laptop nhưng daemon chưa hoạt động, nên workflow GitHub Actions chạy local stack với dữ liệu giả.
- Vercel Dev dùng để kiểm tra Function khi công cụ có thể chạy. Không dùng secret Production ở Preview.
- PGlite, API mock và Playwright kiểm tra các phần độc lập với cloud. Xem [TEST_REPORT.md](./TEST_REPORT.md).
- Giữ Supabase Free, Vercel Hobby và repository GitHub hiện tại. Không cần SMTP hoặc API AI trả phí.

## Biến môi trường

Frontend: VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY. Function Production: SUPABASE_URL và SUPABASE_SECRET_KEY. K12_ALLOW_LOCAL_SUPABASE chỉ dùng ở máy/runner với Supabase Local cổng 54321. Không đặt secret trong biến VITE_.

Production V1 tiếp tục phục vụ khảo sát. Không xóa, reset hoặc tạm dừng K11/K12.
