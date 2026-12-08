# Trạng thái dự án K12

**Cập nhật:** 08/12/2026 (Asia/Ho_Chi_Minh). **Phạm vi:** chỉ dự án Lớp học tình thương K12, môn Toán lớp 9 và ôn thi lớp 10.

## Trạng thái theo môi trường

| Môi trường | Trạng thái đã xác minh | Việc còn thiếu |
| --- | --- | --- |
| Local | Nhánh `feature/student-management-v2`; commit `32c0a09` ghi các sửa đầu tiên, phần bổ sung hồ sơ được kiểm thử sau đó. Build, lint, schema V1/V2, API và Playwright mock đạt theo [TEST_REPORT.md](./TEST_REPORT.md). | Kiểm thử Supabase Local đầy đủ nếu có môi trường. |
| GitHub | Sau khi chủ dự án cho phép cụ thể, đã push hai commit `32c0a09`, `645c9d0` lên `origin/feature/student-management-v2`; `main` vẫn ở `eac8d69`. | Sửa định tuyến Preview ở commit mới, cần chấp thuận push payload mới trước khi gửi lên remote. |
| Staging/Preview | Vercel tự tạo [Preview cho `645c9d0`](https://vercel.com/lophoctadao/l-p-h-c-t-nh-th-ng-dufb/97976SPunV7h6xf2UAMuNZjxaNhy), trạng thái Ready. Route `/student/login` tải HTML nhưng báo chưa cấu hình Supabase. Hai `/api/student-*` cũng trả HTML; Vercel có đóng gói Function nhưng rewrite SPA bắt `/api`. | Chờ Supabase staging **riêng**; Vercel Preview cần biến môi trường staging và bản sửa định tuyến. Không dùng project production để thử học sinh. |
| Production | Supabase Dashboard đánh dấu `main PRODUCTION`; khảo sát công khai đang **mở** (GET chỉ đọc), Auth signup tắt, email bật, `student_profiles` chưa có theo Data API. Site URL `http://localhost:3000`, không có Redirect URLs, custom SMTP chưa bật, email 2/h. Vercel production vẫn ở commit `eac8d69`, domain [lophoctinhthuong.vercel.app](https://lophoctinhthuong.vercel.app/). | Sao lưu, staging tách biệt, cấu hình Auth/SMTP/redirect, phê duyệt riêng rồi mới chạy migration/deploy. Không đổi trạng thái khảo sát. |

## Đã thực hiện trong phiên này

- Thêm `learning-resources/` vào `.gitignore`; `git check-ignore` xác nhận PDF bị bỏ qua.
- Rà V2 và sửa điều kiện gửi lời mời: email được chuẩn hóa, so khớp sau RPC; email đã chuẩn bị được cố định để tránh hai yêu cầu đồng thời gửi sai người.
- Bổ sung Admin sửa nickname/họ tên qua RPC chỉ dành cho Admin; câu trả lời khảo sát gốc không đổi.
- Chặn ngày học tương lai trong migration; chỉ tính ngày từ khi tham gia đến hiện tại vào tỷ lệ đạt mục tiêu. Biểu mẫu đánh giá và nhận xét giữ dữ liệu nếu lưu lỗi.
- Kiểm tra 13 PDF, 1.040 trang theo metadata, xem mẫu từng tệp và đối chiếu danh mục ToanMath. Đã lập [CONTENT_SOURCES.md](./CONTENT_SOURCES.md) và [CURRICULUM.md](./CURRICULUM.md); chưa đưa đề/lời giải PDF lên website.
- Chạy kiểm thử local có kết quả trong [TEST_REPORT.md](./TEST_REPORT.md). Chưa dùng dữ liệu học sinh thật.

## Chưa thực hiện

- Email thật, Vercel Function chạy với cấu hình server và RLS V2 trên project thử chưa được kiểm chứng. Supabase/Vercel CLI không có trong PATH, Docker daemon chưa chạy. Dashboard Supabase hiện không có branch staging hoặc backup được liệt kê ở Overview.
- Sao lưu/khôi phục thử, migration staging/production, Preview, merge main và deploy. Các bước production cần phê duyệt sau khi chuẩn bị và kiểm thử.
- V3/V3.1/V4: bài giảng đã xuất bản **0**, flashcard **0**, câu hỏi **0**, bài tập **0**. Danh mục nguồn và bản đồ chương trình chỉ là bước nghiên cứu; không được tính là học liệu đã kiểm chứng.

## Bước tiếp theo

1. Kiểm tra và commit bản sửa `vercel.json` loại `/api/*` khỏi rewrite SPA; tạo Preview mới sau khi có chấp thuận push phần thay đổi mới.
2. Tạo hoặc nhận quyền vào Supabase staging tách dữ liệu production; cấu hình domain/redirect/SMTP thử và kiểm thử migration, email, API, RLS bằng tài khoản giả.
3. Chuẩn bị bản sao và phương án khôi phục; xin phê duyệt production cho V2 với phạm vi cụ thể.
4. Sau khi V2 hoạt động thật, tạo nhánh `feature/learning-platform-v3`, xây CMS, ngân hàng câu hỏi và học liệu tự biên soạn theo [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md).

## Cần chủ dự án hỗ trợ khi đến bước triển khai

- Cấp quyền/phiên làm việc cho đúng project K12 hoặc tự nhập secret vào môi trường Vercel; xác nhận domain K12 từ Dashboard. Không gửi secret trong chat/Git.
- Chọn email kiểm thử do chủ dự án kiểm soát và xác nhận quy trình đồng ý của phụ huynh/người giám hộ.
- Phê duyệt migration và deployment production sau khi đã xem kết quả staging, backup và phương án khôi phục. Chưa có yêu cầu phê duyệt để thực hiện ngay lúc lập báo cáo này.
