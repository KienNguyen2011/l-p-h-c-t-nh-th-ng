# Cổng triển khai K12 V3 Production

**Lập ngày 20/12/2026; cổng đã đóng thành công ngày 21/12/2026.** Chủ dự án đã phê duyệt migration, merge/deploy và xuất bản học liệu đạt kiểm chứng. Tài liệu dưới đây giữ lại các số đo và thứ tự phát hành **tại thời điểm lập cổng**; trạng thái hiện tại ở [biên bản Production V3](./V3_PRODUCTION_DEPLOYMENT_LOG.md).

## Kết quả đóng cổng ngày 21/12/2026

Bảy migration `20261209000004`–`000010` đã áp dụng tuần tự trên đúng Supabase K12; mỗi bước giữ nguyên fingerprint Auth/V1/V2, 36 khảo sát, một Admin, khảo sát mở, FK và RLS. `main`/Vercel Production đã chạy commit `5f95aa5` với CI đạt. 15 gói nguyên bản và bốn quiz đánh giá đã xuất bản sau kiểm chứng; A3-01 bị loại. Hai tài khoản giả A/B đã kiểm thử đăng nhập, RLS và luồng học/chấm điểm; dữ liệu bài làm thử đã dọn. Backup cuối sau phát hành đã restore riêng thành công. Chi tiết, số lượng và giới hạn nội dung xem biên bản trên.

## Đích triển khai và điểm xuất phát

- Repository: `KienNguyen2011/l-p-h-c-t-nh-th-ng`, nhánh V3 `feature/learning-platform-v3`. CI thành công gần nhất trước đợt kiểm tra này: [commit `d8c68ab`](https://github.com/KienNguyen2011/l-p-h-c-t-nh-th-ng/actions/runs/50634072885). Commit mới của cổng này cần CI lại trước khi phát hành.
- Supabase K12: project `aefwauddlaywblmnthhg`. Production history hiện chỉ có ba migration V2; **không có migration V3**. Không dùng project K11.
- Vercel K12: `lophoctadao/l-p-h-c-t-nh-th-ng-dufb`, project ID `prj_EI2bgQK1r6UA7hg2Odqt9Wa39ALu`. Deployment Production `dpl_8cvNR1thNpXvhBHZiUGLLovSo2eg` đang `READY` tại commit V2 `c012dd5`. Hai Function tài khoản dùng `SUPABASE_URL` và `SUPABASE_SECRET_KEY` chỉ trong phạm vi Production; biến `VITE_` cũng chỉ Production. Chỉ xác minh tên, loại và phạm vi biến, không đọc giá trị.
- Kiểm tra chỉ đọc gần nhất: 36 khảo sát V1, một Admin, một cấu hình khảo sát **đang mở**; 29 Auth user, 29 identity, 28 hồ sơ, 22 hồ sơ liên kết khảo sát, 28 mục tiêu, 0 buổi học, 0 tiến độ chuyên đề, 3 nhận xét. Hai hồ sơ thử `TEST_K12_V2_A/B` vẫn `pending`, cần đổi mật khẩu lần đầu và không liên kết 36 khảo sát thật. Sau bản sao lưu đầu tiên đã có thêm ba Auth user/hồ sơ mới; vì vậy phải chốt lại số đếm ngay trước phát hành.

## Bản sao lưu mới và dry run

| Kiểm tra | Kết quả |
| --- | --- |
| Bản mới nhất | `.local-k12/backups/k12-pre-v3-20261220T142154Z.dump`, 226.083 byte, SHA256 `A5D96E90075AEF7BDB305AC30A543E39EEB3F00CC36A80994405461FC5C7DB44`; archive đọc được. File và URI nằm ngoài Git/Vercel. |
| Restore | Khôi phục riêng vào PostgreSQL localhost `k12_restore_check`; 29 Auth user/identity, một Admin, 36 khảo sát, một cấu hình, 28 hồ sơ. 35 khóa ngoại hợp lệ, 24 bảng RLS, 23 policy, 21 function ứng dụng trước V3. |
| Đối chiếu | Số hàng và hash dữ liệu Auth, Admin, khảo sát, cấu hình, năm bảng V2 trên nguồn và bản restore **trùng nhau** tại thời điểm đối chiếu. Không đưa hash hàng hay thông tin cá nhân vào Git. |
| Migration | Chạy lần lượt đúng bảy file `20261209000004`–`20261209000010` **chỉ trên bản restore local**. Sau từng file, fingerprint của V1/V2 không đổi, khóa ngoại đều hợp lệ, bảng học tập đều bật RLS. Kết thúc có 17 bảng V3 mới bật RLS (19 bảng học tập nếu tính hai bảng V2). Log và bản sao chỉ ở `.local-k12/restore-check/`. |
| Supabase Local | Bộ tích hợp riêng trên `127.0.0.1:55321` áp dụng schema và migration V3, tạo Admin/học sinh giả. CMS nhập 15 gói thật từ thư mục nháp vào database thử: 10 chuyên đề, 15 bài, 90 thẻ, 138 câu + 138 khóa đáp án, 40 tự luận + 40 khóa lời giải, 15 quiz luyện tập + 138 mục quiz; tất cả ban đầu là `draft`. Học sinh không thấy bản nháp. Chỉ trên Local đã mô phỏng duyệt một gói A4 để thử học, nộp, chấm và xem lời giải. |
| Giao diện | Chrome ở màn 390 px: bài giảng, flashcard, trắc nghiệm, tự luận và tiến độ hoạt động; không lộ đáp án trắc nghiệm trước nộp, không tràn ngang. Bản nháp mới của A4 hiển thị ba công thức KaTeX qua CMS preview; hình parabol nguyên bản A5 hiển thị đúng nét/nhãn, không tràn ngang. |

Archive lúc 14:21 UTC là bằng chứng dry run, **không phải backup có thể dùng nguyên xi ở ngày phát hành**. Production đang nhận dữ liệu mới. Khi được phê duyệt migration, cần sao lưu bổ sung sát thời điểm chạy, kiểm checksum, restore và đối chiếu lại trước thao tác ghi.

## Chất lượng và quyền truy cập học liệu

- 15 gói trong `content/drafts/` vẫn cần giáo viên kiểm duyệt: 138 trắc nghiệm (CB 41, TH 67, VD 30), 40 tự luận (TH 17, VD 23), 90 flashcard. Kiểm tra độc lập 16 script và parser đạt; 52 công thức KaTeX hợp lệ. 13 PDF tham khảo, 1.040 trang, được quét dấu hiệu chuyên đề; đó không phải chứng nhận mọi trang/bài toán trong PDF đúng. Không đưa PDF hoặc ngân hàng đáp án vào Git/Vercel.
- Bốn blueprint gồm đánh giá đầu vào N0 và bài cuối A1/A4/S1; mỗi bản tham chiếu 8 câu đã giải và một bài tự luận giao riêng. Thời lượng trắc nghiệm N0/A1/A4 là 15 phút, S1 là 10 phút. Chưa tạo quiz đánh giá hoặc giao học sinh; chỉ chọn câu **đã được giáo viên duyệt** khi tạo đề thật.
- PGlite và Supabase Local với hai học sinh giả đã kiểm tra RLS A/B, khóa đáp án, chấm tại server, cổng draft và transaction duyệt gói. Chưa có bài G1–G5, M1, E1; chưa thử hình học và hình vẽ chứng minh trong bài học thật. Hình parabol A5 đã xem trước nhưng chưa xuất bản. Đây là khoảng trống học liệu, không được báo cáo là đã hoàn tất chương trình.
- Kiểm thử V2 Production bằng hai tài khoản giả A/B vẫn thiếu bước nhập mật khẩu thực tế, đổi/cấp lại mật khẩu, khóa/mở phiên và RLS A/B. Không dùng mật khẩu của học sinh thật để lấp khoảng trống này.

## Thứ tự phát hành khi chủ dự án phê duyệt

1. Chốt commit V3, xem diff và CI đúng commit; kiểm tra `.local-k12/`, `learning-resources/`, `content/drafts/`, `.env*` và `supabase/.temp/` không lọt Git/Vercel. Xác minh Vercel Function và biến Production đúng project. Không nối Preview với khóa đặc quyền Production.
2. Đọc lại Supabase project/history, số khảo sát/Admin/Auth/hồ sơ và trạng thái mở khảo sát. Tạo backup mới, tính SHA256, restore PostgreSQL local riêng, đối chiếu từng nhóm V1/V2, Auth, RLS, policy, FK, function. Nếu có dữ liệu mới từ lần đối chiếu trước, dùng bản mới nhất này làm mốc.
3. Sau phê duyệt **migration Production riêng**, áp dụng đúng bảy file V3 `000004` → `000010` theo thứ tự. Sau **mỗi file**: đối chiếu fingerprint V1/V2, Auth/Admin/khảo sát/cấu hình, history, schema, FK, RLS/policy và website V2; dừng ngay khi sai lệch. Không reset hoặc restore đè Production.
4. Sau phê duyệt **merge/deploy riêng**, merge nhánh V3 vào `main`, triển khai Vercel Production, xác nhận deployment đúng commit và hai Function. Nếu giao diện/API lỗi nghiêm trọng, chuyển website về deployment V2 `dpl_8cvNR1thNpXvhBHZiUGLLovSo2eg`; giữ schema V3 cộng thêm để bảo toàn bài nộp, không DROP bảng hay đảo migration vội.
5. Sau phê duyệt **nhập học liệu Production riêng**, dùng CMS nhập 15 gói từ bản nháp trên máy, đối chiếu đủ số hàng/khóa, trùng mã và trạng thái `draft`. Không tự xuất bản. Giáo viên mở từng gói, xem nội dung/nguồn/đáp án/lời giải, sửa khi cần và tự duyệt. Chưa tạo bốn đề từ blueprint trước khi từng câu tham chiếu được duyệt.
6. Dùng tài khoản giả đã được chủ dự án cho phép để smoke test: Admin tạo tài khoản → học sinh đăng nhập → chọn chuyên đề → học → nộp trắc nghiệm/tự luận → xem lời giải sau nộp → tiến độ → Admin chấm/nhận xét; kiểm tra A không xem B, không đọc key trước nộp. Giữ nguyên 36 khảo sát và trạng thái mở khảo sát; báo cáo ID giả trước khi dọn.

## Rủi ro còn lại và quyết định cần chốt

- Supabase Local và CI bao phủ phần lớn tích hợp, nhưng chưa có cloud staging riêng; chưa chứng minh toàn bộ luồng V3 trên Vercel + Supabase Production. Bước smoke sau deploy là bắt buộc.
- CMS nhập gói gồm nhiều thao tác ghi; nếu mất kết nối giữa chừng, bản nháp dở cần Admin xem và xử lý trước khi nhập lại. Không tự chạy lại mù quáng.
- Bản sao lưu chứng minh khả năng khôi phục tại mốc trên, không bảo đảm dữ liệu mới sau mốc. Sao lưu lại ngay trước migration. Kế hoạch quay về V2 là rollback **website**, không phải xóa schema hay restore đè.
- Chất lượng học liệu cần giáo viên duyệt. Hình học và nội dung nâng cao còn thiếu, nên phát hành V3 đầu tiên chỉ là bộ học liệu từng phần, không tuyên bố phủ hết Toán 9.

**Trạng thái cuối:** các quyền phát hành đã được chủ dự án cấp trong yêu cầu ngày 21/12/2026 và đã thực hiện. Những bước chờ phê duyệt ở trên là bản kế hoạch lịch sử, không còn là điểm dừng hiện tại.
