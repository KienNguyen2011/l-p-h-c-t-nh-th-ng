# Phát hành K12 V2 Production

**Ngày 10/12/2026. Trạng thái: mã V2 đã phát hành; tạo tài khoản bằng Admin đạt, kiểm thử phiên học sinh chưa hoàn thành.** Chỉ áp dụng cho K12: GitHub `KienNguyen2011/l-p-h-c-t-nh-th-ng`, Supabase `aefwauddlaywblmnthhg`, Vercel `lophoctadao/l-p-h-c-t-nh-th-ng-dufb`. Không thao tác K11 hoặc migration V3.

**Bổ sung 19/12/2026:** các số Auth=3/hồ sơ=2 bên dưới là mốc ngay sau smoke test 10/12, không phải tổng hiện thời. Kiểm tra chỉ đọc mới thấy 26 Auth user và 25 hồ sơ, tất cả Auth học sinh có hồ sơ; 22 hồ sơ liên kết khảo sát. Khảo sát=36, Admin=1, cấu hình=1 vẫn mở và hash ba bảng cũ không đổi. Hai hồ sơ `TEST_K12_V2_A/B` vẫn `pending`, cần đổi mật khẩu lần đầu; chưa kiểm thử RLS Production bằng phiên hai em. Chưa xóa dữ liệu thử hoặc thay đổi tài khoản thật. Xem [trạng thái mới](./PROJECT_STATUS.md).

**Kiểm tra lại 20/12/2026:** kết nối chỉ đọc tới đúng project K12 xác nhận 36 khảo sát, 1 Admin, 25 hồ sơ, 26 Auth user, khảo sát đang mở. `TEST_K12_V2_A/B` đều vẫn `pending`, `must_change_password=true`, không liên kết khảo sát thật. Lần này không đăng nhập thay hai em, cấp lại mật khẩu hoặc thay đổi Production. Dữ liệu thử sẽ chỉ được dọn sau khi chủ dự án duyệt riêng danh sách ID ở dưới.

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

## Kiểm thử Production có phiên Admin

Giáo viên đã đăng nhập trực tiếp vào Admin. Form **Thêm học sinh chưa khảo sát** đã gọi Function POST thực tế và tạo đúng hai tài khoản giả. Mật khẩu tạm do server sinh chỉ hiện một lần; không ghi vào báo cáo, log hay chat. Hai hồ sơ có `survey_id=null`, không liên kết với 36 khảo sát thật.

| Nhãn | Mã | Hồ sơ UUID | Auth UUID | Mục tiêu |
| --- | --- | --- | --- | --- |
| `TEST_K12_V2_A` | `K12-000001` | `10c33621-4c56-42a5-b09c-4fdb0d3837d6` | `6ef3e30e-d4ef-49a6-9192-567d85b928c8` | Tạo ở 10 phút, đổi thành 15 phút |
| `TEST_K12_V2_B` | `K12-000002` | `6e7ed095-6a53-417d-9c36-dcf4ab33f839` | `258ec305-5e95-408a-90e2-b1fb1413e4a9` | 20 phút |

ID mục tiêu: A `34a9ebfd-e900-4a53-ba65-0b9178efe3a7`, B `6ee6d0c2-743b-4697-89dc-2688bdbbe016`. ID nhận xét: A nội bộ `1690eb6e-e0ab-47fd-87d7-8168e425b5a7`, A cho học sinh xem `c8bc2b32-54c4-4ecb-a5fb-24df67a24568`, B cho học sinh xem `90eb4903-2606-438b-b75e-3ae2b7e7d59f`. Giáo viên cần phê duyệt danh sách này trước khi dọn dẹp; **chưa xóa gì**.

Dashboard xác nhận cả hai Auth đã liên kết và đang `pending`, `must_change_password=true`. Mục tiêu 10/15/20 hiển thị đúng; nhận xét nội bộ và công khai được lưu với quyền xem đã chọn. Sau khi tạo, `auth.users=3`, `auth.identities=3`, `admin_users=1`, `student_surveys=36`, `survey_settings=1`, `is_open=true`. Hash dữ liệu Admin, khảo sát và cấu hình khớp mốc trước kiểm thử. `npm run test:live-api` vẫn đạt. Vercel Production deployment vẫn `READY` ở `c012dd5`; truy vấn runtime log có một dòng `info`, không thấy `error`/`fatal` trong cửa sổ kiểm tra.

Bộ kiểm duyệt quyền tự động từ chối chụp ảnh Chrome và nhập mật khẩu thử qua UI, vì có nguy cơ đưa thông tin xác thực vào log/trạng thái giao diện. Tôi không tiếp tục nhập credential bằng cách khác. Giáo viên cần tự thao tác mật khẩu trong trình duyệt: cấp lại mật khẩu thử nếu đã đóng thẻ hiển thị, đăng nhập, đổi mật khẩu lần đầu và trả quyền điều khiển để tiếp tục kiểm tra. Còn chờ: đăng nhập hai học sinh, đổi/cấp lại mật khẩu, thu hồi phiên, khóa/mở, cô lập A/B, quyền đọc hồ sơ/nhận xét và POST `/api/student-password` có token. Không tạo thêm tài khoản hoặc khảo sát thử.

Nếu có lỗi nghiêm trọng ở UI hoặc Function, ngừng tạo tài khoản và rollback traffic Vercel về deployment V1 `dpl_DdUt2n4kBizYqBxpxLhByL694Mi5`; giữ schema V2 cộng thêm, không restore đè hoặc xóa dữ liệu Production. Kiểm tra lại số hàng, hash khảo sát/Auth/Admin và `is_open` sau rollback. Chưa xác nhận V2 ổn định để đồng bộ vào nhánh V3 hoặc phát hành học liệu.
