# Báo cáo migration K12 V2 Production

**10/12/2026.** Chủ dự án đã phê duyệt riêng ba migration V2. Chỉ Supabase project `aefwauddlaywblmnthhg` được thay đổi. Chưa merge `main`, chưa deploy Vercel, chưa tạo tài khoản học sinh Production và không tác động K11.

## Kiểm tra trước khi ghi

- Commit ứng dụng `9bc1110` có [CI Supabase Local đạt](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/48376611950). GitHub `main` vẫn ở V1 `eac8d69` khi kiểm tra.
- Sau khi chủ dự án đổi mật khẩu database, URI mới trong `.local-k12/k12-db-url.txt` kết nối đúng K12 qua TLS phía client. Không đưa URI hoặc mật khẩu vào Git, log hay báo cáo.
- Dashboard và truy vấn SQL đều xác nhận migration history ban đầu trống; năm bảng V2 chưa tồn tại.
- Trước migration: `auth.users=1`, `auth.identities=1`, `admin_users=1`, `student_surveys=36`, `survey_settings=1`, `is_open=true`. Năm policy V1 và ba bảng V1 bật RLS. Hash dữ liệu V1/Auth khớp mốc trước đó.
- Archive mới sau khi đổi mật khẩu: `.local-k12/backups/k12-pre-v2-20261210T033012Z.dump`, 145817 byte, SHA256 `7813A1A7211AA9DF620A6B0A0FE9F2F9528F961BA0BFE3ACBDB1FBB19BCAE888`. Đã restore vào PostgreSQL 17 local riêng: hash năm bảng V1/Auth và hash metadata cột, constraint, RLS, policy, function, trigger khớp nguồn; 25 FK validate. Dry-run cả ba migration trên bản restore đạt, hash dữ liệu V1/Auth giữ nguyên. Database thử đã xóa; archive và bằng chứng hash chỉ nằm trong `.local-k12/` được bảo vệ và bị Git/Vercel ignore.
- Supabase CLI `3.5.0` đã dry-run đúng từng file trong workdir riêng, dùng `--skip-vault`. API công khai của cấu hình khảo sát V1 trả đúng một hàng và `is_open=true`.

## Kết quả từng migration

| Thứ tự | Version | Kết quả kiểm tra ngay sau khi áp dụng |
| --- | --- | --- |
| 1 | `20261130000001_student_management_v2` | CLI thành công; history có 1 version. Đủ 5 bảng V2 bật RLS, 17 policy V2, 35 FK hợp lệ. Policy thứ sáu trên các bảng V1 là quyền học sinh đọc đúng khảo sát của mình; định nghĩa năm policy V1 cũ giữ nguyên. Hash dữ liệu V1/Auth và API khảo sát V1 giữ nguyên. |
| 2 | `20261208000002_student_username_auth` | CLI thành công; history có đúng 2 version. Có cột username và các function tài khoản/trạng thái truy cập; 5 bảng V2 bật RLS, 17 policy, 35 FK hợp lệ. Hash dữ liệu V1/Auth, năm policy V1 cũ và API khảo sát V1 giữ nguyên. |
| 3 | `20261209000003_student_link_nonce` | CLI thành công; Dashboard và SQL đều hiển thị đúng 3 version. Có cột nonce, unique index và trigger liên kết Auth; 5 bảng V2 bật RLS, 17 policy, 35 FK hợp lệ. Hash dữ liệu V1/Auth, năm policy V1 cũ và API khảo sát V1 giữ nguyên. |

Không có FK chưa validate. Số hàng cuối vẫn là `auth.users=1`, `auth.identities=1`, `admin_users=1`, `student_surveys=36`, `survey_settings=1`; cấu hình khảo sát vẫn mở. Cả năm bảng V2 đang trống, chưa tạo tài khoản học sinh Production. Một chốt kiểm tra ban đầu yêu cầu đúng 5 policy V1 đã dừng sau migration 1; kiểm tra chi tiết xác nhận policy thứ sáu là bổ sung dự kiến trong chính migration 1, không phải sai lệch. Chỉ sau khi đối chiếu định nghĩa năm policy cũ và dữ liệu, migration 2 mới được chạy.

## Cổng phát hành V2 còn mở

1. **Chủ dự án phê duyệt merge/deploy riêng.** Chốt SHA feature và CI của chính SHA đó; xác nhận GitHub `main` và deployment Production Vercel trước merge.
2. Kết nối Vercel đã xác nhận đúng project `lophoctadao/l-p-h-c-t-nh-th-ng-dufb` (ID `prj_EI2bgQK1r6UA7hg2Odqt9Wa39ALu`): Production deployment `dpl_DdUt2n4kBizYqBxpxLhByL694Mi5` đang `READY`, gắn với `main` commit V1 `eac8d69`; Preview của feature cũng `READY`. Danh sách biến môi trường hiện chỉ có `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY`, đều scope Production. **Thiếu `SUPABASE_URL` và `SUPABASE_SECRET_KEY` cho Function Production.** Đặt URL API công khai của đúng K12 và secret API key của project K12 (khác mật khẩu database); key phải là biến Secret chỉ ở Production và được nhập trực tiếp trong Dashboard. Không đặt secret Production vào Preview hoặc mở giá trị trong log/chat. [Supabase hướng dẫn loại key](https://supabase.com/docs/guides/getting-started/api-keys).
3. Sau phê duyệt, merge đúng feature HEAD vào `main` và theo dõi Vercel Hobby deploy. Kiểm tra website V1, đăng nhập Admin, cấu hình khảo sát, hai route `/api/student-accounts` và `/api/student-password` với request sai phương thức/thiếu JWT; không tạo user thật trong bước xác nhận route.
4. Sau khi phát hành và được phép dùng dữ liệu thử, tạo hai tài khoản học sinh **giả** bằng Admin. Kiểm tra tạo tài khoản, username/mật khẩu, đổi lần đầu, cấp lại, khóa/mở, cô lập dữ liệu A/B, không sửa điểm, không xem đáp án trước khi nộp, kết quả và khảo sát V1. Ghi lại và thu hồi dữ liệu giả theo quy trình đã duyệt.
5. Nếu Function/UI lỗi, quay Vercel về deployment V1 `eac8d69` và tạm ngưng tạo tài khoản. Giữ schema V2 bổ sung; không `DROP`, `db reset` hoặc restore đè Production. Nếu phát hiện sai lệch dữ liệu, dừng phát hành và đối chiếu archive trước bất kỳ khôi phục có kiểm soát nào.

Rủi ro còn lại: POST Function trên cloud chưa được kiểm thử trọn luồng vì Preview có Vercel Authentication và không có Supabase Preview riêng; chưa thử đăng nhập Admin GoTrue với dữ liệu thật sau migration; hai biến server Function Production còn thiếu; kiểm tra GET trang chủ qua Terminal chưa xác nhận được nội dung do request không hoàn tất. Production deployment V1 `READY` và API khảo sát V1 đã đạt, nhưng không thay thế smoke test trên website sau deploy. Chi phí hạ tầng bổ sung: 0 đồng.
