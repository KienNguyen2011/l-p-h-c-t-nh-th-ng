# Phát hành K12 V2 Production

**Ngày 10/12/2026. Trạng thái: mã V2 đã phát hành; kiểm thử có phiên Admin/học sinh đang chờ.** Chỉ áp dụng cho K12: GitHub `KienNguyen2011/l-p-h-c-t-nh-th-ng`, Supabase `aefwauddlaywblmnthhg`, Vercel `lophoctadao/l-p-h-c-t-nh-th-ng-dufb`. Không thao tác K11 hoặc migration V3.

## Kiểm tra và triển khai

- GitHub `main` và `feature/student-management-v2` đều trỏ tới commit đã duyệt `c012dd58a367f7c9730ebfd5ee6b573acff0d34c`. Main được fast-forward từ `eac8d69`, không force push. [CI của đúng commit](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48485845686) kết thúc `success`.
- Vercel project đúng ID `prj_EI2bgQK1r6UA7hg2Odqt9Wa39ALu`. `SUPABASE_URL` chỉ Production dạng Config/encrypted; `SUPABASE_SECRET_KEY` chỉ Production dạng Secret/sensitive. Hai biến `VITE_SUPABASE_*` cũng chỉ Production. Chỉ kiểm tra tên, loại và phạm vi; không đọc giá trị secret.
- Trước khi phát hành, K12 Production có đúng ba version migration `20261130000001`, `20261208000002`, `20261209000003`; 5 bảng V2 bật RLS, 17 policy, không có FK chưa validate. Hash dữ liệu V1/Auth khớp mốc sau migration. Bản dump đã restore thử `k12-pre-v2-20261210T033012Z.dump` vẫn có SHA256 `7813A1A7211AA9DF620A6B0A0FE9F2F9528F961BA0BFE3ACBDB1FBB19BCAE888` trong `.local-k12/backups/` bị ignore và giới hạn quyền.
- Vercel Production deployment `dpl_8cvNR1thNpXvhBHZiUGLLovSo2eg` đã `READY`, clone `main` tại `c012dd5`. Các alias gồm `lophoctinhthuong.vercel.app` và `l-p-h-c-t-nh-th-ng-dufb.vercel.app`. Deployment V1 `dpl_DdUt2n4kBizYqBxpxLhByL694Mi5` ở `eac8d69` được giữ làm mốc rollback.
- HTTP GET `/`, `/admin/students`, `/student/login` trả 200. Giao diện Admin yêu cầu đăng nhập, giao diện học sinh hiện form username/mật khẩu. GET hai Function `/api/student-accounts`, `/api/student-password` trả JSON 405; POST không token trả JSON 401 `login_required`. Không có log Function trong cửa sổ truy vấn Vercel; chưa có POST với token Admin.
- `npm run test:live-api` đạt: cấu hình khảo sát đọc được và đang mở; truy cập khảo sát, bảng Admin và sửa cấu hình trái quyền đều bị chặn. Sau deploy, số hàng K12 vẫn `auth.users=1`, `auth.identities=1`, `admin_users=1`, `student_surveys=36`, `survey_settings=1`; `is_open=true`, history vẫn đúng ba version. Không tạo/xóa dữ liệu trong đợt smoke chưa xác thực.

## Đường dẫn và thao tác giáo viên

- [Website chính](https://lophoctinhthuong.vercel.app/), [Admin Dashboard](https://lophoctinhthuong.vercel.app/admin), [quản lý học sinh](https://lophoctinhthuong.vercel.app/admin/students), [đăng nhập học sinh](https://lophoctinhthuong.vercel.app/student/login).
- **Từ khảo sát:** vào Admin Dashboard, duyệt khảo sát và mở hồ sơ học sinh được tạo từ khảo sát. Ở mục **Tài khoản học sinh**, chọn username hợp lệ, xác nhận đồng ý xử lý dữ liệu, rồi chọn **Tạo tài khoản**. Giữ mật khẩu tạm được hiển thị một lần và chuyển riêng cho đúng học sinh. Không liên kết dữ liệu thử với 36 khảo sát thật.
- **Thêm thủ công:** vào **Quản lý học sinh** → **Thêm học sinh chưa khảo sát**; nhập nickname, username, mục tiêu 10/15/20 phút, xác nhận đồng ý rồi chọn **Tạo hồ sơ và tài khoản**. Mã học sinh và mật khẩu tạm được cấp tự động. Học sinh đăng nhập bằng username, đổi mật khẩu lần đầu rồi đăng nhập lại.
- **Cấp lại mật khẩu:** mở hồ sơ học sinh → **Tài khoản học sinh** → **Cấp lại mật khẩu**. Xác minh đúng học sinh qua kênh riêng trước khi làm. Mật khẩu mới chỉ hiện một lần; phiên cũ bị thu hồi và học sinh phải đổi lại mật khẩu.
- **Quản lý từng em:** trong hồ sơ, tab tổng quan có khóa/kích hoạt, sửa nickname; tab lộ trình chỉnh mục tiêu 10/15/20 phút; tab kỹ năng ghi đánh giá thực tế; tab nhận xét chọn **Chỉ Admin** hoặc **Cho học sinh xem**. Khảo sát gốc không bị sửa khi đổi mục tiêu.

## Kiểm thử còn cần thực hiện

Phiên trình duyệt hiện không đăng nhập Admin và không có mật khẩu Admin trong môi trường kiểm thử. Cần giáo viên đăng nhập trực tiếp để hoàn tất POST thật bằng tối đa hai học sinh giả mang nhãn `TEST_K12_V2`, không dùng thông tin thật. Sau đó kiểm tra tạo thủ công, đăng nhập, đổi/cấp lại mật khẩu, khóa/mở, thu hồi phiên, cô lập A/B, hồ sơ, mục tiêu 10/15/20 phút, nhận xét và khảo sát V1. Chưa có ID dữ liệu thử để báo cáo hoặc đề nghị dọn dẹp. Không tạo khảo sát giả nếu không cần; tuyệt đối không liên kết với 36 khảo sát thật.

Nếu có lỗi nghiêm trọng ở UI hoặc Function, ngừng tạo tài khoản và rollback traffic Vercel về deployment V1 `dpl_DdUt2n4kBizYqBxpxLhByL694Mi5`; giữ schema V2 cộng thêm, không restore đè hoặc xóa dữ liệu Production. Kiểm tra lại số hàng, hash khảo sát/Auth/Admin và `is_open` sau rollback. Chưa xác nhận V2 ổn định để đồng bộ vào nhánh V3 hoặc phát hành học liệu.
