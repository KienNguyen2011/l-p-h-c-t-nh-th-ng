# Trạng thái dự án K12

**Cập nhật:** 08/12/2026 (Asia/Ho_Chi_Minh). **Phạm vi:** chỉ dự án Lớp học tình thương K12, môn Toán lớp 9 và ôn thi lớp 10.

## Trạng thái theo môi trường

| Môi trường | Trạng thái đã xác minh | Việc còn thiếu |
| --- | --- | --- |
| Local | Nhánh `feature/student-management-v2`; commit `32c0a09` ghi các sửa đầu tiên, phần bổ sung hồ sơ được kiểm thử sau đó. Build, lint, schema V1/V2, API và Playwright mock đạt theo [TEST_REPORT.md](./TEST_REPORT.md). | Kiểm thử Supabase Local đầy đủ nếu có môi trường. |
| GitHub | Remote `origin` đúng `KienNguyen2011/l-p-h-c-t-nh-th-ng.git`; `ls-remote` xác nhận `main` ở `eac8d69` và feature branch chưa có. Lệnh push bị bộ kiểm duyệt quyền tự động từ chối vì xuất mã nguồn private ra GitHub. | Chủ dự án cần cho phép cụ thể việc push payload của nhánh này lên đúng remote; không tìm đường vòng. |
| Staging/Preview | Chưa có bản thử được xác minh. | Dùng project Supabase thử riêng, URL redirect đúng, tài khoản giả và Vercel Preview. |
| Production | Theo bàn giao, V1 đã hoạt động; V2 migration, Auth và Functions chưa được kiểm tra trên hệ thống thật. | Sao lưu, kiểm thử staging, phê duyệt riêng của chủ dự án rồi mới chạy migration/deploy. |

## Đã thực hiện trong phiên này

- Thêm `learning-resources/` vào `.gitignore`; `git check-ignore` xác nhận PDF bị bỏ qua.
- Rà V2 và sửa điều kiện gửi lời mời: email được chuẩn hóa, so khớp sau RPC; email đã chuẩn bị được cố định để tránh hai yêu cầu đồng thời gửi sai người.
- Bổ sung Admin sửa nickname/họ tên qua RPC chỉ dành cho Admin; câu trả lời khảo sát gốc không đổi.
- Chặn ngày học tương lai trong migration; chỉ tính ngày từ khi tham gia đến hiện tại vào tỷ lệ đạt mục tiêu. Biểu mẫu đánh giá và nhận xét giữ dữ liệu nếu lưu lỗi.
- Kiểm tra 13 PDF, 1.040 trang theo metadata, xem mẫu từng tệp và đối chiếu danh mục ToanMath. Đã lập [CONTENT_SOURCES.md](./CONTENT_SOURCES.md) và [CURRICULUM.md](./CURRICULUM.md); chưa đưa đề/lời giải PDF lên website.
- Chạy kiểm thử local có kết quả trong [TEST_REPORT.md](./TEST_REPORT.md). Chưa dùng dữ liệu học sinh thật.

## Chưa thực hiện

- Xác minh cấu hình Supabase Auth, email thật, Vercel Functions, RLS trên project thật và domain K12 chính thức. Chrome có mở nhưng công cụ điều khiển cửa sổ hết phiên khi đọc; Supabase/Vercel CLI không có trong PATH, Docker daemon chưa chạy.
- Sao lưu/khôi phục thử, migration staging/production, Preview, merge main và deploy. Các bước production cần phê duyệt sau khi chuẩn bị và kiểm thử.
- V3/V3.1/V4: bài giảng đã xuất bản **0**, flashcard **0**, câu hỏi **0**, bài tập **0**. Danh mục nguồn và bản đồ chương trình chỉ là bước nghiên cứu; không được tính là học liệu đã kiểm chứng.

## Bước tiếp theo

1. Hoàn tất rà soát mã, tài liệu và lưu commit V2; push feature branch K12 khi chủ dự án cho phép cụ thể hành động xuất mã nguồn sau từ chối của bộ kiểm duyệt quyền tự động.
2. Xác minh domain chính thức, cấu hình Auth/SMTP và tạo staging tách dữ liệu production; kiểm thử migration, email, API, RLS bằng tài khoản giả.
3. Chuẩn bị bản sao và phương án khôi phục; xin phê duyệt production cho V2 với phạm vi cụ thể.
4. Sau khi V2 hoạt động thật, tạo nhánh `feature/learning-platform-v3`, xây CMS, ngân hàng câu hỏi và học liệu tự biên soạn theo [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md).

## Cần chủ dự án hỗ trợ khi đến bước triển khai

- Cấp quyền/phiên làm việc cho đúng project K12 hoặc tự nhập secret vào môi trường Vercel; xác nhận domain K12 từ Dashboard. Không gửi secret trong chat/Git.
- Chọn email kiểm thử do chủ dự án kiểm soát và xác nhận quy trình đồng ý của phụ huynh/người giám hộ.
- Phê duyệt migration và deployment production sau khi đã xem kết quả staging, backup và phương án khôi phục. Chưa có yêu cầu phê duyệt để thực hiện ngay lúc lập báo cáo này.
