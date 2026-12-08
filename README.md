# Lớp học tình thương – K12

Website khảo sát đầu vào môn Toán cho học sinh lớp 9. Giai đoạn 2 bổ sung gửi câu trả lời lên Supabase, trạng thái mở/đóng khảo sát và khu vực quản trị tại `/admin`.

## K12 V2.0 đang phát triển

Nhánh `feature/student-management-v2` bổ sung hồ sơ học sinh, lời mời Auth, quản lý từng em, cổng học sinh và thống kê học tập thực tế. Migration V2 **chưa chạy trên Supabase production**; các route mới cần migration và biến môi trường server trước khi sử dụng thật. Không mở đăng ký công khai.

Tài liệu PDF tham khảo đặt trong `learning-resources/` chỉ dùng nội bộ và đã được `.gitignore` loại khỏi Git. Danh mục và chương trình học nằm ở [docs/CONTENT_SOURCES.md](docs/CONTENT_SOURCES.md) và [docs/CURRICULUM.md](docs/CURRICULUM.md); nội dung Toán cần được tự biên soạn, kiểm chứng và giáo viên duyệt trước khi xuất bản.

Xem [hướng dẫn kỹ thuật V2](docs/k12-v2.md) để biết kiến trúc, cấu hình Supabase/Vercel, quy trình mời học sinh, kiểm thử, sao lưu và triển khai an toàn. Bản phát triển này chưa được merge, push hoặc deploy.

## Thiết lập Supabase

1. Trong thư mục dự án, điền **hai biến** vào `.env.local` theo [.env.example](.env.example):

   ```dotenv
   VITE_SUPABASE_URL=https://aefwauddlaywblmnthhg.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key-của-project-K12>
   ```

   URL trên đã được kiểm tra với project đang hoạt động. URL trong prompt ban đầu thiếu một chữ `d` và không truy cập được.

   Không ghi đè file `.env.local` đã có. File này được `.gitignore` bỏ qua. Chỉ dùng **publishable key** trên frontend; không đưa database password, secret key hoặc service role key vào source hay biến `VITE_*`.

2. Trong **SQL Editor của đúng project K12**, chạy [supabase/schema.sql](supabase/schema.sql). File tạo ba bảng, ràng buộc, index, RLS, policies, quyền Data API và bản ghi cấu hình. Có thể chạy lại mà không xóa dữ liệu. `survey_settings.is_open` mặc định là `false`.
3. Trong **Authentication → Users** của đúng project K12, chọn **Add user → Create new user** (nếu Dashboard hiển thị tùy chọn này). Nhập email và mật khẩu riêng; xác nhận email cho tài khoản theo hướng dẫn của Dashboard. Sao chép **User UID/UUID** vừa tạo. Không tạo tài khoản bằng cách chèn trực tiếp vào `auth.users`.
4. Thay UUID mẫu ở dòng `target_user_id` trong [supabase/setup-admin.sql](supabase/setup-admin.sql), rồi chạy file đó trong SQL Editor. File kiểm tra UUID tồn tại trong Supabase Auth và có thể chạy lại. Không có tài khoản hoặc mật khẩu mặc định trong dự án.
5. Mở `http://localhost:5173/admin`, đăng nhập bằng email và mật khẩu vừa tạo. Kiểm tra trạng thái, sửa thông báo đóng, lưu thử khi **vẫn đóng**, rồi chỉ bật nhận khảo sát khi sẵn sàng.

Khởi động lại Vite sau khi đổi `.env.local`. Nếu Dashboard chỉ có **Send invitation**, xem [hướng dẫn mời người dùng của Supabase](https://supabase.com/docs/guides/auth/users#inviting-users) và bảo đảm người được mời đã đặt mật khẩu trước khi đăng nhập `/admin`.

Quyền được đặt ở database: khách chưa đăng nhập chỉ đọc `survey_settings` và chèn câu trả lời **khi `is_open = true`**. Admin đã đăng nhập mới đọc `student_surveys` và cập nhật `survey_settings`. `admin_users` không cho người dùng tự cấp quyền. Việc ẩn nút ở frontend chỉ hỗ trợ giao diện; RLS chặn cả lời gọi API trực tiếp khi khảo sát đóng.

Khi khảo sát mở, RLS cho phép gửi ẩn danh và hiện chưa có giới hạn tần suất theo IP hay CAPTCHA riêng cho endpoint `student_surveys`. Người dùng có thể tạo nhiều lượt gửi bằng UUID khác nhau. Trước khi công bố rộng rãi, cân nhắc [kiểm tra yêu cầu và giới hạn tần suất trong Supabase Data API](https://supabase.com/docs/guides/api/securing-your-api) hoặc một lớp máy chủ kiểm soát gửi khảo sát; không dùng giới hạn chỉ ở frontend làm biện pháp bảo vệ chính.

## Chạy và kiểm tra trên máy

Yêu cầu Node.js 20 trở lên.

```bash
npm install
npm run dev
npm run build
npm run lint
npm run test:db
npm run test:live-api
npm run test:e2e
```

`npm run dev` in địa chỉ local, thường là `http://localhost:5173/`. `test:db` chạy schema và script cấp admin nhiều lần trong PostgreSQL cục bộ (PGlite), kiểm tra ràng buộc và quyền RLS khi khảo sát đóng/mở. `test:live-api` gọi project thật bằng publishable key: đọc cấu hình và thử các quyền khách phải bị từ chối; phép thử INSERT dùng số phút không hợp lệ nên không tạo bản ghi. Kiểm thử Playwright dùng **Supabase mô phỏng trên cổng 5174**, không ghi dữ liệu vào project thật. Cần Google Chrome để chạy kiểm thử trình duyệt. Kiểm thử cục bộ không thay thế cho việc đăng nhập và kiểm tra quyền admin trên project Supabase thật.

## Dữ liệu khảo sát

- Bản nháp lưu ở `tinh_thuong_k12_survey_draft_v1`; tự phục hồi khi tải lại. Gửi lỗi không xóa bản nháp. UUID của lượt khảo sát giữ nguyên khi thử lại.
- Chỉ sau khi Supabase xác nhận `INSERT` thành công, website mới hiện trang hoàn thành, xóa bản nháp và lưu dấu xác nhận ở `tinh_thuong_k12_survey_submitted_v2`.
- Dữ liệu từng được đánh dấu hoàn thành ở giai đoạn 1 (`tinh_thuong_k12_survey_completed_v1`) **chưa được gửi lên database**. Website mở dữ liệu đó ở trang xem lại để người dùng chủ động gửi.
- Bắt đầu lại chỉ xóa dữ liệu trên thiết bị. Bản ghi đã gửi trong Supabase vẫn được giữ.

## Chỉnh sửa nội dung

Các file trong `src/config/` chứa nội dung để người quản lý sửa:

| File | Nội dung |
| --- | --- |
| `site.config.ts` | Tên lớp, khóa, ba màn giới thiệu, trang xem lại, hoàn thành và thông báo đóng mặc định. |
| `survey.config.ts` | Nội dung, thứ tự, tính bắt buộc và validation của 8 câu hỏi; danh sách khó khăn. |
| `study-plan.config.ts` | Các mốc 10, 15, 20 phút. |
| `schedule.config.ts` | Các buổi tối thứ 2 đến thứ 7. |
| `math-topics.config.ts` | Các chủ đề Toán. |
| `score-feedback.config.ts` | Nhận xét theo điểm. |

Di chuyển phần tử trong `surveyQuestions` để đổi thứ tự. Đổi `required` để đổi câu bắt buộc. Khi đổi cấu trúc `StudentSurvey`, cập nhật `src/types.ts`, `src/lib/storage.ts`, `src/lib/survey-api.ts` và `supabase/schema.sql`, tăng phiên bản schema và chuẩn bị migration database phù hợp. Không sửa trực tiếp dữ liệu K11.

## Admin Dashboard

Trang `/admin` cho phép đăng nhập bằng Supabase Auth, bật/tắt nhận khảo sát, sửa thông báo khi đóng, tìm theo nickname hoặc UUID, lọc theo số phút, buổi học và khoảng điểm, xem chi tiết câu trả lời và phân trang 25 bản ghi. Dashboard tính thống kê lịch học, thời gian luyện tập, điểm tự đánh giá và kiến thức chưa nắm chắc trên **toàn bộ kết quả đang lọc**. CSV và Excel (`.xlsx`) xuất toàn bộ kết quả đang lọc; CSV bảo vệ các ô văn bản bắt đầu bằng ký tự công thức. Không có chức năng tạo tài khoản admin qua website.

Dashboard tải câu trả lời theo các lô 500 bản ghi sau khi xác minh quyền Admin. Nút **Làm mới** tải lại dữ liệu và thống kê. Với số lượng khảo sát rất lớn, nên chuyển thống kê và bộ lọc sang truy vấn hoặc hàm tổng hợp trên database để giảm dữ liệu tải về trình duyệt.

## Kiểm thử thực tế giai đoạn 2.1

Chỉ chạy phép thử dưới đây sau khi đã tạo và cấp quyền Admin, đăng nhập `/admin`, và **tạm mở khảo sát**. Lệnh này ghi ba câu trả lời có nickname `TEST_K12_01` đến `TEST_K12_03` lên project K12 thật:

```bash
npm run test:live-student -- --run-live-k12
```

Script kiểm tra URL project và trạng thái mở trước khi ghi, đi qua 8 câu hỏi trên giao diện thật, kiểm tra lỗi kết nối và nhấn gửi lặp. UUID được ghi trước khi gửi vào `.local-k12/live-k12-records.json`. File `.local-k12/verify-tests-k12.sql` đọc đúng các UUID thử nghiệm để đối chiếu trước và sau khi dọn. File `.local-k12/cleanup-tests-k12.sql` chỉ xóa đúng các cặp UUID và nickname do script này ghi lại. Các file này nằm trong thư mục được `.gitignore` bỏ qua và không bị Playwright dọn khi chạy kiểm thử.

Sau phép thử, lọc `TEST_K12_` trên dashboard để kiểm tra ba bản ghi và thống kê. **Đóng khảo sát trước khi dọn dữ liệu**, rồi kiểm tra và chạy `.local-k12/cleanup-tests-k12.sql` trong SQL Editor của project K12. Nếu script dừng giữa chừng, vẫn kiểm tra manifest và chạy file dọn dữ liệu để xử lý các lượt đã gửi. Tải lại dashboard và xác nhận không còn các UUID thử nghiệm. Không dùng lệnh xóa theo nickname chung cho dữ liệu khác.

`vercel.json` hỗ trợ tải lại trực tiếp các route SPA trên Vercel. Bản V2 của nhánh tính năng này chưa được triển khai.

## Chuẩn bị GitHub và Vercel

Repository K12 là `https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng.git`. Trước khi push, xác nhận các file `.env.local`, `.local-k12/`, `dist/` và `test-results/` không nằm trong `git status` hoặc commit. Không dùng repository hay Supabase project K11.

Khi kết nối repository K12 với Vercel, chọn framework **Vite**, build command `npm run build`, output directory `dist`. Thêm `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` của **project K12** vào Environment Variables trong Vercel; chỉ dùng publishable key. `vercel.json` đưa các đường dẫn ứng dụng, gồm `/admin`, về `index.html` để mở trực tiếp và tải lại trang không bị 404. Sau khi triển khai, kiểm tra `/`, `/admin`, đăng nhập Admin và xác nhận khảo sát vẫn đóng trước khi chia sẻ link cho học sinh.
